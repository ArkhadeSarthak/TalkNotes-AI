import logging
import secrets
from datetime import datetime, timedelta, timezone

import jwt
from sqlalchemy import select, update
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.exceptions import (
    BadRequestError,
    ConflictError,
    ServiceUnavailableError,
    UnauthorizedError,
)
from app.core.security import (
    create_access_token,
    create_refresh_token,
    decode_token,
    hash_password,
    hash_token,
    verify_password,
)
from app.models.user import PasswordResetToken, RefreshToken, User

logger = logging.getLogger(__name__)


def _issue_tokens(db: Session, user: User) -> dict:
    access_token, expires_in = create_access_token(str(user.id), {"email": user.email})
    refresh_token, refresh_exp = create_refresh_token(str(user.id))

    db.add(
        RefreshToken(
            user_id=user.id,
            token_hash=hash_token(refresh_token),
            expires_at=refresh_exp,
            revoked=False,
        )
    )
    db.commit()
    return {
        "access_token": access_token,
        "refresh_token": refresh_token,
        "token_type": "bearer",
        "expires_in": expires_in,
        "user": user,
    }


def register_user(db: Session, *, full_name: str, email: str, password: str, job_role: str) -> dict:
    normalized_email = email.strip().lower()
    existing = db.scalar(select(User).where(User.email == normalized_email))
    if existing:
        raise ConflictError("An account with this work email already exists.")

    user = User(
        email=normalized_email,
        full_name=full_name.strip(),
        job_role=job_role.strip() or "Product Lead",
        password_hash=hash_password(password),
        preferences={
            "default_summary_style": "Overview Executive Summary",
            "transcription_model": "Whisper v3 Turbo HD",
            "speaker_diarization": True,
            "audio_stem_preservation": False,
            "primary_language": "en",
        },
    )
    db.add(user)
    db.flush()
    return _issue_tokens(db, user)


def login_user(db: Session, *, email: str, password: str) -> dict:
    normalized_email = email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized_email))
    if not user or not verify_password(password, user.password_hash):
        raise UnauthorizedError("Invalid email or password.")
    if not user.is_active:
        raise UnauthorizedError("This account has been deactivated.")
    return _issue_tokens(db, user)


def refresh_access_token(db: Session, *, refresh_token: str) -> dict:
    try:
        payload = decode_token(refresh_token, expected_type="refresh")
        user_id = payload["sub"]
    except (jwt.PyJWTError, KeyError) as exc:
        raise UnauthorizedError("Invalid or expired refresh token.") from exc

    token_hash = hash_token(refresh_token)
    stored = db.scalar(select(RefreshToken).where(RefreshToken.token_hash == token_hash))
    now = datetime.now(timezone.utc)
    expires_at = stored.expires_at if stored else None
    if expires_at is not None and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if not stored or stored.revoked or (expires_at and expires_at < now):
        raise UnauthorizedError("Refresh token has been revoked or expired.")

    user = db.get(User, stored.user_id)
    if not user or not user.is_active or str(user.id) != str(user_id):
        raise UnauthorizedError("User not found or inactive.")

    # Rotate refresh token
    stored.revoked = True
    db.add(stored)
    return _issue_tokens(db, user)


def logout_user(db: Session, *, user: User, refresh_token: str | None = None) -> None:
    if refresh_token:
        token_hash = hash_token(refresh_token)
        db.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == user.id, RefreshToken.token_hash == token_hash)
            .values(revoked=True)
        )
    else:
        db.execute(
            update(RefreshToken)
            .where(RefreshToken.user_id == user.id, RefreshToken.revoked.is_(False))
            .values(revoked=True)
        )
    db.commit()


def change_password(db: Session, *, user: User, current_password: str, new_password: str) -> None:
    if not verify_password(current_password, user.password_hash):
        raise BadRequestError("Current password is incorrect.")
    user.password_hash = hash_password(new_password)
    db.execute(
        update(RefreshToken).where(RefreshToken.user_id == user.id).values(revoked=True)
    )
    db.add(user)
    db.commit()


def request_password_reset(db: Session, *, email: str) -> None:
    normalized_email = email.strip().lower()
    user = db.scalar(select(User).where(User.email == normalized_email))
    if not user:
        return

    raw_token = secrets.token_urlsafe(32)
    expires_at = datetime.now(timezone.utc) + timedelta(minutes=15)
    db.add(
        PasswordResetToken(
            user_id=user.id,
            token_hash=hash_token(raw_token),
            expires_at=expires_at,
            used=False,
        )
    )
    db.commit()

    settings = get_settings()
    if settings.APP_ENV == "development":
        logger.info("DEV password reset token issued for %s (token=%s)", normalized_email, raw_token)


def reset_password(db: Session, *, token: str, new_password: str) -> None:
    token_hash = hash_token(token)
    record = db.scalar(select(PasswordResetToken).where(PasswordResetToken.token_hash == token_hash))
    now = datetime.now(timezone.utc)
    expires_at = record.expires_at if record else None
    if expires_at is not None and expires_at.tzinfo is None:
        expires_at = expires_at.replace(tzinfo=timezone.utc)

    if not record or record.used or (expires_at and expires_at < now):
        raise BadRequestError("Password reset token is invalid or expired.")

    user = db.get(User, record.user_id)
    if not user:
        raise BadRequestError("Account not found.")

    user.password_hash = hash_password(new_password)
    record.used = True
    db.execute(update(RefreshToken).where(RefreshToken.user_id == user.id).values(revoked=True))
    db.add(user)
    db.add(record)
    db.commit()


def login_with_google(db: Session, *, credential: str) -> dict:
    """Verify a Google Identity Services ID token and sign in or register the user."""
    settings = get_settings()
    client_id = settings.GOOGLE_CLIENT_ID.strip()
    if not client_id:
        raise ServiceUnavailableError(
            "Google Sign-In is not configured (set GOOGLE_CLIENT_ID in backend/.env)."
        )

    try:
        from google.auth.transport import requests as google_requests  # type: ignore
        from google.oauth2 import id_token as google_id_token  # type: ignore

        claims = google_id_token.verify_oauth2_token(
            credential,
            google_requests.Request(),
            audience=client_id,
        )
    except Exception as exc:
        raise UnauthorizedError("Invalid or expired Google credential.") from exc

    issuer = str(claims.get("iss") or "")
    if issuer not in {"accounts.google.com", "https://accounts.google.com"}:
        raise UnauthorizedError("Invalid Google token issuer.")
    if not claims.get("email_verified"):
        raise UnauthorizedError("Google account email is not verified.")

    normalized_email = str(claims.get("email") or "").strip().lower()
    if not normalized_email:
        raise UnauthorizedError("Google token did not include an email address.")

    picture = str(claims.get("picture") or "").strip() or None
    full_name = str(claims.get("name") or normalized_email.split("@")[0]).strip()[:150]

    user = db.scalar(select(User).where(User.email == normalized_email))
    if user:
        if not user.is_active:
            raise UnauthorizedError("This account has been deactivated.")
        if picture and not user.avatar_url:
            user.avatar_url = picture
            db.add(user)
            db.flush()
    else:
        user = User(
            email=normalized_email,
            full_name=full_name or "TalkNotes User",
            job_role="Product Lead",
            password_hash=hash_password(secrets.token_urlsafe(32)),
            avatar_url=picture,
            preferences={
                "default_summary_style": "Overview Executive Summary",
                "transcription_model": "Whisper v3 Turbo HD",
                "speaker_diarization": True,
                "audio_stem_preservation": False,
                "primary_language": "en",
            },
        )
        db.add(user)
        db.flush()

    return _issue_tokens(db, user)

