import importlib.util
from threading import Lock
from typing import Any

from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError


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
                    "chromadb is not installed. Install backend/requirements-ai.txt "
                    "to enable semantic vector retrieval."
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
            # Defense-in-depth check: verify user_id matches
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


_vector_store_singleton: ChromaVectorStore | None = None


def get_vector_store() -> ChromaVectorStore:
    global _vector_store_singleton
    if _vector_store_singleton is None:
        _vector_store_singleton = ChromaVectorStore()
    return _vector_store_singleton

