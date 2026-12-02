from datetime import datetime

from fastapi import APIRouter, Depends, Query
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.schemas.search import SearchResponse
from app.services import search_service

router = APIRouter(prefix="/search", tags=["Search"])


@router.get("/meetings", response_model=SearchResponse)
def search_meetings(
    q: str = Query(default=""),
    status: str | None = Query(default=None),
    language: str | None = Query(default=None),
    date_from: datetime | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return search_service.search_meetings(
        db,
        user=current_user,
        query=q,
        status=status,
        language=language,
        date_from=date_from,
        page=page,
        page_size=page_size,
    )


@router.get("/transcripts", response_model=SearchResponse)
def search_transcripts(
    q: str = Query(default=""),
    language: str | None = Query(default=None),
    date_from: datetime | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return search_service.search_transcripts(
        db,
        user=current_user,
        query=q,
        language=language,
        date_from=date_from,
        page=page,
        page_size=page_size,
    )


@router.get("/all", response_model=SearchResponse)
def search_all(
    q: str = Query(default=""),
    status: str | None = Query(default=None),
    language: str | None = Query(default=None),
    date_from: datetime | None = Query(default=None),
    page: int = Query(default=1, ge=1),
    page_size: int = Query(default=20, ge=1, le=100),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return search_service.search_all(
        db,
        user=current_user,
        query=q,
        status=status,
        language=language,
        date_from=date_from,
        page=page,
        page_size=page_size,
    )

