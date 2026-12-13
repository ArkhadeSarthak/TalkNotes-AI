import logging
from contextlib import asynccontextmanager
from threading import Thread

from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.ai.diarization import AcousticDiarizationProvider, PyannoteDiarizationProvider
from app.ai.embeddings import EmbeddingProvider, get_embedding_provider
from app.ai.llm import get_llm_client
from app.ai.stt import GroqSTTProvider
from app.ai.tts import CartesiaTTSProvider
from app.ai.vector_store import ChromaVectorStore, QdrantVectorStore, get_vector_store
from app.api.v1.router import api_router
from app.config import get_settings
from app.core.logging import setup_logging
from app.database import SessionLocal, get_db
from app.schemas.common import HealthResponse
from app.services.speech.speech_manager import get_live_speech_manager
from app.utils.audio_chunking import ffmpeg_available

settings = get_settings()
setup_logging(settings.DEBUG)
logger = logging.getLogger(__name__)


def _warmup_runtime_clients() -> None:
    """Pre-warm heavy ML models, vector connection pool, and DB pool in the background."""
    try:
        db = SessionLocal()
        try:
            db.execute(text("SELECT 1"))
        finally:
            db.close()
    except Exception as exc:
        logger.debug("Startup DB warmup skipped: %s", exc)

    try:
        get_embedding_provider().preload()
    except Exception as exc:
        logger.debug("Startup embedding warmup skipped: %s", exc)

    try:
        store = get_vector_store()
        if isinstance(store, QdrantVectorStore):
            store.warm_up()
    except Exception as exc:
        logger.debug("Startup vector store warmup skipped: %s", exc)

    try:
        get_live_speech_manager().preload()
    except Exception as exc:
        logger.debug("Startup live speech warmup skipped: %s", exc)


@asynccontextmanager
async def lifespan(_app: FastAPI):
    if settings.APP_ENV != "test":
        Thread(target=_warmup_runtime_clients, name="talknotes-warmup", daemon=True).start()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    version="1.0.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "https://talknotes-ai-team.vercel.app",
        "http://localhost:5173",
        "https://talknotes-ai.vercel.app"
    ],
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
        "fastembed": "installed" if EmbeddingProvider.package_installed() else "not_installed",
        "vector_db_provider": settings.VECTOR_DB_PROVIDER,
        "qdrant": "configured" if settings.qdrant_configured else "not_configured",
        "chromadb": "installed" if ChromaVectorStore.package_installed() else "not_installed",
        "tts_provider": settings.LIVE_TTS_PROVIDER,
        "live_stt_provider": settings.LIVE_STT_PROVIDER,
        "moonshine_stt": "installed" if settings.moonshine_configured else "not_installed",
        "cartesia_tts": "configured" if CartesiaTTSProvider.is_available() else "not_configured",
        "pocket_tts": "installed" if settings.pocket_tts_configured else "not_installed",
        "upstash_redis": "configured" if settings.upstash_redis_configured else "not_configured",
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
