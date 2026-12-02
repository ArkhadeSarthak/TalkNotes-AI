import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.decision import Decision
from app.models.user import User
from app.schemas.decision import DecisionOut
from app.services.meeting_service import get_owned_meeting

router = APIRouter(tags=["Decisions"])


@router.get("/meetings/{meeting_id}/decisions", response_model=list[DecisionOut])
def list_meeting_decisions(
    meeting_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    meeting = get_owned_meeting(db, meeting_id=meeting_id, user=current_user)
    return list(
        db.scalars(
            select(Decision)
            .where(Decision.meeting_id == meeting.id)
            .order_by(Decision.created_at.asc())
        ).all()
    )

