from __future__ import annotations

import base64
import json
import re
from typing import Any, Optional, TypeVar

from google import genai
from pydantic import BaseModel

from app.services.activity_log import activity_log

T = TypeVar("T", bound=BaseModel)

FALLBACK_MODELS = [
    "gemini-3.5-flash-lite",
    "gemini-4-hydrogen",
]


class GeminiConfigurationError(RuntimeError):
    """Raised when GEMINI_API_KEY is missing."""


class GeminiAPIError(RuntimeError):
    """Raised when a Gemini API request fails."""


def _strip_json_fences(raw_text: str) -> str:
    text = raw_text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
        text = re.sub(r"\s*```$", "", text)
    return text.strip()


def _parse_pydantic_response(raw_text: str, response_model: type[T]) -> T:
    cleaned = _strip_json_fences(raw_text)
    try:
        return response_model.model_validate_json(cleaned)
    except Exception:
        match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
        if match:
            cleaned = match.group(0)
        parsed = json.loads(cleaned)
        return response_model.model_validate(parsed)


def _is_model_unavailable_error(exc: Exception) -> bool:
    msg = str(exc).lower()
    return any(
        token in msg
        for token in (
            "429",
            "503",
            "404",
            "rate limit",
            "quota",
            "service_unavailable",
            "high demand",
            "no longer available",
            "not found",
        )
    )


