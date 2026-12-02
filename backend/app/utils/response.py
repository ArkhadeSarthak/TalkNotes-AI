from typing import Any


def ok_response(data: Any, message: str = "ok") -> dict[str, Any]:
    return {"status": message, "data": data}

