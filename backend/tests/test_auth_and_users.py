from sqlalchemy import select

from app.config import get_settings
from app.core.security import hash_token
from app.models.user import PasswordResetToken, User
from app.services import cloudinary_service
from tests.conftest import register_and_get_headers


def test_register_login_refresh_logout_and_profile(client):
    headers, refresh_token = register_and_get_headers(client, "alice@talknotes.ai", "Alice Lead")

    # Current user
    me = client.get("/api/v1/auth/me", headers=headers)
    assert me.status_code == 200
    assert me.json()["email"] == "alice@talknotes.ai"

    # Update profile
    upd = client.put(
        "/api/v1/users/me",
        headers=headers,
        json={"full_name": "Alice Updated", "job_role": "VP Engineering"},
    )
    assert upd.status_code == 200
    assert upd.json()["full_name"] == "Alice Updated"
    assert upd.json()["job_role"] == "VP Engineering"

    # User stats
    stats = client.get("/api/v1/users/me/stats", headers=headers)
    assert stats.status_code == 200
    assert stats.json()["total_meetings"] == 0

    # Refresh token rotation
    ref = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token})
    assert ref.status_code == 200
    new_access = ref.json()["access_token"]
    new_refresh = ref.json()["refresh_token"]

    # Reusing old rotated refresh token must fail
    reused = client.post("/api/v1/auth/refresh", json={"refresh_token": refresh_token})
    assert reused.status_code == 401

    # Logout revokes refresh token
    out = client.post(
        "/api/v1/auth/logout",
        headers={"Authorization": f"Bearer {new_access}"},
        json={"refresh_token": new_refresh},
    )
    assert out.status_code == 200
    revoked_ref = client.post("/api/v1/auth/refresh", json={"refresh_token": new_refresh})
    assert revoked_ref.status_code == 401


def test_change_and_reset_password_and_delete_account(client, db_session):
    headers, _ = register_and_get_headers(client, "bob@talknotes.ai", "Bob Builder")

    # Change password
    chg = client.put(
        "/api/v1/auth/change-password",
        headers=headers,
        json={"current_password": "StrongPassword123!", "new_password": "EvenStrongerPassword!2"},
    )
    assert chg.status_code == 200

    # Login with new password
    login_resp = client.post(
        "/api/v1/auth/login",
        json={"email": "bob@talknotes.ai", "password": "EvenStrongerPassword!2"},
    )
    assert login_resp.status_code == 200
    new_headers = {"Authorization": f"Bearer {login_resp.json()['access_token']}"}

    # Forgot password never returns token in API body
    fp = client.post("/api/v1/auth/forgot-password", json={"email": "bob@talknotes.ai"})
    assert fp.status_code == 200
    assert "token" not in fp.json()["message"].lower() or "valid for 15 minutes" in fp.json()["message"].lower()
    row = db_session.scalar(select(PasswordResetToken))
    assert row is not None
    assert row.token_hash != ""

    # Delete account
    dele = client.delete("/api/v1/users/me", headers=new_headers)
    assert dele.status_code == 200
    assert client.get("/api/v1/auth/me", headers=new_headers).status_code == 401


