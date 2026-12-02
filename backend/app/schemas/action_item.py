import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class ActionItemOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    meeting_id: uuid.UUID
    task: str
    owner: str
    due_date: str
    priority: str
    status: str
    completed: bool
    evidence_segment_ids: list[str] = Field(default_factory=list)
    updated_at: datetime


class ActionItemUpdate(BaseModel):
    task: str | None = Field(default=None, min_length=1)
    owner: str | None = Field(default=None, max_length=120)
    due_date: str | None = Field(default=None, max_length=64)
    priority: str | None = Field(default=None, max_length=24)
    status: str | None = Field(default=None, max_length=24)
    completed: bool | None = None

