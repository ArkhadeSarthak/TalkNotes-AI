import importlib.util
import logging
import uuid
from threading import Lock
from typing import Any

import httpx

from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError

logger = logging.getLogger(__name__)


_ORIGINAL_HTTPX_GET = httpx.get
_ORIGINAL_HTTPX_PUT = httpx.put
_ORIGINAL_HTTPX_POST = httpx.post


def _qdrant_point_id(chunk_id: str) -> str:
    """Convert an arbitrary chunk_id string into a deterministic UUID required by Qdrant."""
    return str(uuid.uuid5(uuid.NAMESPACE_URL, f"talknotes:{chunk_id}"))


class QdrantVectorStore:
    """Qdrant Cloud / REST vector store enforcing strict user_id and meeting_id isolation."""

    def __init__(self) -> None:
        self._lock = Lock()
        self._client_lock = Lock()
        self._initialized_key: tuple[str, str] | None = None
        self._client: httpx.Client | None = None

    def _get_client(self) -> httpx.Client:
        if self._client is not None:
            return self._client
        with self._client_lock:
            if self._client is None:
                self._client = httpx.Client(timeout=20.0)
        return self._client

    def _http_get(self, url: str, *, headers: dict[str, str], timeout: float) -> httpx.Response:
        if httpx.get is not _ORIGINAL_HTTPX_GET:
            return httpx.get(url, headers=headers, timeout=timeout)
        return self._get_client().get(url, headers=headers, timeout=timeout)

    def _http_put(
        self, url: str, *, headers: dict[str, str], json: dict[str, Any], timeout: float
    ) -> httpx.Response:
        if httpx.put is not _ORIGINAL_HTTPX_PUT:
            return httpx.put(url, headers=headers, json=json, timeout=timeout)
        return self._get_client().put(url, headers=headers, json=json, timeout=timeout)

    def _http_post(
        self, url: str, *, headers: dict[str, str], json: dict[str, Any], timeout: float
    ) -> httpx.Response:
        if httpx.post is not _ORIGINAL_HTTPX_POST:
            return httpx.post(url, headers=headers, json=json, timeout=timeout)
        return self._get_client().post(url, headers=headers, json=json, timeout=timeout)

    def warm_up(self) -> None:
        if self.is_configured():
            self._ensure_collection(create_if_missing=False)

    @staticmethod
    def is_configured() -> bool:
        return get_settings().qdrant_configured

    @staticmethod
    def _headers() -> dict[str, str]:
        settings = get_settings()
        return {
            "api-key": settings.QDRANT_API_KEY.strip(),
            "Content-Type": "application/json",
        }

    @staticmethod
    def _base_and_collection() -> tuple[str, str]:
        settings = get_settings()
        base = settings.QDRANT_URL.strip().rstrip("/")
        collection = settings.QDRANT_COLLECTION_NAME.strip() or "meeting_transcript_embeddings"
        return base, collection

    def _require_configured(self) -> tuple[str, str]:
        settings = get_settings()
        if not settings.qdrant_configured:
            raise ServiceUnavailableError(
                "Qdrant vector database is not configured. "
                "Set QDRANT_URL and QDRANT_API_KEY in backend/.env."
            )
        return self._base_and_collection()

    def _ensure_payload_indexes(self, base: str, collection: str, headers: dict[str, str]) -> None:
        for field_name in ("user_id", "meeting_id"):
            resp = self._http_put(
                f"{base}/collections/{collection}/index?wait=true",
                headers=headers,
                json={"field_name": field_name, "field_schema": "keyword"},
                timeout=15.0,
            )
            if resp.status_code >= 400 and resp.status_code != 409:
                logger.warning(
                    "Qdrant index creation warning for %s.%s (%s): %s",
                    collection,
                    field_name,
                    resp.status_code,
                    resp.text[:200],
                )

    def _ensure_collection(
        self, vector_size: int | None = None, *, create_if_missing: bool = True
    ) -> bool:
        """Ensure target collection and keyword indexes exist. Returns False if missing and not created."""
        base, collection = self._require_configured()
        key = (base, collection)
        if self._initialized_key == key:
            return True

        with self._lock:
            if self._initialized_key == key:
                return True
            headers = self._headers()
            try:
                info_resp = self._http_get(
                    f"{base}/collections/{collection}",
                    headers=headers,
                    timeout=15.0,
                )
            except httpx.HTTPError as exc:
                raise ServiceUnavailableError("Unable to reach Qdrant cluster.") from exc

            if info_resp.status_code == 404:
                if not create_if_missing:
                    return False
                size = vector_size or get_settings().QDRANT_VECTOR_SIZE
                try:
                    create_resp = self._http_put(
                        f"{base}/collections/{collection}",
                        headers=headers,
                        json={"vectors": {"size": int(size), "distance": "Cosine"}},
                        timeout=15.0,
                    )
                except httpx.HTTPError as exc:
                    raise ServiceUnavailableError("Unable to create Qdrant collection.") from exc
                if create_resp.status_code >= 400:
                    raise ServiceUnavailableError(
                        f"Failed to create Qdrant collection ({create_resp.status_code})."
                    )
                self._ensure_payload_indexes(base, collection, headers)
            elif info_resp.status_code >= 400:
                raise ServiceUnavailableError(
                    f"Qdrant collection inspection failed ({info_resp.status_code})."
                )
            elif create_if_missing:
                payload_schema = (info_resp.json().get("result") or {}).get("payload_schema") or {}
                if not {"user_id", "meeting_id"}.issubset(payload_schema.keys()):
                    self._ensure_payload_indexes(base, collection, headers)

            self._initialized_key = key
            return True

    def upsert_chunks(
        self,
        ids: list[str],
        documents: list[str],
        embeddings: list[list[float]],
        metadatas: list[dict[str, Any]],
    ) -> None:
        if not ids:
            return
        base, collection = self._require_configured()
        self._ensure_collection(vector_size=len(embeddings[0]), create_if_missing=True)
        headers = self._headers()

        points = []
        for chunk_id, doc, emb, meta in zip(ids, documents, embeddings, metadatas):
            payload = {
                **meta,
                "user_id": str(meta.get("user_id", "")),
                "meeting_id": str(meta.get("meeting_id", "")),
                "chunk_id": str(chunk_id),
                "text": doc,
            }
            points.append(
                {
                    "id": _qdrant_point_id(str(chunk_id)),
                    "vector": [float(v) for v in emb],
                    "payload": payload,
                }
            )

        batch_size = 100
        for start in range(0, len(points), batch_size):
            batch = points[start : start + batch_size]
            try:
                resp = self._http_put(
                    f"{base}/collections/{collection}/points?wait=true",
                    headers=headers,
                    json={"points": batch},
                    timeout=30.0,
                )
            except httpx.HTTPError as exc:
                raise ServiceUnavailableError("Failed to upsert vectors to Qdrant.") from exc
            if resp.status_code >= 400:
                raise ServiceUnavailableError(
                    f"Qdrant upsert failed ({resp.status_code}): {resp.text[:200]}"
                )

    def delete_meeting_chunks(self, user_id: str, meeting_id: str) -> None:
        if not self.is_configured():
            return
        base, collection = self._base_and_collection()
        if not self._ensure_collection(create_if_missing=False):
            return
        headers = self._headers()
        try:
            resp = self._http_post(
                f"{base}/collections/{collection}/points/delete?wait=true",
                headers=headers,
                json={
                    "filter": {
                        "must": [
                            {"key": "user_id", "match": {"value": str(user_id)}},
                            {"key": "meeting_id", "match": {"value": str(meeting_id)}},
                        ]
                    }
                },
                timeout=15.0,
            )
            if resp.status_code >= 400:
                logger.warning("Qdrant delete warning (%s): %s", resp.status_code, resp.text[:200])
        except httpx.HTTPError as exc:
            logger.warning("Qdrant delete request error: %s", exc)

    def query_chunks(
        self,
        query_embedding: list[float],
        user_id: str,
        meeting_id: str | None = None,
        top_k: int = 5,
    ) -> list[dict[str, Any]]:
        base, collection = self._require_configured()
        if not self._ensure_collection(vector_size=len(query_embedding), create_if_missing=False):
            return []

        must_filters: list[dict[str, Any]] = [{"key": "user_id", "match": {"value": str(user_id)}}]
        if meeting_id:
            must_filters.append({"key": "meeting_id", "match": {"value": str(meeting_id)}})

        try:
            resp = self._http_post(
                f"{base}/collections/{collection}/points/search",
                headers=self._headers(),
                json={
                    "vector": [float(v) for v in query_embedding],
                    "filter": {"must": must_filters},
                    "limit": int(top_k),
                    "with_payload": True,
                },
                timeout=20.0,
            )
        except httpx.HTTPError as exc:
            raise ServiceUnavailableError("Unable to query Qdrant vector database.") from exc

        if resp.status_code == 404:
            return []
        if resp.status_code >= 400:
            raise ServiceUnavailableError(
                f"Qdrant search failed ({resp.status_code}): {resp.text[:200]}"
            )

        results = resp.json().get("result") or []
        items: list[dict[str, Any]] = []
        for hit in results:
            payload = hit.get("payload") or {}
            if str(payload.get("user_id")) != str(user_id):
                continue
            meta = {k: v for k, v in payload.items() if k != "text"}
            items.append(
                {
                    "text": payload.get("text", ""),
                    "metadata": meta,
                    "score": max(0.0, float(hit.get("score", 0.0))),
                }
            )
        return items


