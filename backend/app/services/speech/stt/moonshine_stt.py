import importlib.util
import logging
from pathlib import Path
from threading import Lock
from typing import Any

from app.ai.stt import TranscribedSegment
from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError
from app.services.speech.audio_utils import (
    TARGET_LIVE_SAMPLE_RATE,
    decode_audio_to_float32_mono,
    pcm16_bytes_to_float32,
)
from app.services.speech.stt.base import (
    BaseLiveSTTProvider,
    BaseLiveSTTStream,
    LiveSTTResult,
)

logger = logging.getLogger(__name__)

_ARCH_ALIASES: dict[str, str] = {
    "tiny": "tiny",
    "base": "base",
    "tiny-streaming": "tiny-streaming",
    "tiny_streaming": "tiny-streaming",
    "base-streaming": "small-streaming",  # English Moonshine supports tiny/small/medium-streaming
    "base_streaming": "small-streaming",
    "small-streaming": "small-streaming",
    "small_streaming": "small-streaming",
    "medium-streaming": "medium-streaming",
    "medium_streaming": "medium-streaming",
}


def _normalize_language_code(language: str | None) -> str:
    raw = (language or "en").strip().lower()
    if not raw or raw == "auto":
        return "en"
    return raw.split("-")[0].split("_")[0] or "en"


def _extract_transcript_text(transcript_obj: Any) -> tuple[str, list[TranscribedSegment]]:
    lines = getattr(transcript_obj, "lines", None) or []
    parts: list[str] = []
    segs: list[TranscribedSegment] = []
    for line in lines:
        txt = str(getattr(line, "text", "") or "").strip()
        if not txt:
            continue
        start = round(float(getattr(line, "start_time", 0.0) or 0.0), 2)
        dur = max(0.0, float(getattr(line, "duration", 0.0) or 0.0))
        end = round(start + dur, 2)
        parts.append(txt)
        segs.append(
            TranscribedSegment(
                start_time=start,
                end_time=end,
                text=txt,
                confidence=0.95,
                language="en",
            )
        )
    return " ".join(parts).strip(), segs


class MoonshineLiveSTTStream(BaseLiveSTTStream):
    """Streaming Moonshine STT session emitting partial and final transcripts."""

    def __init__(self, transcriber: Any, transcriber_lock: Lock, language: str = "en") -> None:
        self._transcriber = transcriber
        self._transcriber_lock = transcriber_lock
        self._language = language
        self._stream = transcriber.create_stream()
        self._stream.start()
        self._closed = False
        self._last_text = ""

    def add_pcm16_chunk(self, pcm_bytes: bytes, sample_rate: int = TARGET_LIVE_SAMPLE_RATE) -> str:
        if self._closed:
            return self._last_text
        samples = pcm16_bytes_to_float32(pcm_bytes)
        if not samples:
            return self._last_text
        sr = int(sample_rate or TARGET_LIVE_SAMPLE_RATE)
        with self._transcriber_lock:
            self._stream.add_audio(samples, sr)
            transcript = self._stream.update_transcription()
        text, _ = _extract_transcript_text(transcript)
        if text:
            self._last_text = text
        return text or self._last_text

    def finish(self) -> str:
        if self._closed:
            return self._last_text
        try:
            with self._transcriber_lock:
                self._stream.stop()
                transcript = self._stream.update_transcription()
            text, _ = _extract_transcript_text(transcript)
            if text:
                self._last_text = text
            return self._last_text
        finally:
            self.close()

    def close(self) -> None:
        if self._closed:
            return
        self._closed = True
        try:
            with self._transcriber_lock:
                self._stream.close()
        except Exception:
            pass