def test_user_avatar_cloudinary_lifecycle(client, db_session, monkeypatch):
    headers, _ = register_and_get_headers(client, "avatar@talknotes.ai", "Avatar User")
    settings = get_settings()
    valid_png = b"\x89PNG\r\n\x1a\n" + b"\x00" * 32
    valid_jpg = b"\xff\xd8\xff\xe0" + b"\x00" * 32

    # Without CLOUDINARY_CLOUD_NAME, upload returns 503
    monkeypatch.setattr(settings, "CLOUDINARY_CLOUD_NAME", "")
    missing_cfg = client.post(
        "/api/v1/users/me/avatar",
        headers=headers,
        files={"file": ("avatar.png", valid_png, "image/png")},
    )
    assert missing_cfg.status_code == 503

    # Configure mock Cloudinary credentials & intercept HTTP requests
    monkeypatch.setattr(settings, "CLOUDINARY_CLOUD_NAME", "demo-cloud")
    monkeypatch.setattr(settings, "CLOUDINARY_API_KEY", "test-key")
    monkeypatch.setattr(settings, "CLOUDINARY_API_SECRET", "test-secret")
    monkeypatch.setattr(settings, "CLOUDINARY_FOLDER", "talknotes/avatars")

    recorded_calls: list[tuple[str, dict]] = []
    upload_counter = {"n": 0}

    class FakeResp:
        def __init__(self, status_code: int, payload: dict):
            self.status_code = status_code
            self._payload = payload
            self.text = str(payload)

        def json(self):
            return self._payload

    def fake_post(url, data=None, files=None, timeout=None):
        recorded_calls.append((url, dict(data or {})))
        if url.endswith("/image/upload"):
            upload_counter["n"] += 1
            n = upload_counter["n"]
            return FakeResp(
                200,
                {
                    "secure_url": f"https://res.cloudinary.com/demo-cloud/image/upload/v{n}/avatar_{n}.png",
                    "public_id": f"talknotes/avatars/user_test_{n}",
                },
            )
        if url.endswith("/image/destroy"):
            return FakeResp(200, {"result": "ok"})
        raise AssertionError(f"Unexpected URL: {url}")

    monkeypatch.setattr(cloudinary_service.httpx, "post", fake_post)

    # Reject bad extension / magic bytes
    bad_ext = client.post(
        "/api/v1/users/me/avatar",
        headers=headers,
        files={"file": ("notes.txt", b"hello", "text/plain")},
    )
    assert bad_ext.status_code == 400

    bad_magic = client.post(
        "/api/v1/users/me/avatar",
        headers=headers,
        files={"file": ("fake.png", b"NOT_A_PNG_FILE", "image/png")},
    )
    assert bad_magic.status_code == 400

    # First valid PNG upload
    up1 = client.post(
        "/api/v1/users/me/avatar",
        headers=headers,
        files={"file": ("photo.png", valid_png, "image/png")},
    )
    assert up1.status_code == 200
    assert up1.json()["avatar_url"].endswith("/avatar_1.png")
    assert len(recorded_calls) == 1
    assert recorded_calls[0][0] == "https://api.cloudinary.com/v1_1/demo-cloud/image/upload"
    assert recorded_calls[0][1]["api_key"] == "test-key"
    assert len(recorded_calls[0][1]["signature"]) == 40

    # Replacing avatar uploads #2 and destroys #1
    up2 = client.post(
        "/api/v1/users/me/avatar",
        headers=headers,
        files={"file": ("photo.jpg", valid_jpg, "image/jpeg")},
    )
    assert up2.status_code == 200
    assert up2.json()["avatar_url"].endswith("/avatar_2.png")
    assert recorded_calls[1][0] == "https://api.cloudinary.com/v1_1/demo-cloud/image/upload"
    assert recorded_calls[2][0] == "https://api.cloudinary.com/v1_1/demo-cloud/image/destroy"
    assert recorded_calls[2][1]["public_id"] == "talknotes/avatars/user_test_1"

    # Deleting avatar clears DB fields and destroys #2
    rem = client.delete("/api/v1/users/me/avatar", headers=headers)
    assert rem.status_code == 200
    assert rem.json()["avatar_url"] is None
    assert recorded_calls[3][0] == "https://api.cloudinary.com/v1_1/demo-cloud/image/destroy"
    assert recorded_calls[3][1]["public_id"] == "talknotes/avatars/user_test_2"

    user_row = db_session.scalar(select(User).where(User.email == "avatar@talknotes.ai"))
    assert user_row is not None
    assert user_row.avatar_url is None
    assert user_row.avatar_public_id is None


def test_google_sso_providers_and_token_login(client, db_session, monkeypatch):
    from unittest.mock import patch
    from sqlalchemy import select
    from app.config import get_settings
    from app.models.user import User

    settings = get_settings()
    prev_gid = settings.GOOGLE_CLIENT_ID
    try:
        monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "")
        prov_off = client.get("/api/v1/auth/providers")
        assert prov_off.status_code == 200
        assert prov_off.json() == {"google_enabled": False, "google_client_id": ""}

        unconf = client.post("/api/v1/auth/google", json={"credential": "x" * 30})
        assert unconf.status_code == 503

        monkeypatch.setattr(settings, "GOOGLE_CLIENT_ID", "demo-google-client-id.apps.googleusercontent.com")
        prov_on = client.get("/api/v1/auth/providers")
        assert prov_on.status_code == 200
        assert prov_on.json()["google_enabled"] is True

        fake_claims = {
            "iss": "https://accounts.google.com",
            "email": "sso_user@talknotes.ai",
            "email_verified": True,
            "name": "SSO User",
            "picture": "https://example.com/avatar.png",
        }
        with patch("google.oauth2.id_token.verify_oauth2_token", return_value=fake_claims):
            resp = client.post("/api/v1/auth/google", json={"credential": "valid-google-id-token-payload"})
        assert resp.status_code == 200
        body = resp.json()
        assert body["access_token"]
        assert body["user"]["email"] == "sso_user@talknotes.ai"
        assert body["user"]["avatar_url"] == "https://example.com/avatar.png"

        # Second Google sign-in reuses the existing user
        with patch("google.oauth2.id_token.verify_oauth2_token", return_value=fake_claims):
            resp2 = client.post("/api/v1/auth/google", json={"credential": "valid-google-id-token-payload"})
        assert resp2.status_code == 200
        users = list(db_session.scalars(select(User).where(User.email == "sso_user@talknotes.ai")).all())
        assert len(users) == 1
    finally:
        settings.GOOGLE_CLIENT_ID = prev_gid


