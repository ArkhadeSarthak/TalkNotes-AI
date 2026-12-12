# TalkNotes AI

**TalkNotes AI** is a full-stack AI meeting intelligence workspace that turns recorded audio into searchable transcripts, structured executive summaries, action items, verified decisions, citation-grounded Q&A, voice-based queries, and downloadable PDF reports.

---

## Key Features

- **Audio Ingestion & Preprocessing**: Validates and ingests `.mp3`, `.wav`, `.m4a`, `.ogg`, `.flac`, and `.webm` recordings (up to 100 MB), extracts duration/sample-rate metadata (via `ffprobe` or pure-Python WAV/MP3 header parsing), and splits recordings larger than `24 MiB` into `<= 18 MiB` chunks before transcription.
- **Speech-to-Text (`Groq Whisper Large V3 Turbo` for Meetings)**: Fast, timestamped transcription of uploaded meeting audio with multi-chunk timestamp offset alignment and speaker diarization (`AcousticDiarizationProvider` + optional Pyannote).
- **AI Synthesis (`Gemini` + `Ollama` fallback)**: Generates 5-point executive summaries, action items (owner, due date, priority, status), and decisions with verified transcript evidence IDs and automatic Gemini model fallback on quota/transient errors.
- **LangChain Grounded RAG Assistant**: Uses **LangChain** (`ChatPromptTemplate`, LCEL, `ChatGoogleGenerativeAI`), **FastEmbed (`BAAI/bge-base-en-v1.5`, 768-dim)**, **Qdrant Cloud**, and **Upstash Redis** temporary session history to answer questions strictly from user-owned and optionally meeting-scoped transcript chunks with verified audio citations.
- **Live Voice Chat (`Moonshine STT` + `Cartesia Sonic` default / `Pocket TTS` alternative)**: Real-time browser microphone streaming over WebSocket (`/api/v1/voice/live/stt`) using local **Moonshine Voice STT**, RAG synthesis, and selectable **Cartesia Sonic** (default) or **Kyutai Pocket TTS** (local CPU alternative) playback — strictly isolated from Groq meeting transcription.
- **Workspace Management & Exports**: Argon2 + JWT authentication, Cloudinary avatar uploads, embedded **Dashboard** global search (`Ctrl/Cmd + K` across meetings and transcripts), real uploaded audio streaming & seeking (`GET /api/v1/meetings/{id}/audio`) synced to transcript timestamps, clickable meeting cards, branded `SelectField` dropdowns, confirmation dialog before regenerating executive summaries, and ReportLab PDF exports.

---

## Tech Stack

| Layer | Technologies |
| --- | --- |
| **Frontend** | React 19, Vite 8, Tailwind CSS v4, React Router 7, Framer Motion, Axios, Recharts, WaveSurfer.js, Lucide Icons, `oxlint` |
| **Backend API** | FastAPI, Python 3.10, SQLAlchemy 2.x, Alembic, Pydantic v2, Celery 5, Redis 8, ReportLab |
| **Database** | PostgreSQL / Neon PostgreSQL (`users`, `meetings`, `audio_files`, `processing_jobs`, `speakers`, `transcript_segments`, `summaries`, `action_items`, `decisions`, `chat_sessions`, `chat_messages`, `exports`) |
| **STT / TTS** | Meeting STT: Groq Whisper (`whisper-large-v3-turbo`); Live Voice Chat STT: Moonshine Voice (`small-streaming`); Live TTS: Cartesia Sonic (`sonic-3.6`, default) + Kyutai Pocket TTS (alternative) |
| **LLM & RAG** | LangChain (`langchain-core`, `langchain-google-genai`), Google Gemini (`gemini-2.5-flash` + fallback models), Ollama (`qwen2.5` optional), FastEmbed (`BAAI/bge-base-en-v1.5`), Qdrant Cloud, Upstash Redis |
| **Media Storage** | Local audio/export storage + Cloudinary for user profile avatars |

---

## Architecture & Processing Pipeline

```mermaid
flowchart LR
  Upload["Upload Recording"] --> Validate["Validation & Metadata Probe"]
  Validate --> Split["Chunk Split (> 24 MiB)"]
  Split --> STT["Groq Whisper Large V3 Turbo STT"]
  STT --> Diarize["Speaker Attribution / Pyannote"]
  Diarize --> PG["PostgreSQL Transcript Segments"]
  PG --> LLM["Gemini LLM Synthesis (Summary, Actions, Decisions)"]
  PG --> Embed["all-MiniLM-L6-v2 Embeddings"]
  Embed --> Qdrant["Qdrant Cloud (user_id + meeting_id)"]
  Qdrant --> RAG["LangChain + Gemini RAG Chatbot"]
  PG --> RAG
```

---

## Repository Structure