class MoonshineLiveSTTProvider(BaseLiveSTTProvider):
    """Local Moonshine Voice STT provider dedicated exclusively to Live Voice Chat."""

    provider_id = "moonshine"
    display_name = "Moonshine Voice STT"

    def __init__(self) -> None:
        self._transcribers: dict[tuple[str, str], Any] = {}
        self._transcriber_locks: dict[tuple[str, str], Lock] = {}
        self._init_lock = Lock()

    @staticmethod
    def is_available() -> bool:
        return importlib.util.find_spec("moonshine_voice") is not None

    @staticmethod
    def _resolve_arch(raw_arch: str | None) -> str:
        key = (raw_arch or "small-streaming").strip().lower()
        return _ARCH_ALIASES.get(key, "small-streaming")

    def _get_transcriber(self, language: str = "en") -> tuple[Any, Lock, str]:
        if not self.is_available():
            raise ServiceUnavailableError(
                "moonshine-voice is not installed. Install backend/requirements.txt to enable Live Voice Chat STT."
            )

        settings = get_settings()
        lang = _normalize_language_code(language)
        arch_str = self._resolve_arch(settings.MOONSHINE_MODEL)
        cache_key = (lang, arch_str)

        existing = self._transcribers.get(cache_key)
        if existing is not None:
            return existing, self._transcriber_locks[cache_key], lang

        with self._init_lock:
            existing = self._transcribers.get(cache_key)
            if existing is not None:
                return existing, self._transcriber_locks[cache_key], lang

            try:
                from moonshine_voice import (  # type: ignore
                    Transcriber,
                    get_model_for_language,
                    string_to_model_arch,
                )

                wanted_arch = string_to_model_arch(arch_str)
                try:
                    model_path, resolved_arch = get_model_for_language(lang, wanted_arch)
                except ValueError:
                    logger.warning(
                        "Moonshine arch '%s' unavailable for '%s'; falling back to language default.",
                        arch_str,
                        lang,
                    )
                    model_path, resolved_arch = get_model_for_language(lang, None)

                transcriber = Transcriber(model_path=model_path, model_arch=resolved_arch)
            except Exception as exc:
                logger.warning("Failed to initialize Moonshine STT (%s): %s", cache_key, exc)
                raise ServiceUnavailableError(
                    "Unable to initialize Moonshine Live STT model."
                ) from exc

            lock = Lock()
            self._transcribers[cache_key] = transcriber
            self._transcriber_locks[cache_key] = lock
            return transcriber, lock, lang

    def preload(self, language: str = "en") -> None:
        if self.is_available():
            self._get_transcriber(language=language)

    def transcribe_bytes(
        self, raw_bytes: bytes, *, filename: str = "voice.wav", language: str = "auto"
    ) -> LiveSTTResult:
        samples, sample_rate = decode_audio_to_float32_mono(raw_bytes, filename=filename)
        if not samples:
            return LiveSTTResult(text="", language=_normalize_language_code(language), is_final=True, segments=[])

        transcriber, lock, lang = self._get_transcriber(language=language)
        try:
            with lock:
                transcript = transcriber.transcribe_without_streaming(samples, sample_rate)
        except Exception as exc:
            logger.warning("Moonshine transcription failed: %s", exc)
            raise ServiceUnavailableError("Moonshine live transcription failed.") from exc

        text, segs = _extract_transcript_text(transcript)
        for seg in segs:
            seg.language = lang
        return LiveSTTResult(text=text, language=lang, is_final=True, segments=segs)

    def transcribe_file(
        self, file_path: Path, *, language: str = "auto"
    ) -> tuple[list[TranscribedSegment], str]:
        raw = Path(file_path).read_bytes()
        res = self.transcribe_bytes(raw, filename=Path(file_path).name, language=language)
        if not res.segments and res.text:
            return (
                [TranscribedSegment(0.0, 0.0, res.text, 0.95, res.language)],
                res.language,
            )
        return res.segments, res.language

    def create_stream(self, *, language: str = "auto") -> MoonshineLiveSTTStream:
        transcriber, lock, lang = self._get_transcriber(language=language)
        return MoonshineLiveSTTStream(transcriber, lock, language=lang)
