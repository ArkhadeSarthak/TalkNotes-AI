# TalkNotes AI — Backend API & Local AI Pipeline

Modular FastAPI backend for **TalkNotes AI**, providing PostgreSQL persistence, Argon2 + JWT & Google OAuth authentication, audio validation & frame-aware chunking, **Groq Whisper Large V3 Turbo STT**, lightweight acoustic speaker diarization, **Gemini** / Ollama LLM synthesis, **FastEmbed (`BAAI/bge-base-en-v1.5`)** embeddings + **Qdrant Cloud** grounded RAG, **Upstash Redis** temporary chat history, **Cartesia (`sonic-3.6`) TTS**, Celery background workers, and ReportLab PDF exports.

---

## Architecture Overview

- `app/main.py` — FastAPI application, CORS, structured logging, `/health` dependency diagnostics.
- `app/api/v1/` — Versioned HTTP routers (`auth`, `users`, `meetings`, `transcripts`, `summaries`, `action_items`, `decisions`, `chat`, `voice`, `search`, `jobs`, `exports`).
- `app/models/` — SQLAlchemy 2.x models (`users`, `refresh_tokens`, `password_reset_tokens`, `meetings`, `audio_files`, `processing_jobs`, `speakers`, `transcript_segments`, `summaries`, `action_items`, `decisions`, `chat_sessions`, `chat_messages`, `exports`).
- `app/services/` — Business logic isolated from HTTP controllers, including modular `speech/` (`stt/moonshine_stt.py`, `tts/cartesia_tts.py`, `tts/pocket_tts.py`, `speech_manager.py`, `audio_utils.py`) dedicated exclusively to Live Voice Chat.
- `app/ai/` — Core pipeline AI providers (`stt.py` Groq Whisper Large V3 Turbo for meeting transcription, `tts.py` Cartesia Sonic TTS, `diarization.py`, `llm.py` Gemini/Ollama, `embeddings.py`, `vector_store.py` Qdrant/Chroma) + Pydantic JSON schemas & prompts.
- `app/workers/` — Celery tasks (`celery_app.py`, `tasks.py`) for asynchronous audio ingestion and AI pipelines.
- `migrations/` — Alembic database migrations (`20261202_0001_initial_schema.py`, `20261202_0002_add_user_avatar_columns.py`).

---

## 1. Local Setup (Python `.venv`)

### Prerequisites
- Python **3.10+**
- **PostgreSQL 16+** or **Neon PostgreSQL** (`DATABASE_URL` accepts `postgresql://...` or `postgresql+psycopg://...`)
- **Upstash Redis** (`UPSTASH_REDIS_REST_URL`, `UPSTASH_REDIS_REST_TOKEN`) for temporary session chat history, and optionally **Redis 7+** for non-eager Celery workers (set `CELERY_TASK_ALWAYS_EAGER=true` for single-process execution without a local Redis broker)
- **FFmpeg** (`ffmpeg` and `ffprobe` on `PATH` for non-MP3/WAV container splitting)
- **Groq Whisper Large V3 Turbo STT** (`STT_PROVIDER=groq`, `GROQ_API_KEY`, `GROQ_STT_MODEL=whisper-large-v3-turbo`)
- **Live Voice Chat Speech (`Moonshine STT` + `Cartesia Sonic` default / `Pocket TTS` alternative)**:
  - **Moonshine STT**: Installed via `moonshine-voice>=0.1.6`; runs locally via ONNX (`MOONSHINE_MODEL=small-streaming`, `MOONSHINE_DEVICE=cpu`), supporting streaming WebSocket (`/api/v1/voice/live/stt`) and WAV upload transcription (`/api/v1/voice/transcribe`, `/api/v1/voice/ask`). Strictly isolated from Groq meeting transcription.
  - **Cartesia Sonic TTS** (default): Configured with `LIVE_TTS_PROVIDER=cartesia`, `CARTESIA_API_KEY`, `CARTESIA_VOICE_ID`, `CARTESIA_MODEL_ID=sonic-3.6`.
  - **Pocket TTS** (CPU alternative): Installed via `pocket-tts>=4.0.1` (requires PyTorch `>=2.5.0`, runs on CPU via `POCKET_TTS_MODEL=english`, `POCKET_TTS_VOICE=alba`, `POCKET_TTS_DEVICE=cpu`). Switchable per request in Live Voice Chat via the UI dropdown or `tts_provider="pocket"`, without affecting Cartesia defaults or meeting audio summaries.
- **FastEmbed Embeddings** (`EMBEDDING_MODEL_NAME=BAAI/bge-base-en-v1.5`)
- **Qdrant Cloud** (`VECTOR_DB_PROVIDER=qdrant`, `QDRANT_URL`, `QDRANT_API_KEY`, `QDRANT_COLLECTION_NAME`, `QDRANT_VECTOR_SIZE=768`) for semantic vector storage
- **Cloudinary** (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) for user profile image uploads (`POST /api/v1/users/me/avatar`, `DELETE /api/v1/users/me/avatar`)
- **Gemini LLM** (`LLM_PROVIDER=gemini`, `GEMINI_API_KEY`, `GEMINI_MODEL=gemini-2.5-flash`) or local **Ollama** (`LLM_PROVIDER=ollama`, `http://localhost:11434`, e.g. `qwen2.5`)

### Install Core Backend Packages
```bash
cd backend
python -m venv .venv

# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# Linux / macOS:
# source .venv/bin/activate

# Runtime only:
pip install -r requirements.txt

# Including test & dev dependencies (pytest):
pip install -r requirements-dev.txt
```

---

## 2. Database & Migrations

1. Copy `.env.example` to `.env` and set `DATABASE_URL` and `JWT_SECRET_KEY`:
   ```bash
   cp .env.example .env
   ```
2. Run Alembic migrations:
   ```bash
   alembic upgrade head
   ```

---

## 3. Running Locally

Start FastAPI:
```bash
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

Start Celery Worker (in a second terminal with `.venv` activated):
```bash
celery -A app.workers.celery_app.celery_app worker --loglevel=info --concurrency=2
```

Start Frontend (`../frontend`):
```bash
cd ../frontend
npm run dev
```

Interactive OpenAPI documentation is available at `http://localhost:8000/docs`.

---

## 4. Running with Docker Compose

```bash
cd backend
docker compose up --build
```
This starts:
- `postgres` (`:5432`) with persistent `postgres_data` volume
- `redis` (`:6379`) with persistent `redis_data` volume
- `backend` (`:8000`) running `alembic upgrade head` + Uvicorn
- `worker` running Celery worker with FFmpeg installed

> Ollama runs on the host machine (`OLLAMA_BASE_URL=http://host.docker.internal:11434`).

---

## 5. Testing

Run the isolated Pytest + HTTPX test suite (including the 15-question grounded RAG evaluation):
```bash
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

---

## 6. Troubleshooting

- **Audio upload processing:** MP3, WAV, M4A, OGG, FLAC, and WEBM are accepted natively by Groq Whisper (files > 24 MiB are automatically split into <= 18 MiB chunks; FFmpeg is optional for non-MP3/WAV container splitting).
- **Celery task fails with broker unreachable:** Start Redis or set `CELERY_TASK_ALWAYS_EAGER=true` in `backend/.env` for local synchronous execution.
- **Cartesia TTS 401/402/503 error:** Verify `CARTESIA_API_KEY`, `CARTESIA_VOICE_ID`, and `CARTESIA_MODEL_ID=sonic-3.6` in `backend/.env`.

