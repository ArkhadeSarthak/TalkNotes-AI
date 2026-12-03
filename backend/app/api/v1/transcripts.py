import threading
import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.database import get_db
from app.dependencies import get_current_user
from app.models.processing_job import ProcessingJob
from app.models.transcript import TranscriptSegment
from app.models.user import User
from app.schemas.job import JobOut
from app.schemas.transcript import TranscriptResponse
from app.services.meeting_service import get_owned_meeting
from app.workers.tasks import reprocess_transcript_task

router = APIRouter(tags=["Transcripts"])


@router.get("/meetings/{meeting_id}/transcript", response_model=TranscriptResponse)
def get_meeting_transcript(
    meeting_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    meeting = get_owned_meeting(db, meeting_id=meeting_id, user=current_user)
    segments = list(
        db.scalars(
            select(TranscriptSegment)
            .where(TranscriptSegment.meeting_id == meeting.id)
            .order_by(TranscriptSegment.start_time)
        ).all()
    )
    return TranscriptResponse(meeting_id=meeting.id, language=meeting.language, segments=segments)


@router.post(
    "/meetings/{meeting_id}/transcript/reprocess",
    response_model=JobOut,
    status_code=status.HTTP_202_ACCEPTED,
)
def reprocess_meeting_transcript(
    meeting_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    meeting = get_owned_meeting(db, meeting_id=meeting_id, user=current_user)
    job = ProcessingJob(
        meeting_id=meeting.id,
        user_id=current_user.id,
        status="queued",
        current_stage="reprocessing_transcript",
        progress=10,
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    settings = get_settings()
    try:
        if settings.CELERY_TASK_ALWAYS_EAGER and settings.APP_ENV != "test":
            threading.Thread(
                target=reprocess_transcript_task.delay,
                args=(str(meeting.id),),
                daemon=True,
            ).start()
            job.celery_task_id = f"local-{job.id}"
            job.status = "processing"
        else:
            res = reprocess_transcript_task.delay(str(meeting.id))
            job.celery_task_id = getattr(res, "id", None)
            job.status = "completed" if getattr(res, "successful", lambda: False)() else "queued"
            if job.status == "completed":
                job.progress = 100
                job.current_stage = "completed"
        db.add(job)
        db.commit()
        db.refresh(job)
    except Exception as exc:
        job.status = "failed"
        job.error_message = str(exc)
        db.add(job)
        db.commit()
        db.refresh(job)
    return job

