from unittest.mock import patch

from app.ai.schemas.ai_output import (
    ActionItemsAIOutput,
    DecisionsAIOutput,
    SummaryAIOutput,
)
from app.ai.whisper import TranscribedSegment
from app.models.meeting import Meeting
from app.models.processing_job import ProcessingJob
from app.workers.tasks import process_meeting_pipeline_task
from tests.conftest import build_valid_wav_bytes, register_and_get_headers


def test_health_endpoint(client):
    resp = client.get("/health")
    assert resp.status_code == 200
    body = resp.json()
    assert body["app"] == "TalkNotes AI"
    assert "dependencies" in body
    assert "database" in body["dependencies"]


def test_celery_worker_pipeline_end_to_end(client, db_session):
    headers, _ = register_and_get_headers(client, "worker@talknotes.ai", "Worker User")
    wav_bytes = build_valid_wav_bytes(0.4)

    with patch("app.api.v1.meetings.process_meeting_pipeline_task.delay") as mock_delay:
        mock_delay.return_value = type("Res", (), {"id": "task-e2e"})()
        up = client.post(
            "/api/v1/meetings/upload",
            headers=headers,
            files={"file": ("e2e.wav", wav_bytes, "audio/wav")},
            data={"title": "E2E Worker Sync", "language": "en"},
        )
    assert up.status_code == 202
    job_id = up.json()["job_id"]
    meeting_id = up.json()["meeting_id"]

    fake_segments = [
        TranscribedSegment(0.0, 5.0, "Agreed to ship TalkNotes AI backend this Friday.", 0.99, "en")
    ]
    fake_summary = SummaryAIOutput(
        summary=["Point 1", "Point 2", "Point 3", "Point 4", "Point 5"],
        executive_overview="Shipped TalkNotes AI backend.",
    )

    # Patch SessionLocal inside tasks.py to use test db_session without closing it prematurely
    class _NoCloseSession:
        def __init__(self, inner):
            self._inner = inner

        def __getattr__(self, name):
            return getattr(self._inner, name)

        def close(self):
            pass

    with patch("app.workers.tasks.SessionLocal", return_value=_NoCloseSession(db_session)), patch(
        "app.services.transcription_service.get_stt_provider"
    ) as mock_w, patch(
        "app.services.transcription_service.run_optional_diarization", return_value=None
    ), patch("app.services.summarization_service.get_llm_client") as m1, patch(
        "app.services.action_item_service.get_llm_client"
    ) as m2, patch("app.services.decision_service.get_llm_client") as m3, patch(
        "app.services.vector_service.embed_texts", return_value=[[0.1, 0.2]]
    ), patch("app.services.vector_service.get_vector_store"):
        mock_w.return_value.transcribe_file.return_value = (fake_segments, "en")
        m1.return_value.generate_structured.return_value = fake_summary
        m2.return_value.generate_structured.return_value = ActionItemsAIOutput(action_items=[])
        m3.return_value.generate_structured.return_value = DecisionsAIOutput(decisions=[])

        res = process_meeting_pipeline_task(job_id)

    assert res["status"] == "completed"
    status_resp = client.get(f"/api/v1/meetings/{meeting_id}/status", headers=headers)
    assert status_resp.status_code == 200
    assert status_resp.json()["status"] == "completed"
    assert status_resp.json()["progress"] == 100

