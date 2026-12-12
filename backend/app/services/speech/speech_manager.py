from typing import Any

from app.config import get_settings
from app.core.exceptions import BadRequestError
from app.services.speech.stt.moonshine_stt import MoonshineLiveSTTProvider
from app.services.speech.tts.base import BaseLiveTTSProvider
from app.services.speech.tts.cartesia_tts import CartesiaLiveTTSProvider
from app.services.speech.tts.pocket_tts import PocketLiveTTSProvider

VALID_LIVE_TTS_PROVIDERS = ("cartesia", "pocket")


class LiveSpeechManager:
    """
    Isolated orchestrator for Live Voice Chat STT and TTS.
    Meeting transcription always stays on Groq Whisper Large V3 Turbo and never reads this manager.
    """

    def __init__(self) -> None:
        self._stt = MoonshineLiveSTTProvider()
        self._cartesia_tts = CartesiaLiveTTSProvider()
        self._pocket_tts = PocketLiveTTSProvider()

    @property
    def stt_provider(self) -> MoonshineLiveSTTProvider:
        return self._stt

    def default_tts_provider_id(self) -> str:
        configured = (get_settings().LIVE_TTS_PROVIDER or "cartesia").strip().lower()
        return configured if configured in VALID_LIVE_TTS_PROVIDERS else "cartesia"

    def resolve_tts_provider_id(self, requested: str | None = None) -> str:
        if requested is None or not requested.strip():
            return self.default_tts_provider_id()
        normalized = requested.strip().lower()
        if normalized not in VALID_LIVE_TTS_PROVIDERS:
            raise BadRequestError(
                f"Unsupported live TTS provider '{requested}'. Choose one of: {', '.join(VALID_LIVE_TTS_PROVIDERS)}."
            )
        return normalized

    def get_tts_provider(self, provider: str | None = None) -> BaseLiveTTSProvider:
        resolved = self.resolve_tts_provider_id(provider)
        if resolved == "pocket":
            return self._pocket_tts
        return self._cartesia_tts

    def preload(self) -> None:
        self._stt.preload()

    def health_status(self) -> dict[str, Any]:
        settings = get_settings()
        default_tts = self.default_tts_provider_id()
        return {
            "meeting_transcription_stt": settings.STT_PROVIDER,
            "live_stt_provider": "moonshine",
            "live_stt_model": settings.MOONSHINE_MODEL,
            "live_stt_device": settings.MOONSHINE_DEVICE,
            "live_stt_available": self._stt.is_available(),
            "default_tts_provider": default_tts,
            "tts_providers": [
                {
                    "id": "cartesia",
                    "name": "Cartesia Sonic",
                    "available": self._cartesia_tts.is_available(),
                    "is_default": default_tts == "cartesia",
                    "default_voice_id": self._cartesia_tts.default_voice_id(),
                    "default_model_id": self._cartesia_tts.default_model_id(),
                },
                {
                    "id": "pocket",
                    "name": "Kyutai Pocket TTS",
                    "available": self._pocket_tts.is_available(),
                    "is_default": default_tts == "pocket",
                    "default_voice_id": self._pocket_tts.default_voice_id(),
                    "default_model_id": self._pocket_tts.default_model_id(),
                },
            ],
        }


_speech_manager_singleton: LiveSpeechManager | None = None


def get_live_speech_manager() -> LiveSpeechManager:
    global _speech_manager_singleton
    if _speech_manager_singleton is None:
        _speech_manager_singleton = LiveSpeechManager()
    return _speech_manager_singleton


def get_live_stt_provider() -> MoonshineLiveSTTProvider:
    return get_live_speech_manager().stt_provider


def get_live_tts_provider(provider: str | None = None) -> BaseLiveTTSProvider:
    return get_live_speech_manager().get_tts_provider(provider)
