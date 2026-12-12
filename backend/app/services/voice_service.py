import shutil
import tempfile
import uuid
from collections.abc import Iterator
from pathlib import Path

from fastapi import UploadFile
from fastapi.concurrency import run_in_threadpool
from sqlalchemy import select
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.exceptions import BadRequestError, NotFoundError, ServiceUnavailableError
from app.models.summary import Summary
from app.models.user import User
from app.schemas.voice import (
    LiveSpeechProvidersResponse,
    VoiceAskResponse,
    VoiceListResponse,
    VoiceOptionOut,
    VoiceSynthesizeResponse,
    VoiceTranscribeResponse,
)
from app.services.meeting_service import get_owned_meeting
from app.services.rag_service import answer_question_with_rag
from app.services.speech.speech_manager import (
    get_live_speech_manager,
    get_live_stt_provider,
    get_live_tts_provider,
)
from app.utils.file_validation import validate_and_read_audio_upload

# Live Voice Chat aliases (strictly isolated from meeting transcription's Groq STT)
get_stt_provider = get_live_stt_provider
get_tts_provider = get_live_tts_provider


def get_live_speech_providers() -> LiveSpeechProvidersResponse:
    return LiveSpeechProvidersResponse(**get_live_speech_manager().health_status())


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
        segments, detected_lang = await run_in_threadpool(
            get_stt_provider().transcribe_file,
            src,
            language=language,
        )
        text = " ".join(seg.text for seg in segments).strip()
        return VoiceTranscribeResponse(text=text, language=detected_lang, provider="moonshine")
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)


def list_available_voices(provider: str | None = None) -> VoiceListResponse:
    manager = get_live_speech_manager()
    resolved_provider = manager.resolve_tts_provider_id(provider)
    tts = get_tts_provider(resolved_provider)
    settings = get_settings()
    voices = [VoiceOptionOut(**item) for item in tts.list_voices()]
    raw_default_voice = tts.default_voice_id() if hasattr(tts, "default_voice_id") else settings.CARTESIA_VOICE_ID
    default_voice = raw_default_voice if isinstance(raw_default_voice, str) else settings.CARTESIA_VOICE_ID
    raw_default_model = tts.default_model_id() if hasattr(tts, "default_model_id") else settings.CARTESIA_MODEL_ID
    default_model = raw_default_model if isinstance(raw_default_model, str) else settings.CARTESIA_MODEL_ID
    return VoiceListResponse(
        voices=voices,
        default_voice_id=default_voice,
        default_model_id=default_model,
        tts_provider=resolved_provider,
    )


def synthesize_voice_text(
    text: str,
    *,
    voice_id: str | None = None,
    model_id: str | None = None,
    audio_encoding: str = "MP3",
    speaking_rate: float = 1.0,
    tts_provider: str | None = None,
) -> VoiceSynthesizeResponse:
    manager = get_live_speech_manager()
    resolved_provider = manager.resolve_tts_provider_id(tts_provider)
    tts = get_tts_provider() if tts_provider is None else get_tts_provider(resolved_provider)
    settings = get_settings()
    raw_default_voice = tts.default_voice_id() if hasattr(tts, "default_voice_id") else settings.CARTESIA_VOICE_ID
    default_voice = raw_default_voice if isinstance(raw_default_voice, str) else settings.CARTESIA_VOICE_ID
    resolved_voice = str(voice_id or default_voice or "3945925b-9143-4b7d-9ab5-cc4878001106").strip()
    effective_encoding = "WAV" if resolved_provider == "pocket" else audio_encoding
    out_path = tts.synthesize(
        text,
        voice_id=resolved_voice,
        model_id=model_id,
        audio_encoding=effective_encoding,
        speaking_rate=speaking_rate,
    )
    if out_path is None:
        return VoiceSynthesizeResponse(
            audio_url=None,
            available=False,
            detail=f"{resolved_provider.title()} TTS is not configured.",
            voice_id=resolved_voice,
            audio_encoding=effective_encoding,
            tts_provider=resolved_provider,
        )
    return VoiceSynthesizeResponse(
        audio_url=f"/api/v1/voice/audio/{out_path.name}",
        available=True,
        detail=f"Audio synthesized via {resolved_provider.title()} TTS.",
        voice_id=resolved_voice,
        audio_encoding=effective_encoding,
        tts_provider=resolved_provider,
    )


def stream_voice_text(
    text: str,
    *,
    voice_id: str | None = None,
    model_id: str | None = None,
    audio_encoding: str = "MP3",
    speaking_rate: float = 1.0,
    tts_provider: str | None = None,
) -> tuple[Iterator[bytes], str]:
    manager = get_live_speech_manager()
    resolved_provider = manager.resolve_tts_provider_id(tts_provider)
    tts = get_tts_provider() if tts_provider is None else get_tts_provider(resolved_provider)
    effective_encoding = "WAV" if resolved_provider == "pocket" else audio_encoding
    _, _, media_type = tts.resolve_audio_format(effective_encoding)
    stream = tts.stream_audio_bytes(
        text,
        voice_id=voice_id,
        model_id=model_id,
        audio_encoding=effective_encoding,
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
    # Meeting summaries must never route through Pocket TTS; always keep Cartesia Sonic.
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
        tts_provider="cartesia",
    )


async def voice_ask_pipeline(
    db: Session,
    *,
    user: User,
    upload: UploadFile,
    meeting_id: uuid.UUID | None = None,
    language: str = "auto",
    voice_id: str | None = None,
    tts_provider: str | None = None,
) -> VoiceAskResponse:
    if meeting_id is not None:
        get_owned_meeting(db, meeting_id=meeting_id, user=user)

    manager = get_live_speech_manager()
    resolved_provider = manager.resolve_tts_provider_id(tts_provider)

    stt = await transcribe_voice_input(upload, language=language)
    if not stt.text:
        tts_instance = get_tts_provider() if tts_provider is None else get_tts_provider(resolved_provider)
        return VoiceAskResponse(
            transcript="",
            language=stt.language,
            answer="No speech detected in the uploaded voice input.",
            grounded=False,
            citations=[],
            audio_url=None,
            tts_available=tts_instance.is_available(),
            tts_provider=resolved_provider,
            meeting_id=meeting_id,
        )

    rag_res = await run_in_threadpool(
        answer_question_with_rag,
        db,
        user=user,
        question=stt.text,
        meeting_id=meeting_id,
    )
    try:
        tts_res = await run_in_threadpool(
            synthesize_voice_text,
            rag_res.answer,
            voice_id=voice_id,
            tts_provider=tts_provider,
        )
    except ServiceUnavailableError:
        tts_res = VoiceSynthesizeResponse(
            audio_url=None,
            available=False,
            detail=f"{resolved_provider.title()} TTS provider unavailable.",
            tts_provider=resolved_provider,
        )

    return VoiceAskResponse(
        transcript=stt.text,
        language=stt.language,
        answer=rag_res.answer,
        grounded=rag_res.grounded,
        citations=rag_res.citations,
        audio_url=tts_res.audio_url,
        tts_available=tts_res.available,
        tts_provider=tts_res.tts_provider,
        meeting_id=meeting_id,
    )
