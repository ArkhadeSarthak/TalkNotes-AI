from pathlib import Path

from fastapi import UploadFile

from app.config import get_settings
from app.utils.audio_chunking import probe_audio_metadata
from app.utils.file_validation import validate_and_read_audio_upload


async def save_uploaded_audio(upload: UploadFile) -> dict:
    settings = get_settings()
    raw, original_filename, stored_filename, mime_type = await validate_and_read_audio_upload(
        upload, settings.MAX_AUDIO_SIZE_MB
    )
    target_path = settings.audio_dir / stored_filename
    target_path.write_bytes(raw)

    duration_seconds, sample_rate, channels = probe_audio_metadata(target_path)
    return {
        "original_filename": original_filename,
        "stored_filename": stored_filename,
        "storage_path": str(target_path),
        "mime_type": mime_type,
        "file_size_bytes": len(raw),
        "duration_seconds": duration_seconds,
        "sample_rate": sample_rate,
        "channels": channels,
    }


def delete_audio_file_from_disk(storage_path: str | None) -> None:
    if not storage_path:
        return
    try:
        Path(storage_path).unlink(missing_ok=True)
    except OSError:
        pass

