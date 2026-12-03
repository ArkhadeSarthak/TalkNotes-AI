from pathlib import Path
from unittest.mock import MagicMock, patch

from app.ai.tts import CartesiaTTSProvider, get_tts_provider
from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError
from app.models.summary import Summary
from tests.conftest import register_and_get_headers
from tests.test_rag_15_questions import _seed_meeting_segments


def test_cartesia_tts_voices_streaming_and_spoken_summary(client, db_session, tmp_path: Path, monkeypatch):
    headers, _ = register_and_get_headers(client, "tts@talknotes.ai", "TTS User")
    _, meeting = _seed_meeting_segments(db_session, "tts@talknotes.ai", "Q3 Executive Sync")
    db_session.add(
        Summary(
            meeting_id=meeting.id,
            points=["Budget approved at 50k.", "Launch set for Nov 15."],
            executive_overview="The team approved the Q3 roadmap.",
            model_used="gemini-4-hydrogen",
        )
    )
    db_session.commit()

    settings = get_settings()
    monkeypatch.setattr(settings, "CARTESIA_API_KEY", "sk_car_test_secret")
    monkeypatch.setattr(settings, "CARTESIA_VOICE_ID", "3945925b-9143-4b7d-9ab5-cc4878001106")
    monkeypatch.setattr(settings, "CARTESIA_MODEL_ID", "sonic-3.6")
    monkeypatch.setattr(settings, "EXPORT_STORAGE_PATH", str(tmp_path))

    assert isinstance(get_tts_provider(), CartesiaTTSProvider)

    mock_stream_resp = MagicMock(status_code=200)
    mock_stream_resp.iter_bytes.return_value = [b"ID3\x03\x00", b"\xff\xfb\x90\x00"]

    mock_voices_resp = MagicMock(status_code=200)
    mock_voices_resp.json.return_value = {
        "data": [
            {
                "id": "87bc56aa-ab01-4baa-9071-77d497064686",
                "name": "Jordan",
                "language": "en",
                "description": "Clear voice",
            }
        ]
    }

    with patch("app.ai.tts.httpx.Client") as mock_client_cls:
        client_inst = mock_client_cls.return_value.__enter__.return_value
        client_inst.stream.return_value.__enter__.return_value = mock_stream_resp
        client_inst.get.return_value = mock_voices_resp

        out_path = CartesiaTTSProvider().synthesize("Hello, testing Cartesia sonic-3.6!")
        assert out_path is not None and out_path.exists()
        assert out_path.suffix == ".mp3"
        assert out_path.read_bytes() == b"ID3\x03\x00\xff\xfb\x90\x00"

        stream_call = client_inst.stream.call_args
        assert stream_call.args[1].endswith("/tts/bytes")
        assert stream_call.kwargs["headers"]["Authorization"] == "Bearer sk_car_test_secret"
        assert stream_call.kwargs["json"]["model_id"] == "sonic-3.6"
        assert stream_call.kwargs["json"]["voice"] == {
            "mode": "id",
            "id": "3945925b-9143-4b7d-9ab5-cc4878001106",
        }

        # Spoken summary endpoint
        speak_resp = client.post(
            f"/api/v1/meetings/{meeting.id}/summary/speak",
            headers=headers,
            json={"voice_id": "3945925b-9143-4b7d-9ab5-cc4878001106", "audio_encoding": "MP3"},
        )
        assert speak_resp.status_code == 200
        assert speak_resp.json()["available"] is True
        assert speak_resp.json()["voice_id"] == "3945925b-9143-4b7d-9ab5-cc4878001106"

        # Direct streaming endpoint
        stream_resp = client.post(
            "/api/v1/voice/stream",
            headers=headers,
            json={"text": "Short AI answer."},
        )
        assert stream_resp.status_code == 200
        assert stream_resp.headers["content-type"].startswith("audio/mpeg")
        assert stream_resp.content == b"ID3\x03\x00\xff\xfb\x90\x00"

        # Voices catalog includes configured Max voice + API voices
        voices_resp = client.get("/api/v1/voice/voices", headers=headers)
        assert voices_resp.status_code == 200
        assert voices_resp.json()["default_voice_id"] == "3945925b-9143-4b7d-9ab5-cc4878001106"
        assert voices_resp.json()["default_model_id"] == "sonic-3.6"
        voice_ids = [v["voice_id"] for v in voices_resp.json()["voices"]]
        assert "3945925b-9143-4b7d-9ab5-cc4878001106" in voice_ids
        assert "87bc56aa-ab01-4baa-9071-77d497064686" in voice_ids


def test_cartesia_tts_error_never_leaks_api_key(monkeypatch):
    settings = get_settings()
    secret = "sk_car_DO_NOT_LEAK_KEY"
    monkeypatch.setattr(settings, "CARTESIA_API_KEY", secret)

    err_resp = MagicMock(status_code=401)
    err_resp.read.return_value = b'{"error":{"message":"Invalid Cartesia API key"}}'

    with patch("app.ai.tts.httpx.Client") as mock_client_cls:
        mock_client_cls.return_value.__enter__.return_value.stream.return_value.__enter__.return_value = err_resp
        try:
            CartesiaTTSProvider().synthesize("Test speech")
            raise AssertionError("Expected ServiceUnavailableError")
        except ServiceUnavailableError as exc:
            assert exc.status_code == 503
            assert "401" in exc.detail
            assert secret not in exc.detail

