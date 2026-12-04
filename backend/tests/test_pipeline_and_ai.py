from unittest.mock import patch

from app.ai.schemas.ai_output import (
    ActionItemAI,
    ActionItemsAIOutput,
    DecisionAI,
    DecisionsAIOutput,
    SummaryAIOutput,
)
from app.ai.stt import TranscribedSegment
from app.models.meeting import Meeting
from app.services.action_item_service import extract_action_items
from app.services.decision_service import extract_decisions
from app.services.summarization_service import generate_meeting_summary
from app.services.transcription_service import transcribe_meeting_audio
from tests.conftest import build_valid_wav_bytes, register_and_get_headers


def test_transcription_summary_actions_decisions_pipeline(client, db_session):
    headers, _ = register_and_get_headers(client, "pipeline@talknotes.ai", "Pipeline Owner")

    wav_bytes = build_valid_wav_bytes(0.5)
    with patch("app.api.v1.meetings.process_meeting_pipeline_task.delay") as mock_delay:
        mock_delay.return_value = type("Res", (), {"id": "mock-task"})()
        up = client.post(
            "/api/v1/meetings/upload",
            headers=headers,
            files={"file": ("sprint.wav", wav_bytes, "audio/wav")},
            data={"title": "Marketing Campaign Sync", "language": "en"},
        )
    assert up.status_code == 202
    meeting_id = up.json()["meeting_id"]
    meeting = db_session.get(Meeting, meeting_id if not isinstance(meeting_id, str) else __import__("uuid").UUID(meeting_id))

    fake_segments = [
        TranscribedSegment(0.0, 4.5, "Welcome to the marketing campaign sync.", 0.98, "en"),
        TranscribedSegment(125.5, 131.2, "Our total marketing budget is ₹50,000.", 0.99, "en"),
        TranscribedSegment(140.0, 148.0, "Priya will send the revised proposal by Friday.", 0.97, "en"),
    ]

    with patch("app.services.transcription_service.get_stt_provider") as mock_w, patch(
        "app.services.transcription_service.run_optional_diarization", return_value=None
    ):
        mock_w.return_value.transcribe_file.return_value = (fake_segments, "en")
        segs = transcribe_meeting_audio(db_session, meeting=meeting)
        assert len(segs) == 3
        assert segs[0].speaker_label == "Unknown Speaker"

        # Re-running transcription must replace, not duplicate
        segs_retry = transcribe_meeting_audio(db_session, meeting=meeting)
        assert len(segs_retry) == 3

    fake_summary = SummaryAIOutput(
        summary=[
            "The team discussed the marketing campaign.",
            "The client requested a revised proposal.",
            "The ₹50,000 budget was reviewed.",
            "Campaign timeline was confirmed.",
            "Priya will send the revised proposal by Friday.",
        ],
        executive_overview="Reviewed marketing campaign budget of ₹50,000 and proposal timeline.",
    )
    fake_actions = ActionItemsAIOutput(
        action_items=[
            ActionItemAI(
                task="Send revised proposal",
                owner="Priya",
                due_date="Friday",
                priority="HIGH",
                status="pending",
                evidence_segment_ids=["seg_003"],
            ),
            ActionItemAI(
                task="Confirm campaign channels",
                owner="not mentioned",
                due_date="not mentioned",
                priority="MEDIUM",
                status="pending",
                evidence_segment_ids=["seg_001"],
            ),
        ]
    )
    fake_decisions = DecisionsAIOutput(
        decisions=[
            DecisionAI(
                decision="Approve ₹50,000 marketing budget",
                rationale="Budget confirmed in segment 2",
                evidence_segment_ids=["seg_002"],
            )
        ]
    )

    with patch("app.services.summarization_service.get_llm_client") as m1, patch(
        "app.services.action_item_service.get_llm_client"
    ) as m2, patch("app.services.decision_service.get_llm_client") as m3:
        m1.return_value.generate_structured.return_value = fake_summary
        m2.return_value.generate_structured.return_value = fake_actions
        m3.return_value.generate_structured.return_value = fake_decisions

        summary = generate_meeting_summary(db_session, meeting=meeting)
        actions = extract_action_items(db_session, meeting=meeting)
        decisions = extract_decisions(db_session, meeting=meeting)

    assert len(summary.points) == 5
    assert len(actions) == 2
    assert actions[1].owner == "not mentioned"
    assert len(decisions) == 1
    assert decisions[0].timestamps == [125.5]

    # Verify via HTTP endpoints
    assert client.get(f"/api/v1/meetings/{meeting_id}/transcript", headers=headers).status_code == 200
    assert len(client.get(f"/api/v1/meetings/{meeting_id}/summary", headers=headers).json()["points"]) == 5

    action_id = actions[0].id
    upd_act = client.put(
        f"/api/v1/action-items/{action_id}",
        headers=headers,
        json={"completed": True},
    )
    assert upd_act.status_code == 200
    assert upd_act.json()["completed"] is True
    assert upd_act.json()["status"] == "completed"


def test_acoustic_diarization_separates_distinct_speakers(tmp_path):
    import struct
    import wave
    import numpy as np
    from app.ai.diarization import AcousticDiarizationProvider

    wav_path = tmp_path / "two_speakers.wav"
    sr = 16000
    t = np.linspace(0, 1.0, sr, endpoint=False)
    tone1 = (0.4 * np.sin(2 * np.pi * 220 * t) * 32767).astype(np.int16)
    tone2 = (0.4 * np.sin(2 * np.pi * 2000 * t) * 32767).astype(np.int16)
    samples = np.concatenate([tone1, tone2])
    with wave.open(str(wav_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sr)
        wf.writeframes(struct.pack("<" + "h" * samples.size, *samples.tolist()))

    segs = [
        TranscribedSegment(0.0, 1.0, "Hello from speaker one.", 0.98, "en"),
        TranscribedSegment(1.0, 2.0, "Reply from speaker two.", 0.98, "en"),
    ]
    turns = AcousticDiarizationProvider().diarize(wav_path, segments=segs)
    assert turns is not None
    assert len(turns) == 2
    assert turns[0].speaker_label == "Speaker 1"
    assert turns[1].speaker_label == "Speaker 2"

