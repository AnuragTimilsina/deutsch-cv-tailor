from __future__ import annotations

import json
from typing import Any, Optional, TypeVar

import httpx
from pydantic import BaseModel

from app.services.llm.common import (
    LLMAPIError,
    LLMConfigurationError,
    parse_structured_output,
    validate_base_url,
)

T = TypeVar("T", bound=BaseModel)


def list_ollama_models(base_url: str = "http://127.0.0.1:11434", timeout_seconds: float = 5.0) -> list[str]:
    """Query a local Ollama server's /api/tags endpoint to list installed models."""
    safe_url = validate_base_url(base_url, allow_local=True)
    try:
        with httpx.Client(timeout=timeout_seconds) as client:
            resp = client.get(f"{safe_url}/api/tags")
    except httpx.HTTPError as exc:
        raise LLMAPIError(
            f"Could not connect to Ollama at {safe_url}. Make sure Ollama is running (`ollama serve`)."
        ) from exc

    if resp.status_code != 200:
        raise LLMAPIError(f"Ollama /api/tags returned HTTP {resp.status_code}.")

    try:
        payload = resp.json()
    except ValueError as exc:
        raise LLMAPIError("Ollama /api/tags returned invalid JSON.") from exc

    models: list[str] = []
    for item in payload.get("models") or []:
        if isinstance(item, dict) and item.get("name"):
            models.append(str(item["name"]))
    return models


class OllamaService:
    """Adapter for 100% local Ollama inference using /api/chat structured JSON outputs."""

    def __init__(
        self,
        *,
        model: str = "llama3.1:8b",
        base_url: str = "http://127.0.0.1:11434",
        timeout_seconds: float = 180.0,
    ) -> None:
        self._model = model.strip()
        self._base_url = validate_base_url(base_url, allow_local=True)
        self._timeout = timeout_seconds
        self.last_model_used: Optional[str] = None

    @property
    def api_key(self) -> Optional[str]:
        return None

    @property
    def model(self) -> str:
        return self._model

    @property
    def base_url(self) -> str:
        return self._base_url

    def generate_structured(
        self,
        *,
        system_instruction: str,
        prompt: str,
        response_model: type[T],
        temperature: float = 0.2,
    ) -> T:
        schema = response_model.model_json_schema()
        schema_str = json.dumps(schema, ensure_ascii=False)
        sys_msg = (
            f"{system_instruction}\n\n"
            "CRITICAL OUTPUT FORMAT: Return ONLY a single valid JSON object conforming strictly "
            f"to this JSON Schema:\n{schema_str}"
        )
        payload: dict[str, Any] = {
            "model": self._model,
            "stream": False,
            "format": schema,
            "options": {"temperature": temperature},
            "messages": [
                {"role": "system", "content": sys_msg},
                {"role": "user", "content": prompt},
            ],
        }
        try:
            with httpx.Client(timeout=self._timeout) as client:
                resp = client.post(f"{self._base_url}/api/chat", json=payload)
        except httpx.TimeoutException as exc:
            raise LLMAPIError(
                f"Local Ollama request timed out after {self._timeout:.0f}s for model '{self._model}'."
            ) from exc
        except httpx.HTTPError as exc:
            raise LLMAPIError(
                f"Could not connect to Ollama at {self._base_url}. Ensure Ollama is running (`ollama serve`)."
            ) from exc

        if resp.status_code == 404:
            raise LLMConfigurationError(
                f"Ollama model '{self._model}' is not installed locally. Run `ollama pull {self._model}` first."
            )
        if resp.status_code != 200:
            detail = (resp.text or resp.reason_phrase or "")[:300]
            raise LLMAPIError(
                f"Ollama returned HTTP {resp.status_code} for model '{self._model}': {detail}"
            )

        try:
            data = resp.json()
        except ValueError as exc:
            raise LLMAPIError("Ollama returned non-JSON HTTP 200 response.") from exc

        content = ((data.get("message") or {}).get("content") or "").strip()
        if not content:
            raise LLMAPIError(f"Ollama returned an empty response for model '{self._model}'.")

        self.last_model_used = str(data.get("model") or self._model)
        try:
            return parse_structured_output(content, response_model)
        except Exception as exc:
            raise LLMAPIError(
                f"Ollama model '{self._model}' returned invalid JSON for {response_model.__name__}: {exc}"
            ) from exc

    def generate_structured_from_pdf(
        self,
        *,
        system_instruction: str,
        prompt: str,
        pdf_bytes: bytes,
        response_model: type[T],
        temperature: float = 0.1,
    ) -> T:
        raise LLMConfigurationError(
            "Scanned/image-only PDF OCR is not supported by local Ollama. "
            "Upload a text-selectable PDF or .tex file (which works 100% locally with Ollama), "
            "or temporarily switch to Gemini, OpenAI, or Anthropic for scanned PDF import."
        )

    def extract_text_from_pdf(self, pdf_bytes: bytes) -> str:
        raise LLMConfigurationError(
            "Scanned/image-only PDF OCR is not supported by local Ollama. "
            "Upload a text-selectable PDF or .tex file, or temporarily switch to Gemini, OpenAI, or Anthropic."
        )
