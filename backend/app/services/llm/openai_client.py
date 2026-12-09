from __future__ import annotations

import base64
import json
import random
import time
from collections.abc import Callable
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
from app.services.llm.discovery import discover_fallback_models

T = TypeVar("T", bound=BaseModel)

OPENAI_DEFAULT_FALLBACKS = [
    "gpt-4.1-mini",
    "gpt-4o-mini",
]
_RETRYABLE_STATUSES = {429, 500, 502, 503, 504}
_FALLBACK_STATUSES = {404, 429, 500, 502, 503, 504}


class OpenAICompatibleService:
    """Adapter for OpenAI and any OpenAI-compatible REST endpoint (OpenRouter, Groq, DeepSeek, Mistral, LM Studio)."""

    def __init__(
        self,
        *,
        api_key: Optional[str],
        model: str,
        base_url: str = "https://api.openai.com/v1",
        provider_id: Literal["openai", "openai_compatible"] = "openai",
        fallback_models: Optional[list[str]] = None,
        timeout_seconds: float = 90.0,
        deadline_seconds: float = 120.0,
        max_retries: int = 2,
    ) -> None:
        self._api_key = (api_key or "").strip() or None
        self._model = model.strip()
        self._provider_id: Literal["openai", "openai_compatible"] = provider_id
        self._base_url = validate_base_url(
            base_url, allow_local=(provider_id == "openai_compatible")
        )
        if fallback_models is not None:
            self._fallback_models = list(fallback_models)
        elif provider_id == "openai":
            self._fallback_models = list(OPENAI_DEFAULT_FALLBACKS)
        else:
            self._fallback_models = []
        self._timeout = timeout_seconds
        self._deadline_seconds = deadline_seconds
        self._max_retries = max_retries
        self.last_model_used: Optional[str] = None
        self.last_fallback_notes: list[str] = []

    @property
    def api_key(self) -> Optional[str]:
        return self._api_key

    @property
    def model(self) -> str:
        return self._model

    @property
    def base_url(self) -> str:
        return self._base_url

    def _candidate_models(self) -> list[str]:
        deduped: list[str] = []
        for m in [self._model, *self._fallback_models]:
            cleaned = (m or "").strip()
            if cleaned and cleaned not in deduped:
                deduped.append(cleaned)
        return deduped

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

    def _post_chat_for_model(
        self,
        *,
        client: httpx.Client,
        model: str,
        payload: dict[str, Any],
    ) -> tuple[Optional[dict[str, Any]], Optional[str], bool]:
        """Try one candidate model with retries.

        Returns `(data, short_error, should_fallback)`.
        Raises immediately on auth (401/403) or non-fallback fatal errors.
        """
        url = f"{self._base_url}/chat/completions"
        current_payload = dict(payload)

        for attempt in range(self._max_retries + 1):
            try:
                resp = client.post(url, headers=self._headers(), json=current_payload)
            except httpx.TimeoutException:
                if attempt < self._max_retries:
                    time.sleep(0.5 * (2**attempt) + random.uniform(0.0, 0.3))
                    continue
                return None, "request timed out", True
            except httpx.HTTPError as exc:
                raise LLMAPIError(
                    f"Could not reach {self._provider_id} endpoint ({self._base_url}): {exc}"
                ) from exc

            if resp.status_code == 200:
                try:
                    return resp.json(), None, False
                except ValueError as exc:
                    raise LLMAPIError(
                        f"{self._provider_id} returned non-JSON HTTP 200 payload."
                    ) from exc

            detail = _extract_error_detail(resp)
            if resp.status_code in (401, 403):
                raise LLMConfigurationError(
                    f"Authentication failed for {self._provider_id} ({resp.status_code}): {detail}"
                )
            if (
                resp.status_code == 400
                and "response_format" in detail.lower()
                and "response_format" in current_payload
            ):
                # Some OpenAI-compatible servers don't support json_object mode — retry cleanly without it
                current_payload = {k: v for k, v in current_payload.items() if k != "response_format"}
                continue

            short_reason = _summarize_openai_error(resp.status_code, detail)
            if resp.status_code in _RETRYABLE_STATUSES and attempt < self._max_retries:
                delay = 0.6 * (2**attempt) + random.uniform(0.0, 0.4)
                activity_log.add(
                    "warning",
                    self._provider_id,
                    f"{self._provider_id} ({model}) returned {resp.status_code} — retrying in {delay:.1f}s.",
                    detail,
                )
                time.sleep(delay)
                continue

            if resp.status_code in _FALLBACK_STATUSES:
                return None, short_reason, True

            raise LLMAPIError(
                f"{self._provider_id} error ({resp.status_code}) for model '{model}': {detail}"
            )

        return None, "request failed after retries", True

    def _post_chat(
        self, payload_builder: Callable[[str], dict[str, Any]]
    ) -> tuple[dict[str, Any], str]:
        candidates = self._candidate_models()
        failure_summaries: list[str] = []
        self.last_fallback_notes = []
        deadline = time.monotonic() + self._deadline_seconds
        dynamic_checked = False
        idx = 0

        while idx < len(candidates):
            candidate = candidates[idx]
            remaining = deadline - time.monotonic()
            if remaining <= 2.0:
                failure_summaries.append(f"{candidate}: skipped (deadline exceeded)")
                break
            call_timeout = min(self._timeout, max(5.0, remaining))
            payload = payload_builder(candidate)

            with httpx.Client(timeout=call_timeout) as client:
                data, short_err, should_fallback = self._post_chat_for_model(
                    client=client,
                    model=candidate,
                    payload=payload,
                )

            if data is not None:
                if idx > 0:
                    self.last_fallback_notes = list(failure_summaries)
                    activity_log.add(
                        "info",
                        self._provider_id,
                        f"Succeeded using fallback model {candidate}.",
                    )
                return data, candidate

            reason = short_err or "unavailable"
            failure_summaries.append(f"{candidate}: {reason}")
            # Lazily discover live cheaper-tier OpenAI models only when primary fails
            if (
                should_fallback
                and self._provider_id == "openai"
                and idx == 0
                and not dynamic_checked
                and (deadline - time.monotonic()) > 6.0
            ):
                dynamic_checked = True
                discovered = discover_fallback_models(
                    provider="openai",
                    current_model=self._model,
                    api_key=self._api_key,
                    base_url=self._base_url,
                    max_fallbacks=2,
                )
                if discovered:
                    merged = [self._model] + [
                        m for m in discovered if m != self._model
                    ] + [
                        m for m in candidates[1:] if m not in discovered and m != self._model
                    ]
                    candidates = merged[:4]

            next_model = candidates[idx + 1] if idx + 1 < len(candidates) else None
            activity_log.add(
                "warning",
                self._provider_id,
                f"Model {candidate} unavailable ({reason})"
                + (f" — falling back to {next_model}." if (next_model and should_fallback) else "."),
            )
            if not should_fallback or not next_model:
                break
            idx += 1

        provider_label = "OpenAI" if self._provider_id == "openai" else "OpenAI-Compatible"
        breakdown = "; ".join(failure_summaries) if failure_summaries else "unknown error"
        activity_log.add(
            "error",
            self._provider_id,
            f"All candidate models failed ({', '.join(candidates)}).",
            breakdown,
        )
        raise LLMAPIError(
            f"{provider_label} unavailable — {breakdown}. Try again shortly or switch models/providers."
        )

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

        def _build(model_name: str) -> dict[str, Any]:
            payload: dict[str, Any] = {
                "model": model_name,
                "messages": [
                    {"role": "system", "content": sys_msg},
                    {"role": "user", "content": prompt},
                ],
                "response_format": {"type": "json_object"},
            }
            if not _is_reasoning_model(model_name):
                payload["temperature"] = temperature
            return payload

        data, used_candidate = self._post_chat(_build)
        raw_text = self._extract_message_text(data)
        self.last_model_used = str(data.get("model") or used_candidate)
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

        def _build(model_name: str) -> dict[str, Any]:
            payload: dict[str, Any] = {
                "model": model_name,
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
            if not _is_reasoning_model(model_name):
                payload["temperature"] = temperature
            return payload

        data, used_candidate = self._post_chat(_build)
        raw_text = self._extract_message_text(data)
        self.last_model_used = str(data.get("model") or used_candidate)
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

        def _build(model_name: str) -> dict[str, Any]:
            payload: dict[str, Any] = {
                "model": model_name,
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
            if not _is_reasoning_model(model_name):
                payload["temperature"] = 0.0
            return payload

        data, used_candidate = self._post_chat(_build)
        self.last_model_used = str(data.get("model") or used_candidate)
        text = self._extract_message_text(data).strip()
        if not text:
            raise LLMAPIError("OpenAI returned an empty transcription for the uploaded PDF.")
        return text


def _is_reasoning_model(model: str) -> bool:
    low = model.lower().split("/")[-1]
    return low.startswith(("o1", "o3", "o4"))


def _summarize_openai_error(status_code: int, detail: str) -> str:
    low = detail.lower()
    if status_code == 429:
        if "insufficient_quota" in low or "billing" in low or "quota" in low:
            return "429 quota/billing limit exceeded"
        return "429 rate limit exceeded"
    if status_code == 404:
        return "404 model not found"
    if status_code in (500, 502, 503, 504):
        return f"{status_code} temporary upstream error"
    return f"HTTP {status_code}: {detail[:120]}"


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
