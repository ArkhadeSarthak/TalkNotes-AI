from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.ai.llm import get_llm_client, load_prompt
from app.ai.schemas.ai_output import DecisionsAIOutput
from app.models.decision import Decision
from app.models.meeting import Meeting
from app.models.transcript import TranscriptSegment
from app.services.summarization_service import format_segments_for_prompt


def extract_decisions(db: Session, *, meeting: Meeting) -> list[Decision]:
    segments = list(
        db.scalars(
            select(TranscriptSegment)
            .where(TranscriptSegment.meeting_id == meeting.id)
            .order_by(TranscriptSegment.start_time)
        ).all()
    )
    if not segments:
        return []

    seg_by_code = {seg.segment_code: seg for seg in segments}
    prompt = load_prompt("decisions.txt")
    transcript_text = format_segments_for_prompt(segments)
    result = get_llm_client().generate_structured(prompt, transcript_text, DecisionsAIOutput)

    db.execute(delete(Decision).where(Decision.meeting_id == meeting.id))
    db.flush()

    created: list[Decision] = []
    for item in result.decisions:
        verified_codes = [c for c in item.evidence_segment_ids if c in seg_by_code]
        timestamps = [round(float(seg_by_code[c].start_time), 2) for c in verified_codes]
        row = Decision(
            meeting_id=meeting.id,
            decision=item.decision.strip(),
            rationale=item.rationale.strip(),
            evidence_segment_ids=verified_codes,
            timestamps=timestamps,
        )
        db.add(row)
        created.append(row)

    db.commit()
    for row in created:
        db.refresh(row)
    return created

