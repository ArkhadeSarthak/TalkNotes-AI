import logging
import re
import time
import uuid

from langchain_core.callbacks import CallbackManagerForRetrieverRun
from langchain_core.documents import Document
from langchain_core.prompts import ChatPromptTemplate
from langchain_core.retrievers import BaseRetriever
from langchain_core.runnables import RunnableLambda
from langchain_google_genai import ChatGoogleGenerativeAI
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.llm import _COOLDOWN_SECONDS, _MODEL_COOLDOWN_UNTIL, GeminiLLMClient, get_llm_client, load_prompt
from app.ai.schemas.ai_output import ChatbotAIOutput
from app.core.exceptions import ServiceUnavailableError
from app.models.meeting import Meeting
from app.models.transcript import TranscriptSegment
from app.models.user import User
from app.schemas.chat import ChatAskResponse, CitationOut
from app.services.embedding_service import embed_query
from app.services.vector_service import query_user_vectors

logger = logging.getLogger(__name__)
NOT_DISCUSSED_MESSAGE = "This was not discussed in the recording."
_GREETING_RE = re.compile(
    r"^(?:hi+|hello+|hey+|hola|namaste|greetings|yo|"
    r"good\s+(?:morning|afternoon|evening|day)|"
    r"(?:hi+|hello+|hey+)\s+there|"
    r"how\s+are\s+you(?:\s+doing)?)"
    r"(?:\s+(?:talknotes|ai|assistant))?[\s!.,?]*$",
    re.IGNORECASE,
)


def is_greeting_message(text: str) -> bool:
    """Return True only when the user input is a standalone conversational greeting."""
    return bool(_GREETING_RE.match((text or "").strip()))


class QdrantUserRetriever(BaseRetriever):
    """LangChain retriever querying user-scoped (and optional meeting-scoped) vectors."""

    user_id: str
    meeting_id: str | None = None
    top_k: int = 8

    def _get_relevant_documents(
        self,
        query: str,
        *,
        run_manager: CallbackManagerForRetrieverRun,
    ) -> list[Document]:
        q_embedding = embed_query(query)
        hits = query_user_vectors(
            query_embedding=q_embedding,
            user_id=self.user_id,
            meeting_id=self.meeting_id,
            top_k=self.top_k,
        )
        docs: list[Document] = []
        for h in hits:
            meta = dict(h.get("metadata") or {})
            if str(meta.get("user_id")) != self.user_id:
                continue
            if self.meeting_id and str(meta.get("meeting_id")) != self.meeting_id:
                continue
            docs.append(
                Document(
                    page_content=str(h.get("text") or ""),
                    metadata={**meta, "score": float(h.get("score", 0.0))},
                )
            )
        return docs


def _format_docs_for_context(docs: list[Document]) -> str:
    return "\n\n".join(
        f"--- Retrieved Chunk (meeting_id={doc.metadata.get('meeting_id')}) ---\n{doc.page_content}"
        for doc in docs
    )


def _invoke_langchain_gemini(prompt_value, llm_client: GeminiLLMClient) -> ChatbotAIOutput:
    if not llm_client.api_key:
        raise ServiceUnavailableError(
            "Gemini LLM is not configured. Set GEMINI_API_KEY and GEMINI_MODEL in backend/.env."
        )

    last_error: Exception | None = None
    for model_name in llm_client.candidate_models():
        try:
            chat_model = ChatGoogleGenerativeAI(
                model=model_name,
                google_api_key=llm_client.api_key,
                timeout=llm_client.timeout,
                max_retries=1,
            ).with_structured_output(ChatbotAIOutput)
            result = chat_model.invoke(prompt_value)
            if isinstance(result, ChatbotAIOutput):
                return result
            if result is not None:
                return ChatbotAIOutput.model_validate(result)
            last_error = ValueError(f"Gemini model '{model_name}' returned empty structured output.")
        except Exception as exc:
            last_error = exc
            err_msg = str(exc)
            logger.warning("LangChain Gemini RAG call failed for %s: %s", model_name, err_msg[:220])
            if any(token in err_msg for token in ("429", "RESOURCE_EXHAUSTED", "quota", "404", "NOT_FOUND")):
                _MODEL_COOLDOWN_UNTIL[model_name] = time.monotonic() + _COOLDOWN_SECONDS
            continue

    raise ServiceUnavailableError(
        f"Gemini RAG pipeline failed across candidate models: {last_error}"
    )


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
    top_k: int = 8,
) -> ChatAskResponse:
    greeting_only = is_greeting_message(question)
    docs: list[Document] = []
    if not greeting_only:
        retriever = QdrantUserRetriever(
            user_id=str(user.id),
            meeting_id=str(meeting_id) if meeting_id else None,
            top_k=top_k,
        )
        docs = retriever.invoke(question)

        if not docs:
            return ChatAskResponse(answer=NOT_DISCUSSED_MESSAGE, grounded=False, citations=[])

    candidate_meeting_ids: set[uuid.UUID] = set()
    allowed_segment_codes: set[str] = set()

    for doc in docs:
        meta = doc.metadata or {}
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

    if not greeting_only and not allowed_segment_codes:
        return ChatAskResponse(answer=NOT_DISCUSSED_MESSAGE, grounded=False, citations=[])

    system_prompt = load_prompt("chatbot.txt")
    context_text = (
        _format_docs_for_context(docs)
        if docs
        else "No transcript evidence retrieved (user sent a greeting only)."
    )
    prompt = ChatPromptTemplate.from_messages(
        [
            ("system", "{system_prompt}"),
            ("human", "Retrieved Transcript Chunks:\n\n{context}\n\nUser Question: {question}"),
        ]
    )

    llm_client = get_llm_client()
    if isinstance(llm_client, GeminiLLMClient):
        llm_step = RunnableLambda(lambda pv: _invoke_langchain_gemini(pv, llm_client))
    else:
        user_prompt = f"Retrieved Transcript Chunks:\n\n{context_text}\n\nUser Question: {question}"
        llm_step = RunnableLambda(
            lambda _: llm_client.generate_structured(system_prompt, user_prompt, ChatbotAIOutput)
        )

    rag_chain = prompt | llm_step
    llm_out = rag_chain.invoke(
        {
            "system_prompt": system_prompt,
            "context": context_text,
            "question": question,
        }
    )

    if greeting_only:
        reply_text = llm_out.answer.strip() or "Hello! How can I help you with your meeting transcripts today?"
        return ChatAskResponse(answer=reply_text, grounded=False, citations=[])

    if not llm_out.grounded:
        return ChatAskResponse(answer=NOT_DISCUSSED_MESSAGE, grounded=False, citations=[])

    # Only accept segment IDs that were actually retrieved in user-scoped (and meeting-scoped) hits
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

