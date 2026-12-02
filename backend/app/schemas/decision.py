import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class DecisionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    meeting_id: uuid.UUID
    decision: str
    rationale: str
    evidence_segment_ids: list[str] = Field(default_factory=list)
    timestamps: list[float] = Field(default_factory=list)
    created_at: datetime

