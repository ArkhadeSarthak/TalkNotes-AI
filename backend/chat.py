import os
import re
import json
import uuid
import mimetypes
from typing import Optional
from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from fastapi.responses import FileResponse
from pydantic import BaseModel
import chromadb
from chromadb.utils import embedding_functions
from google import genai
from google.genai import types
import edge_tts
from dotenv import load_dotenv

load_dotenv()

router = APIRouter(prefix="/chat", tags=["AI Chat & Voice Intelligence"])

# --- Directories ---
TEMP_AUDIO_DIR = "uploads/voice_temp"
os.makedirs(TEMP_AUDIO_DIR, exist_ok=True)

# --- 1. ChromaDB & Free Embedding Model (Submodules 2 & 3) ---
chroma_client = chromadb.PersistentClient(path="./chroma_db")
embed_fn = embedding_functions.DefaultEmbeddingFunction()  # Free all-MiniLM-L6-v2
collection = chroma_client.get_or_create_collection(
    name="meeting_transcripts",
    embedding_function=embed_fn
)

# --- 2. Free-Tier LLM & STT Client (Submodules 4 & 9) ---
gemini_client = genai.Client(api_key=os.getenv("GEMINI_API_KEY"))
GEMINI_MODEL = "gemini-3.5-flash-lite"

AUDIO_MIME_BY_EXT = {
    ".mp3": "audio/mpeg",
    ".wav": "audio/wav",
    ".webm": "audio/webm",
    ".ogg": "audio/ogg",
    ".m4a": "audio/mp4",
    ".flac": "audio/flac",
}


def _resolve_audio_mime_type(audio_file: UploadFile) -> str:
    """Resolve a clean audio MIME type for Gemini inline audio input."""
    content_type = (audio_file.content_type or "").split(";")[0].strip().lower()
    if content_type.startswith("audio/"):
        return content_type

    ext = os.path.splitext(audio_file.filename or "")[1].lower()
    if ext in AUDIO_MIME_BY_EXT:
        return AUDIO_MIME_BY_EXT[ext]

    guessed, _ = mimetypes.guess_type(audio_file.filename or "")
    if guessed and guessed.startswith("audio/"):
        return guessed

    return "audio/webm"


# --- Schemas ---
class IndexSegmentsRequest(BaseModel):
    user_id: str
    meeting_id: str
    meeting_title: str
    segments: list[dict]  # [{"start": "02:14", "text": "..."}, ...]


class TextChatRequest(BaseModel):
    user_id: str
    question: str
    meeting_id: Optional[str] = None  # None = Global Chatbot (All Meetings)
    user_name: Optional[str] = None


_CONVERSATIONAL_RE = re.compile(
    r"^(?:"
    r"hi+|hello+|hey+|hii+|helo+|hola|namaste|yo|sup"
    r"|good\s+(?:morning|afternoon|evening|night)"
    r"|how\s+are\s+you(?:\s+doing)?"
    r"|how\s+r\s+u"
    r"|what'?s\s+up|whats\s+up|kya\s+haal(?:\s+hai)?|kaise\s+ho"
    r"|thanks?(?:\s+you)?|thank\s+you(?:\s+so\s+much)?|thx|ty"
    r"|ok(?:ay)?|cool|great|nice|awesome|got\s+it"
    r"|bye|goodbye|see\s+you(?:\s+later)?"
    r"|who\s+are\s+you|what\s+are\s+you|what\s+can\s+you\s+do|help"
    r"|who\s+am\s+i"
    r")(?:\s+(?:there|ai|bot|assistant|talknotes|bro|friend))?[!?. ,]*$",
    re.IGNORECASE,
)


def _handle_conversational_message(question: str, user_name: Optional[str] = None) -> Optional[dict]:
    """Respond naturally to greetings and small talk without requiring transcript citations."""
    cleaned = (question or "").strip()
    if not cleaned or not _CONVERSATIONAL_RE.match(cleaned):
        return None

    if re.match(r"^who\s+am\s+i[!?. ,]*$", cleaned, re.IGNORECASE):
        if user_name:
            answer = f"You're signed in as {user_name}. Ask me anything about your meeting transcripts, budgets, or action items!"
        else:
            answer = "You're chatting with TalkNotes AI! Ask me anything about your meeting recordings, decisions, or action items."
        return {"answer": answer, "citations": [], "is_conversational": True}

    user_hint = f" The user's name is {user_name}." if user_name else ""
    try:
        resp = gemini_client.models.generate_content(
            model=GEMINI_MODEL,
            contents=(
                "You are TalkNotes AI, a friendly meeting assistant."
                f"{user_hint} Reply naturally and concisely (1-2 sentences) to this casual message, "
                "and invite the user to ask about their meeting transcripts, decisions, or action items. "
                "Do not invent any meeting facts.\n"
                f"User message: {cleaned}"
            ),
        )
        reply = (resp.text or "").strip()
    except Exception:
        reply = ""

    if not reply:
        reply = "Hello! I'm TalkNotes AI. Ask me anything about your meeting transcripts, decisions, or action items."

    return {"answer": reply, "citations": [], "is_conversational": True}


