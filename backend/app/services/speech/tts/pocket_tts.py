import importlib.util
import logging
import uuid
from collections.abc import Iterator
from pathlib import Path
from threading import Lock
from typing import Any

from app.ai.tts import _split_text_for_tts
from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError
from app.services.speech.audio_utils import (
    float32_to_pcm16_bytes,
    float32_to_wav_bytes,
    wav_stream_header,
)
from app.services.speech.tts.base import BaseLiveTTSProvider

logger = logging.getLogger(__name__)

_POCKET_VOICES: list[dict[str, str]] = [
    {"voice_id": "alba", "name": "Alba (Pocket TTS)", "language": "en", "description": "Default conversational Pocket TTS voice"},
    {"voice_id": "marius", "name": "Marius", "language": "en", "description": "Warm natural Pocket TTS voice"},
    {"voice_id": "cosette", "name": "Cosette", "language": "en", "description": "Clear expressive Pocket TTS voice"},
    {"voice_id": "javert", "name": "Javert", "language": "en", "description": "Structured authoritative Pocket TTS voice"},
    {"voice_id": "jean", "name": "Jean", "language": "en", "description": "Calm assistant Pocket TTS voice"},
    {"voice_id": "fantine", "name": "Fantine", "language": "en", "description": "Soft natural Pocket TTS voice"},
]
_KNOWN_POCKET_VOICE_IDS = {
    "cosette", "marius", "javert", "alba", "jean", "anna", "vera", "fantine",
    "charles", "paul", "eponine", "azelma", "george", "mary", "jane", "michael", "eve",
}


class PocketLiveTTSProvider(BaseLiveTTSProvider):
    """Alternative local CPU Text-to-Speech provider using Kyutai Pocket TTS (Live Voice Chat only)."""

    provider_id = "pocket"
    display_name = "Kyutai Pocket TTS"

    def __init__(self) -> None:
        self._model = None
        self._voice_states: dict[str, Any] = {}
        self._model_lock = Lock()
        self._infer_lock = Lock()

    @staticmethod
    def is_available() -> bool:
        return importlib.util.find_spec("pocket_tts") is not None

    def default_voice_id(self) -> str:
        return get_settings().POCKET_TTS_VOICE.strip() or "alba"

    def default_model_id(self) -> str:
        return get_settings().POCKET_TTS_MODEL.strip() or "english"

    def list_voices(self) -> list[dict[str, Any]]:
        default_v = self.default_voice_id().lower()
        catalog = list(_POCKET_VOICES)
        if default_v and all(v["voice_id"] != default_v for v in catalog):
            catalog.insert(
                0,
                {
                    "voice_id": default_v,
                    "name": f"{default_v.title()} (Pocket TTS)",
                    "language": "en",
                    "description": "Configured default Pocket TTS voice",
                },
            )
        return catalog

    @staticmethod
    def resolve_audio_format(audio_encoding: str | None) -> tuple[dict[str, Any], str, str]:
        _ = audio_encoding
        return ({"container": "wav", "encoding": "pcm_s16le", "sample_rate": 24000}, ".wav", "audio/wav")

    def _resolve_voice(self, voice_id: str | None) -> str:
        candidate = (voice_id or "").strip().lower()
        if candidate in _KNOWN_POCKET_VOICE_IDS:
            return candidate
        return self.default_voice_id().lower()

    def _get_model_and_voice_state(self, voice_id: str | None) -> tuple[Any, Any]:
        if not self.is_available():
            raise ServiceUnavailableError(
                "pocket-tts is not installed. Install backend/requirements.txt to enable Pocket TTS."
            )

        settings = get_settings()
        resolved_voice = self._resolve_voice(voice_id)

        with self._model_lock:
            if self._model is None:
                try:
                    from pocket_tts import TTSModel  # type: ignore

                    model_lang = (settings.POCKET_TTS_MODEL or "english").strip().lower() or "english"
                    self._model = TTSModel.load_model(language=model_lang)
                    target_device = (settings.POCKET_TTS_DEVICE or "cpu").strip().lower()
                    if target_device and target_device != "cpu":
                        self._model = self._model.to(target_device)
                except Exception as exc:
                    logger.warning("Failed to load Pocket TTS model: %s", exc)
                    raise ServiceUnavailableError("Unable to initialize Pocket TTS model.") from exc

            if resolved_voice not in self._voice_states:
                try:
                    self._voice_states[resolved_voice] = self._model.get_state_for_audio_prompt(resolved_voice)
                except Exception as exc:
                    logger.warning("Failed to load Pocket TTS voice '%s': %s", resolved_voice, exc)
                    raise ServiceUnavailableError(f"Unable to load Pocket TTS voice '{resolved_voice}'.") from exc

            return self._model, self._voice_states[resolved_voice]

    def preload(self) -> None:
        if self.is_available():
            self._get_model_and_voice_state(self.default_voice_id())

    def stream_audio_bytes(
        self,
        text: str,
        *,
        voice_id: str | None = None,
        model_id: str | None = None,
        audio_encoding: str | None = "WAV",
        speaking_rate: float = 1.0,
    ) -> Iterator[bytes]:
        _ = (model_id, audio_encoding, speaking_rate)
        text_chunks = _split_text_for_tts(text, max_chars=800)
        if not text_chunks:
            return

        model, voice_state = self._get_model_and_voice_state(voice_id)
        sample_rate = int(getattr(model, "sample_rate", 24000) or 24000)

        yield wav_stream_header(sample_rate)
        try:
            with self._infer_lock:
                for segment_text in text_chunks:
                    for audio_tensor in model.generate_audio_stream(voice_state, segment_text):
                        pcm = float32_to_pcm16_bytes(audio_tensor)
                        if pcm:
                            yield pcm
        except Exception as exc:
            logger.warning("Pocket TTS streaming error: %s", exc)
            raise ServiceUnavailableError("Pocket TTS synthesis failed.") from exc

    def synthesize(
        self,
        text: str,
        *,
        voice_id: str | None = None,
        model_id: str | None = None,
        audio_encoding: str | None = "WAV",
        speaking_rate: float = 1.0,
    ) -> Path | None:
        _ = (model_id, audio_encoding, speaking_rate)
        text_chunks = _split_text_for_tts(text, max_chars=800)
        if not text_chunks:
            return None

        model, voice_state = self._get_model_and_voice_state(voice_id)
        sample_rate = int(getattr(model, "sample_rate", 24000) or 24000)

        import torch  # type: ignore

        tensors = []
        try:
            with self._infer_lock, torch.no_grad():
                for segment_text in text_chunks:
                    tensors.append(model.generate_audio(voice_state, segment_text))
        except Exception as exc:
            logger.warning("Pocket TTS synthesis failed: %s", exc)
            raise ServiceUnavailableError("Pocket TTS synthesis failed.") from exc

        if not tensors:
            raise ServiceUnavailableError("Pocket TTS returned empty audio output.")

        combined = tensors[0] if len(tensors) == 1 else torch.cat(tensors, dim=-1)
        wav_bytes = float32_to_wav_bytes(combined, sample_rate)
        if len(wav_bytes) <= 44:
            raise ServiceUnavailableError("Pocket TTS generated empty audio.")

        settings = get_settings()
        out_path = settings.export_dir / f"voice_pocket_{uuid.uuid4().hex}.wav"
        out_path.write_bytes(wav_bytes)
        return out_path
