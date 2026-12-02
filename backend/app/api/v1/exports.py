import uuid

from fastapi import APIRouter, Depends
from fastapi.responses import FileResponse
from sqlalchemy.orm import Session

from app.database import get_db
from app.dependencies import get_current_user
from app.models.user import User
from app.services.pdf_service import generate_meeting_pdf

router = APIRouter(tags=["Exports"])


@router.get("/meetings/{meeting_id}/export/pdf")
def export_meeting_pdf(
    meeting_id: uuid.UUID,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
):
    export = generate_meeting_pdf(db, meeting_id=meeting_id, user=current_user)
    return FileResponse(
        path=export.storage_path,
        media_type="application/pdf",
        filename=export.file_name,
    )