class GeminiService:
    """Thin wrapper over the google-genai Interactions API with fast fail-over & multimodal PDF support."""

    def __init__(
        self,
        api_key: Optional[str],
        model: str = "gemini-3.5-flash-lite",
    ) -> None:
        self.api_key = (api_key or "").strip() or None
        self.model = (model or "gemini-3.5-flash-lite").strip()
        self.last_model_used: Optional[str] = None

    def _get_client(self) -> genai.Client:
        if not self.api_key:
            raise GeminiConfigurationError(
                "GEMINI_API_KEY is not configured. Set it in backend/.env or provide it in the Settings modal."
            )
        # Single attempt per call so 429/503 fail fast and trigger our model fallback instead of hanging 60s+
        return genai.Client(
            api_key=self.api_key,
            http_options={"retry_options": {"attempts": 1}},
        )

    def _candidate_models(self) -> list[str]:
        ordered = [self.model] + FALLBACK_MODELS
        deduped: list[str] = []
        for m in ordered:
            if m and m not in deduped:
                deduped.append(m)
        return deduped

    def _call_structured_for_model(
        self,
        *,
        client: genai.Client,
        model: str,
        system_instruction: str,
        interaction_input: Any,
        response_model: type[T],
        temperature: float,
        timeout: float,
    ) -> T:
        schema = response_model.model_json_schema()
        try:
            interaction = client.interactions.create(
                model=model,
                input=interaction_input,
                system_instruction=system_instruction,
                response_format={
                    "type": "text",
                    "mime_type": "application/json",
                    "schema": schema,
                },
                generation_config={"temperature": temperature},
                store=False,
                timeout=timeout,
            )
        except Exception as first_exc:
            if _is_model_unavailable_error(first_exc) or any(
                k in str(first_exc).lower()
                for k in ("api key", "api_key", "401", "403", "timed out", "timeout")
            ):
                raise

            activity_log.add(
                "warning",
                "gemini",
                f"Structured schema rejected by {model}; retrying with JSON prompt fallback.",
                str(first_exc),
            )
            # Fallback: request strict JSON via prompt if a schema construct is rejected
            schema_json = json.dumps(schema)
            fallback_sys = (
                f"{system_instruction}\n\n"
                f"Return ONLY a single valid JSON object conforming strictly to this JSON Schema (no markdown fences, no prose):\n{schema_json}"
            )
            interaction = client.interactions.create(
                model=model,
                input=interaction_input,
                system_instruction=fallback_sys,
                generation_config={"temperature": temperature},
                store=False,
                timeout=timeout,
            )

        raw_text = interaction.output_text
        if not raw_text:
            raise GeminiAPIError(f"Gemini ({model}) returned an empty response.")

        self.last_model_used = model
        return _parse_pydantic_response(raw_text, response_model)

    def _call_structured(
        self,
        *,
        system_instruction: str,
        interaction_input: Any,
        response_model: type[T],
        temperature: float = 0.2,
        timeout: float = 35.0,
    ) -> T:
        client = self._get_client()
        last_error: Optional[Exception] = None

        candidates = self._candidate_models()
        for idx, candidate in enumerate(candidates):
            try:
                result = self._call_structured_for_model(
                    client=client,
                    model=candidate,
                    system_instruction=system_instruction,
                    interaction_input=interaction_input,
                    response_model=response_model,
                    temperature=temperature,
                    timeout=timeout,
                )
                if idx > 0:
                    activity_log.add(
                        "info",
                        "gemini",
                        f"Succeeded using fallback model {candidate} for {response_model.__name__}.",
                    )
                return result
            except Exception as exc:
                last_error = exc
                if _is_model_unavailable_error(exc):
                    next_model = candidates[idx + 1] if idx + 1 < len(candidates) else None
                    activity_log.add(
                        "warning",
                        "gemini",
                        f"Model {candidate} unavailable"
                        + (f" — falling back to {next_model}." if next_model else "."),
                        str(exc),
                    )
                    continue
                activity_log.add(
                    "error",
                    "gemini",
                    f"Gemini request failed on {candidate}.",
                    str(exc),
                )
                raise GeminiAPIError(
                    f"Gemini API error ({candidate}): {exc}"
                ) from exc

        activity_log.add(
            "error",
            "gemini",
            f"All candidate models failed ({', '.join(candidates)}).",
            str(last_error or ""),
        )
        raise GeminiAPIError(
            f"All candidate Gemini models were unavailable ({', '.join(candidates)}): {last_error}"
        ) from last_error

    def generate_structured(
        self,
        *,
        system_instruction: str,
        prompt: str,
        response_model: type[T],
        temperature: float = 0.2,
    ) -> T:
        return self._call_structured(
            system_instruction=system_instruction,
            interaction_input=prompt,
            response_model=response_model,
            temperature=temperature,
        )

    def generate_structured_from_pdf(
        self,
        *,
        system_instruction: str,
        prompt: str,
        pdf_bytes: bytes,
        response_model: type[T],
        temperature: float = 0.1,
    ) -> T:
        """Send raw PDF bytes directly to Gemini as a multimodal DocumentContent block."""
        encoded_pdf = base64.b64encode(pdf_bytes).decode("ascii")
        multimodal_input = [
            {"type": "text", "text": prompt},
            {
                "type": "document",
                "data": encoded_pdf,
                "mime_type": "application/pdf",
            },
        ]
        return self._call_structured(
            system_instruction=system_instruction,
            interaction_input=multimodal_input,
            response_model=response_model,
            temperature=temperature,
            timeout=45.0,
        )

    def extract_text_from_pdf(self, pdf_bytes: bytes) -> str:
        """Use Gemini multimodal document reading to transcribe scanned/complex PDFs into clean text."""
        client = self._get_client()
        encoded_pdf = base64.b64encode(pdf_bytes).decode("ascii")
        multimodal_input = [
            {
                "type": "text",
                "text": (
                    "Extract and transcribe ALL text from this CV PDF accurately in clean reading order. "
                    "Preserve all dates, job titles, companies, institutions, grades, metrics, skills, and links. "
                    "Output plain text only without commentary."
                ),
            },
            {
                "type": "document",
                "data": encoded_pdf,
                "mime_type": "application/pdf",
            },
        ]

        last_error: Optional[Exception] = None
        for candidate in self._candidate_models():
            try:
                interaction = client.interactions.create(
                    model=candidate,
                    input=multimodal_input,
                    generation_config={"temperature": 0.0},
                    store=False,
                    timeout=45.0,
                )
                text = (interaction.output_text or "").strip()
                if text:
                    self.last_model_used = candidate
                    return text
            except Exception as exc:
                last_error = exc
                if _is_model_unavailable_error(exc):
                    continue
                raise GeminiAPIError(
                    f"Gemini PDF transcription failed ({candidate}): {exc}"
                ) from exc

        raise GeminiAPIError(
            f"Gemini could not transcribe the PDF: {last_error}"
        ) from last_error
