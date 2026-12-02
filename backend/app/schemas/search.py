import uuid
from datetime import datetime

from pydantic import BaseModel, Field


class SearchHit(BaseModel):
    category: str
    meeting_id: uuid.UUID
    meeting_title: str
    segment_id: str | None = None
    speaker_label: str | None = None
    start_time: float | None = None
    end_time: float | None = None
    excerpt: str
    score: float = 1.0
    created_at: datetime


class SearchResponse(BaseModel):
    query: str
    total: int
    page: int
    page_size: int
    items: list[SearchHit] = Field(default_factory=list)

