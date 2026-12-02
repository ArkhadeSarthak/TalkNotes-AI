import json
import logging
from pathlib import Path
from typing import TypeVar

import httpx
from pydantic import BaseModel, ValidationError

from app.config import get_settings
from app.core.exceptions import ServiceUnavailableError

logger = logging.getLogger(__name__)
PROMPTS_DIR = Path(__file__).resolve().parent / "prompts"
T = TypeVar("T", bound=BaseModel)


def load_prompt(name: str) -> str:
    path = PROMPTS_DIR / name
    return path.read_text(encoding="utf-8")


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
                parsed = json.loads(raw_json)
                return schema.model_validate(parsed)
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


_llm_singleton: OllamaLLMClient | None = None


def get_llm_client() -> OllamaLLMClient:
    global _llm_singleton
    if _llm_singleton is None:
        _llm_singleton = OllamaLLMClient()
    return _llm_singleton

