import json

from app.ai import llm as llm_module
from app.ai.llm import GeminiLLMClient, OllamaLLMClient, get_llm_client
from app.ai.schemas.ai_output import SummaryAIOutput
from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError


def test_get_llm_client_selects_gemini_or_ollama(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "LLM_PROVIDER", "gemini")
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-gemini-key")
    monkeypatch.setattr(settings, "GEMINI_MODEL", "gemini-4-hydrogen")
    client = get_llm_client()
    assert isinstance(client, GeminiLLMClient)
    assert client.model == "gemini-4-hydrogen"
    assert client.is_available() is True

    monkeypatch.setattr(settings, "LLM_PROVIDER", "ollama")
    assert isinstance(get_llm_client(), OllamaLLMClient)


def test_gemini_llm_client_structured_output_and_retries(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "LLM_PROVIDER", "gemini")
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-gemini-key")
    monkeypatch.setattr(settings, "GEMINI_MODEL", "gemini-4-hydrogen")
    monkeypatch.setattr(settings, "GEMINI_BASE_URL", "https://generativelanguage.googleapis.com/v1beta")

    calls: list[tuple[str, dict, dict]] = []
    attempt_state = {"count": 0}

    class FakeResp:
        def __init__(self, status_code: int, payload: dict):
            self.status_code = status_code
            self._payload = payload
            self.text = json.dumps(payload)

        def json(self):
            return self._payload

    def fake_post(url, headers=None, json=None, timeout=None):
        calls.append((url, dict(headers or {}), dict(json or {})))
        attempt_state["count"] += 1
        if attempt_state["count"] == 1:
            # First call returns malformed JSON wrapped in markdown to test retry
            return FakeResp(
                200,
                {"candidates": [{"content": {"parts": [{"text": "not valid json"}]}}]},
            )
        valid_payload = {
            "summary": ["Point 1", "Point 2", "Point 3", "Point 4", "Point 5"],
            "executive_overview": "Team finalized Q3 roadmap.",
        }
        return FakeResp(
            200,
            {
                "candidates": [
                    {
                        "content": {
                            "parts": [{"text": f"```json\n{json_module_dumps(valid_payload)}\n```"}]
                        }
                    }
                ]
            },
        )

    json_module_dumps = json.dumps
    monkeypatch.setattr(llm_module.httpx, "post", fake_post)

    client = GeminiLLMClient()
    result = client.generate_structured("Summarize transcript", "Transcript text", SummaryAIOutput)
    assert len(result.summary) == 5
    assert result.executive_overview == "Team finalized Q3 roadmap."
    assert len(calls) == 2
    assert calls[0][0].endswith("/models/gemini-4-hydrogen:generateContent")
    assert calls[0][1]["x-goog-api-key"] == "test-gemini-key"
    assert calls[0][2]["generationConfig"]["responseMimeType"] == "application/json"


def test_gemini_missing_api_key_raises_503(monkeypatch):
    settings = get_settings()
    monkeypatch.setattr(settings, "LLM_PROVIDER", "gemini")
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "")

    client = GeminiLLMClient()
    try:
        client.generate_structured("sys", "user", SummaryAIOutput)
        raise AssertionError("Expected ServiceUnavailableError")
    except ServiceUnavailableError as exc:
        assert exc.status_code == 503


def test_gemini_falls_back_on_quota_429(monkeypatch):
    llm_module._MODEL_COOLDOWN_UNTIL.clear()
    settings = get_settings()
    monkeypatch.setattr(settings, "LLM_PROVIDER", "gemini")
    monkeypatch.setattr(settings, "GEMINI_API_KEY", "test-gemini-key")
    monkeypatch.setattr(settings, "GEMINI_MODEL", "gemini-4-hydrogen")
    monkeypatch.setattr(settings, "GEMINI_FALLBACK_MODELS", "gemini-3.5-flash-lite,gemini-2.5-flash")

    called_urls: list[str] = []

    class FakeResp:
        def __init__(self, status_code: int, payload: dict):
            self.status_code = status_code
            self._payload = payload
            self.text = json.dumps(payload)

        def json(self):
            return self._payload

    def fake_post(url, headers=None, json=None, timeout=None):
        called_urls.append(url)
        if "gemini-4-hydrogen" in url:
            return FakeResp(429, {"error": {"code": 429, "message": "Quota exceeded"}})
        valid_payload = {
            "summary": ["P1", "P2", "P3", "P4", "P5"],
            "executive_overview": "Fallback succeeded.",
        }
        return FakeResp(
            200,
            {"candidates": [{"content": {"parts": [{"text": json_module.dumps(valid_payload)}]}}]},
        )

    import json as json_module

    monkeypatch.setattr(llm_module.httpx, "post", fake_post)
    client = GeminiLLMClient()
    out = client.generate_structured("sys", "user", SummaryAIOutput)
    assert out.executive_overview == "Fallback succeeded."
    assert len(called_urls) == 2
    assert "gemini-4-hydrogen" in called_urls[0]
    assert "gemini-3.5-flash-lite" in called_urls[1]
    llm_module._MODEL_COOLDOWN_UNTIL.clear()

