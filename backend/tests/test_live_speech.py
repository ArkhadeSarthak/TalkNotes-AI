from unittest.mock import patch

from app.ai.stt import GroqSTTProvider
from app.config import get_settings
from app.models.summary import Summary
from app.schemas.chat import ChatAskResponse
from app.services import transcription_service, voice_service
from app.services.speech.speech_manager import get_live_speech_manager
from tests.conftest import register_and_get_headers
from tests.test_rag_15_questions import _seed_meeting_segments


def test_live_speech_providers_and_strict_isolation(client, db_session):
    headers, _ = register_and_get_headers(client, "speechiso@talknotes.ai", "Speech Isolation User")

    # 1. Verify providers endpoint exposes strict separation & Cartesia default
    resp = client.get("/api/v1/voice/providers", headers=headers)
    assert resp.status_code == 200
    data = resp.json()
    assert data["meeting_transcription_stt"] == "groq"
    assert data["live_stt_provider"] == "moonshine"
    assert data["live_stt_available"] is True
    assert data["default_tts_provider"] == "cartesia"
    provider_ids = [p["id"] for p in data["tts_providers"]]
    assert provider_ids == ["cartesia", "pocket"]
    assert data["tts_providers"][0]["is_default"] is True
    assert data["tts_providers"][1]["is_default"] is False

    # 2. Meeting transcription must continue using GroqSTTProvider (never Moonshine)
    assert transcription_service.get_stt_provider() is not None
    assert isinstance(transcription_service.get_stt_provider(), GroqSTTProvider)

    # 3. Invalid TTS provider selection returns 400 cleanly
    bad_voices = client.get("/api/v1/voice/voices?provider=unknown_engine", headers=headers)
    assert bad_voices.status_code == 400

    bad_synth = client.post(
        "/api/v1/voice/synthesize",
        headers=headers,
        json={"text": "Hello", "tts_provider": "invalid_provider"},
    )
    assert bad_synth.status_code == 400

    # 4. Pocket TTS voice catalog works independently of Cartesia
    pocket_voices = client.get("/api/v1/voice/voices?provider=pocket", headers=headers)
    assert pocket_voices.status_code == 200
    assert pocket_voices.json()["tts_provider"] == "pocket"
    assert pocket_voices.json()["default_voice_id"] == "alba"
    assert any(v["voice_id"] == "alba" for v in pocket_voices.json()["voices"])


