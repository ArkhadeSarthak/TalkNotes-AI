import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.llm import get_llm_client, load_prompt
from app.ai.schemas.ai_output import ChatbotAIOutput
from app.models.meeting import Meeting
from app.models.transcript import TranscriptSegment
from app.models.user import User
from app.schemas.chat import ChatAskResponse, CitationOut
from app.services.embedding_service import embed_query
from app.services.vector_service import query_user_vectors

NOT_DISCUSSED_MESSAGE = "This was not discussed in the recording."


def _build_verified_citations(
    db: Session,
    *,
    user: User,
    meeting_id: uuid.UUID | None,
    candidate_meeting_ids: set[uuid.UUID],
    used_segment_codes: list[str],
) -> list[CitationOut]:
    if not used_segment_codes:
        return []

    stmt = (
        select(TranscriptSegment, Meeting)
        .join(Meeting, TranscriptSegment.meeting_id == Meeting.id)
        .where(
            Meeting.user_id == user.id,
            TranscriptSegment.segment_code.in_(used_segment_codes),
        )
    )
    if meeting_id is not None:
        stmt = stmt.where(Meeting.id == meeting_id)
    elif candidate_meeting_ids:
        stmt = stmt.where(Meeting.id.in_(list(candidate_meeting_ids)))

    rows = db.execute(stmt.order_by(TranscriptSegment.start_time)).all()
    seen: set[tuple[str, str]] = set()
    citations: list[CitationOut] = []
    for seg, mtg in rows:
        key = (str(mtg.id), seg.segment_code)
        if key in seen:
            continue
        seen.add(key)
        citations.append(
            CitationOut(
                meeting_id=str(mtg.id),
                meeting_title=mtg.title,
                segment_id=seg.segment_code,
                speaker_label=seg.speaker_label,
                start_time=float(seg.start_time),
                end_time=float(seg.end_time),
                text=seg.text,
            )
        )
    return citations


def answer_question_with_rag(
    db: Session,
    *,
    user: User,
    question: str,
    meeting_id: uuid.UUID | None = None,
    top_k: int = 6,
) -> ChatAskResponse:
    q_embedding = embed_query(question)
    hits = query_user_vectors(
        query_embedding=q_embedding,
        user_id=str(user.id),
        meeting_id=str(meeting_id) if meeting_id else None,
        top_k=top_k,
    )

    if not hits:
        return ChatAskResponse(answer=NOT_DISCUSSED_MESSAGE, grounded=False, citations=[])

    candidate_meeting_ids: set[uuid.UUID] = set()
    allowed_segment_codes: set[str] = set()
    context_blocks: list[str] = []

    for h in hits:
        meta = h.get("metadata") or {}
        if str(meta.get("user_id")) != str(user.id):
            continue
        raw_mid = meta.get("meeting_id")
        if raw_mid:
            try:
                candidate_meeting_ids.add(uuid.UUID(str(raw_mid)))
            except ValueError:
                pass
        raw_segs = str(meta.get("segment_ids") or "")
        for s in raw_segs.split(","):
            s = s.strip()
            if s:
                allowed_segment_codes.add(s)
        context_blocks.append(f"--- Retrieved Chunk (meeting_id={raw_mid}) ---\n{h['text']}")

    if not context_blocks:
        return ChatAskResponse(answer=NOT_DISCUSSED_MESSAGE, grounded=False, citations=[])

    system_prompt = load_prompt("chatbot.txt")
    user_prompt = (
        f"Retrieved Transcript Chunks:\n\n"
        + "\n\n".join(context_blocks)
        + f"\n\nUser Question: {question}"
    )

    llm_out = get_llm_client().generate_structured(system_prompt, user_prompt, ChatbotAIOutput)
    if not llm_out.grounded:
        return ChatAskResponse(answer=NOT_DISCUSSED_MESSAGE, grounded=False, citations=[])

    # Only accept segment IDs that were actually retrieved in user-scoped hits
    verified_codes = [c for c in llm_out.used_segment_ids if c in allowed_segment_codes]
    citations = _build_verified_citations(
        db,
        user=user,
        meeting_id=meeting_id,
        candidate_meeting_ids=candidate_meeting_ids,
        used_segment_codes=verified_codes,
    )

    # Never return a grounded claim without verified PostgreSQL transcript evidence
    if not citations:
        return ChatAskResponse(answer=NOT_DISCUSSED_MESSAGE, grounded=False, citations=[])

    return ChatAskResponse(
        answer=llm_out.answer.strip(),
        grounded=True,
        citations=citations,
    )

