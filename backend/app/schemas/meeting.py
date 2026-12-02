import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class SpeakerOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    label: str
    display_name: str
    color: str
    speaking_seconds: float


class MeetingCreate(BaseModel):
    title: str = Field(min_length=1, max_length=255)
    language: str = Field(default="auto", max_length=24)
    category_badge: str = Field(default="RECORDING", max_length=60)
    tags: list[str] = Field(default_factory=list)


class MeetingUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=255)
    category_badge: str | None = Field(default=None, max_length=60)
    language: str | None = Field(default=None, max_length=24)
    tags: list[str] | None = None


class AudioMetaOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    original_filename: str
    mime_type: str
    file_size_bytes: int
    duration_seconds: float
    sample_rate: int
    channels: int


class MeetingOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    title: str
    category_badge: str
    language: str
    status: str
    duration_seconds: float
    tags: list[str]
    created_at: datetime
    updated_at: datetime
    speakers: list[SpeakerOut] = Field(default_factory=list)
    audio_file: AudioMetaOut | None = None


class MeetingListResponse(BaseModel):
    items: list[MeetingOut]
    total: int
    page: int
    page_size: int


class UploadMeetingResponse(BaseModel):
    meeting_id: uuid.UUID
    job_id: uuid.UUID
    status: str
    title: str
    message: str

