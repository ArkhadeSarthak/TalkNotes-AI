import hashlib
import logging
import time
import uuid
from pathlib import Path
from typing import Any

import httpx

from app.config import get_settings
from app.core.exceptions import BadRequestError, ServiceUnavailableError

logger = logging.getLogger(__name__)

MAX_AVATAR_BYTES = 5 * 1024 * 1024  # 5 MB
ALLOWED_AVATAR_EXTENSIONS = {".jpg", ".jpeg", ".png", ".webp"}
ALLOWED_AVATAR_CONTENT_TYPES = {"image/jpeg", "image/jpg", "image/png", "image/webp"}
AVATAR_TRANSFORMATION = "c_fill,w_400,h_400,g_face"


def _ensure_configured() -> None:
    if not get_settings().cloudinary_configured:
        raise ServiceUnavailableError(
            "Cloudinary profile image storage is not configured. "
            "Set CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET in backend/.env."
        )


def _sign_params(params: dict[str, Any], api_secret: str) -> str:
    """Compute Cloudinary SHA-1 signature for sorted non-empty parameters."""
    filtered = {k: str(v) for k, v in params.items() if v is not None and str(v) != ""}
    serialized = "&".join(f"{k}={filtered[k]}" for k in sorted(filtered))
    return hashlib.sha1(f"{serialized}{api_secret}".encode("utf-8")).hexdigest()


def validate_avatar_file(
    filename: str | None,
    content_type: str | None,
    data: bytes,
) -> str:
    """Validate image extension, MIME header, size, and magic bytes; return canonical MIME type."""
    ext = Path(filename or "").suffix.lower()
    if ext not in ALLOWED_AVATAR_EXTENSIONS:
        raise BadRequestError("Unsupported image format. Please upload a JPG, PNG, or WebP file.")

    if content_type:
        normalized_ct = content_type.split(";")[0].strip().lower()
        if normalized_ct not in ALLOWED_AVATAR_CONTENT_TYPES:
            raise BadRequestError("Invalid image Content-Type. Only JPG, PNG, and WebP images are allowed.")

    if not data:
        raise BadRequestError("Uploaded image file is empty.")
    if len(data) > MAX_AVATAR_BYTES:
        raise BadRequestError("Profile image exceeds the 5 MB maximum size limit.")

    if data.startswith(b"\xff\xd8\xff"):
        return "image/jpeg"
    if data.startswith(b"\x89PNG\r\n\x1a\n"):
        return "image/png"
    if len(data) >= 12 and data[:4] == b"RIFF" and data[8:12] == b"WEBP":
        return "image/webp"

    raise BadRequestError("File contents do not match a valid JPG, PNG, or WebP image.")


def upload_user_avatar(
    user_id: str,
    data: bytes,
    filename: str | None = None,
    content_type: str | None = None,
) -> tuple[str, str]:
    """Upload and transform a user profile avatar to Cloudinary; returns (secure_url, public_id)."""
    _ensure_configured()
    settings = get_settings()
    mime = validate_avatar_file(filename, content_type, data)

    timestamp = str(int(time.time()))
    public_id = f"user_{user_id}_{uuid.uuid4().hex[:8]}"
    folder = settings.CLOUDINARY_FOLDER.strip() or "talknotes/avatars"

    sign_params = {
        "folder": folder,
        "overwrite": "true",
        "public_id": public_id,
        "timestamp": timestamp,
        "transformation": AVATAR_TRANSFORMATION,
    }
    signature = _sign_params(sign_params, settings.CLOUDINARY_API_SECRET.strip())
    upload_url = f"https://api.cloudinary.com/v1_1/{settings.CLOUDINARY_CLOUD_NAME.strip()}/image/upload"

    try:
        response = httpx.post(
            upload_url,
            data={
                **sign_params,
                "api_key": settings.CLOUDINARY_API_KEY.strip(),
                "signature": signature,
            },
            files={"file": (filename or "avatar.png", data, mime)},
            timeout=20.0,
        )
    except httpx.HTTPError as exc:
        logger.warning("Cloudinary upload request error: %s", exc)
        raise ServiceUnavailableError("Unable to reach Cloudinary upload service.") from exc

    if response.status_code >= 400:
        logger.warning("Cloudinary upload failed (%s): %s", response.status_code, response.text[:300])
        raise ServiceUnavailableError("Cloudinary rejected the profile image upload.")

    payload = response.json()
    secure_url = payload.get("secure_url")
    returned_public_id = payload.get("public_id")
    if not secure_url or not returned_public_id:
        raise ServiceUnavailableError("Cloudinary returned an incomplete upload response.")
    return str(secure_url), str(returned_public_id)


def delete_user_avatar(public_id: str | None) -> None:
    """Best-effort deletion of a stored Cloudinary asset by public_id."""
    settings = get_settings()
    if not public_id or not settings.cloudinary_configured:
        return

    timestamp = str(int(time.time()))
    sign_params = {"public_id": public_id, "timestamp": timestamp}
    signature = _sign_params(sign_params, settings.CLOUDINARY_API_SECRET.strip())
    destroy_url = f"https://api.cloudinary.com/v1_1/{settings.CLOUDINARY_CLOUD_NAME.strip()}/image/destroy"

    try:
        response = httpx.post(
            destroy_url,
            data={
                **sign_params,
                "api_key": settings.CLOUDINARY_API_KEY.strip(),
                "signature": signature,
            },
            timeout=15.0,
        )
        if response.status_code >= 400:
            logger.warning("Cloudinary destroy failed (%s): %s", response.status_code, response.text[:200])
    except httpx.HTTPError as exc:
        logger.warning("Cloudinary destroy request error: %s", exc)
