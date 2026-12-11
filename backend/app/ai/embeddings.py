import importlib.util
import logging
from collections import OrderedDict
from threading import Lock

from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError

logger = logging.getLogger(__name__)

_MODEL_ALIASES: dict[str, str] = {
    "all-minilm-l6-v2": "sentence-transformers/all-MiniLM-L6-v2",
}


class EmbeddingProvider:
    """Lazy-loaded (or startup-preloaded) FastEmbed TextEmbedding provider."""

    def __init__(self) -> None:
        self._model = None
        self._lock = Lock()
        self._query_cache: OrderedDict[str, list[float]] = OrderedDict()
        self._cache_lock = Lock()

    @staticmethod
    def package_installed() -> bool:
        return importlib.util.find_spec("fastembed") is not None

    @staticmethod
    def _resolve_model_name(configured_name: str) -> str:
        name = (configured_name or "").strip() or "BAAI/bge-small-en-v1.5"
        return _MODEL_ALIASES.get(name.lower(), name)

    def _get_model(self):
        if self._model is not None:
            return self._model
        with self._lock:
            if self._model is not None:
                return self._model
            if not self.package_installed():
                raise ServiceUnavailableError(
                    "fastembed is not installed. Install backend/requirements.txt "
                    "to enable lightweight vector embeddings."
                )
            from fastembed import TextEmbedding  # type: ignore

            settings = get_settings()
            model_name = self._resolve_model_name(settings.EMBEDDING_MODEL_NAME)
            # Try locally cached ONNX weights first to avoid HuggingFace Hub network checks.
            try:
                self._model = TextEmbedding(model_name=model_name, local_files_only=True)
            except Exception as exc:
                logger.info(
                    "Local FastEmbed cache miss for %s (%s); downloading from Hub.",
                    model_name,
                    exc,
                )
                self._model = TextEmbedding(model_name=model_name)
            return self._model

    def preload(self) -> None:
        if self.package_installed():
            self._get_model()

    def embed_texts(self, texts: list[str]) -> list[list[float]]:
        if not texts:
            return []
        model = self._get_model()
        vectors = model.embed(texts)
        return [vec.tolist() if hasattr(vec, "tolist") else list(vec) for vec in vectors]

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

