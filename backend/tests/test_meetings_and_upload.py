from unittest.mock import patch

from tests.conftest import build_valid_wav_bytes, register_and_get_headers


def test_upload_validation_rejects_bad_files(client):
    headers, _ = register_and_get_headers(client, "uploader@talknotes.ai")

    # Disallowed extension (.exe)
    bad_ext = client.post(
        "/api/v1/meetings/upload",
        headers=headers,
        files={"file": ("malware.exe", b"MZ\x90\x00", "application/octet-stream")},
    )
    assert bad_ext.status_code == 400

    # Extension spoofing (bad magic bytes for .wav)
    bad_magic = client.post(
        "/api/v1/meetings/upload",
        headers=headers,
        files={"file": ("fake.wav", b"not-a-wav-file-at-all", "audio/wav")},
    )
    assert bad_magic.status_code == 400


def test_meeting_crud_upload_and_user_isolation(client):
    headers_a, _ = register_and_get_headers(client, "usera@talknotes.ai", "User A")
    headers_b, _ = register_and_get_headers(client, "userb@talknotes.ai", "User B")

    wav_bytes = build_valid_wav_bytes(0.4)
    with patch("app.api.v1.meetings.process_meeting_pipeline_task.delay") as mock_delay:
        mock_delay.return_value = type("Res", (), {"id": "celery-task-123"})()
        up = client.post(
            "/api/v1/meetings/upload",
            headers=headers_a,
            files={"file": ("marketing_sync.wav", wav_bytes, "audio/wav")},
            data={"title": "Marketing Meeting", "language": "en", "tags": "marketing,q3"},
        )

    assert up.status_code == 202, up.text
    payload = up.json()
    meeting_id = payload["meeting_id"]
    job_id = payload["job_id"]
    assert payload["title"] == "Marketing Meeting"

    # Job status reachable by User A
    job_resp = client.get(f"/api/v1/jobs/{job_id}", headers=headers_a)
    assert job_resp.status_code == 200
    assert job_resp.json()["celery_task_id"] == "celery-task-123"

    # User B cannot access User A's meeting or job (403 Forbidden)
    assert client.get(f"/api/v1/meetings/{meeting_id}", headers=headers_b).status_code == 403
    assert client.get(f"/api/v1/meetings/{meeting_id}/audio", headers=headers_b).status_code == 403
    assert client.get(f"/api/v1/jobs/{job_id}", headers=headers_b).status_code == 403
    assert client.delete(f"/api/v1/meetings/{meeting_id}", headers=headers_b).status_code == 403

    # User A can stream own meeting audio
    audio_resp = client.get(f"/api/v1/meetings/{meeting_id}/audio", headers=headers_a)
    assert audio_resp.status_code == 200
    assert audio_resp.content == wav_bytes

    # User A lists, updates, and deletes
    lst = client.get("/api/v1/meetings?search=Marketing", headers=headers_a)
    assert lst.status_code == 200
    assert lst.json()["total"] == 1

    upd = client.put(
        f"/api/v1/meetings/{meeting_id}",
        headers=headers_a,
        json={"title": "Marketing Budget Review"},
    )
    assert upd.status_code == 200
    assert upd.json()["title"] == "Marketing Budget Review"

    dele = client.delete(f"/api/v1/meetings/{meeting_id}", headers=headers_a)
    assert dele.status_code == 200
    assert client.get(f"/api/v1/meetings/{meeting_id}", headers=headers_a).status_code == 404


def test_probe_mp3_metadata_without_ffprobe(tmp_path):
    from app.utils.audio_chunking import probe_audio_metadata

    # MPEG-1 Layer III, 128 kbps, 44100 Hz, Stereo -> 417 bytes/frame
    frame = b"\xff\xfb\x90\x00" + (b"\x00" * (417 - 4))
    mp3_path = tmp_path / "sample.mp3"
    mp3_path.write_bytes(b"ID3\x03\x00\x00\x00\x00\x00\x00" + (frame * 40))

    with patch("app.utils.audio_chunking.shutil.which", return_value=None):
        duration, sr, ch = probe_audio_metadata(mp3_path)

    assert duration > 1.0
    assert sr == 44100
    assert ch == 2


def test_upload_dispatches_eager_pipeline_in_background_thread(client):
    from types import SimpleNamespace
    from unittest.mock import MagicMock

    headers, _ = register_and_get_headers(client, "async_eager@talknotes.ai")
    wav_bytes = build_valid_wav_bytes(0.4)
    mock_thread_cls = MagicMock()

    with (
        patch(
            "app.api.v1.meetings.get_settings",
            return_value=SimpleNamespace(CELERY_TASK_ALWAYS_EAGER=True, APP_ENV="development"),
        ),
        patch("app.api.v1.meetings.threading", SimpleNamespace(Thread=mock_thread_cls)),
    ):
        up = client.post(
            "/api/v1/meetings/upload",
            headers=headers,
            files={"file": ("async_test.wav", wav_bytes, "audio/wav")},
            data={"title": "Async Eager Upload", "language": "en"},
        )

    assert up.status_code == 202, up.text
    mock_thread_cls.assert_called_once()
    assert mock_thread_cls.call_args.kwargs.get("daemon") is True
    mock_thread_cls.return_value.start.assert_called_once()

