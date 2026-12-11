import json
import logging
from threading import Lock
from typing import Any

from app.config import get_settings

logger = logging.getLogger(__name__)

_MAX_CACHED_MESSAGES = 100


class RedisChatHistoryStore:
    """Temporary session chat history backed by Upstash Redis REST API with sliding TTL."""

    def __init__(self, client: Any = None, *, enabled_in_test: bool = False) -> None:
        self._client = client
        self._enabled_in_test = enabled_in_test
        self._lock = Lock()

    def _get_client(self) -> Any | None:
        if self._client is not None:
            return self._client
        settings = get_settings()
        if not settings.upstash_redis_configured:
            return None
        if settings.APP_ENV == "test" and not self._enabled_in_test:
            return None

        with self._lock:
            if self._client is not None:
                return self._client
            try:
                from upstash_redis import Redis  # type: ignore

                self._client = Redis(
                    url=settings.UPSTASH_REDIS_REST_URL.strip(),
                    token=settings.UPSTASH_REDIS_REST_TOKEN.strip(),
                )
            except Exception as exc:
                logger.warning("Failed to initialize Upstash Redis client: %s", exc)
                return None
            return self._client

    def is_active(self) -> bool:
        return self._get_client() is not None

    @staticmethod
    def _session_key(session_id: str) -> str:
        return f"talknotes:chat:session:{session_id}:history"

    def get_messages(self, session_id: str) -> list[dict[str, Any]] | None:
        client = self._get_client()
        if client is None:
            return None
        try:
            raw = client.get(self._session_key(session_id))
            if raw is None:
                return None
            parsed = json.loads(raw) if isinstance(raw, str) else raw
            if isinstance(parsed, list):
                return [item for item in parsed if isinstance(item, dict)]
            return None
        except Exception as exc:
            logger.warning("Upstash Redis get_messages failed for session %s: %s", session_id, exc)
            return None

    def set_messages(self, session_id: str, messages: list[dict[str, Any]]) -> None:
        client = self._get_client()
        if client is None:
            return
        ttl = max(60, int(get_settings().CHAT_HISTORY_TTL_SECONDS or 86400))
        payload = json.dumps(messages[-_MAX_CACHED_MESSAGES:], default=str)
        try:
            client.set(self._session_key(session_id), payload, ex=ttl)
        except Exception as exc:
            logger.warning("Upstash Redis set_messages failed for session %s: %s", session_id, exc)

    def delete_session_history(self, session_id: str) -> None:
        client = self._get_client()
        if client is None:
            return
        try:
            client.delete(self._session_key(session_id))
        except Exception as exc:
            logger.warning("Upstash Redis delete failed for session %s: %s", session_id, exc)


_redis_chat_store: RedisChatHistoryStore | None = None


def get_redis_chat_store() -> RedisChatHistoryStore:
    global _redis_chat_store
    if _redis_chat_store is None:
        _redis_chat_store = RedisChatHistoryStore()
    return _redis_chat_store

