import json
import logging
import re
import time
from functools import lru_cache
from pathlib import Path
from threading import Lock
from typing import TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError

logger = logging.getLogger(__name__)
PROMPTS_DIR = Path(__file__).resolve().parent / "prompts"
T = TypeVar("T", bound=BaseModel)

_FENCE_RE = re.compile(r"^```(?:json)?\s*(.*?)\s*```$", re.DOTALL | re.IGNORECASE)
_MODEL_COOLDOWN_UNTIL: dict[str, float] = {}
_COOLDOWN_SECONDS = 300.0
_ORIGINAL_HTTPX_POST = httpx.post
_GEMINI_HTTP_LOCK = Lock()
_GEMINI_HTTP_CLIENT: httpx.Client | None = None


def _get_gemini_http_client(timeout: float) -> httpx.Client:
    global _GEMINI_HTTP_CLIENT
    if _GEMINI_HTTP_CLIENT is not None:
        return _GEMINI_HTTP_CLIENT
    with _GEMINI_HTTP_LOCK:
        if _GEMINI_HTTP_CLIENT is None:
            _GEMINI_HTTP_CLIENT = httpx.Client(timeout=timeout)
    return _GEMINI_HTTP_CLIENT


@lru_cache(maxsize=16)
def load_prompt(name: str) -> str:
    path = PROMPTS_DIR / name
    return path.read_text(encoding="utf-8")


def _strip_json_fences(raw: str) -> str:
    cleaned = (raw or "").strip()
    match = _FENCE_RE.match(cleaned)
    if match:
        return match.group(1).strip()
    return cleaned


def _validate_structured_response(
    raw_json: str, schema: type[T]
) -> T:
    parsed = json.loads(_strip_json_fences(raw_json))
    return schema.model_validate(parsed)


class GeminiLLMClient:
    """Google Gemini REST client with Pydantic JSON validation and controlled retries."""

    def __init__(
        self,
        api_key: str | None = None,
        model: str | None = None,
        base_url: str | None = None,
    ):
        settings = get_settings()
        self.api_key = (api_key if api_key is not None else settings.GEMINI_API_KEY).strip()
        self.model = (model or settings.GEMINI_MODEL).strip()
        raw_fallbacks = getattr(settings, "GEMINI_FALLBACK_MODELS", "") or ""
        self.fallback_models = [
            m.strip()
            for m in raw_fallbacks.split(",")
            if m.strip() and m.strip() != self.model
        ]
        self.base_url = (base_url or settings.GEMINI_BASE_URL).strip().rstrip("/")
        self.timeout = settings.GEMINI_TIMEOUT_SECONDS

    def is_available(self) -> bool:
        return bool(self.api_key and self.model)

    def candidate_models(self) -> list[str]:
        now = time.monotonic()
        ordered = [self.model, *self.fallback_models]
        active = [m for m in ordered if _MODEL_COOLDOWN_UNTIL.get(m, 0.0) <= now]
        return active or ordered

    def generate_structured(
        self,
        system_prompt: str,
        user_content: str,
        schema: type[T],
        max_retries: int = 2,
    ) -> T:
        if not self.api_key:
            raise ServiceUnavailableError(
                "Gemini LLM is not configured. Set GEMINI_API_KEY and GEMINI_MODEL in backend/.env."
            )

        last_error: Exception | None = None
        for current_model in self.candidate_models():
            prompt_text = user_content
            for attempt in range(max_retries + 1):
                try:
                    raw_json = self._chat_json(system_prompt, prompt_text, model_name=current_model)
                    return _validate_structured_response(raw_json, schema)
                except (json.JSONDecodeError, ValidationError, ValueError) as exc:
                    last_error = exc
                    logger.warning(
                        "Gemini structured output validation failed for %s (attempt %s): %s",
                        current_model,
                        attempt + 1,
                        exc,
                    )
                    prompt_text = (
                        f"{user_content}\n\n"
                        f"Previous output failed JSON schema validation ({exc}). "
                        f"Return ONLY valid JSON matching the required schema."
                    )
                except _TransientGeminiError as exc:
                    last_error = exc
                    logger.warning(
                        "Gemini transient/quota error for %s (attempt %s): %s",
                        current_model,
                        attempt + 1,
                        exc,
                    )
                    if exc.status_code in {404, 429}:
                        _MODEL_COOLDOWN_UNTIL[current_model] = time.monotonic() + _COOLDOWN_SECONDS
                        break
                    if attempt < max_retries:
                        time.sleep(0.5 * (attempt + 1))
                        continue
                    break
                except httpx.HTTPError as exc:
                    last_error = exc
                    logger.warning("Unable to reach Gemini API for model '%s': %s", current_model, exc)
                    break

        raise ServiceUnavailableError(
            f"Gemini failed to produce valid structured output across candidate models: {last_error}"
        )

    def _chat_json(self, system_prompt: str, user_content: str, *, model_name: str | None = None) -> str:
        target_model = model_name or self.model
        url = f"{self.base_url}/models/{target_model}:generateContent"
        payload = {
            "system_instruction": {"parts": [{"text": system_prompt}]},
            "contents": [{"role": "user", "parts": [{"text": user_content}]}],
            "generationConfig": {
                "temperature": 0.1,
                "responseMimeType": "application/json",
            },
        }
        headers = {
            "x-goog-api-key": self.api_key,
            "Content-Type": "application/json",
        }
        if httpx.post is not _ORIGINAL_HTTPX_POST:
            resp = httpx.post(url, headers=headers, json=payload, timeout=self.timeout)
        else:
            resp = _get_gemini_http_client(self.timeout).post(
                url, headers=headers, json=payload, timeout=self.timeout
            )
        if resp.status_code in {404, 429, 500, 502, 503, 504}:
            raise _TransientGeminiError(
                f"Gemini model '{target_model}' is unavailable ({resp.status_code}).",
                status_code=resp.status_code,
            )
        if resp.status_code >= 400:
            raise ServiceUnavailableError(
                f"Gemini API error ({resp.status_code}): {resp.text[:250]}"
            )

        data = resp.json()
        candidates = data.get("candidates") or []
        if not candidates:
            raise ValueError("Gemini returned no candidates.")
        parts = candidates[0].get("content", {}).get("parts") or []
        text = "".join(str(p.get("text", "")) for p in parts if isinstance(p, dict))
        if not text.strip():
            raise ValueError("Gemini returned empty response text.")
        return text


