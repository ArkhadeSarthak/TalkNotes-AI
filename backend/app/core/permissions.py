import uuid

from app.core.exceptions import ForbiddenError


def ensure_owner(resource_user_id: uuid.UUID, current_user_id: uuid.UUID) -> None:
    if resource_user_id != current_user_id:
        raise ForbiddenError("You do not have permission to access this resource.")

