from pathlib import Path
from unittest.mock import MagicMock, patch

from app.ai.stt import GroqSTTProvider, get_stt_provider
from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError
from app.utils.audio_chunking import split_audio_for_max_bytes
from tests.conftest import build_valid_wav_bytes


def _build_synthetic_mp3_bytes(num_frames: int = 10) -> bytes:
    # MPEG1 Layer III, 128 kbps (idx=9), 44100 Hz (idx=0), no padding (0) -> 417 bytes per frame
    header = bytes([0xFF, 0xFB, 0x90, 0x00])
    frame = header + b"\x00" * (417 - 4)
    return frame * num_frames


def test_get_stt_provider_returns_groq(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "STT_PROVIDER", "groq")
    assert isinstance(get_stt_provider(), GroqSTTProvider)


def test_groq_stt_verbose_json_parsing_and_chunked_large_mp3(tmp_path: Path, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "STT_PROVIDER", "groq")
    monkeypatch.setattr(settings, "GROQ_API_KEY", "gsk_test_secret_token")
    monkeypatch.setattr(settings, "GROQ_STT_MODEL", "whisper-large-v3-turbo")
    # Force pure-Python MPEG frame splitter to produce 2 chunks
    monkeypatch.setattr(settings, "GROQ_STT_MAX_BYTES", 2000)
    monkeypatch.setattr(settings, "GROQ_STT_CHUNK_TARGET_BYTES", 2000)

    mp3_path = tmp_path / "meeting.mp3"
    mp3_path.write_bytes(_build_synthetic_mp3_bytes(10))  # 4170 bytes -> splits cleanly into chunks

    chunks = split_audio_for_max_bytes(mp3_path, tmp_path / "chunks", max_bytes=2000, target_bytes=2000)
    assert len(chunks) >= 2
    assert all(c.path.stat().st_size <= 2000 for c in chunks)
    assert chunks[0].offset_seconds == 0.0
    assert chunks[1].offset_seconds > 0.0

    mock_resp_1 = MagicMock(status_code=200)
    mock_resp_1.json.return_value = {
        "language": "English",
        "duration": 0.10,
        "segments": [{"start": 0.0, "end": 0.1, "text": "Chunk one spoken.", "avg_logprob": -0.1}],
    }
    mock_resp_2 = MagicMock(status_code=200)
    mock_resp_2.json.return_value = {
        "language": "English",
        "duration": 0.10,
        "segments": [{"start": 0.0, "end": 0.1, "text": "Chunk two spoken.", "avg_logprob": -0.2}],
    }
    mock_resp_3 = MagicMock(status_code=200)
    mock_resp_3.json.return_value = {
        "language": "English",
        "duration": 0.05,
        "segments": [{"start": 0.0, "end": 0.05, "text": "Chunk three spoken.", "avg_logprob": -0.15}],
    }

    progress_updates: list[tuple[str, int]] = []
    with patch("app.ai.stt.httpx.Client") as mock_client_cls:
        post_fn = mock_client_cls.return_value.__enter__.return_value.post
        post_fn.side_effect = [mock_resp_1, mock_resp_2, mock_resp_3]
        segs, lang = GroqSTTProvider().transcribe_file(
            mp3_path,
            language="auto",
            progress_cb=lambda st, pct: progress_updates.append((st, pct)),
        )

    assert lang == "en"
    assert len(segs) == len(chunks)
    assert segs[0].text == "Chunk one spoken."
    assert segs[1].start_time > 0.0
    assert all(st == "transcribing_groq" for st, _ in progress_updates)
    sent_data = post_fn.call_args_list[0].kwargs["data"]
    assert sent_data["model"] == "whisper-large-v3-turbo"
    assert sent_data["response_format"] == "verbose_json"


def test_groq_stt_api_error_never_leaks_key_and_wav_chunking(tmp_path: Path, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "GROQ_API_KEY", "gsk_DO_NOT_LEAK_ME")
    wav_path = tmp_path / "sample.wav"
    wav_path.write_bytes(build_valid_wav_bytes(1.0))

    # Pure-Python WAV splitter splits > max_bytes cleanly
    wav_chunks = split_audio_for_max_bytes(wav_path, tmp_path / "wchunks", max_bytes=16000, target_bytes=16000)
    assert len(wav_chunks) >= 2
    assert wav_chunks[1].offset_seconds > 0.0

    err_resp = MagicMock(status_code=401, text='{"error":{"message":"Invalid API Key"}}')
    err_resp.json.return_value = {"error": {"message": "Invalid API Key"}}

    with patch("app.ai.stt.httpx.Client") as mock_client_cls:
        mock_client_cls.return_value.__enter__.return_value.post.return_value = err_resp
        try:
            GroqSTTProvider().transcribe_file(wav_path, language="en")
            raise AssertionError("Expected ServiceUnavailableError")
        except ServiceUnavailableError as exc:
            assert exc.status_code == 503
            assert "401" in exc.detail
            assert "gsk_DO_NOT_LEAK_ME" not in exc.detail