class ChromaVectorStore:
    """ChromaDB vector store enforcing strict user_id (and optional meeting_id) isolation."""

    def __init__(self) -> None:
        self._client = None
        self._collection = None
        self._lock = Lock()

    @staticmethod
    def package_installed() -> bool:
        return importlib.util.find_spec("chromadb") is not None

    def _get_collection(self):
        if self._collection is not None:
            return self._collection
        with self._lock:
            if self._collection is not None:
                return self._collection
            if not self.package_installed():
                raise ServiceUnavailableError(
                    "chromadb is not installed. Install backend/requirements.txt "
                    "to enable local Chroma vector retrieval, or configure Qdrant."
                )
            import chromadb  # type: ignore

            settings = get_settings()
            self._client = chromadb.PersistentClient(path=str(settings.chroma_dir))
            self._collection = self._client.get_or_create_collection(
                name=settings.CHROMA_COLLECTION_NAME,
                metadata={"hnsw:space": "cosine"},
            )
            return self._collection

    def upsert_chunks(
        self,
        ids: list[str],
        documents: list[str],
        embeddings: list[list[float]],
        metadatas: list[dict[str, Any]],
    ) -> None:
        if not ids:
            return
        collection = self._get_collection()
        collection.upsert(ids=ids, documents=documents, embeddings=embeddings, metadatas=metadatas)

    def delete_meeting_chunks(self, user_id: str, meeting_id: str) -> None:
        if not self.package_installed():
            return
        collection = self._get_collection()
        collection.delete(where={"$and": [{"user_id": user_id}, {"meeting_id": meeting_id}]})

    def query_chunks(
        self,
        query_embedding: list[float],
        user_id: str,
        meeting_id: str | None = None,
        top_k: int = 5,
    ) -> list[dict[str, Any]]:
        collection = self._get_collection()
        where: dict[str, Any] = (
            {"$and": [{"user_id": user_id}, {"meeting_id": meeting_id}]}
            if meeting_id
            else {"user_id": user_id}
        )
        res = collection.query(
            query_embeddings=[query_embedding],
            n_results=top_k,
            where=where,
            include=["documents", "metadatas", "distances"],
        )
        docs = (res.get("documents") or [[]])[0]
        metas = (res.get("metadatas") or [[]])[0]
        dists = (res.get("distances") or [[]])[0]
        items: list[dict[str, Any]] = []
        for doc, meta, dist in zip(docs, metas, dists):
            if str(meta.get("user_id")) != str(user_id):
                continue
            items.append(
                {
                    "text": doc,
                    "metadata": meta,
                    "score": max(0.0, 1.0 - float(dist)),
                }
            )
        return items


_qdrant_singleton: QdrantVectorStore | None = None
_chroma_singleton: ChromaVectorStore | None = None


def get_vector_store() -> QdrantVectorStore | ChromaVectorStore:
    global _qdrant_singleton, _chroma_singleton
    settings = get_settings()
    provider = settings.VECTOR_DB_PROVIDER.strip().lower()
    if provider == "chroma":
        if _chroma_singleton is None:
            _chroma_singleton = ChromaVectorStore()
        return _chroma_singleton
    if _qdrant_singleton is None:
        _qdrant_singleton = QdrantVectorStore()
    return _qdrant_singleton
