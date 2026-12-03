import shutil
import tempfile
import uuid
from collections.abc import Iterator
from pathlib import Path

from fastapi import UploadFile
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.ai.stt import get_stt_provider
from app.ai.tts import get_tts_provider
from app.config import get_settings
from app.core.exceptions import BadRequestError, NotFoundError, ServiceUnavailableError
from app.models.summary import Summary
from app.models.user import User
from app.schemas.voice import (
    VoiceAskResponse,
    VoiceListResponse,
    VoiceOptionOut,
    VoiceSynthesizeResponse,
    VoiceTranscribeResponse,
)
from app.services.meeting_service import get_owned_meeting
from app.services.rag_service import answer_question_with_rag
from app.utils.file_validation import validate_and_read_audio_upload


async def transcribe_voice_input(
    upload: UploadFile, language: str = "auto"
) -> VoiceTranscribeResponse:
    settings = get_settings()
    raw, original_name, _, _ = await validate_and_read_audio_upload(
        upload, settings.MAX_AUDIO_SIZE_MB
    )
    work_dir = Path(tempfile.mkdtemp(prefix="tn_voice_"))
    try:
        src = work_dir / original_name
        src.write_bytes(raw)
        segments, detected_lang = get_stt_provider().transcribe_file(
            src,
            language=language,
        )
        text = " ".join(seg.text for seg in segments).strip()
        return VoiceTranscribeResponse(text=text, language=detected_lang)
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)


def list_available_voices() -> VoiceListResponse:
    settings = get_settings()
    voices = [VoiceOptionOut(**item) for item in get_tts_provider().list_voices()]
    return VoiceListResponse(
        voices=voices,
        default_voice_id=settings.CARTESIA_VOICE_ID,
        default_model_id=settings.CARTESIA_MODEL_ID,
    )


def synthesize_voice_text(
    text: str,
    *,
    voice_id: str | None = None,
    model_id: str | None = None,
    audio_encoding: str = "MP3",
    speaking_rate: float = 1.0,
) -> VoiceSynthesizeResponse:
    tts = get_tts_provider()
    settings = get_settings()
    resolved_voice = (voice_id or settings.CARTESIA_VOICE_ID).strip() or "3945925b-9143-4b7d-9ab5-cc4878001106"
    out_path = tts.synthesize(
        text,
        voice_id=resolved_voice,
        model_id=model_id,
        audio_encoding=audio_encoding,
        speaking_rate=speaking_rate,
    )
    if out_path is None:
        return VoiceSynthesizeResponse(
            audio_url=None,
            available=False,
            detail="Cartesia TTS is not configured (set CARTESIA_API_KEY in backend/.env).",
            voice_id=resolved_voice,
            audio_encoding=audio_encoding,
        )
    return VoiceSynthesizeResponse(
        audio_url=f"/api/v1/voice/audio/{out_path.name}",
        available=True,
        detail="Audio synthesized via Cartesia TTS.",
        voice_id=resolved_voice,
        audio_encoding=audio_encoding,
    )


def stream_voice_text(
    text: str,
    *,
    voice_id: str | None = None,
    model_id: str | None = None,
    audio_encoding: str = "MP3",
    speaking_rate: float = 1.0,
) -> tuple[Iterator[bytes], str]:
    tts = get_tts_provider()
    _, _, media_type = tts.resolve_audio_format(audio_encoding)
    stream = tts.stream_audio_bytes(
        text,
        voice_id=voice_id,
        model_id=model_id,
        audio_encoding=audio_encoding,
        speaking_rate=speaking_rate,
    )
    return stream, media_type


def speak_meeting_summary(
    db: Session,
    *,
    meeting_id: uuid.UUID,
    user: User,
    voice_id: str | None = None,
    model_id: str | None = None,
    audio_encoding: str = "MP3",
    speaking_rate: float = 1.0,
) -> VoiceSynthesizeResponse:
    meeting = get_owned_meeting(db, meeting_id=meeting_id, user=user)
    summary = db.scalar(select(Summary).where(Summary.meeting_id == meeting.id))
    if not summary:
        raise NotFoundError("Summary has not been generated for this meeting yet.")

    points_text = " ".join(
        f"Point {idx + 1}: {pt}" for idx, pt in enumerate(summary.points or []) if pt.strip()
    )
    script_parts = [f"Executive summary for {meeting.title}."]
    if summary.executive_overview and summary.executive_overview.strip():
        script_parts.append(summary.executive_overview.strip())
    if points_text:
        script_parts.append(points_text)

    spoken_script = " ".join(script_parts).strip()
    if not spoken_script:
        raise BadRequestError("Meeting summary contains no text to synthesize.")

    return synthesize_voice_text(
        spoken_script,
        voice_id=voice_id,
        model_id=model_id,
        audio_encoding=audio_encoding,
        speaking_rate=speaking_rate,
    )


async def voice_ask_pipeline(
    db: Session,
    *,
    user: User,
    upload: UploadFile,
    meeting_id: uuid.UUID | None = None,
    language: str = "auto",
    voice_id: str | None = None,
) -> VoiceAskResponse:
    if meeting_id is not None:
        get_owned_meeting(db, meeting_id=meeting_id, user=user)

    stt = await transcribe_voice_input(upload, language=language)
    if not stt.text:
        return VoiceAskResponse(
            transcript="",
            language=stt.language,
            answer="No speech detected in the uploaded voice input.",
            grounded=False,
            citations=[],
            audio_url=None,
            tts_available=get_tts_provider().is_available(),
            meeting_id=meeting_id,
        )

    rag_res = answer_question_with_rag(
        db, user=user, question=stt.text, meeting_id=meeting_id
    )
    try:
        tts_res = synthesize_voice_text(rag_res.answer, voice_id=voice_id)
    except ServiceUnavailableError:
        tts_res = VoiceSynthesizeResponse(
            audio_url=None,
            available=False,
            detail="Cartesia TTS provider unavailable.",
        )

    return VoiceAskResponse(
        transcript=stt.text,
        language=stt.language,
        answer=rag_res.answer,
        grounded=rag_res.grounded,
        citations=rag_res.citations,
        audio_url=tts_res.audio_url,
        tts_available=tts_res.available,
        meeting_id=meeting_id,
    )
