from unittest.mock import patch

from app.ai.whisper import TranscribedSegment
from app.schemas.chat import ChatAskResponse, CitationOut
from tests.conftest import build_valid_wav_bytes, register_and_get_headers
from tests.test_rag_15_questions import _seed_meeting_segments


def test_search_and_pdf_export_and_voice_pipeline(client, db_session):
    headers, _ = register_and_get_headers(client, "searchpdf@talknotes.ai", "Search PDF User")
    _, meeting = _seed_meeting_segments(db_session, "searchpdf@talknotes.ai", "Q3 Budget Sync")

    # Search endpoints
    s_all = client.get("/api/v1/search/all?q=budget", headers=headers)
    assert s_all.status_code == 200
    assert s_all.json()["total"] >= 2

    s_tr = client.get("/api/v1/search/transcripts?q=50,000", headers=headers)
    assert s_tr.status_code == 200
    assert s_tr.json()["total"] == 1
    assert s_tr.json()["items"][0]["segment_id"] == "seg_002"

    # Real ReportLab PDF export
    pdf_resp = client.get(f"/api/v1/meetings/{meeting.id}/export/pdf", headers=headers)
    assert pdf_resp.status_code == 200
    assert pdf_resp.headers["content-type"] == "application/pdf"
    assert pdf_resp.content.startswith(b"%PDF-")

    # Voice pipeline (transcribe + ask)
    wav_bytes = build_valid_wav_bytes(0.4)
    with patch("app.services.voice_service.get_stt_provider") as mock_w:
        mock_w.return_value.transcribe_file.return_value = (
            [TranscribedSegment(0.0, 2.0, "What budget did Priya mention?", 0.99, "en")],
            "en",
        )
        tr_resp = client.post(
            "/api/v1/voice/transcribe",
            headers=headers,
            files={"file": ("q.wav", wav_bytes, "audio/wav")},
        )
        assert tr_resp.status_code == 200
        assert "budget" in tr_resp.json()["text"].lower()

        with patch("app.services.voice_service.answer_question_with_rag") as mock_rag, patch(
            "app.services.voice_service.get_tts_provider"
        ) as mock_tts:
            mock_tts.return_value.synthesize.return_value = None
            mock_tts.return_value.is_available.return_value = False
            mock_rag.return_value = ChatAskResponse(
                answer="Priya mentioned a budget of ₹50,000.",
                grounded=True,
                citations=[
                    CitationOut(
                        meeting_id=str(meeting.id),
                        meeting_title=meeting.title,
                        segment_id="seg_002",
                        speaker_label="Priya",
                        start_time=125.5,
                        end_time=131.2,
                        text="Our total marketing budget is ₹50,000.",
                    )
                ],
            )
            ask_resp = client.post(
                "/api/v1/voice/ask",
                headers=headers,
                files={"file": ("q.wav", wav_bytes, "audio/wav")},
                data={"meeting_id": str(meeting.id), "language": "en"},
            )
            assert ask_resp.status_code == 200
            assert ask_resp.json()["grounded"] is True
            assert len(ask_resp.json()["citations"]) == 1

