from abc import ABC, abstractmethod
from collections.abc import Iterator
from pathlib import Path
from typing import Any


class BaseLiveTTSProvider(ABC):
    """Abstract TTS provider interface enabling Cartesia <-> Pocket TTS switching in Live Voice Chat."""

    provider_id: str = ""
    display_name: str = ""

    @staticmethod
    @abstractmethod
    def is_available() -> bool:
        pass

    @abstractmethod
    def default_voice_id(self) -> str:
        pass

    @abstractmethod
    def default_model_id(self) -> str:
        pass

    @abstractmethod
    def list_voices(self) -> list[dict[str, Any]]:
        pass

    @abstractmethod
    def resolve_audio_format(self, audio_encoding: str | None) -> tuple[dict[str, Any], str, str]:
        pass

    @abstractmethod
    def stream_audio_bytes(
        self,
        text: str,
        *,
        voice_id: str | None = None,
        model_id: str | None = None,
        audio_encoding: str | None = None,
        speaking_rate: float = 1.0,
    ) -> Iterator[bytes]:
        pass

    @abstractmethod
    def synthesize(
        self,
        text: str,
        *,
        voice_id: str | None = None,
        model_id: str | None = None,
        audio_encoding: str | None = None,
        speaking_rate: float = 1.0,
    ) -> Path | None:
        pass
