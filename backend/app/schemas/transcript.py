import uuid

from pydantic import BaseModel, ConfigDict


class TranscriptSegmentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: uuid.UUID
    meeting_id: uuid.UUID
    segment_code: str
    speaker_label: str
    segment_index: int
    start_time: float
    end_time: float
    confidence: float
    language: str
    text: str


class TranscriptResponse(BaseModel):
    meeting_id: uuid.UUID
    language: str
    segments: list[TranscriptSegmentOut]

