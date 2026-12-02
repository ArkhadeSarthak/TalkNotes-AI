import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.exceptions import BadRequestError, NotFoundError
from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.schemas.voice import (
    VoiceAskResponse,
    VoiceSynthesizeRequest,
    VoiceSynthesizeResponse,
    VoiceTranscribeResponse,
)
from app.services import voice_service

router = APIRouter(prefix="/voice", tags=["Voice AI"])


@router.post("/transcribe", response_model=VoiceTranscribeResponse)
async def voice_transcribe(
    file: UploadFile = File(...),
    language: str = Form(default="auto"),
    current_user: User = Depends(get_current_user),
):
    _ = current_user
    return await voice_service.transcribe_voice_input(file, language=language)


@router.post("/ask", response_model=VoiceAskResponse)
async def voice_ask(
    file: UploadFile = File(...),
    meeting_id: uuid.UUID | None = Form(default=None),
    language: str = Form(default="auto"),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await voice_service.voice_ask_pipeline(
        db, user=current_user, upload=file, meeting_id=meeting_id, language=language
    )


@router.post("/synthesize", response_model=VoiceSynthesizeResponse)
def voice_synthesize(
    payload: VoiceSynthesizeRequest,
    current_user: User = Depends(get_current_user),
):
    _ = current_user
    return voice_service.synthesize_voice_text(payload.text)


@router.get("/audio/{file_name}")
def get_synthesized_audio(
    file_name: str,
    current_user: User = Depends(get_current_user),
):
    _ = current_user
    if Path(file_name).name != file_name or Path(file_name).suffix.lower() not in {".mp3", ".wav"}:
        raise BadRequestError("Invalid audio artifact name.")
    target = (get_settings().export_dir / file_name).resolve()
    if not target.exists():
        raise NotFoundError("Synthesized audio file not found.")
    media_type = "audio/mpeg" if target.suffix.lower() == ".mp3" else "audio/wav"
    return FileResponse(path=str(target), media_type=media_type, filename=file_name)

