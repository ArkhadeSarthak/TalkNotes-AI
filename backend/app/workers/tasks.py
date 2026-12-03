import logging
import uuid
from datetime import datetime, timezone

from sqlalchemy import select
from sqlalchemy.orm import selectinload

from app.database import SessionLocal
from app.models.meeting import Meeting
from app.models.processing_job import ProcessingJob
from app.services.action_item_service import extract_action_items
from app.services.decision_service import extract_decisions
from app.services.summarization_service import generate_meeting_summary
from app.services.transcription_service import transcribe_meeting_audio
from app.services.vector_service import index_meeting_transcript
from app.workers.celery_app import celery_app

logger = logging.getLogger(__name__)


def _update_job(db, job: ProcessingJob, *, status: str, stage: str, progress: int, error: str | None = None) -> None:
    job.status = status
    job.current_stage = stage
    job.progress = progress
    job.error_message = error
    if status == "completed":
        job.completed_at = datetime.now(timezone.utc)
    db.add(job)
    db.commit()


@celery_app.task(bind=True, name="talknotes.process_meeting_pipeline", max_retries=2)
def process_meeting_pipeline_task(self, job_id: str) -> dict:
    db = SessionLocal()
    try:
        job = db.get(ProcessingJob, uuid.UUID(job_id))
        if not job:
            return {"status": "missing", "job_id": job_id}

        # Idempotency guard: do not reprocess already completed job unless retried via new job/reset
        if job.status == "completed":
            return {"status": "already_completed", "job_id": job_id}

        meeting = db.scalar(
            select(Meeting)
            .options(selectinload(Meeting.audio_file))
            .where(Meeting.id == job.meeting_id)
        )
        if not meeting:
            _update_job(db, job, status="failed", stage="failed", progress=0, error="Meeting record missing.")
            return {"status": "failed"}

        meeting.status = "processing"
        db.add(meeting)
        _update_job(db, job, status="processing", stage="transcribing", progress=20)

        def _on_stt_progress(stage: str, pct: int) -> None:
            _update_job(db, job, status="processing", stage=stage, progress=pct)

        transcribe_meeting_audio(db, meeting=meeting, progress_cb=_on_stt_progress)
        _update_job(db, job, status="processing", stage="summarizing", progress=58)

        generate_meeting_summary(db, meeting=meeting)
        _update_job(db, job, status="processing", stage="extracting_actions", progress=70)

        extract_action_items(db, meeting=meeting)
        _update_job(db, job, status="processing", stage="extracting_decisions", progress=85)

        extract_decisions(db, meeting=meeting)
        _update_job(db, job, status="processing", stage="indexing_embeddings", progress=95)

        index_meeting_transcript(db, meeting=meeting)

        meeting.status = "completed"
        db.add(meeting)
        _update_job(db, job, status="completed", stage="completed", progress=100)
        return {"status": "completed", "meeting_id": str(meeting.id)}
    except Exception as exc:
        logger.exception("Processing pipeline failed for job %s", job_id)
        db.rollback()
        job = db.get(ProcessingJob, uuid.UUID(job_id))
        if job:
            meeting = db.get(Meeting, job.meeting_id)
            if meeting:
                meeting.status = "failed"
                db.add(meeting)
            _update_job(db, job, status="failed", stage="failed", progress=job.progress, error=str(exc))
        raise
    finally:
        db.close()


@celery_app.task(name="talknotes.reprocess_transcript")
def reprocess_transcript_task(meeting_id: str) -> dict:
    db = SessionLocal()
    try:
        meeting = db.scalar(
            select(Meeting).options(selectinload(Meeting.audio_file)).where(Meeting.id == uuid.UUID(meeting_id))
        )
        if not meeting:
            return {"status": "missing"}
        transcribe_meeting_audio(db, meeting=meeting)
        index_meeting_transcript(db, meeting=meeting)
        return {"status": "completed", "meeting_id": meeting_id}
    finally:
        db.close()


@celery_app.task(name="talknotes.generate_summary")
def generate_summary_task(meeting_id: str) -> dict:
    db = SessionLocal()
    try:
        meeting = db.get(Meeting, uuid.UUID(meeting_id))
        if not meeting:
            return {"status": "missing"}
        generate_meeting_summary(db, meeting=meeting)
        extract_action_items(db, meeting=meeting)
        extract_decisions(db, meeting=meeting)
        return {"status": "completed", "meeting_id": meeting_id}
    finally:
        db.close()

