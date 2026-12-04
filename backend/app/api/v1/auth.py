from fastapi import APIRouter, Depends, status
from sqlalchemy.orm import Session

from app.config import get_settings
from app.core.rate_limit import rate_limit_auth
from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.schemas.auth import (
    AuthProvidersResponse,
    ChangePasswordRequest,
    ForgotPasswordRequest,
    GoogleLoginRequest,
    LoginRequest,
    LogoutRequest,
    RefreshRequest,
    RegisterRequest,
    ResetPasswordRequest,
    TokenResponse,
)
from app.schemas.common import MessageResponse
from app.schemas.user import UserProfile
from app.services import auth_service

router = APIRouter(prefix="/auth", tags=["Authentication"])


@router.post(
    "/register",
    response_model=TokenResponse,
    status_code=status.HTTP_201_CREATED,
    dependencies=[Depends(rate_limit_auth)],
)
def register(payload: RegisterRequest, db: Session = Depends(get_db)):
    return auth_service.register_user(
        db,
        full_name=payload.full_name,
        email=payload.email,
        password=payload.password,
        job_role=payload.job_role,
    )


@router.post("/login", response_model=TokenResponse, dependencies=[Depends(rate_limit_auth)])
def login(payload: LoginRequest, db: Session = Depends(get_db)):
    return auth_service.login_user(db, email=payload.email, password=payload.password)


@router.get("/providers", response_model=AuthProvidersResponse)
def auth_providers():
    client_id = get_settings().GOOGLE_CLIENT_ID.strip()
    return AuthProvidersResponse(google_enabled=bool(client_id), google_client_id=client_id)


@router.post("/google", response_model=TokenResponse, dependencies=[Depends(rate_limit_auth)])
def google_login(payload: GoogleLoginRequest, db: Session = Depends(get_db)):
    return auth_service.login_with_google(db, credential=payload.credential)


@router.post("/refresh", response_model=TokenResponse, dependencies=[Depends(rate_limit_auth)])
def refresh(payload: RefreshRequest, db: Session = Depends(get_db)):
    return auth_service.refresh_access_token(db, refresh_token=payload.refresh_token)


@router.post("/logout", response_model=MessageResponse)
def logout(
    payload: LogoutRequest | None = None,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    auth_service.logout_user(
        db, user=current_user, refresh_token=payload.refresh_token if payload else None
    )
    return MessageResponse(message="Logged out successfully.")


@router.get("/me", response_model=UserProfile)
def me(current_user: User = Depends(get_current_user)):
    return current_user


@router.put("/change-password", response_model=MessageResponse)
def change_password(
    payload: ChangePasswordRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    auth_service.change_password(
        db,
        user=current_user,
        current_password=payload.current_password,
        new_password=payload.new_password,
    )
    return MessageResponse(message="Password updated and active sessions revoked.")


@router.post(
    "/forgot-password",
    response_model=MessageResponse,
    dependencies=[Depends(rate_limit_auth)],
)
def forgot_password(payload: ForgotPasswordRequest, db: Session = Depends(get_db)):
    auth_service.request_password_reset(db, email=payload.email)
    return MessageResponse(
        message="If an account exists for that work email, a reset link valid for 15 minutes has been dispatched."
    )


@router.post(
    "/reset-password",
    response_model=MessageResponse,
    dependencies=[Depends(rate_limit_auth)],
)
def reset_password(payload: ResetPasswordRequest, db: Session = Depends(get_db)):
    auth_service.reset_password(db, token=payload.token, new_password=payload.new_password)
    return MessageResponse(message="Password reset successfully. Please sign in.")

