from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.vector_store import get_vector_store
from app.models.meeting import Meeting
from app.models.transcript import TranscriptSegment
from app.services.embedding_service import build_transcript_chunks, embed_texts


def index_meeting_transcript(db: Session, *, meeting: Meeting) -> int:
    segments = list(
        db.scalars(
            select(TranscriptSegment)
            .where(TranscriptSegment.meeting_id == meeting.id)
            .order_by(TranscriptSegment.start_time)
        ).all()
    )
    if not segments:
        return 0

    chunks = build_transcript_chunks(str(meeting.id), segments)
    documents = [c.text for c in chunks]
    embeddings = embed_texts(documents)

    vs = get_vector_store()
    vs.delete_meeting_chunks(str(meeting.user_id), str(meeting.id))

    ids = [c.chunk_id for c in chunks]
    metadatas = [
        {
            "user_id": str(meeting.user_id),
            "meeting_id": str(meeting.id),
            "chunk_id": c.chunk_id,
            "segment_ids": ",".join(c.segment_codes),
            "start_time": c.start_time,
            "end_time": c.end_time,
        }
        for c in chunks
    ]
    vs.upsert_chunks(ids=ids, documents=documents, embeddings=embeddings, metadatas=metadatas)
    return len(chunks)


def query_user_vectors(
    *, query_embedding: list[float], user_id: str, meeting_id: str | None = None, top_k: int = 5
) -> list[dict]:
    vs = get_vector_store()
    return vs.query_chunks(
        query_embedding=query_embedding,
        user_id=user_id,
        meeting_id=meeting_id,
        top_k=top_k,
    )