def test_real_pocket_tts_synthesis_streaming_and_moonshine_stt_roundtrip(client, db_session):
    headers, _ = register_and_get_headers(client, "livevoice@talknotes.ai", "Live Voice User")
    _, meeting = _seed_meeting_segments(db_session, "livevoice@talknotes.ai", "Marketing Roadmap")

    # 1. Generate real spoken audio using Pocket TTS on CPU (/api/v1/voice/synthesize)
    synth_resp = client.post(
        "/api/v1/voice/synthesize",
        headers=headers,
        json={
            "text": "What is our total marketing budget?",
            "voice_id": "alba",
            "tts_provider": "pocket",
        },
    )
    assert synth_resp.status_code == 200, synth_resp.text
    synth_data = synth_resp.json()
    assert synth_data["available"] is True
    assert synth_data["tts_provider"] == "pocket"
    assert synth_data["audio_url"]
    file_name = synth_data["audio_url"].split("/")[-1]

    audio_resp = client.get(f"/api/v1/voice/audio/{file_name}", headers=headers)
    assert audio_resp.status_code == 200
    assert audio_resp.headers["content-type"] == "audio/wav"
    wav_bytes = audio_resp.content
    assert wav_bytes[:4] == b"RIFF" and wav_bytes[8:12] == b"WAVE"
    assert len(wav_bytes) > 4000

    # 2. Verify Pocket TTS streaming endpoint yields valid WAV bytes
    stream_resp = client.post(
        "/api/v1/voice/stream",
        headers=headers,
        json={"text": "Testing streaming Pocket TTS.", "tts_provider": "pocket"},
    )
    assert stream_resp.status_code == 200
    assert stream_resp.headers["content-type"].startswith("audio/wav")
    assert stream_resp.content[:4] == b"RIFF"

    # 3. Transcribe the real generated WAV using real Moonshine STT (/api/v1/voice/transcribe)
    tr_resp = client.post(
        "/api/v1/voice/transcribe",
        headers=headers,
        files={"file": ("question.wav", wav_bytes, "audio/wav")},
        data={"language": "en"},
    )
    assert tr_resp.status_code == 200, tr_resp.text
    tr_data = tr_resp.json()
    assert tr_data["provider"] == "moonshine"
    assert "marketing" in tr_data["text"].lower() or "budget" in tr_data["text"].lower()

    # 4. Full Live Voice Chat conversation: real Moonshine STT -> RAG -> real Pocket TTS
    with patch("app.services.voice_service.answer_question_with_rag") as mock_rag:
        mock_rag.return_value = ChatAskResponse(
            answer="Our total marketing budget is fifty thousand.",
            grounded=True,
            citations=[],
        )
        ask_resp = client.post(
            "/api/v1/voice/ask",
            headers=headers,
            files={"file": ("question.wav", wav_bytes, "audio/wav")},
            data={"meeting_id": str(meeting.id), "language": "en", "tts_provider": "pocket"},
        )
    assert ask_resp.status_code == 200, ask_resp.text
    ask_data = ask_resp.json()
    assert ask_data["tts_provider"] == "pocket"
    assert ask_data["tts_available"] is True
    assert ask_data["audio_url"]
    assert "budget" in ask_data["transcript"].lower() or "marketing" in ask_data["transcript"].lower()

    # 5. Live WebSocket Moonshine streaming STT (/api/v1/voice/live/stt)
    from app.services.speech.audio_utils import parse_wav_bytes_to_float32_mono
    import numpy as np

    # Extract JWT token from Authorization header
    jwt_token = headers["Authorization"].split(" ", 1)[1]
    samples, sr = parse_wav_bytes_to_float32_mono(wav_bytes, target_sr=16000)
    pcm16_bytes = (np.clip(np.array(samples, dtype=np.float32), -1.0, 1.0) * 32767.0).astype("<i2").tobytes()

    with client.websocket_connect(f"/api/v1/voice/live/stt?token={jwt_token}&language=en&sample_rate={sr}") as ws:
        ready_msg = ws.receive_json()
        assert ready_msg["type"] == "ready"
        assert ready_msg["provider"] == "moonshine"

        chunk_size = 6400  # 200ms of 16kHz mono PCM16
        partials: list[str] = []
        for idx in range(0, len(pcm16_bytes), chunk_size):
            ws.send_bytes(pcm16_bytes[idx : idx + chunk_size])
        ws.send_json({"type": "stop"})

        final_msg = None
        for _ in range(100):
            msg = ws.receive_json()
            if msg["type"] == "partial":
                partials.append(msg["text"])
            elif msg["type"] == "final":
                final_msg = msg
                break

        assert final_msg is not None
        assert final_msg["provider"] == "moonshine"
        assert "marketing" in final_msg["text"].lower() or "budget" in final_msg["text"].lower()

    # 6. Verify Cartesia TTS remains default in /voice/ask & meeting summary speak stays on Cartesia
    db_session.add(
        Summary(
            meeting_id=meeting.id,
            points=["Budget is 50k."],
            executive_overview="Reviewed marketing budget.",
            model_used="gemini-2.5-flash",
        )
    )
    db_session.commit()

    with patch("app.services.voice_service.answer_question_with_rag") as mock_rag, patch.object(
        get_live_speech_manager()._cartesia_tts, "synthesize", return_value=None
    ) as mock_cartesia_synth:
        mock_rag.return_value = type(
            "R",
            (),
            {"answer": "Budget is 50k.", "grounded": True, "citations": []},
        )()
        default_ask = client.post(
            "/api/v1/voice/ask",
            headers=headers,
            files={"file": ("question.wav", wav_bytes, "audio/wav")},
            data={"meeting_id": str(meeting.id), "language": "en"},
        )
        assert default_ask.status_code == 200
        assert default_ask.json()["tts_provider"] == "cartesia"
        assert default_ask.json()["tts_available"] is False  # Failed TTS does not crash chat
        mock_cartesia_synth.assert_called_once()

        # Meeting summary speech must still call Cartesia even if LIVE_TTS_PROVIDER were pocket
        speak_resp = client.post(
            f"/api/v1/meetings/{meeting.id}/summary/speak",
            headers=headers,
            json={},
        )
        assert speak_resp.status_code == 200
        assert speak_resp.json()["tts_provider"] == "cartesia"
        assert mock_cartesia_synth.call_count == 2


def test_meeting_transcription_regression_uses_groq(client, db_session, monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "LIVE_TTS_PROVIDER", "pocket")
    provider = transcription_service.get_stt_provider()
    assert isinstance(provider, GroqSTTProvider)

    headers, _ = register_and_get_headers(client, "mtgiso@talknotes.ai", "Meeting Iso")
    _, meeting = _seed_meeting_segments(db_session, "mtgiso@talknotes.ai", "Isolated Summary")
    db_session.add(
        Summary(
            meeting_id=meeting.id,
            points=["Point 1."],
            executive_overview="Summary text.",
            model_used="gemini-2.5-flash",
        )
    )
    db_session.commit()

    with patch.object(
        get_live_speech_manager()._cartesia_tts, "synthesize", return_value=None
    ) as mock_cartesia:
        resp = client.post(
            f"/api/v1/meetings/{meeting.id}/summary/speak",
            headers=headers,
            json={},
        )
    assert resp.status_code == 200
    assert resp.json()["tts_provider"] == "cartesia"
    mock_cartesia.assert_called_once()
