import uuid

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.exceptions import NotFoundError
from app.core.permissions import ensure_owner
from app.models.chat import ChatMessage, ChatSession
from app.models.user import User
from app.schemas.chat import ChatAskResponse, ChatSessionCreate
from app.services.meeting_service import get_owned_meeting
from app.services.rag_service import answer_question_with_rag


def create_chat_session(
    db: Session, *, user: User, payload: ChatSessionCreate
) -> ChatSession:
    if payload.meeting_id is not None:
        get_owned_meeting(db, meeting_id=payload.meeting_id, user=user)

    effective_scope = "meeting" if (payload.scope == "meeting" and payload.meeting_id is not None) else "all"
    session = ChatSession(
        user_id=user.id,
        meeting_id=payload.meeting_id if effective_scope == "meeting" else None,
        title=payload.title.strip() or "New Query Session",
        scope=effective_scope,
    )
    db.add(session)
    db.commit()
    db.refresh(session)
    return session


def list_chat_sessions(db: Session, *, user: User) -> list[ChatSession]:
    return list(
        db.scalars(
            select(ChatSession)
            .where(ChatSession.user_id == user.id)
            .order_by(ChatSession.updated_at.desc())
        ).all()
    )


def get_owned_chat_session(
    db: Session, *, session_id: uuid.UUID, user: User
) -> ChatSession:
    session = db.get(ChatSession, session_id)
    if not session:
        raise NotFoundError("Chat session not found.")
    ensure_owner(session.user_id, user.id)
    return session


def delete_chat_session(db: Session, *, session_id: uuid.UUID, user: User) -> None:
    session = get_owned_chat_session(db, session_id=session_id, user=user)
    db.delete(session)
    db.commit()


def list_session_messages(
    db: Session, *, session_id: uuid.UUID, user: User
) -> list[ChatMessage]:
    get_owned_chat_session(db, session_id=session_id, user=user)
    return list(
        db.scalars(
            select(ChatMessage)
            .where(ChatMessage.session_id == session_id)
            .order_by(ChatMessage.created_at.asc())
        ).all()
    )


def ask_in_session(
    db: Session, *, session_id: uuid.UUID, user: User, question: str
) -> ChatAskResponse:
    session = get_owned_chat_session(db, session_id=session_id, user=user)
    scoped_meeting_id = session.meeting_id if session.scope == "meeting" else None

    if session.title == "New Query Session":
        session.title = question[:80] + ("..." if len(question) > 80 else "")
        db.add(session)

    user_msg = ChatMessage(
        session_id=session.id,
        role="user",
        content=question.strip(),
        grounded=True,
        citations=[],
    )
    db.add(user_msg)
    db.flush()

    rag_res = answer_question_with_rag(
        db, user=user, question=question.strip(), meeting_id=scoped_meeting_id
    )

    assistant_msg = ChatMessage(
        session_id=session.id,
        role="assistant",
        content=rag_res.answer,
        grounded=rag_res.grounded,
        citations=[c.model_dump() for c in rag_res.citations],
    )
    db.add(assistant_msg)
    db.commit()
    db.refresh(assistant_msg)

    rag_res.session_id = session.id
    rag_res.message_id = assistant_msg.id
    return rag_res


def ask_meeting_direct(
    db: Session, *, meeting_id: uuid.UUID, user: User, question: str
) -> ChatAskResponse:
    get_owned_meeting(db, meeting_id=meeting_id, user=user)
    return answer_question_with_rag(
        db, user=user, question=question.strip(), meeting_id=meeting_id
    )


def ask_all_meetings_direct(
    db: Session, *, user: User, question: str
) -> ChatAskResponse:
    return answer_question_with_rag(
        db, user=user, question=question.strip(), meeting_id=None
    )

