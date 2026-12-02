# TalkNotes AI — Backend API & Local AI Pipeline

Modular FastAPI backend for **TalkNotes AI**, providing PostgreSQL persistence, Argon2 + JWT authentication, audio upload & FFmpeg chunking, Faster-Whisper STT, optional Pyannote speaker diarization, Ollama local LLM synthesis, SentenceTransformers + ChromaDB grounded RAG, Piper TTS voice Q&A, Celery/Redis background workers, and ReportLab PDF exports.

---

## Architecture Overview

- `app/main.py` — FastAPI application, CORS, structured logging, `/health` dependency diagnostics.
- `app/api/v1/` — Versioned HTTP routers (`auth`, `users`, `meetings`, `transcripts`, `summaries`, `action_items`, `decisions`, `chat`, `voice`, `search`, `jobs`, `exports`).
- `app/models/` — SQLAlchemy 2.x models (`users`, `refresh_tokens`, `password_reset_tokens`, `meetings`, `audio_files`, `processing_jobs`, `speakers`, `transcript_segments`, `summaries`, `action_items`, `decisions`, `chat_sessions`, `chat_messages`, `exports`).
- `app/services/` — Business logic isolated from HTTP controllers, enforcing `user_id` ownership across all reads, writes, RAG retrievals, and deletions.
- `app/ai/` — Lazy-loaded local AI providers (`whisper.py`, `diarization.py`, `llm.py`, `embeddings.py`, `vector_store.py`, `tts.py`) + Pydantic JSON schemas & prompts.
- `app/workers/` — Celery tasks (`celery_app.py`, `tasks.py`) for asynchronous audio ingestion and AI pipelines.
- `migrations/` — Alembic database migrations (`20261202_0001_initial_schema.py`, `20261202_0002_add_user_avatar_columns.py`).

---

## 1. Local Setup (Python `.venv`)

### Prerequisites
- Python **3.11+**
- **PostgreSQL 16+** or **Neon PostgreSQL** (`DATABASE_URL` accepts `postgresql://...` or `postgresql+psycopg://...`)
- **Redis 7+** (for Celery broker/result backend; set `CELERY_TASK_ALWAYS_EAGER=true` for single-process testing without Redis)
- **FFmpeg** (`ffmpeg` and `ffprobe` on `PATH`)
- **Inworld AI API Key** (`INWORLD_API_KEY` for `STT_PROVIDER=inworld` and `TTS_PROVIDER=inworld`), or local Faster-Whisper + Piper TTS
- **Cloudinary** (`CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`) for user profile image uploads (`POST /api/v1/users/me/avatar`, `DELETE /api/v1/users/me/avatar`)
- **Ollama** (`http://localhost:11434`) with a local instruction model (e.g. `qwen2.5`)

### Install Core Backend Packages
```bash
cd backend
python -m venv .venv

# Windows PowerShell:
.\.venv\Scripts\Activate.ps1
# Linux / macOS:
# source .venv/bin/activate

pip install -r requirements.txt
```

### Install Optional Local AI Engines (Whisper, Embeddings, ChromaDB, Diarization, Piper)
```bash
pip install -r requirements-ai.txt
```
> Large models are **not** downloaded automatically on FastAPI startup. Pull models explicitly when setting up local AI:
> ```bash
> ollama pull qwen2.5
> ```
> For optional Pyannote speaker diarization, set `PYANNOTE_ENABLED=true` and `HUGGINGFACE_TOKEN=...` in `.env`. If disabled or unavailable, transcription still succeeds with `"Unknown Speaker"`.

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
- `chromadb` (`:8001`) with persistent `chroma_server_data` volume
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

- **Audio upload fails on MP3/M4A:** Verify `ffmpeg` and `ffprobe` are installed and reachable on `PATH`.
- **Celery task fails with broker unreachable:** Start Redis or set `CELERY_TASK_ALWAYS_EAGER=true` in `backend/.env` for local synchronous execution.
- **Ollama 503 error:** Ensure `ollama serve` is running and `ollama pull qwen2.5` has completed.
- **Piper TTS unavailable:** Set `PIPER_BIN_PATH` and `PIPER_MODEL_PATH` to a downloaded `.onnx` Piper voice model; voice text responses and citations still work when TTS is unconfigured.

