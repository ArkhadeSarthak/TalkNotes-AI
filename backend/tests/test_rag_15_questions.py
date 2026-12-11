import json
import uuid
from pathlib import Path
from unittest.mock import patch

from app.ai.schemas.ai_output import ChatbotAIOutput
from app.models.meeting import Meeting
from app.models.transcript import TranscriptSegment
from app.models.user import User
from tests.conftest import register_and_get_headers

QUESTIONS_PATH = Path(__file__).resolve().parents[2] / "tests" / "questions_15.json"


def _seed_meeting_segments(db_session, user_email: str, title: str):
    from sqlalchemy import select

    user = db_session.scalar(select(User).where(User.email == user_email))
    meeting = Meeting(
        user_id=user.id,
        title=title,
        category_badge="STRATEGY",
        language="en",
        status="completed",
        duration_seconds=360.0,
        tags=["roadmap", "marketing"],
    )
    db_session.add(meeting)
    db_session.flush()

    segments = [
        ("seg_001", "Marcus", 42.0, 49.0, "Marcus reported transcription latency down to 240ms on Whisper v3."),
        ("seg_002", "Priya", 125.5, 131.2, "Our total marketing budget is ₹50,000."),
        ("seg_003", "Priya", 140.0, 146.0, "Priya will send the revised proposal by Friday."),
        ("seg_004", "Alex", 210.0, 218.0, "Team decided to launch the Whisper v3 staging rollout on November 15."),
        ("seg_005", "Sarah", 280.0, 290.0, "Sarah mandated SOC2 Type II compliance and zero-retention audio storage."),
        ("seg_006", "David", 315.0, 322.0, "David will prepare the SOC2 audit logs before beta."),
    ]
    for idx, (code, sp, st, en, txt) in enumerate(segments):
        db_session.add(
            TranscriptSegment(
                meeting_id=meeting.id,
                segment_code=code,
                speaker_label=sp,
                segment_index=idx,
                start_time=st,
                end_time=en,
                confidence=0.98,
                language="en",
                text=txt,
            )
        )
    db_session.commit()
    return user, meeting


def test_rag_15_questions_and_citation_validation(client, db_session):
    headers_a, _ = register_and_get_headers(client, "raguser@talknotes.ai", "RAG User")
    headers_b, _ = register_and_get_headers(client, "otheruser@talknotes.ai", "Other User")
    user_a, meeting_a = _seed_meeting_segments(db_session, "raguser@talknotes.ai", "Marketing & Roadmap Sync")

    questions = json.loads(QUESTIONS_PATH.read_text(encoding="utf-8"))
    assert len(questions) == 15

    # Build a deterministic retrieval map grounded in seeded segments
    seg_lookup = {
        seg.segment_code: seg
        for seg in db_session.query(TranscriptSegment)
        .filter(TranscriptSegment.meeting_id == meeting_a.id)
        .all()
    }

    # Create persistent chat session
    sess_resp = client.post(
        "/api/v1/chat/sessions",
        headers=headers_a,
        json={"title": "RAG Eval Session", "scope": "meeting", "meeting_id": str(meeting_a.id)},
    )
    assert sess_resp.status_code == 201
    session_id = sess_resp.json()["id"]

    # User B must be blocked from User A's chat session
    assert client.get(f"/api/v1/chat/sessions/{session_id}", headers=headers_b).status_code == 403

    for item in questions:
        codes = item["expected_segment_codes"]
        if item["expected_grounded"]:
            hits = [
                {
                    "text": seg_lookup[c].text,
                    "metadata": {
                        "user_id": str(user_a.id),
                        "meeting_id": str(meeting_a.id),
                        "segment_ids": c,
                    },
                    "score": 0.94,
                }
                for c in codes
            ]
            llm_reply = ChatbotAIOutput(
                answer=" ".join(f"{seg_lookup[c].speaker_label}: {seg_lookup[c].text}" for c in codes),
                grounded=True,
                used_segment_ids=codes,
            )
        else:
            hits = []
            llm_reply = ChatbotAIOutput(
                answer="This was not discussed in the recording.",
                grounded=False,
                used_segment_ids=[],
            )

        with patch("app.services.rag_service.embed_query", return_value=[0.1, 0.2]), patch(
            "app.services.rag_service.query_user_vectors", return_value=hits
        ), patch("app.services.rag_service.get_llm_client") as mock_llm:
            mock_llm.return_value.generate_structured.return_value = llm_reply
            resp = client.post(
                f"/api/v1/chat/sessions/{session_id}/messages",
                headers=headers_a,
                json={"question": item["question"]},
            )

        assert resp.status_code == 200, resp.text
        data = resp.json()
        assert data["grounded"] is item["expected_grounded"], f"Failed grounded check for {item['id']}"
        assert item["expected_answer_contains"].lower() in data["answer"].lower()
        if item["expected_grounded"]:
            assert len(data["citations"]) >= 1
            assert data["citations"][0]["start_time"] == item["expected_start_time"]
            assert data["citations"][0]["segment_id"] == codes[0]
        else:
            assert data["citations"] == []

    # Verify chat message persistence (15 user + 15 assistant = 30)
    history = client.get(f"/api/v1/chat/sessions/{session_id}/messages", headers=headers_a)
    assert history.status_code == 200
    assert len(history.json()) == 30


