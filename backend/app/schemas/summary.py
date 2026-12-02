import uuid
from datetime import datetime

from pydantic import BaseModel, ConfigDict, Field


class SummaryOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    meeting_id: uuid.UUID
    points: list[str] = Field(min_length=0, max_length=5)
    executive_overview: str
    model_used: str
    updated_at: datetime

