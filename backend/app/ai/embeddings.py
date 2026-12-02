import importlib.util
from threading import Lock

from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError


class EmbeddingProvider:
    """Lazy-loaded SentenceTransformers embedding provider."""

    def __init__(self) -> None:
        self._model = None
        self._lock = Lock()

    @staticmethod
    def package_installed() -> bool:
        return importlib.util.find_spec("sentence_transformers") is not None

    def _get_model(self):
        if self._model is not None:
            return self._model
        with self._lock:
            if self._model is not None:
                return self._model
            if not self.package_installed():
                raise ServiceUnavailableError(
                    "sentence-transformers is not installed. Install backend/requirements-ai.txt "
                    "to enable local vector embeddings."
                )
            from sentence_transformers import SentenceTransformer  # type: ignore

            settings = get_settings()
            self._model = SentenceTransformer(settings.EMBEDDING_MODEL_NAME)
            return self._model

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        model = self._get_model()
        vectors = model.encode(texts, normalize_embeddings=True)
        return [vec.tolist() for vec in vectors]


_embedding_singleton: EmbeddingProvider | None = None


def get_embedding_provider() -> EmbeddingProvider:
    global _embedding_singleton
    if _embedding_singleton is None:
        _embedding_singleton = EmbeddingProvider()
    return _embedding_singleton

