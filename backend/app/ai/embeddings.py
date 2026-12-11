import importlib.util
import logging
from collections import OrderedDict
from threading import Lock

from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError

logger = logging.getLogger(__name__)


class EmbeddingProvider:
    """Lazy-loaded (or startup-preloaded) SentenceTransformers embedding provider."""

    def __init__(self) -> None:
        self._model = None
        self._lock = Lock()
        self._query_cache: OrderedDict[str, list[float]] = OrderedDict()
        self._cache_lock = Lock()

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
                    "sentence-transformers is not installed. Install backend/requirements.txt "
                    "to enable local vector embeddings."
                )
            from sentence_transformers import SentenceTransformer  # type: ignore

            settings = get_settings()
            # Try locally cached weights first to avoid slow HuggingFace Hub metadata HTTP checks.
            try:
                self._model = SentenceTransformer(settings.EMBEDDING_MODEL_NAME, local_files_only=True)
            except Exception as exc:
                logger.info(
                    "Local SentenceTransformer cache miss for %s (%s); downloading from Hub.",
                    settings.EMBEDDING_MODEL_NAME,
                    exc,
                )
                self._model = SentenceTransformer(settings.EMBEDDING_MODEL_NAME)
            return self._model

    def preload(self) -> None:
        if self.package_installed():
            self._get_model()

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        model = self._get_model()
        vectors = model.encode(texts, normalize_embeddings=True)
        return [vec.tolist() for vec in vectors]

    def embed_query(self, text: str) -> list[float]:
        key = (text or "").strip()
        with self._cache_lock:
            cached = self._query_cache.get(key)
            if cached is not None:
                self._query_cache.move_to_end(key)
                return list(cached)

        vec = self.embed_texts([text])[0]
        with self._cache_lock:
            self._query_cache[key] = list(vec)
            if len(self._query_cache) > 256:
                self._query_cache.popitem(last=False)
        return vec


_embedding_singleton: EmbeddingProvider | None = None


def get_embedding_provider() -> EmbeddingProvider:
    global _embedding_singleton
    if _embedding_singleton is None:
        _embedding_singleton = EmbeddingProvider()
    return _embedding_singleton

