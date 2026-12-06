from __future__ import annotations

import base64
import json
import re
from typing import Any, Optional, TypeVar

from google import genai
from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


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
        # Try extracting first JSON object if model wrapped it with prose
        match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
        if match:
            cleaned = match.group(0)
        parsed = json.loads(cleaned)
        return response_model.model_validate(parsed)


class GeminiService:
    """Thin wrapper over the google-genai Interactions API with structured & multimodal PDF support."""

    def __init__(
        self,
        api_key: Optional[str],
        model: str = "gemini-4-hydrogen",
    ) -> None:
        self.api_key = (api_key or "").strip() or None
        self.model = (model or "gemini-4-hydrogen").strip()

    def _get_client(self) -> genai.Client:
        if not self.api_key:
            raise GeminiConfigurationError(
                "GEMINI_API_KEY is not configured. Set it in backend/.env or provide it in the Settings modal."
            )
        return genai.Client(api_key=self.api_key)

    def _call_structured(
        self,
        *,
        system_instruction: str,
        interaction_input: Any,
        response_model: type[T],
        temperature: float = 0.2,
        timeout: float = 60.0,
    ) -> T:
        client = self._get_client()
        schema = response_model.model_json_schema()

        try:
            interaction = client.interactions.create(
                model=self.model,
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
            # Do not waste time retrying auth/quota/timeout errors with a fallback prompt
            msg = str(first_exc).lower()
            if any(k in msg for k in ("api key", "api_key", "401", "403", "429", "quota", "timed out", "timeout")):
                raise GeminiAPIError(
                    f"Gemini API error ({self.model}): {first_exc}"
                ) from first_exc

            # Fallback: request strict JSON via prompt if the API rejects a complex JSON schema construct
            schema_json = json.dumps(schema)
            fallback_sys = (
                f"{system_instruction}\n\n"
                f"Return ONLY a single valid JSON object conforming strictly to this JSON Schema (no markdown fences, no prose):\n{schema_json}"
            )
            try:
                interaction = client.interactions.create(
                    model=self.model,
                    input=interaction_input,
                    system_instruction=fallback_sys,
                    generation_config={"temperature": temperature},
                    store=False,
                    timeout=timeout,
                )
            except Exception as second_exc:
                raise GeminiAPIError(
                    f"Gemini API error ({self.model}): {second_exc}"
                ) from first_exc

        raw_text = interaction.output_text
        if not raw_text:
            raise GeminiAPIError("Gemini returned an empty response.")

        try:
            return _parse_pydantic_response(raw_text, response_model)
        except Exception as parse_exc:
            raise GeminiAPIError(
                f"Failed to parse Gemini response into {response_model.__name__}: {parse_exc}"
            ) from parse_exc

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
        )

    def extract_text_from_pdf(self, pdf_bytes: bytes) -> str:
        """Use Gemini multimodal document reading to transcribe scanned/complex PDFs into clean text."""
        client = self._get_client()
        encoded_pdf = base64.b64encode(pdf_bytes).decode("ascii")
        try:
            interaction = client.interactions.create(
                model=self.model,
                input=[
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
                ],
                generation_config={"temperature": 0.0},
                store=False,
                timeout=60.0,
            )
        except Exception as exc:
            raise GeminiAPIError(
                f"Gemini PDF transcription failed ({self.model}): {exc}"
            ) from exc

        text = (interaction.output_text or "").strip()
        if not text:
            raise GeminiAPIError("Gemini could not extract any text from the PDF.")
        return text
