from app.ai import vector_store as vector_store_module
from app.ai.vector_store import QdrantVectorStore, get_vector_store
from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError


def test_qdrant_vector_store_upsert_query_and_delete(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "VECTOR_DB_PROVIDER", "qdrant")
    monkeypatch.setattr(settings, "QDRANT_URL", "https://example.qdrant.io")
    monkeypatch.setattr(settings, "QDRANT_API_KEY", "test-qdrant-key")
    monkeypatch.setattr(settings, "QDRANT_COLLECTION_NAME", "test_meetings")

    calls: list[tuple[str, str, dict | None]] = []
    collection_state = {"exists": False}

    class FakeResp:
        def __init__(self, status_code: int, payload: dict):
            self.status_code = status_code
            self._payload = payload
            self.text = str(payload)

        def json(self):
            return self._payload

    def fake_get(url, headers=None, timeout=None):
        calls.append(("GET", url, None))
        if not collection_state["exists"]:
            return FakeResp(404, {"status": "error"})
        return FakeResp(200, {"status": "ok", "result": {}})

    def fake_put(url, headers=None, json=None, timeout=None):
        calls.append(("PUT", url, json))
        if url.endswith("/collections/test_meetings"):
            collection_state["exists"] = True
            return FakeResp(200, {"result": True})
        return FakeResp(200, {"result": {"status": "completed"}})

    def fake_post(url, headers=None, json=None, timeout=None):
        calls.append(("POST", url, json))
        if url.endswith("/points/search"):
            return FakeResp(
                200,
                {
                    "result": [
                        {
                            "id": "uuid-1",
                            "score": 0.93,
                            "payload": {
                                "user_id": "user-1",
                                "meeting_id": "mtg-1",
                                "chunk_id": "mtg-1_chk_0000",
                                "segment_ids": "seg_001",
                                "text": "Approved $50,000 marketing budget.",
                            },
                        },
                        {
                            # Defense-in-depth: mismatched user_id must be filtered out
                            "id": "uuid-2",
                            "score": 0.99,
                            "payload": {
                                "user_id": "user-other",
                                "meeting_id": "mtg-2",
                                "chunk_id": "mtg-2_chk_0000",
                                "segment_ids": "seg_001",
                                "text": "Leaked secret.",
                            },
                        },
                    ]
                },
            )
        return FakeResp(200, {"result": {"status": "completed"}})

    monkeypatch.setattr(vector_store_module.httpx, "get", fake_get)
    monkeypatch.setattr(vector_store_module.httpx, "put", fake_put)
    monkeypatch.setattr(vector_store_module.httpx, "post", fake_post)

    store = QdrantVectorStore()
    assert isinstance(get_vector_store(), QdrantVectorStore)

    # Upsert auto-creates collection, indexes user_id & meeting_id, and upserts points
    store.upsert_chunks(
        ids=["mtg-1_chk_0000"],
        documents=["Approved $50,000 marketing budget."],
        embeddings=[[0.1, 0.2, 0.3]],
        metadatas=[
            {
                "user_id": "user-1",
                "meeting_id": "mtg-1",
                "segment_ids": "seg_001",
                "start_time": 12.0,
                "end_time": 18.0,
            }
        ],
    )

    put_urls = [u for m, u, _ in calls if m == "PUT"]
    assert any(u.endswith("/collections/test_meetings") for u in put_urls)
    assert any(u.endswith("/collections/test_meetings/index?wait=true") for u in put_urls)
    upsert_call = next(payload for m, u, payload in calls if m == "PUT" and "/points?" in u)
    assert upsert_call["points"][0]["payload"]["chunk_id"] == "mtg-1_chk_0000"
    assert upsert_call["points"][0]["payload"]["user_id"] == "user-1"

    # Query isolates user_id strictly
    hits = store.query_chunks(
        query_embedding=[0.1, 0.2, 0.3],
        user_id="user-1",
        meeting_id="mtg-1",
        top_k=5,
    )
    assert len(hits) == 1
    assert hits[0]["text"] == "Approved $50,000 marketing budget."
    assert hits[0]["metadata"]["segment_ids"] == "seg_001"
    assert hits[0]["score"] == 0.93

    # Delete scopes filter to both user_id and meeting_id
    store.delete_meeting_chunks(user_id="user-1", meeting_id="mtg-1")
    del_call = next(payload for m, u, payload in calls if m == "POST" and "/points/delete" in u)
    assert del_call["filter"]["must"] == [
        {"key": "user_id", "match": {"value": "user-1"}},
        {"key": "meeting_id", "match": {"value": "mtg-1"}},
    ]


def test_qdrant_missing_credentials_raises_503(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "VECTOR_DB_PROVIDER", "qdrant")
    monkeypatch.setattr(settings, "QDRANT_URL", "")
    monkeypatch.setattr(settings, "QDRANT_API_KEY", "")

    store = QdrantVectorStore()
    try:
        store.query_chunks([0.1, 0.2], user_id="u1")
        raise AssertionError("Expected ServiceUnavailableError")
    except ServiceUnavailableError as exc:
        assert exc.status_code == 503

