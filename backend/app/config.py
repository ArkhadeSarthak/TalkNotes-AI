from functools import lru_cache
from pathlib import Path
from typing import List

from pydantic import field_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BACKEND_DIR = Path(__file__).resolve().parent.parent


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=str(BACKEND_DIR / ".env"),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    APP_NAME: str = "TalkNotes AI"
    APP_ENV: str = "development"
    DEBUG: bool = True
    API_V1_PREFIX: str = "/api/v1"

    DATABASE_URL: str = "postgresql+psycopg://postgres:postgres@localhost:5432/talknotes"

    JWT_SECRET_KEY: str = "dev-only-change-in-production-talknotes-ai-secret-key-2026"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 30
    REFRESH_TOKEN_EXPIRE_DAYS: int = 7
    JWT_ALGORITHM: str = "HS256"
    GOOGLE_CLIENT_ID: str = ""

    REDIS_URL: str = "redis://localhost:6379/0"
    CELERY_BROKER_URL: str = "redis://localhost:6379/0"
    CELERY_RESULT_BACKEND: str = "redis://localhost:6379/1"
    CELERY_TASK_ALWAYS_EAGER: bool = False
    UPSTASH_REDIS_REST_URL: str = ""
    UPSTASH_REDIS_REST_TOKEN: str = ""
    CHAT_HISTORY_TTL_SECONDS: int = 86400

    # LLM configuration (gemini | ollama)
    LLM_PROVIDER: str = "gemini"
    GEMINI_API_KEY: str = ""
    GEMINI_MODEL: str = "gemini-2.5-flash"
    GEMINI_FALLBACK_MODELS: str = (
        "gemini-3.5-flash-lite,gemini-3.5-flash,gemini-3-flash-preview"
    )
    GEMINI_BASE_URL: str = "https://generativelanguage.googleapis.com/v1beta"
    GEMINI_TIMEOUT_SECONDS: int = 120

    OLLAMA_BASE_URL: str = "http://localhost:11434"
    OLLAMA_MODEL: str = "qwen2.5"
    OLLAMA_TIMEOUT_SECONDS: int = 120

    # STT configuration (Groq Whisper Large V3 Turbo)
    STT_PROVIDER: str = "groq"
    GROQ_API_KEY: str = ""
    GROQ_STT_URL: str = "https://api.groq.com/openai/v1/audio/transcriptions"
    GROQ_STT_MODEL: str = "whisper-large-v3-turbo"
    GROQ_STT_MAX_BYTES: int = 24 * 1024 * 1024  # Safe cap under Groq 25 MB upload limit
    GROQ_STT_CHUNK_TARGET_BYTES: int = 18 * 1024 * 1024

    # Live Voice Chat STT (Moonshine — isolated from Groq meeting transcription)
    LIVE_STT_PROVIDER: str = "moonshine"
    MOONSHINE_MODEL: str = "small-streaming"
    MOONSHINE_DEVICE: str = "cpu"

    # TTS configuration (Cartesia Sonic default; Pocket TTS alternative for Live Voice Chat)
    LIVE_TTS_PROVIDER: str = "cartesia"
    TTS_PROVIDER: str = "cartesia"
    CARTESIA_API_KEY: str = ""
    CARTESIA_VOICE_ID: str = "3945925b-9143-4b7d-9ab5-cc4878001106"
    CARTESIA_MODEL_ID: str = "sonic-3.6"
    CARTESIA_BASE_URL: str = "https://api.cartesia.ai"
    CARTESIA_API_VERSION: str = "2025-04-16"
    POCKET_TTS_MODEL: str = "english"
    POCKET_TTS_VOICE: str = "alba"
    POCKET_TTS_DEVICE: str = "cpu"

    EMBEDDING_MODEL_NAME: str = "BAAI/bge-base-en-v1.5"
    VECTOR_DB_PROVIDER: str = "qdrant"
    QDRANT_URL: str = ""
    QDRANT_API_KEY: str = ""
    QDRANT_COLLECTION_NAME: str = "meeting_transcript_embeddings"
    QDRANT_VECTOR_SIZE: int = 768
    CHROMA_PERSIST_DIRECTORY: str = "./chroma_data"
    CHROMA_COLLECTION_NAME: str = "meeting_transcript_embeddings"

    PYANNOTE_ENABLED: bool = False
    DIARIZATION_ENABLED: bool = True
    HUGGINGFACE_TOKEN: str = ""

    AUDIO_STORAGE_PATH: str = "./storage/audio"
    EXPORT_STORAGE_PATH: str = "./storage/exports"
    MAX_AUDIO_SIZE_MB: int = 100

    CLOUDINARY_CLOUD_NAME: str = ""
    CLOUDINARY_API_KEY: str = ""
    CLOUDINARY_API_SECRET: str = ""
    CLOUDINARY_FOLDER: str = "talknotes/avatars"

    FRONTEND_URL: str = "http://localhost:5173"
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    @property
    def upstash_redis_configured(self) -> bool:
        return bool(
            self.UPSTASH_REDIS_REST_URL.strip() and self.UPSTASH_REDIS_REST_TOKEN.strip()
        )

    @property
    def groq_configured(self) -> bool:
        return bool(self.GROQ_API_KEY.strip() and self.GROQ_STT_MODEL.strip())

    @property
    def cartesia_configured(self) -> bool:
        return bool(self.CARTESIA_API_KEY.strip() and self.CARTESIA_VOICE_ID.strip())

    @property
    def moonshine_configured(self) -> bool:
        import importlib.util

        return importlib.util.find_spec("moonshine_voice") is not None

    @property
    def pocket_tts_configured(self) -> bool:
        import importlib.util

        return importlib.util.find_spec("pocket_tts") is not None

    @property
    def gemini_configured(self) -> bool:
        return bool(self.GEMINI_API_KEY.strip() and self.GEMINI_MODEL.strip())

    @property
    def active_llm_model(self) -> str:
        if self.LLM_PROVIDER.strip().lower() == "gemini":
            return self.GEMINI_MODEL.strip() or "gemini-2.5-flash"
        return self.OLLAMA_MODEL

    @property
    def qdrant_configured(self) -> bool:
        return bool(self.QDRANT_URL.strip() and self.QDRANT_API_KEY.strip())

    @property
    def cloudinary_configured(self) -> bool:
        return bool(
            self.CLOUDINARY_CLOUD_NAME.strip()
            and self.CLOUDINARY_API_KEY.strip()
            and self.CLOUDINARY_API_SECRET.strip()
        )

    @field_validator("DATABASE_URL", mode="before")
    @classmethod
    def _normalize_db_url(cls, v: object) -> str:
        url = str(v).strip()
        if url.startswith("postgresql://"):
            return url.replace("postgresql://", "postgresql+psycopg://", 1)
        if url.startswith("postgres://"):
            return url.replace("postgres://", "postgresql+psycopg://", 1)
        return url

    @field_validator("CORS_ORIGINS", mode="before")
    @classmethod
    def _coerce_cors(cls, v: object) -> str:
        if isinstance(v, list):
            return ",".join(str(x) for x in v)
        return str(v)

    @property
    def cors_origin_list(self) -> List[str]:
        origins = [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]
        if self.FRONTEND_URL and self.FRONTEND_URL not in origins:
            origins.append(self.FRONTEND_URL)
        return origins

    def resolve_path(self, raw_path: str) -> Path:
        p = Path(raw_path)
        return p if p.is_absolute() else (BACKEND_DIR / p).resolve()

    @property
    def audio_dir(self) -> Path:
        path = self.resolve_path(self.AUDIO_STORAGE_PATH)
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def export_dir(self) -> Path:
        path = self.resolve_path(self.EXPORT_STORAGE_PATH)
        path.mkdir(parents=True, exist_ok=True)
        return path

    @property
    def chroma_dir(self) -> Path:
        path = self.resolve_path(self.CHROMA_PERSIST_DIRECTORY)
        path.mkdir(parents=True, exist_ok=True)
        return path


@lru_cache
def get_settings() -> Settings:
    return Settings()
