import numpy as np

from app.ai.embeddings import EmbeddingProvider
from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError


def test_fastembed_provider_local_cache_and_query_cache(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "EMBEDDING_MODEL_NAME", "BAAI/bge-base-en-v1.5")

    calls: list[dict] = []

    class FakeTextEmbedding:
        def __init__(self, model_name: str, local_files_only: bool = False):
            calls.append({"model_name": model_name, "local_files_only": local_files_only})
            if local_files_only:
                raise RuntimeError("not cached locally yet")

        def embed(self, texts: list[str]):
            return [np.array([0.1, 0.2, 0.3], dtype=np.float32) for _ in texts]

    import fastembed  # type: ignore

    monkeypatch.setattr(fastembed, "TextEmbedding", FakeTextEmbedding)

    provider = EmbeddingProvider()
    doc_vecs = provider.embed_texts(["Chunk one", "Chunk two"])
    assert len(doc_vecs) == 2
    assert len(doc_vecs[0]) == 3
    # First tried local_files_only=True, then fell back to download
    assert calls[0] == {"model_name": "BAAI/bge-base-en-v1.5", "local_files_only": True}
    assert calls[1] == {"model_name": "BAAI/bge-base-en-v1.5", "local_files_only": False}

    embed_call_count = {"n": 0}
    orig_embed_texts = provider.embed_texts

    def counting_embed_texts(texts: list[str]):
        embed_call_count["n"] += 1
        return orig_embed_texts(texts)

    monkeypatch.setattr(provider, "embed_texts", counting_embed_texts)
    q1 = provider.embed_query("What budget was discussed?")
    q2 = provider.embed_query("What budget was discussed?")
    assert q1 == q2
    assert embed_call_count["n"] == 1  # Second call hit query cache


def test_fastembed_missing_package_raises_503(monkeypatch):
    provider = EmbeddingProvider()
    monkeypatch.setattr(EmbeddingProvider, "package_installed", staticmethod(lambda: False))

    try:
        provider.embed_texts(["hello"])
        raise AssertionError("Expected ServiceUnavailableError")
    except ServiceUnavailableError as exc:
        assert exc.status_code == 503
