from dataclasses import dataclass

from app.ai.embeddings import get_embedding_provider
from app.models.transcript import TranscriptSegment
from app.utils.timestamp_utils import format_seconds


@dataclass
class TranscriptChunk:
    chunk_id: str
    text: str
    segment_codes: list[str]
    start_time: float
    end_time: float


def build_transcript_chunks(
    meeting_id: str,
    segments: list[TranscriptSegment],
    window_size: int = 4,
    overlap: int = 1,
) -> list[TranscriptChunk]:
    if not segments:
        return []
    step = max(1, window_size - overlap)
    chunks: list[TranscriptChunk] = []
    for i in range(0, len(segments), step):
        window = segments[i : i + window_size]
        lines = [
            f"[{s.segment_code} | {format_seconds(s.start_time)}] {s.speaker_label}: {s.text}"
            for s in window
        ]
        chunks.append(
            TranscriptChunk(
                chunk_id=f"{meeting_id}_chk_{len(chunks):04d}",
                text="\n".join(lines),
                segment_codes=[s.segment_code for s in window],
                start_time=float(window[0].start_time),
                end_time=float(window[-1].end_time),
            )
        )
        if i + window_size >= len(segments):
            break
    return chunks


def embed_texts(texts: list[str]) -> list[list[float]]:
    return get_embedding_provider().embed_texts(texts)


def embed_query(question: str) -> list[float]:
    provider = get_embedding_provider()
    if hasattr(provider, "embed_query"):
        return provider.embed_query(question)
    vectors = provider.embed_texts([question])
    return vectors[0]