def test_rag_refuses_fabricated_or_cross_user_citations(client, db_session):
    headers_a, _ = register_and_get_headers(client, "owner@talknotes.ai", "Owner")
    headers_b, _ = register_and_get_headers(client, "attacker@talknotes.ai", "Attacker")
    user_a, meeting_a = _seed_meeting_segments(db_session, "owner@talknotes.ai", "Confidential Sync")

    # Even if vector store somehow returned User A's chunk, User B's DB check must yield zero citations
    poisoned_hits = [
        {
            "text": "Our total marketing budget is ₹50,000.",
            "metadata": {
                "user_id": str(user_a.id),  # belongs to user_a, NOT attacker!
                "meeting_id": str(meeting_a.id),
                "segment_ids": "seg_002",
            },
            "score": 0.99,
        }
    ]
    with patch("app.services.rag_service.embed_query", return_value=[0.1, 0.2]), patch(
        "app.services.rag_service.query_user_vectors", return_value=poisoned_hits
    ):
        resp = client.post(
            "/api/v1/chat/ask-all",
            headers=headers_b,
            json={"question": "What budget did they mention?"},
        )
    assert resp.status_code == 200
    assert resp.json()["grounded"] is False
    assert resp.json()["answer"] == "This was not discussed in the recording."
    assert resp.json()["citations"] == []

    # If LLM fabricates a non-existent segment_id, RAG must refuse and return ungrounded
    real_hit = [
        {
            "text": "Our total marketing budget is ₹50,000.",
            "metadata": {
                "user_id": str(user_a.id),
                "meeting_id": str(meeting_a.id),
                "segment_ids": "seg_002",
            },
            "score": 0.95,
        }
    ]
    with patch("app.services.rag_service.embed_query", return_value=[0.1, 0.2]), patch(
        "app.services.rag_service.query_user_vectors", return_value=real_hit
    ), patch("app.services.rag_service.get_llm_client") as mock_llm:
        mock_llm.return_value.generate_structured.return_value = ChatbotAIOutput(
            answer="Fabricated claim", grounded=True, used_segment_ids=["seg_999"]
        )
        resp_a = client.post(
            f"/api/v1/chat/meetings/{meeting_a.id}/ask",
            headers=headers_a,
            json={"question": "What budget?"},
        )
    assert resp_a.status_code == 200
    assert resp_a.json()["grounded"] is False
    assert resp_a.json()["citations"] == []


def test_rag_meeting_scope_filters_other_meetings_via_langchain_retriever(client, db_session):
    headers_a, _ = register_and_get_headers(client, "scoped@talknotes.ai", "Scoped User")
    user_a, meeting_a = _seed_meeting_segments(db_session, "scoped@talknotes.ai", "Meeting One")
    _, meeting_b = _seed_meeting_segments(db_session, "scoped@talknotes.ai", "Meeting Two")

    # Simulate vector store returning a chunk from meeting_b even though session is scoped to meeting_a
    cross_meeting_hits = [
        {
            "text": "Our total marketing budget is ₹50,000.",
            "metadata": {
                "user_id": str(user_a.id),
                "meeting_id": str(meeting_b.id),
                "segment_ids": "seg_002",
            },
            "score": 0.96,
        }
    ]
    with patch("app.services.rag_service.embed_query", return_value=[0.1, 0.2]), patch(
        "app.services.rag_service.query_user_vectors", return_value=cross_meeting_hits
    ):
        resp = client.post(
            f"/api/v1/chat/meetings/{meeting_a.id}/ask",
            headers=headers_a,
            json={"question": "What was the marketing budget?"},
        )

    assert resp.status_code == 200
    assert resp.json()["grounded"] is False
    assert resp.json()["answer"] == "This was not discussed in the recording."
    assert resp.json()["citations"] == []


