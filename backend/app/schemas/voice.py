import uuid

from pydantic import BaseModel, Field

from app.schemas.chat import CitationOut


class VoiceTranscribeResponse(BaseModel):
    text: str
    language: str


class VoiceSynthesizeRequest(BaseModel):
    text: str = Field(min_length=1, max_length=8000)
    language: str = Field(default="en", max_length=16)
    voice_id: str | None = Field(default=None, max_length=80)
    model_id: str | None = Field(default=None, max_length=80)
    audio_encoding: str = Field(default="MP3", max_length=24)
    speaking_rate: float = Field(default=1.0, ge=0.5, le=1.5)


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


class VoiceOptionOut(BaseModel):
    voice_id: str
    name: str
    language: str = "en"
    description: str = ""


class VoiceListResponse(BaseModel):
    voices: list[VoiceOptionOut]
    default_voice_id: str
    default_model_id: str


class VoiceAskResponse(BaseModel):
    transcript: str
    language: str
    answer: str
    grounded: bool
    citations: list[CitationOut] = Field(default_factory=list)
    audio_url: str | None = None
    tts_available: bool = False
    meeting_id: uuid.UUID | None = None
