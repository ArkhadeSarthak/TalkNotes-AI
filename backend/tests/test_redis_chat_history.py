from unittest.mock import patch

from app.services import chat_service
from app.services.redis_chat_store import RedisChatHistoryStore
from tests.conftest import register_and_get_headers
from tests.test_rag_15_questions import _seed_meeting_segments


class _FakeUpstashRedis:
    def __init__(self) -> None:
        self.data: dict[str, tuple[str, int | None]] = {}

    def get(self, key: str):
        entry = self.data.get(key)
        return entry[0] if entry else None

    def set(self, key: str, value: str, ex: int | None = None):
        self.data[key] = (value, ex)
        return True

    def delete(self, key: str):
        return 1 if self.data.pop(key, None) is not None else 0


def test_upstash_redis_temporary_chat_history_lifecycle(client, db_session, monkeypatch):
    fake_redis = _FakeUpstashRedis()
    store = RedisChatHistoryStore(client=fake_redis, enabled_in_test=True)
    monkeypatch.setattr(chat_service, "get_redis_chat_store", lambda: store)

    headers, _ = register_and_get_headers(client, "redischatter@talknotes.ai", "Redis Chatter")
    user, meeting = _seed_meeting_segments(db_session, "redischatter@talknotes.ai", "Redis Memory Sync")

    sess_resp = client.post(
        "/api/v1/chat/sessions",
        headers=headers,
        json={"title": "Temp Redis Session", "scope": "meeting", "meeting_id": str(meeting.id)},
    )
    assert sess_resp.status_code == 201
    session_id = sess_resp.json()["id"]

    observed_histories: list[list[dict[str, str]] | None] = []

    def _fake_rag(db, *, user, question, meeting_id=None, top_k=5, chat_history=None):
        observed_histories.append(chat_history)
        return chat_service.ChatAskResponse(
            answer=f"Grounded reply for: {question}",
            grounded=True,
            citations=[],
        )

    with patch("app.services.chat_service.answer_question_with_rag", side_effect=_fake_rag):
        r1 = client.post(
            f"/api/v1/chat/sessions/{session_id}/messages",
            headers=headers,
            json={"question": "What is our marketing budget?"},
        )
        assert r1.status_code == 200
        r2 = client.post(
            f"/api/v1/chat/sessions/{session_id}/messages",
            headers=headers,
            json={"question": "Can you repeat that amount?"},
        )
        assert r2.status_code == 200

    assert observed_histories[0] is None
    assert observed_histories[1] is not None
    assert observed_histories[1][0]["role"] == "user"
    assert "marketing budget" in observed_histories[1][0]["content"].lower()

    key = store._session_key(session_id)
    assert key in fake_redis.data
    assert fake_redis.data[key][1] == 86400

    # History endpoint reads cached messages cleanly from Redis store
    with patch.object(
        chat_service,
        "_load_db_session_messages",
        side_effect=AssertionError("DB fallback should not be needed on Redis cache hit"),
    ):
        hist_resp = client.get(f"/api/v1/chat/sessions/{session_id}/messages", headers=headers)
    assert hist_resp.status_code == 200
    assert len(hist_resp.json()) == 4

    # Deleting session clears the Redis temporary history key
    del_resp = client.delete(f"/api/v1/chat/sessions/{session_id}", headers=headers)
    assert del_resp.status_code == 200
    assert key not in fake_redis.data
