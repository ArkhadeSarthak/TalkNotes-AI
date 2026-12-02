import base64
from pathlib import Path

import httpx

from app.ai.whisper import FasterWhisperProvider, TranscribedSegment, get_whisper_provider
from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError
from app.utils.audio_chunking import probe_audio_metadata


def _group_words_into_segments(
    words: list[dict], detected_lang: str, offset_seconds: float
) -> list[TranscribedSegment]:
    segments: list[TranscribedSegment] = []
    bucket: list[dict] = []

    def _parse_sec(val: object, default: float = 0.0) -> float:
        if val is None:
            return default
        if isinstance(val, (int, float)):
            return float(val)
        s = str(val).strip()
        if s.endswith("s"):
            s = s[:-1]
        try:
            return float(s)
        except ValueError:
            return default

    for w in words:
        bucket.append(w)
        word_text = str(w.get("word") or w.get("text") or "").strip()
        is_sentence_end = word_text.endswith((".", "?", "!", "।"))
        if len(bucket) >= 16 or is_sentence_end:
            start = _parse_sec(bucket[0].get("startTime") or bucket[0].get("start"), 0.0)
            end = _parse_sec(bucket[-1].get("endTime") or bucket[-1].get("end"), start + 1.0)
            text = " ".join(
                str(item.get("word") or item.get("text") or "").strip() for item in bucket
            ).strip()
            if text:
                segments.append(
                    TranscribedSegment(
                        start_time=round(start + offset_seconds, 2),
                        end_time=round(max(end, start + 0.1) + offset_seconds, 2),
                        text=text,
                        confidence=float(bucket[0].get("confidence") or 0.96),
                        language=detected_lang,
                    )
                )
            bucket = []

    if bucket:
        start = _parse_sec(bucket[0].get("startTime") or bucket[0].get("start"), 0.0)
        end = _parse_sec(bucket[-1].get("endTime") or bucket[-1].get("end"), start + 1.0)
        text = " ".join(
            str(item.get("word") or item.get("text") or "").strip() for item in bucket
        ).strip()
        if text:
            segments.append(
                TranscribedSegment(
                    start_time=round(start + offset_seconds, 2),
                    end_time=round(max(end, start + 0.1) + offset_seconds, 2),
                    text=text,
                    confidence=0.96,
                    language=detected_lang,
                )
            )
    return segments


class InworldSTTProvider:
    """Inworld Speech-to-Text provider using https://api.inworld.ai/stt/v1/transcribe."""

    @staticmethod
    def is_configured() -> bool:
        settings = get_settings()
        return bool(settings.INWORLD_API_KEY.strip())

    def transcribe_file(
        self, audio_path: Path, language: str = "auto", offset_seconds: float = 0.0
    ) -> tuple[list[TranscribedSegment], str]:
        settings = get_settings()
        if not settings.INWORLD_API_KEY.strip():
            raise ServiceUnavailableError("INWORLD_API_KEY is not configured.")

        audio_bytes = audio_path.read_bytes()
        audio_content = base64.b64encode(audio_bytes).decode("utf-8")

        transcribe_config: dict = {
            "modelId": settings.INWORLD_STT_MODEL_ID,
            "enableLanguageDetection": language == "auto",
            "audioEncoding": "LINEAR16",
            "sampleRateHertz": 16000,
        }
        if language and language != "auto":
            transcribe_config["languageCode"] = language

        payload = {
            "transcribeConfig": transcribe_config,
            "audioData": {"content": audio_content},
        }

        try:
            with httpx.Client(timeout=120.0) as client:
                resp = client.post(
                    settings.INWORLD_STT_URL,
                    headers={
                        "Authorization": f"Basic {settings.INWORLD_API_KEY}",
                        "Content-Type": "application/json",
                    },
                    json=payload,
                )
                resp.raise_for_status()
                data = resp.json()
        except httpx.HTTPError as exc:
            raise ServiceUnavailableError(f"Inworld STT request failed: {exc}") from exc

        transcription = (
            data.get("result", {}).get("transcription")
            or data.get("transcription")
            or data.get("result")
            or data
        )
        detected_lang = (
            transcription.get("languageCode")
            or transcription.get("language")
            or (language if language != "auto" else "en")
        )

        words = transcription.get("words") or []
        if words:
            segs = _group_words_into_segments(words, detected_lang, offset_seconds)
            if segs:
                return segs, detected_lang

        full_text = (
            transcription.get("transcript")
            or transcription.get("text")
            or data.get("text")
            or ""
        ).strip()
        if not full_text:
            return [], detected_lang

        duration, _, _ = probe_audio_metadata(audio_path)
        end_t = round(offset_seconds + (duration if duration > 0 else 2.0), 2)
        return [
            TranscribedSegment(
                start_time=round(offset_seconds, 2),
                end_time=end_t,
                text=full_text,
                confidence=0.96,
                language=detected_lang,
            )
        ], detected_lang


_inworld_stt_singleton: InworldSTTProvider | None = None


def get_stt_provider() -> InworldSTTProvider | FasterWhisperProvider:
    global _inworld_stt_singleton
    settings = get_settings()
    if settings.STT_PROVIDER.lower() == "inworld" and settings.INWORLD_API_KEY.strip():
        if _inworld_stt_singleton is None:
            _inworld_stt_singleton = InworldSTTProvider()
        return _inworld_stt_singleton
    return get_whisper_provider()

