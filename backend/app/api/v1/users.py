from fastapi import APIRouter, Depends, File, UploadFile
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.schemas.common import MessageResponse
from app.schemas.user import UserProfile, UserStats, UserUpdate
from app.services import user_service

router = APIRouter(prefix="/users", tags=["Users"])


@router.get("/me", response_model=UserProfile)
def get_me(current_user: User = Depends(get_current_user)):
    return current_user


@router.put("/me", response_model=UserProfile)
def update_me(
    payload: UserUpdate,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return user_service.update_user_profile(db, user=current_user, payload=payload)


@router.post("/me/avatar", response_model=UserProfile)
async def upload_my_avatar(
    file: UploadFile = File(...),
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    # Read slightly beyond 5 MB so validate_avatar_file returns a clear 400 error if oversized.
    data = await file.read(5 * 1024 * 1024 + 1)
    return user_service.update_user_avatar(
        db,
        user=current_user,
        data=data,
        filename=file.filename,
        content_type=file.content_type,
    )


@router.delete("/me/avatar", response_model=UserProfile)
def delete_my_avatar(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return user_service.remove_user_avatar(db, user=current_user)


@router.delete("/me", response_model=MessageResponse)
def delete_me(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    user_service.delete_user_account(db, user=current_user)
    return MessageResponse(message="Account and all associated meeting resources deleted.")


@router.get("/me/stats", response_model=UserStats)
def get_my_stats(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    return user_service.get_user_stats(db, user=current_user)

