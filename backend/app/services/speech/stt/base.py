from abc import ABC, abstractmethod
from dataclasses import dataclass, field
from pathlib import Path

from app.ai.stt import TranscribedSegment


@dataclass
class LiveSTTResult:
    text: str
    language: str = "en"
    is_final: bool = True
    segments: list[TranscribedSegment] = field(default_factory=list)


class BaseLiveSTTStream(ABC):
    """Streaming session contract for live microphone speech-to-text."""

    @abstractmethod
    def add_pcm16_chunk(self, pcm_bytes: bytes, sample_rate: int = 16000) -> str:
        """Feed PCM16 mono bytes and return the latest partial/accumulated transcript text."""

    @abstractmethod
    def finish(self) -> str:
        """Finalize stream and return complete recognized transcript text."""

    @abstractmethod
    def close(self) -> None:
        """Release underlying stream resources cleanly."""


class BaseLiveSTTProvider(ABC):
    """Abstract STT provider interface for Live Voice Chat only."""

    provider_id: str = ""
    display_name: str = ""

    @staticmethod
    @abstractmethod
    def is_available() -> bool:
        pass

    @abstractmethod
    def transcribe_bytes(
        self, raw_bytes: bytes, *, filename: str = "voice.wav", language: str = "auto"
    ) -> LiveSTTResult:
        pass

    @abstractmethod
    def transcribe_file(
        self, file_path: Path, *, language: str = "auto"
    ) -> tuple[list[TranscribedSegment], str]:
        pass

    @abstractmethod
    def create_stream(self, *, language: str = "auto") -> BaseLiveSTTStream:
        pass
