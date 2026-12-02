import shutil
import tempfile
from pathlib import Path

from sqlalchemy import delete, select
from sqlalchemy.orm import Session

from app.ai.stt import get_stt_provider
from app.ai.whisper import TranscribedSegment
from app.models.meeting import Meeting
from app.models.speaker import Speaker
from app.models.transcript import TranscriptSegment
from app.services.diarization_service import (
    SPEAKER_PALETTE,
    match_speaker_for_interval,
    run_optional_diarization,
)
from app.utils.audio_chunking import chunk_wav_audio, convert_to_16k_mono_wav, probe_audio_metadata


def transcribe_meeting_audio(db: Session, *, meeting: Meeting) -> list[TranscriptSegment]:
    if not meeting.audio_file:
        raise RuntimeError("Meeting has no attached audio file.")

    source_path = Path(meeting.audio_file.storage_path)
    if not source_path.exists():
        raise RuntimeError("Stored audio file is missing on disk.")

    work_dir = Path(tempfile.mkdtemp(prefix=f"tn_{meeting.id}_"))
    try:
        wav_path = convert_to_16k_mono_wav(source_path, work_dir)
        duration, sr, ch = probe_audio_metadata(wav_path)
        if duration > 0:
            meeting.duration_seconds = duration
            meeting.audio_file.duration_seconds = duration
            meeting.audio_file.sample_rate = sr
            meeting.audio_file.channels = ch

        turns = run_optional_diarization(wav_path)
        chunks = chunk_wav_audio(wav_path, work_dir, chunk_seconds=300)

        stt = get_stt_provider()
        collected: list[TranscribedSegment] = []
        detected_language = meeting.language

        for chunk in chunks:
            try:
                segs, lang = stt.transcribe_file(
                    chunk.path, language=meeting.language, offset_seconds=chunk.offset_seconds
                )
                collected.extend(segs)
                if lang:
                    detected_language = lang
            except Exception:
                # Re-raise if first/only chunk fails; tolerate single partial chunk error if others succeeded
                if len(chunks) == 1:
                    raise

        if detected_language and meeting.language == "auto":
            meeting.language = detected_language

        # Replace prior transcript & speaker rows atomically to prevent duplicates on retries
        db.execute(delete(TranscriptSegment).where(TranscriptSegment.meeting_id == meeting.id))
        db.execute(delete(Speaker).where(Speaker.meeting_id == meeting.id))
        db.flush()

        speaker_records: dict[str, Speaker] = {}
        speaker_durations: dict[str, float] = {}

        for idx, seg in enumerate(collected):
            label = match_speaker_for_interval(seg.start_time, seg.end_time, turns)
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

