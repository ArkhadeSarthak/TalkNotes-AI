import importlib.util
import logging
from dataclasses import dataclass
from pathlib import Path
from threading import Lock

from app.config import get_settings

logger = logging.getLogger(__name__)


@dataclass
class SpeakerTurn:
    speaker_label: str
    start_time: float
    end_time: float


class PyannoteDiarizationProvider:
    """Optional Pyannote.audio speaker diarization provider. Never blocks transcription."""

    def __init__(self) -> None:
        self._pipeline = None
        self._lock = Lock()

    @staticmethod
    def is_configured() -> bool:
        settings = get_settings()
        return (
            settings.PYANNOTE_ENABLED
            and bool(settings.HUGGINGFACE_TOKEN)
            and importlib.util.find_spec("pyannote.audio") is not None
        )

    def _get_pipeline(self):
        if self._pipeline is not None:
            return self._pipeline
        with self._lock:
            if self._pipeline is not None:
                return self._pipeline
            from pyannote.audio import Pipeline  # type: ignore

            settings = get_settings()
            self._pipeline = Pipeline.from_pretrained(
                "pyannote/speaker-diarization-3.1",
                use_auth_token=settings.HUGGINGFACE_TOKEN,
            )
            return self._pipeline

    def diarize(self, wav_path: Path) -> list[SpeakerTurn] | None:
        if not self.is_configured():
            return None
        try:
            pipeline = self._get_pipeline()
            diarization = pipeline(str(wav_path))
            turns: list[SpeakerTurn] = []
            for turn, _, speaker in diarization.itertracks(yield_label=True):
                turns.append(
                    SpeakerTurn(
                        speaker_label=str(speaker),
                        start_time=round(float(turn.start), 2),
                        end_time=round(float(turn.end), 2),
                    )
                )
            return turns
        except Exception as exc:
            logger.warning("Pyannote diarization skipped due to runtime error: %s", exc)
            return None


_diarizer_singleton: PyannoteDiarizationProvider | None = None


def get_diarization_provider() -> PyannoteDiarizationProvider:
    global _diarizer_singleton
    if _diarizer_singleton is None:
        _diarizer_singleton = PyannoteDiarizationProvider()
    return _diarizer_singleton

