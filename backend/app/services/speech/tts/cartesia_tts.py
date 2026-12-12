from collections.abc import Iterator
from pathlib import Path
from typing import Any

from app.ai.tts import CartesiaTTSProvider, get_tts_provider as get_cartesia_core_provider
from app.config import get_settings
from app.services.speech.tts.base import BaseLiveTTSProvider


class CartesiaLiveTTSProvider(BaseLiveTTSProvider):
    """Default Live Voice Chat TTS provider backed by Cartesia Sonic."""

    provider_id = "cartesia"
    display_name = "Cartesia Sonic"

    @staticmethod
    def is_available() -> bool:
        return CartesiaTTSProvider.is_available()

    def default_voice_id(self) -> str:
        return get_settings().CARTESIA_VOICE_ID.strip() or "3945925b-9143-4b7d-9ab5-cc4878001106"

    def default_model_id(self) -> str:
        return get_settings().CARTESIA_MODEL_ID.strip() or "sonic-3.6"

    def list_voices(self) -> list[dict[str, Any]]:
        return get_cartesia_core_provider().list_voices()

    def resolve_audio_format(self, audio_encoding: str | None) -> tuple[dict[str, Any], str, str]:
        return get_cartesia_core_provider().resolve_audio_format(audio_encoding or "MP3")

    def stream_audio_bytes(
        self,
        text: str,
        *,
        voice_id: str | None = None,
        model_id: str | None = None,
        audio_encoding: str | None = "MP3",
        speaking_rate: float = 1.0,
    ) -> Iterator[bytes]:
        return get_cartesia_core_provider().stream_audio_bytes(
            text,
            voice_id=voice_id,
            model_id=model_id,
            audio_encoding=audio_encoding or "MP3",
            speaking_rate=speaking_rate,
        )

    def synthesize(
        self,
        text: str,
        *,
        voice_id: str | None = None,
        model_id: str | None = None,
        audio_encoding: str | None = "MP3",
        speaking_rate: float = 1.0,
    ) -> Path | None:
        return get_cartesia_core_provider().synthesize(
            text,
            voice_id=voice_id,
            model_id=model_id,
            audio_encoding=audio_encoding or "MP3",
            speaking_rate=speaking_rate,
        )
