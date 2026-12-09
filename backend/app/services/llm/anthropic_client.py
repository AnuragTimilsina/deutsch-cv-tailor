from __future__ import annotations

import base64
import random
import time
from collections.abc import Callable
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
from app.services.llm.discovery import discover_fallback_models

T = TypeVar("T", bound=BaseModel)

_ANTHROPIC_VERSION = "2023-06-01"
ANTHROPIC_DEFAULT_FALLBACKS = [
    "claude-3-5-haiku-latest",
]
_RETRYABLE_STATUSES = {429, 500, 502, 503, 504, 529}
_FALLBACK_STATUSES = {404, 429, 500, 502, 503, 504, 529}


class AnthropicService:
    """Adapter for Anthropic Claude Messages API with forced-tool structured output, native PDF & cheaper-tier fallback."""

    def __init__(
        self,
        *,
        api_key: Optional[str],
        model: str = "claude-sonnet-4-20250514",
        base_url: str = "https://api.anthropic.com",
        fallback_models: Optional[list[str]] = None,
        timeout_seconds: float = 90.0,
        deadline_seconds: float = 120.0,
        max_retries: int = 2,
    ) -> None:
        self._api_key = (api_key or "").strip() or None
        self._model = model.strip()
        self._base_url = validate_base_url(base_url, allow_local=False)
        self._fallback_models = (
            list(fallback_models)
            if fallback_models is not None
            else list(ANTHROPIC_DEFAULT_FALLBACKS)
        )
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

    def _candidate_models(self) -> list[str]:
        deduped: list[str] = []
        for m in [self._model, *self._fallback_models]:
            cleaned = (m or "").strip()
            if cleaned and cleaned not in deduped:
                deduped.append(cleaned)
        return deduped

    def _require_key(self) -> str:
        if not self._api_key:
            raise LLMConfigurationError(
                "ANTHROPIC_API_KEY is not configured. Add it to backend/.env or enter it in the AI Provider settings pop-up."
            )
        return self._api_key

    def _post_messages_for_model(
        self,
        *,
        client: httpx.Client,
        model: str,
        headers: dict[str, str],
        payload: dict[str, Any],
    ) -> tuple[Optional[dict[str, Any]], Optional[str], bool]:
        url = f"{self._base_url}/v1/messages"

        for attempt in range(self._max_retries + 1):
            try:
                resp = client.post(url, headers=headers, json=payload)
            except httpx.TimeoutException:
                if attempt < self._max_retries:
                    time.sleep(0.5 * (2**attempt) + random.uniform(0.0, 0.3))
                    continue
                return None, "request timed out", True
            except httpx.HTTPError as exc:
                raise LLMAPIError(f"Could not reach Anthropic API: {exc}") from exc

            if resp.status_code == 200:
                try:
                    return resp.json(), None, False
                except ValueError as exc:
                    raise LLMAPIError("Anthropic returned non-JSON HTTP 200 payload.") from exc

            detail = _extract_anthropic_error(resp)
            if resp.status_code in (401, 403):
                raise LLMConfigurationError(
                    f"Authentication failed for Anthropic ({resp.status_code}): {detail}"
                )

            short_reason = _summarize_anthropic_error(resp.status_code, detail)
            if resp.status_code in _RETRYABLE_STATUSES and attempt < self._max_retries:
                delay = 0.6 * (2**attempt) + random.uniform(0.0, 0.4)
                activity_log.add(
                    "warning",
                    "anthropic",
                    f"Anthropic ({model}) returned {resp.status_code} — retrying in {delay:.1f}s.",
                    detail,
                )
                time.sleep(delay)
                continue

            if resp.status_code in _FALLBACK_STATUSES:
                return None, short_reason, True

            raise LLMAPIError(
                f"Anthropic error ({resp.status_code}) for model '{model}': {detail}"
            )

        return None, "request failed after retries", True

    def _post_messages(
        self, payload_builder: Callable[[str], dict[str, Any]]
    ) -> tuple[dict[str, Any], str]:
        api_key = self._require_key()
        headers = {
            "Content-Type": "application/json",
            "x-api-key": api_key,
            "anthropic-version": _ANTHROPIC_VERSION,
        }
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
                data, short_err, should_fallback = self._post_messages_for_model(
                    client=client,
                    model=candidate,
                    headers=headers,
                    payload=payload,
                )

            if data is not None:
                if idx > 0:
                    self.last_fallback_notes = list(failure_summaries)
                    activity_log.add(
                        "info",
                        "anthropic",
                        f"Succeeded using fallback model {candidate}.",
                    )
                return data, candidate

            reason = short_err or "unavailable"
            failure_summaries.append(f"{candidate}: {reason}")
            # Lazily discover live cheaper-tier Anthropic models only when primary fails
            if (
                should_fallback
                and idx == 0
                and not dynamic_checked
                and (deadline - time.monotonic()) > 6.0
            ):
                dynamic_checked = True
                discovered = discover_fallback_models(
                    provider="anthropic",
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
                "anthropic",
                f"Model {candidate} unavailable ({reason})"
                + (f" — falling back to {next_model}." if (next_model and should_fallback) else "."),
            )
            if not should_fallback or not next_model:
                break
            idx += 1

        breakdown = "; ".join(failure_summaries) if failure_summaries else "unknown error"
        activity_log.add(
            "error",
            "anthropic",
            f"All candidate models failed ({', '.join(candidates)}).",
            breakdown,
        )
        raise LLMAPIError(
            f"Anthropic unavailable — {breakdown}. Try again shortly or switch models/providers."
        )

    def _validate_tool_or_text_response(
        self, data: dict[str, Any], used_candidate: str, response_model: type[T]
    ) -> T:
        self.last_model_used = str(data.get("model") or used_candidate)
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

        def _build(model_name: str) -> dict[str, Any]:
            return {
                "model": model_name,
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

        data, used_candidate = self._post_messages(_build)
        try:
            return self._validate_tool_or_text_response(data, used_candidate, response_model)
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

        def _build(model_name: str) -> dict[str, Any]:
            return {
                "model": model_name,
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

        data, used_candidate = self._post_messages(_build)
        try:
            return self._validate_tool_or_text_response(data, used_candidate, response_model)
        except Exception as exc:
            raise LLMAPIError(
                f"Anthropic returned invalid PDF structured output for {response_model.__name__}: {exc}"
            ) from exc

    def extract_text_from_pdf(self, pdf_bytes: bytes) -> str:
        b64_pdf = base64.b64encode(pdf_bytes).decode("ascii")

        def _build(model_name: str) -> dict[str, Any]:
            return {
                "model": model_name,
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

        data, used_candidate = self._post_messages(_build)
        self.last_model_used = str(data.get("model") or used_candidate)
        blocks = data.get("content") or []
        text = "\n".join(
            block.get("text", "")
            for block in blocks
            if isinstance(block, dict) and block.get("type") == "text"
        ).strip()
        if not text:
            raise LLMAPIError("Anthropic returned an empty transcription for the uploaded PDF.")
        return text


def _summarize_anthropic_error(status_code: int, detail: str) -> str:
    if status_code == 429:
        return "429 rate limit exceeded"
    if status_code == 529:
        return "529 overloaded / high demand"
    if status_code == 404:
        return "404 model not found"
    if status_code in (500, 502, 503, 504):
        return f"{status_code} temporary upstream error"
    return f"HTTP {status_code}: {detail[:120]}"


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
