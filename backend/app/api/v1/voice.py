import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, UploadFile
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.exceptions import BadRequestError, NotFoundError
from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.schemas.voice import (
    VoiceAskResponse,
    VoiceListResponse,
    VoiceSynthesizeRequest,
    VoiceSynthesizeResponse,
    VoiceTranscribeResponse,
)
from app.services import voice_service

router = APIRouter(prefix="/voice", tags=["Voice AI"])


@router.get("/voices", response_model=VoiceListResponse)
def list_voices(current_user: User = Depends(get_current_user)):
    _ = current_user
    return voice_service.list_available_voices()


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
    voice_id: str | None = Form(default=None),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return await voice_service.voice_ask_pipeline(
        db,
        user=current_user,
        upload=file,
        meeting_id=meeting_id,
        language=language,
        voice_id=voice_id,
    )


@router.post("/synthesize", response_model=VoiceSynthesizeResponse)
def voice_synthesize(
    payload: VoiceSynthesizeRequest,
    current_user: User = Depends(get_current_user),
):
    _ = current_user
    return voice_service.synthesize_voice_text(
        payload.text,
        voice_id=payload.voice_id,
        model_id=payload.model_id,
        audio_encoding=payload.audio_encoding,
        speaking_rate=payload.speaking_rate,
    )


@router.post("/stream")
def voice_stream(
    payload: VoiceSynthesizeRequest,
    current_user: User = Depends(get_current_user),
):
    _ = current_user
    chunk_iter, media_type = voice_service.stream_voice_text(
        payload.text,
        voice_id=payload.voice_id,
        model_id=payload.model_id,
        audio_encoding=payload.audio_encoding,
        speaking_rate=payload.speaking_rate,
    )
    return StreamingResponse(chunk_iter, media_type=media_type)


@router.get("/audio/{file_name}")
def get_synthesized_audio(
    file_name: str,
    current_user: User = Depends(get_current_user),
):
    _ = current_user
    ext = Path(file_name).suffix.lower()
    if Path(file_name).name != file_name or ext not in {".mp3", ".wav", ".ogg"}:
        raise BadRequestError("Invalid audio artifact name.")
    target = (get_settings().export_dir / file_name).resolve()
    if not target.exists():
        raise NotFoundError("Synthesized audio file not found.")
    media_type = {".mp3": "audio/mpeg", ".wav": "audio/wav", ".ogg": "audio/ogg"}[ext]
    return FileResponse(path=str(target), media_type=media_type, filename=file_name)
