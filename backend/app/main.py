from fastapi import Depends, FastAPI
from fastapi.middleware.cors import CORSMiddleware
from sqlalchemy import text
from sqlalchemy.orm import Session

from app.ai.diarization import PyannoteDiarizationProvider
from app.ai.embeddings import EmbeddingProvider
from app.ai.llm import get_llm_client
from app.ai.stt import InworldSTTProvider
from app.ai.tts import InworldTTSProvider, PiperTTSProvider
from app.ai.vector_store import ChromaVectorStore
from app.ai.whisper import FasterWhisperProvider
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
        "inworld_stt": "configured" if InworldSTTProvider.is_configured() else "not_configured",
        "faster_whisper": "installed" if FasterWhisperProvider.package_installed() else "not_installed",
        "pyannote": "configured" if PyannoteDiarizationProvider.is_configured() else "disabled_or_missing",
        "ollama": "reachable" if get_llm_client().is_available() else "unreachable",
        "sentence_transformers": "installed" if EmbeddingProvider.package_installed() else "not_installed",
        "chromadb": "installed" if ChromaVectorStore.package_installed() else "not_installed",
        "tts_provider": settings.TTS_PROVIDER,
        "inworld_tts": "configured" if InworldTTSProvider.is_available() else "not_configured",
        "piper_tts": "configured" if PiperTTSProvider.is_available() else "not_configured",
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
