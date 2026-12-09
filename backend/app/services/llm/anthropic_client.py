from __future__ import annotations

import base64
import random
import time
from typing import Any, Optional, TypeVar

import httpx
from pydantic import BaseModel

from app.services.activity_log import activity_log
from app.services.llm.common import (
    LLMAPIError,
    LLMConfigurationError,
    parse_structured_output,
    validate_base_url,
)

T = TypeVar("T", bound=BaseModel)

_ANTHROPIC_VERSION = "2023-06-01"
_RETRYABLE_STATUSES = {429, 500, 502, 503, 504, 529}


class AnthropicService:
    """Adapter for Anthropic Claude Messages API with forced-tool structured output & native PDF support."""

    def __init__(
        self,
        *,
        api_key: Optional[str],
        model: str = "claude-sonnet-4-20250514",
        base_url: str = "https://api.anthropic.com",
        timeout_seconds: float = 90.0,
        max_retries: int = 2,
    ) -> None:
        self._api_key = (api_key or "").strip() or None
        self._model = model.strip()
        self._base_url = validate_base_url(base_url, allow_local=False)
        self._timeout = timeout_seconds
        self._max_retries = max_retries
        self.last_model_used: Optional[str] = None

    @property
    def api_key(self) -> Optional[str]:
        return self._api_key

    @property
    def model(self) -> str:
        return self._model

    def _require_key(self) -> str:
        if not self._api_key:
            raise LLMConfigurationError(
                "ANTHROPIC_API_KEY is not configured. Add it to backend/.env or enter it in the AI Provider settings pop-up."
            )
        return self._api_key

    def _post_messages(self, payload: dict[str, Any]) -> dict[str, Any]:
        api_key = self._require_key()
        url = f"{self._base_url}/v1/messages"
        headers = {
            "Content-Type": "application/json",
            "x-api-key": api_key,
            "anthropic-version": _ANTHROPIC_VERSION,
        }

        with httpx.Client(timeout=self._timeout) as client:
            for attempt in range(self._max_retries + 1):
                try:
                    resp = client.post(url, headers=headers, json=payload)
                except httpx.TimeoutException as exc:
                    if attempt < self._max_retries:
                        time.sleep(0.5 * (2**attempt) + random.uniform(0, 0.3))
                        continue
                    raise LLMAPIError(
                        f"Anthropic request timed out after {self._timeout:.0f}s."
                    ) from exc
                except httpx.HTTPError as exc:
                    raise LLMAPIError(f"Could not reach Anthropic API: {exc}") from exc

                if resp.status_code == 200:
                    try:
                        return resp.json()
                    except ValueError as exc:
                        raise LLMAPIError("Anthropic returned non-JSON HTTP 200 payload.") from exc

                detail = _extract_anthropic_error(resp)
                if resp.status_code in (401, 403):
                    raise LLMConfigurationError(
                        f"Authentication failed for Anthropic ({resp.status_code}): {detail}"
                    )
                if resp.status_code in _RETRYABLE_STATUSES and attempt < self._max_retries:
                    delay = 0.6 * (2**attempt) + random.uniform(0.0, 0.4)
                    activity_log.add(
                        "warning",
                        "anthropic",
                        f"Anthropic returned {resp.status_code} — retrying in {delay:.1f}s.",
                        detail,
                    )
                    time.sleep(delay)
                    continue

                raise LLMAPIError(
                    f"Anthropic error ({resp.status_code}) for model '{self._model}': {detail}"
                )

        raise LLMAPIError("Anthropic request failed after retries.")

    def _validate_tool_or_text_response(
        self, data: dict[str, Any], response_model: type[T]
    ) -> T:
        self.last_model_used = str(data.get("model") or self._model)
        blocks = data.get("content") or []
        for block in blocks:
            if isinstance(block, dict) and block.get("type") == "tool_use":
                tool_input = block.get("input")
                if isinstance(tool_input, dict):
                    return response_model.model_validate(tool_input)
        text_parts = [
            block.get("text", "")
            for block in blocks
            if isinstance(block, dict) and block.get("type") == "text"
        ]
        raw_text = "\n".join(text_parts).strip()
        if not raw_text:
            raise LLMAPIError(
                f"Anthropic returned neither tool_use nor text for {response_model.__name__}."
            )
        return parse_structured_output(raw_text, response_model)

    def generate_structured(
        self,
        *,
        system_instruction: str,
        prompt: str,
        response_model: type[T],
        temperature: float = 0.2,
    ) -> T:
        schema = response_model.model_json_schema()
        payload: dict[str, Any] = {
            "model": self._model,
            "max_tokens": 8192,
            "temperature": temperature,
            "system": system_instruction,
            "messages": [{"role": "user", "content": prompt}],
            "tools": [
                {
                    "name": "emit_result",
                    "description": f"Return the structured {response_model.__name__} JSON result.",
                    "input_schema": schema,
                }
            ],
            "tool_choice": {"type": "tool", "name": "emit_result"},
        }
        data = self._post_messages(payload)
        try:
            return self._validate_tool_or_text_response(data, response_model)
        except Exception as exc:
            raise LLMAPIError(
                f"Anthropic returned invalid structured output for {response_model.__name__}: {exc}"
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
        b64_pdf = base64.b64encode(pdf_bytes).decode("ascii")
        schema = response_model.model_json_schema()
        payload: dict[str, Any] = {
            "model": self._model,
            "max_tokens": 8192,
            "temperature": temperature,
            "system": system_instruction,
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "document",
                            "source": {
                                "type": "base64",
                                "media_type": "application/pdf",
                                "data": b64_pdf,
                            },
                        },
                        {"type": "text", "text": prompt},
                    ],
                }
            ],
            "tools": [
                {
                    "name": "emit_result",
                    "description": f"Return the structured {response_model.__name__} JSON result.",
                    "input_schema": schema,
                }
            ],
            "tool_choice": {"type": "tool", "name": "emit_result"},
        }
        data = self._post_messages(payload)
        try:
            return self._validate_tool_or_text_response(data, response_model)
        except Exception as exc:
            raise LLMAPIError(
                f"Anthropic returned invalid PDF structured output for {response_model.__name__}: {exc}"
            ) from exc

    def extract_text_from_pdf(self, pdf_bytes: bytes) -> str:
        b64_pdf = base64.b64encode(pdf_bytes).decode("ascii")
        payload: dict[str, Any] = {
            "model": self._model,
            "max_tokens": 8192,
            "temperature": 0.0,
            "system": (
                "You are a precise CV document transcriber. Extract all readable text, "
                "contact info, dates, roles, bullets, skills, and education cleanly in plain text. "
                "Never invent information not visible in the document."
            ),
            "messages": [
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "document",
                            "source": {
                                "type": "base64",
                                "media_type": "application/pdf",
                                "data": b64_pdf,
                            },
                        },
                        {
                            "type": "text",
                            "text": "Transcribe the complete text of this CV/resume document verbatim in clean plain text.",
                        },
                    ],
                }
            ],
        }
        data = self._post_messages(payload)
        self.last_model_used = str(data.get("model") or self._model)
        blocks = data.get("content") or []
        text = "\n".join(
            block.get("text", "")
            for block in blocks
            if isinstance(block, dict) and block.get("type") == "text"
        ).strip()
        if not text:
            raise LLMAPIError("Anthropic returned an empty transcription for the uploaded PDF.")
        return text


def _extract_anthropic_error(resp: httpx.Response) -> str:
    try:
        body = resp.json()
        if isinstance(body, dict):
            err = body.get("error")
            if isinstance(err, dict) and err.get("message"):
                return str(err["message"])
            if body.get("message"):
                return str(body["message"])
    except Exception:
        pass
    return (resp.text or resp.reason_phrase or "Unknown error")[:300]
