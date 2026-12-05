from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.ai.diarization import AcousticDiarizationProvider, PyannoteDiarizationProvider
from app.ai.embeddings import EmbeddingProvider
from app.ai.llm import get_llm_client
from app.ai.stt import GroqSTTProvider
from app.ai.tts import CartesiaTTSProvider
from app.ai.vector_store import ChromaVectorStore
from app.api.v1.router import api_router
from app.config import get_settings
from app.core.logging import setup_logging
from app.database import get_db
from app.schemas.common import HealthResponse
from app.utils.audio_chunking import ffmpeg_available

settings = get_settings()
setup_logging(settings.DEBUG)

app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origin_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(api_router, prefix=settings.API_V1_PREFIX)


def _check_dependencies(db: Session) -> dict[str, str]:
    db_status = "ok"
    try:
        db.execute(text("SELECT 1"))
    except Exception:
        db_status = "unreachable"

    return {
        "database": db_status,
        "ffmpeg": "available" if ffmpeg_available() else "missing",
        "stt_provider": settings.STT_PROVIDER,
        "groq_stt": "configured" if GroqSTTProvider.is_configured() else "not_configured",
        "pyannote": "configured" if PyannoteDiarizationProvider.is_configured() else "disabled_or_missing",
        "diarization": (
            "pyannote"
            if PyannoteDiarizationProvider.is_configured()
            else ("acoustic_fallback" if AcousticDiarizationProvider.is_available() else "disabled")
        ),
        "llm_provider": settings.LLM_PROVIDER,
        "gemini": "configured" if settings.gemini_configured else "not_configured",
        "ollama": "reachable" if get_llm_client().is_available() and settings.LLM_PROVIDER.lower() == "ollama" else ("configured_fallback" if settings.LLM_PROVIDER.lower() == "gemini" else "unreachable"),
        "sentence_transformers": "installed" if EmbeddingProvider.package_installed() else "not_installed",
        "vector_db_provider": settings.VECTOR_DB_PROVIDER,
        "qdrant": "configured" if settings.qdrant_configured else "not_configured",
        "chromadb": "installed" if ChromaVectorStore.package_installed() else "not_installed",
        "tts_provider": settings.TTS_PROVIDER,
        "cartesia_tts": "configured" if CartesiaTTSProvider.is_available() else "not_configured",
        "cloudinary": "configured" if settings.cloudinary_configured else "not_configured",
    }


@app.get("/health", response_model=HealthResponse, tags=["Health"])
@app.get(f"{settings.API_V1_PREFIX}/health", response_model=HealthResponse, tags=["Health"])
def health_check(db: Session = Depends(get_db)):
    deps = _check_dependencies(db)
    return HealthResponse(
        status="ok" if deps["database"] == "ok" else "degraded",
        app=settings.APP_NAME,
        environment=settings.APP_ENV,
        dependencies=deps,
    )
