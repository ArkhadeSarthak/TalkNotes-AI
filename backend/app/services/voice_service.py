import shutil
import tempfile
import uuid
from pathlib import Path

from fastapi import UploadFile
from sqlalchemy.orm import Session

from app.ai.stt import get_stt_provider
from app.ai.tts import get_tts_provider
from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError
from app.models.user import User
from app.schemas.voice import (
    VoiceAskResponse,
    VoiceSynthesizeResponse,
    VoiceTranscribeResponse,
)
from app.services.meeting_service import get_owned_meeting
from app.services.rag_service import answer_question_with_rag
from app.utils.audio_chunking import convert_to_16k_mono_wav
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
        wav = convert_to_16k_mono_wav(src, work_dir)
        segments, detected_lang = get_stt_provider().transcribe_file(wav, language=language)
        text = " ".join(seg.text for seg in segments).strip()
        return VoiceTranscribeResponse(text=text, language=detected_lang)
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)


def synthesize_voice_text(text: str) -> VoiceSynthesizeResponse:
    tts = get_tts_provider()
    out_path = tts.synthesize(text)
    if out_path is None:
        return VoiceSynthesizeResponse(
            audio_url=None,
            available=False,
            detail="TTS provider is not configured (set INWORLD_API_KEY or PIPER_MODEL_PATH).",
        )
    return VoiceSynthesizeResponse(
        audio_url=f"/api/v1/voice/audio/{out_path.name}",
        available=True,
        detail="Audio synthesized successfully.",
    )


async def voice_ask_pipeline(
    db: Session,
    *,
    user: User,
    upload: UploadFile,
    meeting_id: uuid.UUID | None = None,
    language: str = "auto",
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
        tts_res = synthesize_voice_text(rag_res.answer)
    except ServiceUnavailableError:
        tts_res = VoiceSynthesizeResponse(
            audio_url=None,
            available=False,
            detail="TTS provider unavailable.",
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

