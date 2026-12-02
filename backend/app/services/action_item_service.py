import uuid

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.ai.llm import get_llm_client, load_prompt
from app.ai.schemas.ai_output import ActionItemsAIOutput
from app.core.exceptions import NotFoundError
from app.core.permissions import ensure_owner
from app.models.action_item import ActionItem
from app.models.meeting import Meeting
from app.models.transcript import TranscriptSegment
from app.models.user import User
from app.schemas.action_item import ActionItemUpdate
from app.services.summarization_service import format_segments_for_prompt


def extract_action_items(db: Session, *, meeting: Meeting) -> list[ActionItem]:
    segments = list(
        db.scalars(
            select(TranscriptSegment)
            .where(TranscriptSegment.meeting_id == meeting.id)
            .order_by(TranscriptSegment.start_time)
        ).all()
    )
    if not segments:
        return []

    valid_codes = {seg.segment_code for seg in segments}
    prompt = load_prompt("action_items.txt")
    transcript_text = format_segments_for_prompt(segments)
    result = get_llm_client().generate_structured(prompt, transcript_text, ActionItemsAIOutput)

    db.execute(delete(ActionItem).where(ActionItem.meeting_id == meeting.id))
    db.flush()

    created: list[ActionItem] = []
    for item in result.action_items:
        owner = (item.owner or "").strip() or "not mentioned"
        due_date = (item.due_date or "").strip() or "not mentioned"
        verified_ev = [code for code in item.evidence_segment_ids if code in valid_codes]

        row = ActionItem(
            meeting_id=meeting.id,
            task=item.task.strip(),
            owner=owner,
            due_date=due_date,
            priority=item.priority.upper() if item.priority.upper() in {"HIGH", "MEDIUM", "LOW"} else "MEDIUM",
            status="completed" if item.status == "completed" else "pending",
            completed=(item.status == "completed"),
            evidence_segment_ids=verified_ev,
        )
        db.add(row)
        created.append(row)

    db.commit()
    for row in created:
        db.refresh(row)
    return created


def update_owned_action_item(
    db: Session, *, action_item_id: uuid.UUID, user: User, payload: ActionItemUpdate
) -> ActionItem:
    item = db.get(ActionItem, action_item_id)
    if not item:
        raise NotFoundError("Action item not found.")
    meeting = db.get(Meeting, item.meeting_id)
    if not meeting:
        raise NotFoundError("Associated meeting not found.")
    ensure_owner(meeting.user_id, user.id)

    if payload.task is not None:
        item.task = payload.task.strip()
    if payload.owner is not None:
        item.owner = payload.owner.strip() or "not mentioned"
    if payload.due_date is not None:
        item.due_date = payload.due_date.strip() or "not mentioned"
    if payload.priority is not None:
        item.priority = payload.priority.upper()
    if payload.completed is not None:
        item.completed = payload.completed
        item.status = "completed" if payload.completed else "pending"
    elif payload.status is not None:
        item.status = payload.status
        item.completed = payload.status == "completed"

    db.add(item)
    db.commit()
    db.refresh(item)
    return item

