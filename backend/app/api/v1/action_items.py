import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.action_item import ActionItem
from app.models.meeting import Meeting
from app.models.user import User
from app.schemas.action_item import ActionItemOut, ActionItemUpdate
from app.services import action_item_service
from app.services.meeting_service import get_owned_meeting

router = APIRouter(tags=["Action Items"])


@router.get("/meetings/{meeting_id}/action-items", response_model=list[ActionItemOut])
def list_meeting_action_items(
    meeting_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    meeting = get_owned_meeting(db, meeting_id=meeting_id, user=current_user)
    return list(
        db.scalars(
            select(ActionItem)
            .where(ActionItem.meeting_id == meeting.id)
            .order_by(ActionItem.created_at.desc())
        ).all()
    )


@router.get("/action-items/pending", response_model=list[ActionItemOut])
def list_user_pending_action_items(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return list(
        db.scalars(
            select(ActionItem)
            .join(Meeting, ActionItem.meeting_id == Meeting.id)
            .where(Meeting.user_id == current_user.id, ActionItem.completed.is_(False))
            .order_by(ActionItem.created_at.desc())
            .limit(20)
        ).all()
    )


@router.put("/action-items/{action_item_id}", response_model=ActionItemOut)
def update_action_item(
    action_item_id: uuid.UUID,
    payload: ActionItemUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return action_item_service.update_owned_action_item(
        db, action_item_id=action_item_id, user=current_user, payload=payload
    )

