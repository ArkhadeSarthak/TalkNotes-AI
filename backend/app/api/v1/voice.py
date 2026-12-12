import json
import logging
import uuid
from pathlib import Path

from fastapi import APIRouter, Depends, File, Form, Query, UploadFile, WebSocket, WebSocketDisconnect
from fastapi.concurrency import run_in_threadpool
from fastapi.responses import FileResponse, StreamingResponse
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.exceptions import BadRequestError, NotFoundError, ServiceUnavailableError, UnauthorizedError
from app.database import get_db
from app.dependencies import authenticate_access_token, get_current_user
from app.models.user import User
from app.schemas.voice import (
    LiveSpeechProvidersResponse,
    VoiceAskResponse,
    VoiceListResponse,
    VoiceSynthesizeRequest,
    VoiceSynthesizeResponse,
    VoiceTranscribeResponse,
)
from app.services import voice_service
from app.services.speech.audio_utils import TARGET_LIVE_SAMPLE_RATE
from app.services.speech.speech_manager import get_live_stt_provider

router = APIRouter(prefix="/voice", tags=["Voice AI"])
logger = logging.getLogger(__name__)


@router.get("/providers", response_model=LiveSpeechProvidersResponse)
@router.get("/health", response_model=LiveSpeechProvidersResponse)
def live_speech_providers(current_user: User = Depends(get_current_user)):
    _ = current_user
    return voice_service.get_live_speech_providers()


@router.get("/voices", response_model=VoiceListResponse)
def list_voices(
    provider: str | None = Query(default=None),
    current_user: User = Depends(get_current_user),
):
    _ = current_user
    return voice_service.list_available_voices(provider=provider)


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
    tts_provider: str | None = Form(default=None),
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
        tts_provider=tts_provider,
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
        tts_provider=payload.tts_provider,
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
        tts_provider=payload.tts_provider,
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


@router.websocket("/live/stt")
async def live_stt_websocket(
    websocket: WebSocket,
    token: str | None = Query(default=None),
    language: str = Query(default="en"),
    sample_rate: int = Query(default=TARGET_LIVE_SAMPLE_RATE),
    db: Session = Depends(get_db),
):
    raw_token = token
    if not raw_token:
        auth_header = websocket.headers.get("authorization") or ""
        if auth_header.lower().startswith("bearer "):
            raw_token = auth_header[7:].strip()

    try:
        authenticate_access_token(raw_token or "", db)
    except UnauthorizedError:
        await websocket.close(code=1008, reason="Unauthorized")
        return

    await websocket.accept()
    stt_stream = None
    active_sr = max(8000, min(48000, int(sample_rate or TARGET_LIVE_SAMPLE_RATE)))
    active_lang = (language or "en").strip() or "en"
    last_partial = ""

    try:
        stt_stream = await run_in_threadpool(
            lambda: get_live_stt_provider().create_stream(language=active_lang)
        )
        await websocket.send_json({"type": "ready", "provider": "moonshine", "language": active_lang})

        while True:
            message = await websocket.receive()
            if message.get("type") == "websocket.disconnect":
                break

            binary_chunk = message.get("bytes")
            if binary_chunk:
                partial_text = await run_in_threadpool(
                    stt_stream.add_pcm16_chunk, binary_chunk, active_sr
                )
                if partial_text and partial_text != last_partial:
                    last_partial = partial_text
                    await websocket.send_json({"type": "partial", "text": partial_text})
                continue

            raw_text = message.get("text")
            if not raw_text:
                continue
            try:
                ctrl = json.loads(raw_text)
            except json.JSONDecodeError:
                continue

            event_type = str(ctrl.get("type") or "").lower()
            if event_type == "start":
                if ctrl.get("sample_rate"):
                    active_sr = max(8000, min(48000, int(ctrl["sample_rate"])))
                if ctrl.get("language"):
                    new_lang = str(ctrl["language"]).strip() or "en"
                    if new_lang != active_lang:
                        active_lang = new_lang
                        await run_in_threadpool(stt_stream.close)
                        stt_stream = await run_in_threadpool(
                            lambda: get_live_stt_provider().create_stream(language=active_lang)
                        )
                last_partial = ""
            elif event_type == "stop":
                final_text = await run_in_threadpool(stt_stream.finish)
                await websocket.send_json(
                    {
                        "type": "final",
                        "text": final_text,
                        "language": active_lang,
                        "provider": "moonshine",
                    }
                )
                break
    except WebSocketDisconnect:
        logger.debug("Live STT WebSocket disconnected by client.")
    except ServiceUnavailableError as exc:
        logger.warning("Live STT unavailable: %s", exc.detail)
        try:
            await websocket.send_json({"type": "error", "detail": str(exc.detail)})
        except Exception:
            pass
    except Exception as exc:
        logger.warning("Live STT WebSocket error: %s", type(exc).__name__)
        try:
            await websocket.send_json({"type": "error", "detail": "Live speech recognition failed."})
        except Exception:
            pass
    finally:
        if stt_stream is not None:
            await run_in_threadpool(stt_stream.close)
