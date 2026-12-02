import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class CitationOut(BaseModel):
    meeting_id: str
    meeting_title: str = ""
    segment_id: str
    speaker_label: str = "Speaker"
    start_time: float
    end_time: float
    text: str


class ChatSessionCreate(BaseModel):
    title: str = Field(default="New Query Session", max_length=200)
    scope: str = Field(default="meeting", pattern="^(meeting|all)$")
    meeting_id: uuid.UUID | None = None


class ChatSessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    meeting_id: uuid.UUID | None
    title: str
    scope: str
    created_at: datetime
    updated_at: datetime


class ChatMessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    session_id: uuid.UUID
    role: str
    content: str
    grounded: bool
    citations: list[CitationOut] = Field(default_factory=list)
    created_at: datetime


class ChatAskRequest(BaseModel):
    question: str = Field(min_length=1, max_length=2000)


class ChatAskResponse(BaseModel):
    answer: str
    grounded: bool
    citations: list[CitationOut] = Field(default_factory=list)
    session_id: uuid.UUID | None = None
    message_id: uuid.UUID | None = None

