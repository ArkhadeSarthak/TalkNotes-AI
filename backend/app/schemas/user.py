import uuid
from datetime import datetime
from typing import Any

from pydantic import BaseModel, ConfigDict, EmailStr, Field


class UserProfile(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    email: EmailStr
    full_name: str
    job_role: str
    avatar_url: str | None = None
    tier: str
    is_active: bool
    preferences: dict[str, Any] = Field(default_factory=dict)
    created_at: datetime


class UserUpdate(BaseModel):
    full_name: str | None = Field(default=None, min_length=1, max_length=150)
    job_role: str | None = Field(default=None, min_length=1, max_length=150)
    preferences: dict[str, Any] | None = None


class UserStats(BaseModel):
    total_meetings: int
    completed_meetings: int
    processing_meetings: int
    failed_meetings: int
    total_duration_seconds: float
    total_action_items: int
    completed_action_items: int
    pending_action_items: int
    total_decisions: int
    storage_used_bytes: int

