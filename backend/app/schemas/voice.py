import uuid

from pydantic import BaseModel, Field

from app.schemas.chat import CitationOut


class VoiceTranscribeResponse(BaseModel):
    text: str
    language: str
    provider: str = "moonshine"


class VoiceSynthesizeRequest(BaseModel):
    text: str = Field(min_length=1, max_length=8000)
    language: str = Field(default="en", max_length=16)
    voice_id: str | None = Field(default=None, max_length=80)
    model_id: str | None = Field(default=None, max_length=80)
    audio_encoding: str = Field(default="MP3", max_length=24)
    speaking_rate: float = Field(default=1.0, ge=0.5, le=1.5)
    tts_provider: str | None = Field(default=None, max_length=24)


class VoiceSpeakSummaryRequest(BaseModel):
    voice_id: str | None = Field(default=None, max_length=80)
    model_id: str | None = Field(default=None, max_length=80)
    audio_encoding: str = Field(default="MP3", max_length=24)
    speaking_rate: float = Field(default=1.0, ge=0.5, le=1.5)


class VoiceSynthesizeResponse(BaseModel):
    audio_url: str | None
    available: bool
    detail: str
    voice_id: str | None = None
    audio_encoding: str = "MP3"
    tts_provider: str = "cartesia"


class VoiceOptionOut(BaseModel):
    voice_id: str
    name: str
    language: str = "en"
    description: str = ""


class VoiceListResponse(BaseModel):
    voices: list[VoiceOptionOut]
    default_voice_id: str
    default_model_id: str
    tts_provider: str = "cartesia"


class VoiceAskResponse(BaseModel):
    transcript: str
    language: str
    answer: str
    grounded: bool
    citations: list[CitationOut] = Field(default_factory=list)
    audio_url: str | None = None
    tts_available: bool = False
    tts_provider: str = "cartesia"
    meeting_id: uuid.UUID | None = None


class LiveTTSProviderOut(BaseModel):
    id: str
    name: str
    available: bool
    is_default: bool
    default_voice_id: str
    default_model_id: str


class LiveSpeechProvidersResponse(BaseModel):
    meeting_transcription_stt: str
    live_stt_provider: str
    live_stt_model: str
    live_stt_device: str
    live_stt_available: bool
    default_tts_provider: str
    tts_providers: list[LiveTTSProviderOut]