```text
talknotes-ai/
├── backend/
│   ├── app/
│   │   ├── ai/                 # STT (Groq), TTS (Cartesia), LLM (Gemini/Ollama), Embeddings, Vector Store (Qdrant/Chroma), Prompts & Schemas
│   │   ├── api/v1/             # Versioned FastAPI routers (/api/v1/*)
│   │   ├── core/               # Auth security, exceptions, logging, ownership checks, rate limits
│   │   ├── models/             # SQLAlchemy 2.x ORM models
│   │   ├── schemas/            # Pydantic request/response contracts
│   │   ├── services/           # Business logic, RAG pipeline, isolated speech/ (Moonshine STT + Cartesia/Pocket TTS), PDF export
│   │   ├── utils/              # Audio chunking, metadata probing, file validation, timestamps
│   │   └── workers/            # Celery app and background processing tasks
│   ├── migrations/             # Alembic database migrations
│   ├── tests/                  # Pytest suite (auth, upload, STT, TTS, LLM, Qdrant, RAG, exports)
│   ├── .env.example            # Backend environment template
│   ├── docker-compose.yml      # PostgreSQL, Redis, ChromaDB, backend, and Celery worker
│   ├── requirements.txt        # Python dependencies
│   └── README.md               # Backend-specific setup & troubleshooting notes
├── frontend/
│   ├── src/
│   │   ├── components/         # Layout shell, audio player/waveform, SelectField, modals (Modal, VoiceAssistantModal), transcript & meeting cards
│   │   ├── hooks/              # App auth, meetings, and toast state providers
│   │   ├── pages/              # Auth, Dashboard (with Global Search), Upload, Meetings List/Workspace, AI Assistant, Settings
│   │   ├── routes/             # React Router configuration & protected routes
│   │   └── services/           # Axios API client & domain service modules
│   └── package.json
├── tests/
│   └── questions_15.json       # 15-question grounded & unanswerable RAG evaluation fixture
└── README.md
```

---

## Getting Started

### Prerequisites

- **Python 3.10+** (tested on Python 3.10)
- **Node.js 20+** and **npm**
- **PostgreSQL 16+** (or Neon PostgreSQL)
- **Redis 7+** (optional locally if `CELERY_TASK_ALWAYS_EAGER=true` in `backend/.env`)
- **FFmpeg / FFprobe** (optional; required only for splitting non-MP3/WAV audio containers > 24 MiB or non-native formats)
- API keys in `backend/.env`:
  - `GROQ_API_KEY` (Groq Whisper STT)
  - `GEMINI_API_KEY` (Gemini LLM & LangChain RAG)
  - `QDRANT_URL` & `QDRANT_API_KEY` (Qdrant Cloud vector store)
  - `CARTESIA_API_KEY` & `CARTESIA_VOICE_ID` (Cartesia TTS)
  - `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` (Avatar uploads)

### 1. Backend Setup

```powershell
cd backend
python -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
```

Configure environment variables and run database migrations:

```powershell
copy .env.example .env
# Edit backend/.env with your database URL and API credentials
alembic upgrade head
```

Start the FastAPI backend:

```powershell
uvicorn app.main:app --reload --host 0.0.0.0 --port 8000
```

> If `CELERY_TASK_ALWAYS_EAGER=false`, start a Celery worker in a second terminal:
> ```powershell
> celery -A app.workers.celery_app.celery_app worker --loglevel=info --concurrency=2
> ```
> When `CELERY_TASK_ALWAYS_EAGER=true` in development, `POST /api/v1/meetings/upload` dispatches the pipeline on a background daemon thread and returns `202 Accepted` immediately.

### 2. Frontend Setup

```powershell
cd frontend
npm install
npm run dev
```

Open `http://localhost:5173` in your browser. Interactive backend OpenAPI docs are available at `http://localhost:8000/docs` and dependency health checks at `http://localhost:8000/health`.

### 3. Docker Compose (Optional)

```powershell
cd backend
docker compose up --build
```

---

## API Modules (`/api/v1`)

- `/auth` — Registration, login, refresh token rotation, logout, password reset/change
- `/users` — Profile management, stats, account deletion, Cloudinary avatar upload/delete
- `/meetings` — Audio upload (`202 Accepted`), authorized audio streaming (`GET /meetings/{id}/audio`), meeting CRUD, metadata updates
- `/transcripts` — Timestamped transcript retrieval and pipeline reprocessing
- `/summaries`, `/action_items`, `/decisions` — AI extraction outputs, summary regeneration, and task/decision edits
- `/chat` — Persistent RAG chat sessions (`meeting` or `all` scope) with verified citations
- `/voice` — Live Voice Chat (Moonshine streaming WebSocket STT `/voice/live/stt`, provider discovery `/voice/providers`, Cartesia default & Pocket TTS synthesis/streaming) + Cartesia spoken meeting summaries
- `/search` — Cross-meeting transcript and meeting search powering Dashboard global search
- `/jobs` — Pipeline progress polling and job retry
- `/exports` — ReportLab PDF report generation and download

---

## Running Tests & Verification

### Backend (`pytest`)

```powershell
cd backend
.\.venv\Scripts\python.exe -m pytest -v
```

### Frontend (`oxlint` & `vite build`)

```powershell
cd frontend
npm run lint
npm run build
```
