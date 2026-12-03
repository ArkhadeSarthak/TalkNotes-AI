import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.database import get_db
from app.dependencies import get_current_user
from app.models.summary import Summary
from app.models.user import User
from app.schemas.summary import SummaryOut
from app.schemas.voice import VoiceSpeakSummaryRequest, VoiceSynthesizeResponse
from app.services import voice_service
from app.services.meeting_service import get_owned_meeting
from app.services.summarization_service import generate_meeting_summary

router = APIRouter(tags=["Summaries"])


@router.get("/meetings/{meeting_id}/summary", response_model=SummaryOut)
def get_summary(
    meeting_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    meeting = get_owned_meeting(db, meeting_id=meeting_id, user=current_user)
    summary = db.scalar(select(Summary).where(Summary.meeting_id == meeting.id))
    if not summary:
        raise NotFoundError("Summary has not been generated for this meeting yet.")
    return summary


@router.post("/meetings/{meeting_id}/summary/generate", response_model=SummaryOut)
def generate_summary(
    meeting_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    meeting = get_owned_meeting(db, meeting_id=meeting_id, user=current_user)
    return generate_meeting_summary(db, meeting=meeting)


@router.post("/meetings/{meeting_id}/summary/speak", response_model=VoiceSynthesizeResponse)
def speak_summary(
    meeting_id: uuid.UUID,
    payload: VoiceSpeakSummaryRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    req = payload or VoiceSpeakSummaryRequest()
    return voice_service.speak_meeting_summary(
        db,
        meeting_id=meeting_id,
        user=current_user,
        voice_id=req.voice_id,
        model_id=req.model_id,
        audio_encoding=req.audio_encoding,
        speaking_rate=req.speaking_rate,
    )