def test_rag_allows_llm_response_for_greetings_only(client, db_session):
    headers, _ = register_and_get_headers(client, "greet@talknotes.ai", "Greet User")
    user, meeting = _seed_meeting_segments(db_session, "greet@talknotes.ai", "Greeting Sync")

    with patch("app.services.rag_service.get_llm_client") as mock_llm:
        mock_llm.return_value.generate_structured.return_value = ChatbotAIOutput(
            answer="Hello! Ask me anything about Greeting Sync.",
            grounded=False,
            used_segment_ids=[],
        )
        greet_resp = client.post(
            f"/api/v1/chat/meetings/{meeting.id}/ask",
            headers=headers,
            json={"question": "hii"},
        )

    assert greet_resp.status_code == 200
    assert greet_resp.json()["grounded"] is False
    assert greet_resp.json()["citations"] == []
    assert "hello" in greet_resp.json()["answer"].lower()

    for phrase, reply in [("ok", "Sounds good! Feel free to ask anytime."), ("thank you", "You're welcome! Happy to help.")]:
        with patch("app.services.rag_service.get_llm_client") as mock_llm:
            mock_llm.return_value.generate_structured.return_value = ChatbotAIOutput(
                answer=reply,
                grounded=False,
                used_segment_ids=[],
            )
            ack_resp = client.post(
                f"/api/v1/chat/meetings/{meeting.id}/ask",
                headers=headers,
                json={"question": phrase},
            )
        assert ack_resp.status_code == 200
        assert ack_resp.json()["grounded"] is False
        assert ack_resp.json()["answer"] == reply

    # Non-greeting general knowledge question ("hi, what is the capital of France?")
    # must NOT be treated as a greeting and must stay strictly grounded.
    real_hit = [
        {
            "text": "Our total marketing budget is ₹50,000.",
            "metadata": {
                "user_id": str(user.id),
                "meeting_id": str(meeting.id),
                "segment_ids": "seg_002",
            },
            "score": 0.91,
        }
    ]
    with patch("app.services.rag_service.embed_query", return_value=[0.1, 0.2]), patch(
        "app.services.rag_service.query_user_vectors", return_value=real_hit
    ), patch("app.services.rag_service.get_llm_client") as mock_llm:
        mock_llm.return_value.generate_structured.return_value = ChatbotAIOutput(
            answer="Paris is the capital of France.",
            grounded=False,
            used_segment_ids=[],
        )
        non_greet_resp = client.post(
            f"/api/v1/chat/meetings/{meeting.id}/ask",
            headers=headers,
            json={"question": "hi, what is the capital of France?"},
        )

    assert non_greet_resp.status_code == 200
    assert non_greet_resp.json()["grounded"] is False
    assert non_greet_resp.json()["answer"] == "This was not discussed in the recording."
    assert non_greet_resp.json()["citations"] == []


def test_rag_includes_meeting_summary_context_for_broad_questions(client, db_session):
    from app.models.summary import Summary

    headers, _ = register_and_get_headers(client, "summaryctx@talknotes.ai", "Summary User")
    user, meeting = _seed_meeting_segments(db_session, "summaryctx@talknotes.ai", "Q4 Launch Review")
    db_session.add(
        Summary(
            meeting_id=meeting.id,
            executive_overview="Reviewed Whisper v3 launch metrics, marketing budget, and SOC2 compliance.",
            points=[
                "Transcription latency dropped to 240ms on Whisper v3.",
                "Marketing budget was finalized at ₹50,000.",
            ],
            model_used="gemini-2.5-flash",
        )
    )
    db_session.commit()

    hits = [
        {
            "text": "Marcus reported transcription latency down to 240ms on Whisper v3.",
            "metadata": {
                "user_id": str(user.id),
                "meeting_id": str(meeting.id),
                "segment_ids": "seg_001",
            },
            "score": 0.92,
        }
    ]
    captured_user_prompts: list[str] = []

    with patch("app.services.rag_service.embed_query", return_value=[0.1, 0.2]), patch(
        "app.services.rag_service.query_user_vectors", return_value=hits
    ), patch("app.services.rag_service.get_llm_client") as mock_llm:
        def _fake_generate(system_prompt, user_prompt, schema):
            captured_user_prompts.append(user_prompt)
            return ChatbotAIOutput(
                answer="The main purpose of the meeting is reviewing the Whisper v3 launch, budget, and SOC2 readiness.",
                grounded=True,
                used_segment_ids=["seg_001"],
            )

        mock_llm.return_value.generate_structured.side_effect = _fake_generate
        resp = client.post(
            f"/api/v1/chat/meetings/{meeting.id}/ask",
            headers=headers,
            json={"question": "tell me what is the main purpose of meeting"},
        )

    assert resp.status_code == 200
    data = resp.json()
    assert data["grounded"] is True
    assert "main purpose" in data["answer"].lower()
    assert len(data["citations"]) == 1
    assert captured_user_prompts
    assert "Meeting Summary Context:" in captured_user_prompts[0]
    assert "Reviewed Whisper v3 launch metrics" in captured_user_prompts[0]
