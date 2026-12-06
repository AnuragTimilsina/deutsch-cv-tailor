from __future__ import annotations

import json
import re
from typing import Optional, TypeVar

from google import genai
from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


class GeminiConfigurationError(RuntimeError):
    """Raised when GEMINI_API_KEY is missing."""


def _strip_json_fences(raw_text: str) -> str:
    text = raw_text.strip()
    if text.startswith("```"):
        text = re.sub(r"^```(?:json)?\s*", "", text, flags=re.IGNORECASE)
        text = re.sub(r"\s*```$", "", text)
    return text.strip()


class GeminiService:
    """Thin wrapper over the google-genai Interactions API with structured Pydantic outputs."""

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

    def generate_structured(
        self,
        *,
        system_instruction: str,
        prompt: str,
        response_model: type[T],
        temperature: float = 0.2,
    ) -> T:
        client = self._get_client()
        schema = response_model.model_json_schema()

        interaction = client.interactions.create(
            model=self.model,
            input=prompt,
            system_instruction=system_instruction,
            response_format=schema,
            generation_config={"temperature": temperature},
            store=False,
        )
        raw_text = interaction.output_text
        if not raw_text:
            raise RuntimeError("Gemini returned an empty response.")

        cleaned = _strip_json_fences(raw_text)
        try:
            return response_model.model_validate_json(cleaned)
        except Exception:
            # Attempt direct JSON load fallback if minor formatting variance occurred
            parsed = json.loads(cleaned)
            return response_model.model_validate(parsed)
