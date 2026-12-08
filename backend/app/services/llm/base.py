from __future__ import annotations

from typing import Optional, Protocol, TypeVar, runtime_checkable

from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)


@runtime_checkable
class LLMProvider(Protocol):
    """Minimal interface for plugging in any LLM backend (Gemini, Ollama, OpenAI, Anthropic).

    To contribute a new provider:
    1. Implement these methods in a new module under `backend/app/services/llm/`.
    2. Wire provider selection in `backend/app/api/deps.py` (`get_llm_provider`).
    """

    @property
    def api_key(self) -> Optional[str]: ...

    @property
    def model(self) -> str: ...

    def generate_structured(
        self,
        *,
        system_instruction: str,
        prompt: str,
        response_model: type[T],
        temperature: float = 0.2,
    ) -> T: ...

    def generate_structured_from_pdf(
        self,
        *,
        system_instruction: str,
        prompt: str,
        pdf_bytes: bytes,
        response_model: type[T],
        temperature: float = 0.1,
    ) -> T: ...

    def extract_text_from_pdf(self, pdf_bytes: bytes) -> str: ...
