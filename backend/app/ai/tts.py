import json
import logging
import re
import uuid
from collections.abc import Iterator
from pathlib import Path
from typing import Any

import httpx

from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError

logger = logging.getLogger(__name__)

MAX_TTS_CHUNK_CHARS = 3500

TTS_AUDIO_FORMATS: dict[str, tuple[dict[str, Any], str, str]] = {
    "MP3": ({"container": "mp3", "bit_rate": 128000, "sample_rate": 44100}, ".mp3", "audio/mpeg"),
    "LINEAR16": ({"container": "wav", "encoding": "pcm_s16le", "sample_rate": 44100}, ".wav", "audio/wav"),
    "PCM": ({"container": "wav", "encoding": "pcm_s16le", "sample_rate": 44100}, ".wav", "audio/wav"),
    "WAV": ({"container": "wav", "encoding": "pcm_s16le", "sample_rate": 44100}, ".wav", "audio/wav"),
}


def _default_voice_catalog(configured_voice_id: str) -> list[dict[str, str]]:
    catalog = [
        {
            "voice_id": configured_voice_id,
            "name": "Max (Sonic 3.6)",
            "language": "en",
            "description": "Primary configured Cartesia voice",
        },
        {
            "voice_id": "87bc56aa-ab01-4baa-9071-77d497064686",
            "name": "Jordan",
            "language": "en",
            "description": "Clear conversational Cartesia voice",
        },
        {
            "voice_id": "16a4052e-1f11-47ac-95f5-9330bee062f9",
            "name": "Courtney",
            "language": "en",
            "description": "Expressive executive briefing voice",
        },
        {
            "voice_id": "81cd8d19-45e7-47b2-ad0e-bcd94f557ad0",
            "name": "Pippa",
            "language": "en",
            "description": "Balanced assistant voice",
        },
    ]
    seen: set[str] = set()
    unique: list[dict[str, str]] = []
    for item in catalog:
        if item["voice_id"] and item["voice_id"] not in seen:
            seen.add(item["voice_id"])
            unique.append(item)
    return unique


def _split_text_for_tts(text: str, max_chars: int = MAX_TTS_CHUNK_CHARS) -> list[str]:
    clean = re.sub(r"\s+", " ", (text or "")).strip()
    if not clean:
        return []
    if len(clean) <= max_chars:
        return [clean]

    chunks: list[str] = []
    sentences = re.split(r"(?<=[.!?।])\s+", clean)
    buf = ""
    for sent in sentences:
        if len(sent) > max_chars:
            if buf:
                chunks.append(buf)
                buf = ""
            for i in range(0, len(sent), max_chars):
                chunks.append(sent[i : i + max_chars])
            continue
        candidate = f"{buf} {sent}".strip() if buf else sent
        if len(candidate) <= max_chars:
            buf = candidate
        else:
            chunks.append(buf)
            buf = sent
    if buf:
        chunks.append(buf)
    return chunks


def _safe_cartesia_error(status_code: int, raw_body: str) -> str:
    try:
        parsed = json.loads(raw_body)
        err = parsed.get("error")
        if isinstance(err, dict):
            msg = err.get("message") or str(err)
        elif err:
            msg = str(err)
        else:
            msg = parsed.get("message") or parsed.get("detail") or raw_body[:200]
    except Exception:
        msg = raw_body[:200]
    return f"HTTP {status_code}: {msg}"


