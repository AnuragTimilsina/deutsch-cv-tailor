from __future__ import annotations

from functools import lru_cache
from pathlib import Path
from typing import Optional

from fastapi import Depends, Header, HTTPException

from app.config import Settings, get_settings
from app.services.llm.base import LLMProvider
from app.services.llm.common import LLMConfigurationError, validate_model_identifier
from app.services.llm.factory import create_llm_provider
from app.storage.local_store import LocalStore


@lru_cache(maxsize=8)
def _cached_store(data_dir: str, max_side_cvs: int) -> LocalStore:
    return LocalStore(data_dir=Path(data_dir), max_side_cvs=max_side_cvs)


def get_store(settings: Settings = Depends(get_settings)) -> LocalStore:
    return _cached_store(str(settings.data_dir.resolve()), settings.max_side_cvs)


def validate_model_name(model: str) -> str:
    """Backward-compatible Gemini model validator."""
    try:
        return validate_model_identifier("gemini", model)
    except LLMConfigurationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


def get_llm_provider(
    settings: Settings = Depends(get_settings),
    x_llm_provider: Optional[str] = Header(default=None, alias="X-LLM-Provider"),
    x_llm_api_key: Optional[str] = Header(default=None, alias="X-LLM-Api-Key"),
    x_llm_model: Optional[str] = Header(default=None, alias="X-LLM-Model"),
    x_llm_base_url: Optional[str] = Header(default=None, alias="X-LLM-Base-Url"),
    x_gemini_api_key: Optional[str] = Header(default=None, alias="X-Gemini-Api-Key"),
    x_gemini_model: Optional[str] = Header(default=None, alias="X-Gemini-Model"),
) -> LLMProvider:
    # Support new provider-agnostic X-LLM-* headers while preserving legacy X-Gemini-* headers
    provider = (x_llm_provider or "").strip() or None
    if provider is None and (x_gemini_api_key or x_gemini_model):
        provider = "gemini"

    api_key = (x_llm_api_key or "").strip() or (x_gemini_api_key or "").strip() or None
    model = (x_llm_model or "").strip() or (x_gemini_model or "").strip() or None
    base_url = (x_llm_base_url or "").strip() or None

    try:
        return create_llm_provider(
            settings=settings,
            provider=provider,
            api_key=api_key,
            model=model,
            base_url=base_url,
        )
    except LLMConfigurationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc


# Backward-compatible dependency alias
get_gemini_service = get_llm_provider
