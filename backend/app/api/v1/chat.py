import uuid

from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.schemas.chat import (
    ChatAskRequest,
    ChatAskResponse,
    ChatMessageOut,
    ChatSessionCreate,
    ChatSessionOut,
)
from app.schemas.common import MessageResponse
from app.services import chat_service

router = APIRouter(prefix="/chat", tags=["RAG Chatbot"])


@router.post("/sessions", response_model=ChatSessionOut, status_code=status.HTTP_201_CREATED)
def create_session(
    payload: ChatSessionCreate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return chat_service.create_chat_session(db, user=current_user, payload=payload)


@router.get("/sessions", response_model=list[ChatSessionOut])
def list_sessions(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return chat_service.list_chat_sessions(db, user=current_user)


@router.get("/sessions/{session_id}", response_model=ChatSessionOut)
def get_session(
    session_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return chat_service.get_owned_chat_session(db, session_id=session_id, user=current_user)


@router.delete("/sessions/{session_id}", response_model=MessageResponse)
def delete_session(
    session_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    chat_service.delete_chat_session(db, session_id=session_id, user=current_user)
    return MessageResponse(message="Chat session deleted.")


@router.get("/sessions/{session_id}/messages", response_model=list[ChatMessageOut])
def get_session_messages(
    session_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return chat_service.list_session_messages(db, session_id=session_id, user=current_user)


@router.post("/sessions/{session_id}/messages", response_model=ChatAskResponse)
def send_session_message(
    session_id: uuid.UUID,
    payload: ChatAskRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return chat_service.ask_in_session(
        db, session_id=session_id, user=current_user, question=payload.question
    )


@router.post("/meetings/{meeting_id}/ask", response_model=ChatAskResponse)
def ask_meeting(
    meeting_id: uuid.UUID,
    payload: ChatAskRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return chat_service.ask_meeting_direct(
        db, meeting_id=meeting_id, user=current_user, question=payload.question
    )


@router.post("/ask-all", response_model=ChatAskResponse)
def ask_all_meetings(
    payload: ChatAskRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return chat_service.ask_all_meetings_direct(
        db, user=current_user, question=payload.question
    )