class CartesiaTTSProvider:
    """Cartesia Text-to-Speech provider using sonic-3.6 (/tts/bytes)."""

    @staticmethod
    def is_available() -> bool:
        return get_settings().cartesia_configured

    @staticmethod
    def resolve_audio_format(audio_encoding: str | None) -> tuple[dict[str, Any], str, str]:
        key = (audio_encoding or "MP3").strip().upper()
        return TTS_AUDIO_FORMATS.get(key, TTS_AUDIO_FORMATS["MP3"])

    def list_voices(self) -> list[dict[str, Any]]:
        settings = get_settings()
        default_voice = settings.CARTESIA_VOICE_ID.strip() or "3945925b-9143-4b7d-9ab5-cc4878001106"
        fallback = _default_voice_catalog(default_voice)
        api_key = settings.CARTESIA_API_KEY.strip()
        if not api_key:
            return fallback

        base_url = settings.CARTESIA_BASE_URL.strip().rstrip("/")
        try:
            with httpx.Client(timeout=10.0) as client:
                resp = client.get(
                    f"{base_url}/voices",
                    headers={
                        "Authorization": f"Bearer {api_key}",
                        "Cartesia-Version": settings.CARTESIA_API_VERSION,
                    },
                )
            if resp.status_code == 200:
                payload = resp.json()
                raw_voices = payload.get("data") if isinstance(payload, dict) else payload
                parsed: list[dict[str, Any]] = [fallback[0]]
                seen = {fallback[0]["voice_id"]}
                for v in raw_voices or []:
                    vid = str(v.get("id") or "")
                    if not vid or vid in seen:
                        continue
                    seen.add(vid)
                    parsed.append(
                        {
                            "voice_id": vid,
                            "name": str(v.get("name") or vid),
                            "language": str(v.get("language") or "en"),
                            "description": str(v.get("description") or "Cartesia Sonic Voice"),
                        }
                    )
                if len(parsed) > 1:
                    return parsed
            else:
                logger.warning("Cartesia list voices returned HTTP %s; using fallback catalog.", resp.status_code)
        except httpx.HTTPError as exc:
            logger.warning("Cartesia list voices unreachable (%s); using fallback catalog.", exc)
        return fallback

    def stream_audio_bytes(
        self,
        text: str,
        *,
        voice_id: str | None = None,
        model_id: str | None = None,
        audio_encoding: str | None = "MP3",
        speaking_rate: float = 1.0,
    ) -> Iterator[bytes]:
        settings = get_settings()
        api_key = settings.CARTESIA_API_KEY.strip()
        if not api_key:
            raise ServiceUnavailableError("CARTESIA_API_KEY is not configured for TTS.")

        output_format, _, media_type = self.resolve_audio_format(audio_encoding)
        resolved_voice = (voice_id or settings.CARTESIA_VOICE_ID).strip() or "3945925b-9143-4b7d-9ab5-cc4878001106"
        resolved_model = (model_id or settings.CARTESIA_MODEL_ID).strip() or "sonic-3.6"
        base_url = settings.CARTESIA_BASE_URL.strip().rstrip("/")
        _ = speaking_rate

        text_chunks = _split_text_for_tts(text)
        if not text_chunks:
            return

        headers = {
            "Authorization": f"Bearer {api_key}",
            "Cartesia-Version": settings.CARTESIA_API_VERSION,
            "Content-Type": "application/json",
            "Accept": media_type,
        }
        url = f"{base_url}/tts/bytes"

        for segment_text in text_chunks:
            payload = {
                "model_id": resolved_model,
                "transcript": segment_text,
                "voice": {"mode": "id", "id": resolved_voice},
                "output_format": output_format,
            }
            try:
                with httpx.Client(timeout=60.0) as client, client.stream(
                    "POST",
                    url,
                    headers=headers,
                    json=payload,
                ) as response:
                    if response.status_code >= 400:
                        raw_err = response.read().decode("utf-8", errors="replace")
                        safe_err = _safe_cartesia_error(response.status_code, raw_err)
                        logger.warning("Cartesia TTS returned %s", safe_err)
                        raise ServiceUnavailableError(f"Cartesia TTS API error ({safe_err})")
                    for chunk in response.iter_bytes(chunk_size=8192):
                        if chunk:
                            yield chunk
            except ServiceUnavailableError:
                raise
            except (httpx.HTTPError, RuntimeError, ValueError) as exc:
                logger.warning("Cartesia TTS stream failure: %s", exc)
                raise ServiceUnavailableError(f"Cartesia TTS synthesis failed: {exc}") from exc

    def synthesize(
        self,
        text: str,
        *,
        voice_id: str | None = None,
        model_id: str | None = None,
        audio_encoding: str | None = "MP3",
        speaking_rate: float = 1.0,
    ) -> Path | None:
        settings = get_settings()
        if not settings.CARTESIA_API_KEY.strip():
            return None

        _, ext, _ = self.resolve_audio_format(audio_encoding)
        out_path = settings.export_dir / f"voice_{uuid.uuid4().hex}{ext}"
        wrote_any = False
        try:
            with out_path.open("wb") as audio_file:
                for chunk in self.stream_audio_bytes(
                    text,
                    voice_id=voice_id,
                    model_id=model_id,
                    audio_encoding=audio_encoding,
                    speaking_rate=speaking_rate,
                ):
                    audio_file.write(chunk)
                    wrote_any = True
            if not wrote_any:
                out_path.unlink(missing_ok=True)
                raise ServiceUnavailableError("Cartesia TTS returned no audio content.")
            return out_path
        except Exception:
            out_path.unlink(missing_ok=True)
            raise


_cartesia_tts_singleton: CartesiaTTSProvider | None = None


def get_tts_provider() -> CartesiaTTSProvider:
    global _cartesia_tts_singleton
    if _cartesia_tts_singleton is None:
        _cartesia_tts_singleton = CartesiaTTSProvider()
    return _cartesia_tts_singleton
