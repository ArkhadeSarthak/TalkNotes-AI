from datetime import datetime

from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.models.meeting import Meeting
from app.models.summary import Summary
from app.models.transcript import TranscriptSegment
from app.models.user import User
from app.schemas.search import SearchHit, SearchResponse


def search_meetings(
    db: Session,
    *,
    user: User,
    query: str,
    status: str | None = None,
    language: str | None = None,
    date_from: datetime | None = None,
    page: int = 1,
    page_size: int = 20,
) -> SearchResponse:
    q = query.strip()
    stmt = (
        select(Meeting, Summary)
        .outerjoin(Summary, Summary.meeting_id == Meeting.id)
        .where(Meeting.user_id == user.id)
    )
    if q:
        pattern = f"%{q}%"
        stmt = stmt.where(
            or_(Meeting.title.ilike(pattern), Summary.executive_overview.ilike(pattern))
        )
    if status and status != "all":
        stmt = stmt.where(Meeting.status == status)
    if language and language != "all":
        stmt = stmt.where(Meeting.language == language)
    if date_from:
        stmt = stmt.where(Meeting.created_at >= date_from)

    rows = db.execute(stmt.order_by(Meeting.created_at.desc())).all()
    total = len(rows)
    sliced = rows[(page - 1) * page_size : page * page_size]

    hits = [
        SearchHit(
            category="Meeting",
            meeting_id=m.id,
            meeting_title=m.title,
            excerpt=(s.executive_overview if s and s.executive_overview else f"Status: {m.status}"),
            score=1.0,
            created_at=m.created_at,
        )
        for m, s in sliced
    ]
    return SearchResponse(query=q, total=total, page=page, page_size=page_size, items=hits)


def search_transcripts(
    db: Session,
    *,
    user: User,
    query: str,
    language: str | None = None,
    date_from: datetime | None = None,
    page: int = 1,
    page_size: int = 20,
) -> SearchResponse:
    q = query.strip()
    stmt = (
        select(TranscriptSegment, Meeting)
        .join(Meeting, TranscriptSegment.meeting_id == Meeting.id)
        .where(Meeting.user_id == user.id)
    )
    if q:
        stmt = stmt.where(TranscriptSegment.text.ilike(f"%{q}%"))
    if language and language != "all":
        stmt = stmt.where(TranscriptSegment.language == language)
    if date_from:
        stmt = stmt.where(Meeting.created_at >= date_from)

    rows = db.execute(stmt.order_by(Meeting.created_at.desc(), TranscriptSegment.start_time)).all()
    total = len(rows)
    sliced = rows[(page - 1) * page_size : page * page_size]

    hits = [
        SearchHit(
            category="Transcript Excerpt",
            meeting_id=m.id,
            meeting_title=m.title,
            segment_id=seg.segment_code,
            speaker_label=seg.speaker_label,
            start_time=float(seg.start_time),
            end_time=float(seg.end_time),
            excerpt=seg.text,
            score=0.95,
            created_at=m.created_at,
        )
        for seg, m in sliced
    ]
    return SearchResponse(query=q, total=total, page=page, page_size=page_size, items=hits)


def search_all(
    db: Session,
    *,
    user: User,
    query: str,
    status: str | None = None,
    language: str | None = None,
    date_from: datetime | None = None,
    page: int = 1,
    page_size: int = 20,
) -> SearchResponse:
    m_res = search_meetings(
        db,
        user=user,
        query=query,
        status=status,
        language=language,
        date_from=date_from,
        page=1,
        page_size=page_size,
    )
    t_res = search_transcripts(
        db,
        user=user,
        query=query,
        language=language,
        date_from=date_from,
        page=1,
        page_size=page_size,
    )
    combined = t_res.items + m_res.items
    total = m_res.total + t_res.total
    sliced = combined[(page - 1) * page_size : page * page_size]
    return SearchResponse(query=query.strip(), total=total, page=page, page_size=page_size, items=sliced)

