import uuid
from pathlib import Path

from fastapi import UploadFile

from app.core.exceptions import BadRequestError

ALLOWED_EXTENSIONS = {".mp3", ".wav", ".m4a", ".ogg", ".flac", ".webm"}
ALLOWED_MIME_PREFIXES = {
    "audio/mpeg",
    "audio/mp3",
    "audio/wav",
    "audio/x-wav",
    "audio/wave",
    "audio/mp4",
    "audio/x-m4a",
    "audio/m4a",
    "audio/ogg",
    "application/ogg",
    "audio/flac",
    "audio/x-flac",
    "audio/webm",
    "video/webm",
    "application/octet-stream",  # verified further by magic bytes below
}


def _has_valid_audio_magic(header: bytes, ext: str) -> bool:
    if len(header) < 4:
        return False
    if ext == ".wav":
        return len(header) >= 12 and header[:4] == b"RIFF" and header[8:12] == b"WAVE"
    if ext == ".mp3":
        # ID3 tag or MPEG ADTS/frame sync (0xFF 0xFB / 0xF3 / 0xF2 / 0xE0+)
        return header[:3] == b"ID3" or (header[0] == 0xFF and (header[1] & 0xE0) == 0xE0)
    if ext == ".m4a":
        # ISO BMFF 'ftyp' box at offset 4
        return len(header) >= 8 and header[4:8] == b"ftyp"
    if ext == ".ogg":
        return header[:4] == b"OggS"
    if ext == ".flac":
        return header[:4] == b"fLaC"
    if ext == ".webm":
        return header[:4] == b"\x1a\x45\xdf\xa3"
    return False


async def validate_and_read_audio_upload(
    upload: UploadFile, max_size_mb: int
) -> tuple[bytes, str, str, str]:
    filename = Path(upload.filename or "recording.wav").name
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise BadRequestError(
            "Unsupported audio format. Allowed formats: MP3, WAV, M4A, OGG, FLAC, WEBM."
        )

    content_type = (upload.content_type or "application/octet-stream").split(";")[0].strip().lower()
    if (
        content_type not in ALLOWED_MIME_PREFIXES
        and not content_type.startswith("audio/")
    ):
        raise BadRequestError(f"Invalid media content type: {content_type}")

    max_bytes = max_size_mb * 1024 * 1024
    raw = await upload.read(max_bytes + 1)
    if not raw:
        raise BadRequestError("Uploaded audio file is empty.")
    if len(raw) > max_bytes:
        raise BadRequestError(f"Audio file exceeds maximum size of {max_size_mb} MB.")

    if not _has_valid_audio_magic(raw[:32], ext):
        raise BadRequestError(
            f"Corrupted or invalid audio file signature for '{ext}' stream."
        )

    safe_stored_name = f"{uuid.uuid4().hex}{ext}"
    normalized_mime = {
        ".mp3": "audio/mpeg",
        ".wav": "audio/wav",
        ".m4a": "audio/mp4",
        ".ogg": "audio/ogg",
        ".flac": "audio/flac",
        ".webm": "audio/webm",
    }[ext]
    return raw, filename, safe_stored_name, normalized_mime
