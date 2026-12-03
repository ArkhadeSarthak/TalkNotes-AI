import threading
import uuid

from fastapi import APIRouter, Depends
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.exceptions import NotFoundError
from app.core.permissions import ensure_owner
from app.database import get_db
from app.dependencies import get_current_user
from app.models.meeting import Meeting
from app.models.processing_job import ProcessingJob
from app.models.user import User
from app.schemas.job import JobOut
from app.services.meeting_service import get_owned_meeting
from app.workers.tasks import process_meeting_pipeline_task

router = APIRouter(tags=["Processing Jobs"])


@router.get("/jobs/{job_id}", response_model=JobOut)
def get_job_status(
    job_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    job = db.get(ProcessingJob, job_id)
    if not job:
        raise NotFoundError("Processing job not found.")
    ensure_owner(job.user_id, current_user.id)
    return job


@router.get("/meetings/{meeting_id}/status", response_model=JobOut)
def get_meeting_processing_status(
    meeting_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    meeting = get_owned_meeting(db, meeting_id=meeting_id, user=current_user)
    job = db.scalar(
        select(ProcessingJob)
        .where(ProcessingJob.meeting_id == meeting.id)
        .order_by(ProcessingJob.created_at.desc())
    )
    if not job:
        raise NotFoundError("No processing job found for this meeting.")
    return job


@router.post("/jobs/{job_id}/retry", response_model=JobOut)
def retry_processing_job(
    job_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    job = db.get(ProcessingJob, job_id)
    if not job:
        raise NotFoundError("Processing job not found.")
    ensure_owner(job.user_id, current_user.id)

    meeting = db.get(Meeting, job.meeting_id)
    if meeting:
        meeting.status = "queued"
        db.add(meeting)

    job.status = "queued"
    job.current_stage = "queued"
    job.progress = 0
    job.error_message = None
    db.add(job)
    db.commit()
    db.refresh(job)

    settings = get_settings()
    try:
        if settings.CELERY_TASK_ALWAYS_EAGER and settings.APP_ENV != "test":
            threading.Thread(
                target=process_meeting_pipeline_task.delay,
                args=(str(job.id),),
                daemon=True,
            ).start()
            job.celery_task_id = f"local-{job.id}"
        else:
            res = process_meeting_pipeline_task.delay(str(job.id))
            job.celery_task_id = getattr(res, "id", None)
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

