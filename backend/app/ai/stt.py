import logging
import math
import shutil
import tempfile
import time
from collections.abc import Callable
from dataclasses import dataclass
from pathlib import Path
from typing import Any

import httpx

from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError
from app.utils.audio_chunking import (
    detect_audio_mime,
    split_audio_for_max_bytes,
)

logger = logging.getLogger(__name__)
ProgressCallback = Callable[[str, int], None]

_LANGUAGE_NAME_MAP = {
    "english": "en",
    "hindi": "hi",
    "marathi": "mr",
    "spanish": "es",
    "french": "fr",
    "german": "de",
}


@dataclass
class TranscribedSegment:
    start_time: float
    end_time: float
    text: str
    confidence: float
    language: str
    speaker_label: str | None = None


def _normalize_language(raw_lang: object, fallback: str) -> str:
    val = str(raw_lang or "").strip()
    if not val:
        return fallback if fallback and fallback != "auto" else "en"
    lowered = val.lower()
    if lowered in _LANGUAGE_NAME_MAP:
        return _LANGUAGE_NAME_MAP[lowered]
    return lowered[:16]


def _safe_http_error(resp: httpx.Response) -> str:
    try:
        body = resp.json()
        msg = (
            body.get("message")
            or body.get("error", {}).get("message")
            or resp.text[:200]
        )
    except Exception:
        msg = resp.text[:200]
    return f"HTTP {resp.status_code}: {msg}"


class GroqSTTProvider:
    """
    Groq Whisper Large V3 Turbo STT provider (https://api.groq.com/openai/v1/audio/transcriptions).
    Supports direct uploads up to GROQ_STT_MAX_BYTES and automatic frame-boundary chunking
    with accurate timestamp offsets for larger recordings.
    """

    @staticmethod
    def is_configured() -> bool:
        settings = get_settings()
        return bool(settings.GROQ_API_KEY.strip() and settings.GROQ_STT_MODEL.strip())

    def _transcribe_single_chunk(
        self, chunk_path: Path, *, language: str
    ) -> dict[str, Any]:
        settings = get_settings()
        api_key = settings.GROQ_API_KEY.strip()
        if not api_key:
            raise ServiceUnavailableError("GROQ_API_KEY is not configured.")

        form_data: dict[str, str] = {
            "model": settings.GROQ_STT_MODEL.strip() or "whisper-large-v3-turbo",
            "response_format": "verbose_json",
        }
        if language and language != "auto":
            form_data["language"] = language[:16]

        mime = detect_audio_mime(chunk_path)
        headers = {"Authorization": f"Bearer {api_key}"}

        last_err: str | None = None
        for attempt in range(2):
            try:
                with httpx.Client(timeout=180.0) as client, chunk_path.open("rb") as fh:
                    resp = client.post(
                        settings.GROQ_STT_URL,
                        headers=headers,
                        data=form_data,
                        files={"file": (chunk_path.name, fh, mime)},
                    )
            except httpx.HTTPError as exc:
                logger.warning("Groq STT network error on %s: %s", chunk_path.name, exc)
                raise ServiceUnavailableError(f"Groq STT network error: {exc}") from exc

            if resp.status_code in {429, 500, 502, 503, 504} and attempt == 0:
                last_err = _safe_http_error(resp)
                time.sleep(1.0)
                continue
            if resp.status_code >= 400:
                err = _safe_http_error(resp)
                logger.warning("Groq STT error (%s) on %s", err, chunk_path.name)
                raise ServiceUnavailableError(f"Groq STT API error ({err})")
            return resp.json()

        raise ServiceUnavailableError(f"Groq STT temporarily unavailable ({last_err})")

    def _parse_groq_payload(
        self,
        data: dict[str, Any],
        *,
        fallback_language: str,
        offset_seconds: float,
        chunk_duration: float,
    ) -> tuple[list[TranscribedSegment], str, float]:
        detected_lang = _normalize_language(data.get("language"), fallback_language)
        reported_duration = float(data.get("duration") or chunk_duration or 0.0)

        raw_segments = data.get("segments") or []
        segments: list[TranscribedSegment] = []
        for seg in raw_segments:
            txt = str(seg.get("text") or "").strip()
            if not txt:
                continue
            st = float(seg.get("start") or 0.0)
            en = max(st + 0.1, float(seg.get("end") or (st + 1.0)))
            avg_lp = seg.get("avg_logprob")
            if isinstance(avg_lp, (int, float)):
                conf = max(0.5, min(0.99, round(math.exp(float(avg_lp)), 3)))
            else:
                conf = 0.96
            segments.append(
                TranscribedSegment(
                    start_time=round(st + offset_seconds, 2),
                    end_time=round(en + offset_seconds, 2),
                    text=txt,
                    confidence=conf,
                    language=detected_lang,
                )
            )

        if segments:
            return segments, detected_lang, reported_duration

        full_text = str(data.get("text") or "").strip()
        if not full_text:
            return [], detected_lang, reported_duration

        end_t = round(offset_seconds + (reported_duration if reported_duration > 0 else 2.0), 2)
        return (
            [
                TranscribedSegment(
                    start_time=round(offset_seconds, 2),
                    end_time=end_t,
                    text=full_text,
                    confidence=0.96,
                    language=detected_lang,
                )
            ],
            detected_lang,
            reported_duration,
        )

    def transcribe_file(
        self,
        audio_path: Path,
        language: str = "auto",
        offset_seconds: float = 0.0,
        progress_cb: ProgressCallback | None = None,
    ) -> tuple[list[TranscribedSegment], str]:
        settings = get_settings()
        work_dir = Path(tempfile.mkdtemp(prefix="tn_groq_chunks_"))
        try:
            chunks = split_audio_for_max_bytes(
                audio_path,
                work_dir,
                max_bytes=settings.GROQ_STT_MAX_BYTES,
                target_bytes=settings.GROQ_STT_CHUNK_TARGET_BYTES,
            )

            all_segments: list[TranscribedSegment] = []
            detected_lang = language if language and language != "auto" else "en"
            running_offset = offset_seconds

            for idx, chunk in enumerate(chunks):
                if progress_cb:
                    pct = 28 + int(((idx + 1) / max(1, len(chunks))) * 24)
                    progress_cb("transcribing_groq", min(54, pct))

                chunk_offset = (
                    running_offset
                    if chunk.offset_seconds == 0.0 or len(chunks) == 1
                    else (offset_seconds + chunk.offset_seconds)
                )
                data = self._transcribe_single_chunk(chunk.path, language=language)
                segs, lang, dur = self._parse_groq_payload(
                    data,
                    fallback_language=detected_lang,
                    offset_seconds=chunk_offset,
                    chunk_duration=chunk.duration_seconds,
                )
                all_segments.extend(segs)
                if lang:
                    detected_lang = lang
                running_offset = chunk_offset + (chunk.duration_seconds or dur or 0.0)

            return all_segments, detected_lang
        finally:
            shutil.rmtree(work_dir, ignore_errors=True)


_groq_stt_singleton: GroqSTTProvider | None = None


def get_stt_provider() -> GroqSTTProvider:
    global _groq_stt_singleton
    if _groq_stt_singleton is None:
        _groq_stt_singleton = GroqSTTProvider()
    return _groq_stt_singleton
