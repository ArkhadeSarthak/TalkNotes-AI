import base64
import json
from pathlib import Path
from unittest.mock import MagicMock, patch

from app.ai.stt import InworldSTTProvider
from app.ai.tts import InworldTTSProvider
from app.config import get_settings
from tests.conftest import build_valid_wav_bytes


def test_inworld_stt_provider_parses_words_and_fallback(tmp_path: Path):
    wav_path = tmp_path / "sample.wav"
    wav_path.write_bytes(build_valid_wav_bytes(0.5))

    settings = get_settings()
    prev_key = settings.INWORLD_API_KEY
    settings.INWORLD_API_KEY = "test-key"
    try:
        mock_resp = MagicMock()
        mock_resp.raise_for_status.return_value = None
        mock_resp.json.return_value = {
            "result": {
                "transcription": {
                    "languageCode": "en",
                    "transcript": "Our marketing budget is 50000.",
                    "words": [
                        {"word": "Our", "startTime": "0.1s", "endTime": "0.3s"},
                        {"word": "marketing", "startTime": "0.3s", "endTime": "0.7s"},
                        {"word": "budget", "startTime": "0.7s", "endTime": "1.0s"},
                        {"word": "is", "startTime": "1.0s", "endTime": "1.2s"},
                        {"word": "50000.", "startTime": "1.2s", "endTime": "1.6s"},
                    ],
                }
            }
        }

        with patch("app.ai.stt.httpx.Client") as mock_client_cls:
            mock_client_cls.return_value.__enter__.return_value.post.return_value = mock_resp
            segs, lang = InworldSTTProvider().transcribe_file(wav_path, language="auto", offset_seconds=10.0)

        assert lang == "en"
        assert len(segs) == 1
        assert segs[0].start_time == 10.1
        assert segs[0].end_time == 11.6
        assert "50000." in segs[0].text
    finally:
        settings.INWORLD_API_KEY = prev_key


def test_inworld_tts_provider_streams_ndjson_mp3(tmp_path: Path):
    settings = get_settings()
    prev_key = settings.INWORLD_API_KEY
    prev_exp = settings.EXPORT_STORAGE_PATH
    settings.INWORLD_API_KEY = "test-key"
    settings.EXPORT_STORAGE_PATH = str(tmp_path)

    try:
        chunk1 = base64.b64encode(b"ID3\x03\x00").decode()
        chunk2 = base64.b64encode(b"\xff\xfb\x90\x00").decode()
        lines = [
            json.dumps({"result": {"audioContent": chunk1}}),
            json.dumps({"result": {"audioContent": chunk2}}),
        ]

        mock_stream_resp = MagicMock()
        mock_stream_resp.raise_for_status.return_value = None
        mock_stream_resp.iter_lines.return_value = lines

        with patch("app.ai.tts.httpx.Client") as mock_client_cls:
            client_inst = mock_client_cls.return_value.__enter__.return_value
            client_inst.stream.return_value.__enter__.return_value = mock_stream_resp

            out_path = InworldTTSProvider().synthesize("Hello Sarthak, how are you")

        assert out_path is not None
        assert out_path.exists()
        assert out_path.suffix == ".mp3"
        assert out_path.read_bytes() == b"ID3\x03\x00\xff\xfb\x90\x00"
    finally:
        settings.INWORLD_API_KEY = prev_key
        settings.EXPORT_STORAGE_PATH = prev_exp

