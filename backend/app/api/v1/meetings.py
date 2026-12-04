import logging
import threading
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, status
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.exceptions import NotFoundError
from app.core.rate_limit import rate_limit_upload
from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.schemas.common import MessageResponse
from app.schemas.meeting import (
    MeetingListResponse,
    MeetingOut,
    MeetingUpdate,
    UploadMeetingResponse,
)
from app.services import audio_service, meeting_service
from app.workers.tasks import process_meeting_pipeline_task

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/meetings", tags=["Meetings"])


@router.post(
    "/upload",
    response_model=UploadMeetingResponse,
    status_code=status.HTTP_202_ACCEPTED,
    dependencies=[Depends(rate_limit_upload)],
)
async def upload_meeting(
    file: UploadFile = File(...),
    title: str = Form(default=""),
    language: str = Form(default="auto"),
    category_badge: str = Form(default="RECORDING"),
    tags: str = Form(default=""),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    audio_meta = await audio_service.save_uploaded_audio(file)
    parsed_tags = [t.strip() for t in tags.split(",") if t.strip()] if tags else []
    meeting, job = meeting_service.create_meeting_with_audio(
        db,
        user=current_user,
        title=title or audio_meta["original_filename"],
        language=language,
        category_badge=category_badge,
        tags=parsed_tags,
        audio_meta=audio_meta,
    )

    settings = get_settings()
    try:
        if settings.CELERY_TASK_ALWAYS_EAGER and settings.APP_ENV != "test":
            # Run eager pipeline off the HTTP request thread so /upload returns 202 immediately
            # and UploadPage can poll /jobs/{job_id} without hitting client HTTP timeouts.
            threading.Thread(
                target=process_meeting_pipeline_task.delay,
                args=(str(job.id),),
                daemon=True,
            ).start()
            job.celery_task_id = f"local-{job.id}"
        else:
            async_result = process_meeting_pipeline_task.delay(str(job.id))
            job.celery_task_id = getattr(async_result, "id", None)
        db.add(job)
        db.commit()
    except Exception as exc:
        logger.warning("Failed to enqueue Celery task for job %s: %s", job.id, exc)
        job.status = "failed"
        job.current_stage = "broker_unavailable"
        job.error_message = "Celery/Redis broker unavailable. Start Redis and Celery worker, then retry job."
        meeting.status = "failed"
        db.add(job)
        db.add(meeting)
        db.commit()

    return UploadMeetingResponse(
        meeting_id=meeting.id,
        job_id=job.id,
        status=meeting.status,
        title=meeting.title,
        message="Audio uploaded and queued for background processing.",
    )


@router.get("", response_model=MeetingListResponse)
def list_meetings(
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    search: str | None = Query(default=None),
    status_filter: str | None = Query(default=None, alias="status"),
    language: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    items, total = meeting_service.list_user_meetings(
        db,
        user=current_user,
        page=page,
        page_size=page_size,
        search=search,
        status_filter=status_filter,
        language_filter=language,
    )
    return MeetingListResponse(items=items, total=total, page=page, page_size=page_size)


@router.get("/{meeting_id}", response_model=MeetingOut)
def get_meeting(
    meeting_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return meeting_service.get_owned_meeting(db, meeting_id=meeting_id, user=current_user)


@router.get("/{meeting_id}/audio")
def stream_meeting_audio(
    meeting_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    meeting = meeting_service.get_owned_meeting(db, meeting_id=meeting_id, user=current_user)
    audio_file = meeting.audio_file
    if not audio_file or not audio_file.storage_path:
        raise NotFoundError("Audio file not found for this meeting.")
    audio_path = Path(audio_file.storage_path)
    if not audio_path.is_file():
        raise NotFoundError("Stored audio file is missing on disk.")
    return FileResponse(
        path=str(audio_path),
        media_type=audio_file.mime_type or "audio/mpeg",
        filename=audio_file.original_filename,
    )


@router.put("/{meeting_id}", response_model=MeetingOut)
def update_meeting(
    meeting_id: uuid.UUID,
    payload: MeetingUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return meeting_service.update_owned_meeting(
        db, meeting_id=meeting_id, user=current_user, payload=payload
    )


@router.delete("/{meeting_id}", response_model=MessageResponse)
def delete_meeting(
    meeting_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    meeting_service.delete_owned_meeting(db, meeting_id=meeting_id, user=current_user)
    return MessageResponse(message="Meeting and all associated artifacts deleted.")

