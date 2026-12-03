from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.llm import get_llm_client, load_prompt
from app.ai.schemas.ai_output import SummaryAIOutput
from app.config import get_settings
from app.models.meeting import Meeting
from app.models.summary import Summary
from app.models.transcript import TranscriptSegment
from app.utils.timestamp_utils import format_seconds


def format_segments_for_prompt(segments: list[TranscriptSegment]) -> str:
    lines = []
    for seg in segments:
        ts = format_seconds(seg.start_time)
        lines.append(f"[{seg.segment_code} | {ts}] {seg.speaker_label}: {seg.text}")
    return "\n".join(lines)


def generate_meeting_summary(db: Session, *, meeting: Meeting) -> Summary:
    segments = list(
        db.scalars(
            select(TranscriptSegment)
            .where(TranscriptSegment.meeting_id == meeting.id)
            .order_by(TranscriptSegment.start_time)
        ).all()
    )
    if not segments:
        raise ValueError("Cannot generate summary without transcript segments.")

    prompt = load_prompt("summary.txt")
    transcript_text = format_segments_for_prompt(segments)
    llm = get_llm_client()
    result = llm.generate_structured(prompt, transcript_text, SummaryAIOutput)

    settings = get_settings()
    existing = db.scalar(select(Summary).where(Summary.meeting_id == meeting.id))
    if existing:
        existing.points = result.summary
        existing.executive_overview = result.executive_overview or " ".join(result.summary)
        existing.model_used = settings.active_llm_model
        db.add(existing)
        db.commit()
        db.refresh(existing)
        return existing

    summary = Summary(
        meeting_id=meeting.id,
        points=result.summary,
        executive_overview=result.executive_overview or " ".join(result.summary),
        model_used=settings.active_llm_model,
    )
    db.add(summary)
    db.commit()
    db.refresh(summary)
    return summary

