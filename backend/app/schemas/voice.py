import uuid

from pydantic import BaseModel, Field

from app.schemas.chat import CitationOut


class VoiceTranscribeResponse(BaseModel):
    text: str
    language: str


class VoiceSynthesizeRequest(BaseModel):
    text: str = Field(min_length=1, max_length=2000)
    language: str = Field(default="en", max_length=16)


class VoiceSynthesizeResponse(BaseModel):
    audio_url: str | None
    available: bool
    detail: str


class VoiceAskResponse(BaseModel):
    transcript: str
    language: str
    answer: str
    grounded: bool
    citations: list[CitationOut] = Field(default_factory=list)
    audio_url: str | None = None
    tts_available: bool = False
    meeting_id: uuid.UUID | None = None

