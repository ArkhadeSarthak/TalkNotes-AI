import uuid
from pathlib import Path

from sqlalchemy import func, select
from sqlalchemy.orm import Session, selectinload

from app.ai.vector_store import get_vector_store
from app.core.exceptions import NotFoundError
from app.core.permissions import ensure_owner
from app.models.audio_file import AudioFile
from app.models.export import Export
from app.models.meeting import Meeting
from app.models.processing_job import ProcessingJob
from app.models.user import User
from app.schemas.meeting import MeetingUpdate
from app.services.audio_service import delete_audio_file_from_disk


def create_meeting_with_audio(
    db: Session,
    *,
    user: User,
    title: str,
    language: str,
    category_badge: str,
    tags: list[str],
    audio_meta: dict,
) -> tuple[Meeting, ProcessingJob]:
    meeting = Meeting(
        user_id=user.id,
        title=title.strip() or Path(audio_meta["original_filename"]).stem,
        category_badge=category_badge,
        language=language or "auto",
        status="uploaded",
        duration_seconds=float(audio_meta.get("duration_seconds") or 0.0),
        tags=tags,
    )
    db.add(meeting)
    db.flush()

    audio_record = AudioFile(
        meeting_id=meeting.id,
        user_id=user.id,
        original_filename=audio_meta["original_filename"],
        stored_filename=audio_meta["stored_filename"],
        storage_path=audio_meta["storage_path"],
        mime_type=audio_meta["mime_type"],
        file_size_bytes=audio_meta["file_size_bytes"],
        duration_seconds=float(audio_meta.get("duration_seconds") or 0.0),
        sample_rate=int(audio_meta.get("sample_rate") or 16000),
        channels=int(audio_meta.get("channels") or 1),
    )
    db.add(audio_record)

    job = ProcessingJob(
        meeting_id=meeting.id,
        user_id=user.id,
        status="queued",
        current_stage="queued",
        progress=0,
    )
    db.add(job)
    meeting.status = "queued"
    db.commit()
    db.refresh(meeting)
    db.refresh(job)
    return meeting, job


def list_user_meetings(
    db: Session,
    *,
    user: User,
    page: int = 1,
    page_size: int = 20,
    search: str | None = None,
    status_filter: str | None = None,
    language_filter: str | None = None,
) -> tuple[list[Meeting], int]:
    stmt = (
        select(Meeting)
        .options(selectinload(Meeting.speakers), selectinload(Meeting.audio_file))
        .where(Meeting.user_id == user.id)
    )
    count_stmt = select(func.count(Meeting.id)).where(Meeting.user_id == user.id)

    if search:
        pattern = f"%{search.strip()}%"
        stmt = stmt.where(Meeting.title.ilike(pattern))
        count_stmt = count_stmt.where(Meeting.title.ilike(pattern))
    if status_filter and status_filter != "all":
        stmt = stmt.where(Meeting.status == status_filter)
        count_stmt = count_stmt.where(Meeting.status == status_filter)
    if language_filter and language_filter != "all":
        stmt = stmt.where(Meeting.language == language_filter)
        count_stmt = count_stmt.where(Meeting.language == language_filter)

    total = int(db.scalar(count_stmt) or 0)
    items = db.scalars(
        stmt.order_by(Meeting.created_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    ).all()
    return list(items), total


def get_owned_meeting(db: Session, *, meeting_id: uuid.UUID, user: User) -> Meeting:
    meeting = db.scalar(
        select(Meeting)
        .options(selectinload(Meeting.speakers), selectinload(Meeting.audio_file))
        .where(Meeting.id == meeting_id)
    )
    if not meeting:
        raise NotFoundError("Meeting not found.")
    ensure_owner(meeting.user_id, user.id)
    return meeting


def update_owned_meeting(
    db: Session, *, meeting_id: uuid.UUID, user: User, payload: MeetingUpdate
) -> Meeting:
    meeting = get_owned_meeting(db, meeting_id=meeting_id, user=user)
    if payload.title is not None:
        meeting.title = payload.title.strip()
    if payload.category_badge is not None:
        meeting.category_badge = payload.category_badge
    if payload.language is not None:
        meeting.language = payload.language
    if payload.tags is not None:
        meeting.tags = payload.tags
    db.add(meeting)
    db.commit()
    db.refresh(meeting)
    return meeting


def delete_owned_meeting(db: Session, *, meeting_id: uuid.UUID, user: User) -> None:
    meeting = get_owned_meeting(db, meeting_id=meeting_id, user=user)
    audio_path = meeting.audio_file.storage_path if meeting.audio_file else None
    exports = db.scalars(select(Export).where(Export.meeting_id == meeting.id)).all()

    try:
        get_vector_store().delete_meeting_chunks(str(user.id), str(meeting.id))
    except Exception:
        pass

    delete_audio_file_from_disk(audio_path)
    for exp in exports:
        Path(exp.storage_path).unlink(missing_ok=True)

    db.delete(meeting)
    db.commit()

