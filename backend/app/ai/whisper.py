import importlib.util
from dataclasses import dataclass
from pathlib import Path
from threading import Lock

from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError

SUPPORTED_LANGUAGES = {"en", "hi", "mr", "auto"}


@dataclass
class TranscribedSegment:
    start_time: float
    end_time: float
    text: str
    confidence: float
    language: str


class FasterWhisperProvider:
    """Lazy-loaded Faster-Whisper provider supporting en, hi, mr, and auto detection."""

    def __init__(self) -> None:
        self._model = None
        self._lock = Lock()

    @staticmethod
    def package_installed() -> bool:
        return importlib.util.find_spec("faster_whisper") is not None

    def _get_model(self):
        if self._model is not None:
            return self._model
        with self._lock:
            if self._model is not None:
                return self._model
            if not self.package_installed():
                raise ServiceUnavailableError(
                    "faster-whisper is not installed in the backend environment. "
                    "Install requirements-ai.txt or configure Whisper locally."
                )
            from faster_whisper import WhisperModel  # type: ignore

            settings = get_settings()
            self._model = WhisperModel(
                settings.WHISPER_MODEL_SIZE,
                device=settings.WHISPER_DEVICE,
                compute_type=settings.WHISPER_COMPUTE_TYPE,
            )
            return self._model

    def transcribe_file(
        self, audio_path: Path, language: str = "auto", offset_seconds: float = 0.0
    ) -> tuple[list[TranscribedSegment], str]:
        lang = language if language in SUPPORTED_LANGUAGES else "auto"
        lang_arg = None if lang == "auto" else lang
        model = self._get_model()

        segments_iter, info = model.transcribe(
            str(audio_path),
            language=lang_arg,
            vad_filter=True,
            word_timestamps=False,
        )
        detected_lang = getattr(info, "language", None) or (lang if lang != "auto" else "en")
        results: list[TranscribedSegment] = []
        for seg in segments_iter:
            text = (seg.text or "").strip()
            if not text:
                continue
            avg_logprob = getattr(seg, "avg_logprob", -0.2)
            confidence = max(0.5, min(0.99, round(1.0 + float(avg_logprob) / 5.0, 3)))
            results.append(
                TranscribedSegment(
                    start_time=round(float(seg.start) + offset_seconds, 2),
                    end_time=round(float(seg.end) + offset_seconds, 2),
                    text=text,
                    confidence=confidence,
                    language=detected_lang,
                )
            )
        return results, detected_lang


_whisper_singleton: FasterWhisperProvider | None = None


def get_whisper_provider() -> FasterWhisperProvider:
    global _whisper_singleton
    if _whisper_singleton is None:
        _whisper_singleton = FasterWhisperProvider()
    return _whisper_singleton

