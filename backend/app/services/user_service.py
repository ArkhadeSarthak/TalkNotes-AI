from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.ai.vector_store import get_vector_store
from app.models.action_item import ActionItem
from app.models.audio_file import AudioFile
from app.models.decision import Decision
from app.models.export import Export
from app.models.meeting import Meeting
from app.models.user import User
from app.schemas.user import UserStats, UserUpdate
from app.services import cloudinary_service


def update_user_profile(db: Session, *, user: User, payload: UserUpdate) -> User:
    if payload.full_name is not None:
        user.full_name = payload.full_name.strip()
    if payload.job_role is not None:
        user.job_role = payload.job_role.strip()
    if payload.preferences is not None:
        merged = dict(user.preferences or {})
        merged.update(payload.preferences)
        user.preferences = merged
    db.add(user)
    db.commit()
    db.refresh(user)
    return user


def get_user_stats(db: Session, *, user: User) -> UserStats:
    meetings = db.scalars(select(Meeting).where(Meeting.user_id == user.id)).all()
    meeting_ids = [m.id for m in meetings]

    total_meetings = len(meetings)
    completed_meetings = sum(1 for m in meetings if m.status == "completed")
    processing_meetings = sum(1 for m in meetings if m.status in {"uploaded", "queued", "processing"})
    failed_meetings = sum(1 for m in meetings if m.status == "failed")
    total_duration = sum(float(m.duration_seconds or 0.0) for m in meetings)

    total_actions = 0
    completed_actions = 0
    total_decisions = 0
    storage_bytes = 0

    if meeting_ids:
        actions = db.scalars(select(ActionItem).where(ActionItem.meeting_id.in_(meeting_ids))).all()
        total_actions = len(actions)
        completed_actions = sum(1 for a in actions if a.completed or a.status == "completed")
        total_decisions = db.scalar(
            select(func.count(Decision.id)).where(Decision.meeting_id.in_(meeting_ids))
        ) or 0
        storage_bytes = db.scalar(
            select(func.coalesce(func.sum(AudioFile.file_size_bytes), 0)).where(
                AudioFile.user_id == user.id
            )
        ) or 0

    return UserStats(
        total_meetings=total_meetings,
        completed_meetings=completed_meetings,
        processing_meetings=processing_meetings,
        failed_meetings=failed_meetings,
        total_duration_seconds=round(total_duration, 2),
        total_action_items=total_actions,
        completed_action_items=completed_actions,
        pending_action_items=max(0, total_actions - completed_actions),
        total_decisions=int(total_decisions),
        storage_used_bytes=int(storage_bytes),
    )


def update_user_avatar(
    db: Session,
    *,
    user: User,
    data: bytes,
    filename: str | None,
    content_type: str | None,
) -> User:
    old_public_id = user.avatar_public_id
    secure_url, public_id = cloudinary_service.upload_user_avatar(
        str(user.id),
        data,
        filename=filename,
        content_type=content_type,
    )
    user.avatar_url = secure_url
    user.avatar_public_id = public_id
    db.add(user)
    db.commit()
    db.refresh(user)

    if old_public_id and old_public_id != public_id:
        cloudinary_service.delete_user_avatar(old_public_id)
    return user


def remove_user_avatar(db: Session, *, user: User) -> User:
    old_public_id = user.avatar_public_id
    user.avatar_url = None
    user.avatar_public_id = None
    db.add(user)
    db.commit()
    db.refresh(user)

    if old_public_id:
        cloudinary_service.delete_user_avatar(old_public_id)
    return user


def delete_user_account(db: Session, *, user: User) -> None:
    audio_files = db.scalars(select(AudioFile).where(AudioFile.user_id == user.id)).all()
    exports = db.scalars(select(Export).where(Export.user_id == user.id)).all()
    meetings = db.scalars(select(Meeting).where(Meeting.user_id == user.id)).all()

    vs = get_vector_store()
    for m in meetings:
        try:
            vs.delete_meeting_chunks(str(user.id), str(m.id))
        except Exception:
            pass

    for f in audio_files:
        Path(f.storage_path).unlink(missing_ok=True)
    for exp in exports:
        Path(exp.storage_path).unlink(missing_ok=True)
    if user.avatar_public_id:
        cloudinary_service.delete_user_avatar(user.avatar_public_id)

    db.delete(user)
    db.commit()

