import base64
import json
import shutil
import subprocess
import uuid
from pathlib import Path

import httpx

from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError


class InworldTTSProvider:
    """Inworld streaming NDJSON TTS provider writing MP3 audio into storage/exports."""

    @staticmethod
    def is_available() -> bool:
        settings = get_settings()
        return bool(settings.INWORLD_API_KEY.strip())

    def synthesize(self, text: str) -> Path | None:
        settings = get_settings()
        if not settings.INWORLD_API_KEY.strip():
            return None

        payload = {
            "text": text,
            "voiceId": settings.INWORLD_TTS_VOICE_ID,
            "modelId": settings.INWORLD_TTS_MODEL_ID,
            "audioConfig": {
                "audioEncoding": "MP3",
                "speakingRate": 1,
                "sampleRateHertz": 48000,
            },
            "deliveryMode": "BALANCED",
        }

        out_path = settings.export_dir / f"voice_{uuid.uuid4().hex}.mp3"
        try:
            with httpx.Client(timeout=60.0) as client, client.stream(
                "POST",
                settings.INWORLD_TTS_URL,
                headers={
                    "Authorization": f"Basic {settings.INWORLD_API_KEY}",
                    "Content-Type": "application/json",
                },
                json=payload,
            ) as response:
                response.raise_for_status()
                with out_path.open("wb") as audio_file:
                    for line in response.iter_lines():
                        if not line or not line.strip():
                            continue
                        message = json.loads(line)
                        if "error" in message:
                            raise RuntimeError(message["error"].get("message", "Synthesis failed"))
                        chunk = message.get("result", {}).get("audioContent")
                        if chunk:
                            audio_file.write(base64.b64decode(chunk))
            return out_path
        except (httpx.HTTPError, RuntimeError, ValueError) as exc:
            out_path.unlink(missing_ok=True)
            raise ServiceUnavailableError(f"Inworld TTS synthesis failed: {exc}") from exc


class PiperTTSProvider:
    """Local Piper TTS provider writing WAV audio responses into storage/exports."""

    @staticmethod
    def is_available() -> bool:
        settings = get_settings()
        has_bin = shutil.which(settings.PIPER_BIN_PATH) is not None
        has_model = bool(settings.PIPER_MODEL_PATH) and Path(settings.PIPER_MODEL_PATH).exists()
        return has_bin and has_model

    def synthesize(self, text: str) -> Path | None:
        if not self.is_available():
            return None
        settings = get_settings()
        out_path = settings.export_dir / f"voice_{uuid.uuid4().hex}.wav"
        subprocess.run(
            [
                settings.PIPER_BIN_PATH,
                "--model",
                settings.PIPER_MODEL_PATH,
                "--output_file",
                str(out_path),
            ],
            input=text,
            text=True,
            capture_output=True,
            check=True,
            timeout=60,
        )
        return out_path


_inworld_tts_singleton: InworldTTSProvider | None = None
_piper_tts_singleton: PiperTTSProvider | None = None


def get_tts_provider() -> InworldTTSProvider | PiperTTSProvider:
    global _inworld_tts_singleton, _piper_tts_singleton
    settings = get_settings()
    if settings.TTS_PROVIDER.lower() == "inworld" and settings.INWORLD_API_KEY.strip():
        if _inworld_tts_singleton is None:
            _inworld_tts_singleton = InworldTTSProvider()
        return _inworld_tts_singleton
    if _piper_tts_singleton is None:
        _piper_tts_singleton = PiperTTSProvider()
    return _piper_tts_singleton
