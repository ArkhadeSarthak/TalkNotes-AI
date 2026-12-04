import shutil
import tempfile
from collections.abc import Callable
from pathlib import Path

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.ai.diarization import AcousticDiarizationProvider, PyannoteDiarizationProvider
from app.ai.stt import TranscribedSegment, get_stt_provider
from app.models.meeting import Meeting
from app.models.speaker import Speaker
from app.models.transcript import TranscriptSegment
from app.services.diarization_service import (
    SPEAKER_PALETTE,
    match_speaker_for_interval,
    run_optional_diarization,
)
from app.utils.audio_chunking import convert_to_16k_mono_wav, probe_audio_metadata


def transcribe_meeting_audio(
    db: Session,
    *,
    meeting: Meeting,
    progress_cb: Callable[[str, int], None] | None = None,
) -> list[TranscriptSegment]:
    if not meeting.audio_file:
        raise RuntimeError("Meeting has no attached audio file.")

    source_path = Path(meeting.audio_file.storage_path)
    if not source_path.exists():
        raise RuntimeError("Stored audio file is missing on disk.")

    work_dir = Path(tempfile.mkdtemp(prefix=f"tn_{meeting.id}_"))
    try:
        duration, sr, ch = probe_audio_metadata(source_path)
        if duration > 0:
            meeting.duration_seconds = duration
            meeting.audio_file.duration_seconds = duration
        meeting.audio_file.sample_rate = sr
        meeting.audio_file.channels = ch

        if progress_cb:
            progress_cb("preparing_audio", 22)

        # Groq Whisper accepts MP3, WAV, M4A, OGG, FLAC, and WEBM directly
        stt = get_stt_provider()
        collected, detected_language = stt.transcribe_file(
            source_path,
            language=meeting.language,
            offset_seconds=0.0,
            progress_cb=progress_cb,
        )

        turns = None
        if PyannoteDiarizationProvider.is_configured() or AcousticDiarizationProvider.is_available():
            try:
                diar_wav = (
                    source_path
                    if source_path.suffix.lower() == ".wav"
                    else convert_to_16k_mono_wav(source_path, work_dir)
                )
                turns = run_optional_diarization(diar_wav, segments=collected)
            except Exception:
                turns = None

        if detected_language and meeting.language == "auto":
            meeting.language = detected_language
        if (meeting.duration_seconds or 0.0) <= 0 and collected:
            inferred_duration = round(collected[-1].end_time, 2)
            if inferred_duration > 0:
                meeting.duration_seconds = inferred_duration
                meeting.audio_file.duration_seconds = inferred_duration

        db.execute(delete(TranscriptSegment).where(TranscriptSegment.meeting_id == meeting.id))
        db.execute(delete(Speaker).where(Speaker.meeting_id == meeting.id))
        db.flush()

        speaker_records: dict[str, Speaker] = {}
        speaker_durations: dict[str, float] = {}

        for idx, seg in enumerate(collected):
            label = seg.speaker_label or match_speaker_for_interval(seg.start_time, seg.end_time, turns)
            speaker_durations[label] = speaker_durations.get(label, 0.0) + max(
                0.0, seg.end_time - seg.start_time
            )
            if label not in speaker_records:
                color = SPEAKER_PALETTE[len(speaker_records) % len(SPEAKER_PALETTE)]
                sp = Speaker(
                    meeting_id=meeting.id,
                    label=label,
                    display_name=label,
                    color=color,
                    speaking_seconds=0.0,
                )
                db.add(sp)
                db.flush()
                speaker_records[label] = sp

            db.add(
                TranscriptSegment(
                    meeting_id=meeting.id,
                    speaker_id=speaker_records[label].id,
                    segment_code=f"seg_{idx + 1:03d}",
                    speaker_label=label,
                    segment_index=idx,
                    start_time=seg.start_time,
                    end_time=seg.end_time,
                    confidence=seg.confidence,
                    language=seg.language,
                    text=seg.text,
                )
            )

        for label, sp in speaker_records.items():
            sp.speaking_seconds = round(speaker_durations.get(label, 0.0), 2)
            db.add(sp)

        db.add(meeting)
        db.commit()
        return list(
            db.scalars(
                select(TranscriptSegment)
                .where(TranscriptSegment.meeting_id == meeting.id)
                .order_by(TranscriptSegment.start_time)
            ).all()
        )
    finally:
        shutil.rmtree(work_dir, ignore_errors=True)
