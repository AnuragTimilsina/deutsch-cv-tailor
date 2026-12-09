from __future__ import annotations

import base64
import json
import random
import time
from typing import Any, Literal, Optional, TypeVar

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

_RETRYABLE_STATUSES = {429, 500, 502, 503, 504}


class OpenAICompatibleService:
    """Adapter for OpenAI and any OpenAI-compatible REST endpoint (OpenRouter, Groq, DeepSeek, Mistral, LM Studio)."""

    def __init__(
        self,
        *,
        api_key: Optional[str],
        model: str,
        base_url: str = "https://api.openai.com/v1",
        provider_id: Literal["openai", "openai_compatible"] = "openai",
        timeout_seconds: float = 90.0,
        max_retries: int = 2,
    ) -> None:
        self._api_key = (api_key or "").strip() or None
        self._model = model.strip()
        self._provider_id: Literal["openai", "openai_compatible"] = provider_id
        self._base_url = validate_base_url(base_url, allow_local=(provider_id == "openai_compatible"))
        self._timeout = timeout_seconds
        self._max_retries = max_retries
        self.last_model_used: Optional[str] = None

    @property
    def api_key(self) -> Optional[str]:
        return self._api_key

    @property
    def model(self) -> str:
        return self._model

    @property
    def base_url(self) -> str:
        return self._base_url

    def _require_key_if_needed(self) -> None:
        if self._provider_id == "openai" and not self._api_key:
            raise LLMConfigurationError(
                "OPENAI_API_KEY is not configured. Add it to backend/.env or enter it in the AI Provider settings pop-up."
            )

    def _headers(self) -> dict[str, str]:
        headers = {"Content-Type": "application/json"}
        if self._api_key:
            headers["Authorization"] = f"Bearer {self._api_key}"
        if "openrouter.ai" in self._base_url:
            headers["HTTP-Referer"] = "https://github.com/AnuragTimilsina/deutsch-cv-tailor"
            headers["X-Title"] = "Deutsch CV Tailor"
        return headers

    def _post_chat(self, payload: dict[str, Any]) -> dict[str, Any]:
        url = f"{self._base_url}/chat/completions"
        last_err: Optional[str] = None

        with httpx.Client(timeout=self._timeout) as client:
            for attempt in range(self._max_retries + 1):
                try:
                    resp = client.post(url, headers=self._headers(), json=payload)
                except httpx.TimeoutException as exc:
                    last_err = f"Request timed out after {self._timeout:.0f}s."
                    if attempt < self._max_retries:
                        time.sleep(0.5 * (2**attempt) + random.uniform(0, 0.3))
                        continue
                    raise LLMAPIError(
                        f"{self._provider_id} request failed: {last_err}"
                    ) from exc
                except httpx.HTTPError as exc:
                    raise LLMAPIError(
                        f"Could not reach {self._provider_id} endpoint ({self._base_url}): {exc}"
                    ) from exc

                if resp.status_code == 200:
                    try:
                        return resp.json()
                    except ValueError as exc:
                        raise LLMAPIError(
                            f"{self._provider_id} returned non-JSON HTTP 200 payload."
                        ) from exc

                detail = _extract_error_detail(resp)
                if resp.status_code in (401, 403):
                    raise LLMConfigurationError(
                        f"Authentication failed for {self._provider_id} ({resp.status_code}): {detail}"
                    )
                if resp.status_code == 400 and "response_format" in detail.lower() and "response_format" in payload:
                    # Some OpenAI-compatible servers don't support json_object mode — retry cleanly without it
                    payload = {k: v for k, v in payload.items() if k != "response_format"}
                    continue
                if resp.status_code in _RETRYABLE_STATUSES and attempt < self._max_retries:
                    delay = 0.6 * (2**attempt) + random.uniform(0.0, 0.4)
                    activity_log.add(
                        "warning",
                        self._provider_id,
                        f"{self._provider_id} returned {resp.status_code} — retrying in {delay:.1f}s.",
                        detail,
                    )
                    time.sleep(delay)
                    continue

                raise LLMAPIError(
                    f"{self._provider_id} error ({resp.status_code}) for model '{self._model}': {detail}"
                )

        raise LLMAPIError(f"{self._provider_id} request failed: {last_err or 'unknown error'}")

    def _extract_message_text(self, data: dict[str, Any]) -> str:
        choices = data.get("choices") or []
        if not choices:
            raise LLMAPIError(f"{self._provider_id} returned an empty choices list.")
        message = choices[0].get("message") or {}
        content = message.get("content")
        if isinstance(content, str):
            return content
        if isinstance(content, list):
            parts = [
                item.get("text", "")
                for item in content
                if isinstance(item, dict) and item.get("type") in ("text", "output_text")
            ]
            return "\n".join(parts).strip()
        raise LLMAPIError(f"{self._provider_id} returned an empty message content.")

    def generate_structured(
        self,
        *,
        system_instruction: str,
        prompt: str,
        response_model: type[T],
        temperature: float = 0.2,
    ) -> T:
        self._require_key_if_needed()
        schema_str = json.dumps(response_model.model_json_schema(), ensure_ascii=False)
        sys_msg = (
            f"{system_instruction}\n\n"
            "CRITICAL OUTPUT FORMAT: Return ONLY a single valid JSON object conforming strictly "
            f"to this JSON Schema (no markdown fences, no commentary):\n{schema_str}"
        )
        payload: dict[str, Any] = {
            "model": self._model,
            "messages": [
                {"role": "system", "content": sys_msg},
                {"role": "user", "content": prompt},
            ],
            "response_format": {"type": "json_object"},
        }
        # OpenAI reasoning models (o1/o3/o4) reject custom temperature values
        if not _is_reasoning_model(self._model):
            payload["temperature"] = temperature

        data = self._post_chat(payload)
        raw_text = self._extract_message_text(data)
        self.last_model_used = str(data.get("model") or self._model)
        try:
            return parse_structured_output(raw_text, response_model)
        except Exception as exc:
            raise LLMAPIError(
                f"{self._provider_id} returned invalid JSON for {response_model.__name__}: {exc}"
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
        if self._provider_id != "openai":
            raise LLMConfigurationError(
                "Scanned/image-only PDF OCR is not supported by generic OpenAI-Compatible endpoints. "
                "Please upload a text-selectable PDF or .tex file, or switch to Gemini, OpenAI, or Anthropic."
            )
        self._require_key_if_needed()
        b64_pdf = base64.b64encode(pdf_bytes).decode("ascii")
        schema_str = json.dumps(response_model.model_json_schema(), ensure_ascii=False)
        sys_msg = (
            f"{system_instruction}\n\n"
            "CRITICAL OUTPUT FORMAT: Return ONLY a single valid JSON object conforming strictly "
            f"to this JSON Schema (no markdown fences, no commentary):\n{schema_str}"
        )
        payload: dict[str, Any] = {
            "model": self._model,
            "messages": [
                {"role": "system", "content": sys_msg},
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "file",
                            "file": {
                                "filename": "cv.pdf",
                                "file_data": f"data:application/pdf;base64,{b64_pdf}",
                            },
                        },
                        {"type": "text", "text": prompt},
                    ],
                },
            ],
            "response_format": {"type": "json_object"},
        }
        if not _is_reasoning_model(self._model):
            payload["temperature"] = temperature

        data = self._post_chat(payload)
        raw_text = self._extract_message_text(data)
        self.last_model_used = str(data.get("model") or self._model)
        try:
            return parse_structured_output(raw_text, response_model)
        except Exception as exc:
            raise LLMAPIError(
                f"OpenAI returned invalid JSON from PDF for {response_model.__name__}: {exc}"
            ) from exc

    def extract_text_from_pdf(self, pdf_bytes: bytes) -> str:
        if self._provider_id != "openai":
            raise LLMConfigurationError(
                "Scanned/image-only PDF OCR is not supported by generic OpenAI-Compatible endpoints. "
                "Please upload a text-selectable PDF or .tex file, or switch to Gemini, OpenAI, or Anthropic."
            )
        self._require_key_if_needed()
        b64_pdf = base64.b64encode(pdf_bytes).decode("ascii")
        payload: dict[str, Any] = {
            "model": self._model,
            "messages": [
                {
                    "role": "system",
                    "content": (
                        "You are a precise CV document transcriber. Extract all readable text, "
                        "contact info, dates, roles, bullets, skills, and education cleanly in plain text. "
                        "Never invent information not visible in the document."
                    ),
                },
                {
                    "role": "user",
                    "content": [
                        {
                            "type": "file",
                            "file": {
                                "filename": "cv.pdf",
                                "file_data": f"data:application/pdf;base64,{b64_pdf}",
                            },
                        },
                        {
                            "type": "text",
                            "text": "Transcribe the complete text of this CV/resume document verbatim in clean plain text.",
                        },
                    ],
                },
            ],
        }
        if not _is_reasoning_model(self._model):
            payload["temperature"] = 0.0
        data = self._post_chat(payload)
        self.last_model_used = str(data.get("model") or self._model)
        text = self._extract_message_text(data).strip()
        if not text:
            raise LLMAPIError("OpenAI returned an empty transcription for the uploaded PDF.")
        return text


def _is_reasoning_model(model: str) -> bool:
    low = model.lower().split("/")[-1]
    return low.startswith(("o1", "o3", "o4"))


def _extract_error_detail(resp: httpx.Response) -> str:
    try:
        body = resp.json()
        if isinstance(body, dict):
            err = body.get("error")
            if isinstance(err, dict) and err.get("message"):
                return str(err["message"])
            if isinstance(err, str):
                return err
            if body.get("message"):
                return str(body["message"])
    except Exception:
        pass
    return (resp.text or resp.reason_phrase or "Unknown error")[:300]
