import uuid

import jwt
from fastapi import Depends
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from sqlalchemy.orm import Session

from app.core.exceptions import UnauthorizedError
from app.core.security import decode_token
from app.database import get_db
from app.models.user import User

bearer_scheme = HTTPBearer(auto_error=False)


def authenticate_access_token(token: str, db: Session) -> User:
    if not token or not token.strip():
        raise UnauthorizedError("Authentication token missing.")
    try:
        payload = decode_token(token.strip(), expected_type="access")
        user_id = uuid.UUID(str(payload["sub"]))
    except (jwt.PyJWTError, ValueError, KeyError) as exc:
        raise UnauthorizedError("Invalid or expired authentication token.") from exc

    user = db.get(User, user_id)
    if not user or not user.is_active:
        raise UnauthorizedError("Account is inactive or not found.")
    return user


def get_current_user(
    credentials: HTTPAuthorizationCredentials | None = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> User:
    if not credentials or not credentials.credentials:
        raise UnauthorizedError("Authentication token missing.")
    return authenticate_access_token(credentials.credentials, db)