# --- Helper: Core Grounded RAG Logic (Submodules 4, 5, 6, 7, 8) ---
def run_grounded_rag(
    user_id: str,
    question: str,
    meeting_id: Optional[str] = None,
    user_name: Optional[str] = None,
) -> dict:
    conversational_reply = _handle_conversational_message(question, user_name=user_name)
    if conversational_reply is not None:
        return conversational_reply
    # Single meeting filter vs All meetings filter
    if meeting_id:
        where_filter = {
            "$and": [
                {"user_id": {"$eq": user_id}},
                {"meeting_id": {"$eq": meeting_id}}
            ]
        }
    else:
        where_filter = {"user_id": {"$eq": user_id}}

    results = collection.query(
        query_texts=[question],
        n_results=5,
        where=where_filter
    )

    docs = results.get("documents", [[]])[0]
    metas = results.get("metadatas", [[]])[0]

    # Hallucination Guard 1: If no chunks retrieved
    if not docs:
        return {
            "answer": "Not discussed in this recording.",
            "citations": []
        }

    context_blocks = [
        f"- Meeting: {m['meeting_title']} | Timestamp: [{m['timestamp']}] | Segment: \"{m['raw_text']}\""
        for m in metas
    ]
    context_str = "\n".join(context_blocks)

    prompt = f"""
You are TalkNotes AI, a strictly grounded meeting assistant.
Answer the user's question ONLY using the provided transcript segments below.

MANDATORY RULES:
1. Never guess, extrapolate, or use external knowledge.
2. If the answer is NOT explicitly stated in the segments, set "found" to false, "answer" to "Not discussed in this recording.", and "citations" to [].
3. If the answer IS present, cite the exact timestamp(s) and transcript segment(s) used.
4. Return ONLY valid JSON matching this schema:
{{
  "found": true,
  "answer": "Concise, direct answer based strictly on the transcript.",
  "citations": [
    {{
      "meeting_title": "Meeting Name",
      "timestamp": "MM:SS",
      "segment": "Exact quote from transcript"
    }}
  ]
}}

TRANSCRIPT SEGMENTS:
{context_str}

USER QUESTION: {question}
"""

    response = gemini_client.models.generate_content(
        model=GEMINI_MODEL,
        contents=prompt,
        config={"response_mime_type": "application/json"}
    )

    try:
        parsed = json.loads(response.text)
    except json.JSONDecodeError:
        return {"answer": "Not discussed in this recording.", "citations": []}

    # Hallucination Guard 2: Enforce "No source, no answer" rule
    if not parsed.get("found", False) or not parsed.get("citations"):
        return {"answer": "Not discussed in this recording.", "citations": []}

    return {
        "answer": parsed["answer"],
        "citations": parsed["citations"]
    }


# --- Endpoint 1: Index Transcript Chunks (Submodules 1, 2, 3) ---
@router.post("/index")
def index_transcript(data: IndexSegmentsRequest):
    if not data.segments:
        raise HTTPException(status_code=400, detail="Transcript segments list cannot be empty.")

    ids, documents, metadatas = [], [], []

    for idx, seg in enumerate(data.segments):
        timestamp = seg.get("start", "00:00")
        text = seg.get("text", "").strip()
        if not text:
            continue

        ids.append(f"{data.meeting_id}_seg_{idx}")
        documents.append(f"[{timestamp}] {text}")
        metadatas.append({
            "user_id": data.user_id,
            "meeting_id": data.meeting_id,
            "meeting_title": data.meeting_title,
            "timestamp": timestamp,
            "raw_text": text
        })

    collection.upsert(ids=ids, documents=documents, metadatas=metadatas)
    return {"status": "indexed", "chunks_added": len(ids)}


# --- Endpoint 2: Text Chatbot (Submodules 4, 5, 6, 7, 8) ---
@router.post("/text")
def text_chat(req: TextChatRequest):
    return run_grounded_rag(
        user_id=req.user_id,
        question=req.question,
        meeting_id=req.meeting_id,
        user_name=req.user_name,
    )


# --- Endpoint 3: Voice Chatbot — Spoken Question In, Spoken Answer Out (Submodules 9 & 10) ---
@router.post("/voice")
async def voice_chat(
    user_id: str = Form(...),
    meeting_id: Optional[str] = Form(None),
    user_name: Optional[str] = Form(None),
    audio_file: UploadFile = File(...)
):
    uid = uuid.uuid4().hex
    output_audio_path = os.path.join(TEMP_AUDIO_DIR, f"out_{uid}.mp3")

    # 1. Read uploaded spoken question bytes
    audio_bytes = await audio_file.read()
    if not audio_bytes:
        raise HTTPException(status_code=400, detail="Uploaded audio file is empty.")

    mime_type = _resolve_audio_mime_type(audio_file)

    # 2. Voice Input (STT via Google Gemini)
    stt_response = gemini_client.models.generate_content(
        model=GEMINI_MODEL,
        contents=[
            "Transcribe the spoken question in this audio verbatim. Return ONLY the transcribed text with no extra commentary.",
            types.Part.from_bytes(data=audio_bytes, mime_type=mime_type),
        ],
    )
    spoken_question = (stt_response.text or "").strip()

    if not spoken_question:
        raise HTTPException(status_code=400, detail="Could not transcribe spoken audio.")

    # 3. Run Grounded RAG Pipeline
    rag_result = run_grounded_rag(
        user_id=user_id,
        question=spoken_question,
        meeting_id=meeting_id,
        user_name=user_name,
    )
    answer_text = rag_result["answer"]

    # 4. Voice Output (TTS via Edge-TTS Free Neural Voice)
    communicate = edge_tts.Communicate(answer_text, voice="en-IN-NeerjaNeural")
    await communicate.save(output_audio_path)

    return {
        "transcribed_question": spoken_question,
        "answer": answer_text,
        "citations": rag_result["citations"],
        "audio_url": f"/chat/voice-audio/{os.path.basename(output_audio_path)}"
    }


# --- Endpoint 4: Serve Generated TTS Audio ---
@router.get("/voice-audio/{filename}")
def get_voice_audio(filename: str):
    file_path = os.path.join(TEMP_AUDIO_DIR, filename)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=404, detail="Audio file not found.")
    return FileResponse(file_path, media_type="audio/mpeg")