class _TransientGeminiError(Exception):
    def __init__(self, message: str, status_code: int = 503):
        super().__init__(message)
        self.status_code = status_code


class OllamaLLMClient:
    """Local Ollama HTTP client with Pydantic JSON validation and controlled retries."""

    def __init__(self, base_url: str | None = None, model: str | None = None):
        settings = get_settings()
        self.base_url = (base_url or settings.OLLAMA_BASE_URL).rstrip("/")
        self.model = model or settings.OLLAMA_MODEL
        self.timeout = settings.OLLAMA_TIMEOUT_SECONDS

    def is_available(self) -> bool:
        try:
            with httpx.Client(timeout=2.5) as client:
                resp = client.get(f"{self.base_url}/api/tags")
                return resp.status_code == 200
        except Exception:
            return False

    def generate_structured(
        self,
        system_prompt: str,
        user_content: str,
        schema: type[T],
        max_retries: int = 2,
    ) -> T:
        last_error: Exception | None = None
        prompt_text = user_content

        for attempt in range(max_retries + 1):
            try:
                raw_json = self._chat_json(system_prompt, prompt_text)
                return _validate_structured_response(raw_json, schema)
            except (json.JSONDecodeError, ValidationError, ValueError) as exc:
                last_error = exc
                logger.warning("Ollama structured output validation failed (attempt %s): %s", attempt + 1, exc)
                prompt_text = (
                    f"{user_content}\n\n"
                    f"Previous output failed JSON schema validation ({exc}). "
                    f"Return ONLY valid JSON matching the required schema."
                )
            except httpx.HTTPError as exc:
                raise ServiceUnavailableError(
                    f"Ollama local inference server is unreachable at {self.base_url}. "
                    f"Start Ollama and pull '{self.model}' before running AI analysis."
                ) from exc

        raise ServiceUnavailableError(
            f"Ollama failed to produce valid structured output after {max_retries + 1} attempts: {last_error}"
        )

    def _chat_json(self, system_prompt: str, user_content: str) -> str:
        payload = {
            "model": self.model,
            "stream": False,
            "format": "json",
            "options": {"temperature": 0.1},
            "messages": [
                {"role": "system", "content": system_prompt},
                {"role": "user", "content": user_content},
            ],
        }
        with httpx.Client(timeout=self.timeout) as client:
            resp = client.post(f"{self.base_url}/api/chat", json=payload)
            resp.raise_for_status()
            data = resp.json()
            return data.get("message", {}).get("content", "{}")


_gemini_singleton: GeminiLLMClient | None = None
_ollama_singleton: OllamaLLMClient | None = None


def get_llm_client() -> GeminiLLMClient | OllamaLLMClient:
    global _gemini_singleton, _ollama_singleton
    settings = get_settings()
    if settings.LLM_PROVIDER.strip().lower() == "ollama":
        if _ollama_singleton is None:
            _ollama_singleton = OllamaLLMClient()
        return _ollama_singleton
    return GeminiLLMClient()
