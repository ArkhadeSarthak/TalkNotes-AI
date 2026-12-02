from fastapi import HTTPException, status


class AppException(HTTPException):
    def __init__(self, status_code: int, detail: str, code: str = "APP_ERROR"):
        super().__init__(status_code=status_code, detail=detail)
        self.code = code


class UnauthorizedError(AppException):
    def __init__(self, detail: str = "Could not validate credentials"):
        super().__init__(status.HTTP_401_UNAUTHORIZED, detail, "UNAUTHORIZED")


class ForbiddenError(AppException):
    def __init__(self, detail: str = "You do not have access to this resource"):
        super().__init__(status.HTTP_403_FORBIDDEN, detail, "FORBIDDEN")


class NotFoundError(AppException):
    def __init__(self, detail: str = "Resource not found"):
        super().__init__(status.HTTP_404_NOT_FOUND, detail, "NOT_FOUND")


class ConflictError(AppException):
    def __init__(self, detail: str = "Resource conflict"):
        super().__init__(status.HTTP_409_CONFLICT, detail, "CONFLICT")


class BadRequestError(AppException):
    def __init__(self, detail: str = "Invalid request"):
        super().__init__(status.HTTP_400_BAD_REQUEST, detail, "BAD_REQUEST")


class ServiceUnavailableError(AppException):
    def __init__(self, detail: str = "Required local service or model is unavailable"):
        super().__init__(status.HTTP_503_SERVICE_UNAVAILABLE, detail, "SERVICE_UNAVAILABLE")

