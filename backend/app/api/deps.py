from __future__ import annotations

from functools import lru_cache
from pathlib import Path
import re
from typing import Optional

from fastapi import Depends, Header, HTTPException

from app.config import Settings, get_settings
from app.services.gemini_client import GeminiService
from app.services.llm.base import LLMProvider
from app.storage.local_store import LocalStore

_VALID_MODEL_RE = re.compile(r"^gemini-[a-zA-Z0-9._-]{2,60}$")


@lru_cache(maxsize=8)
def _cached_store(data_dir: str, max_side_cvs: int) -> LocalStore:
    return LocalStore(data_dir=Path(data_dir), max_side_cvs=max_side_cvs)


def get_store(settings: Settings = Depends(get_settings)) -> LocalStore:
    return _cached_store(str(settings.data_dir.resolve()), settings.max_side_cvs)


def validate_model_name(model: str) -> str:
    cleaned = model.strip()
    if not _VALID_MODEL_RE.match(cleaned):
        raise HTTPException(
            status_code=400,
            detail="Invalid Gemini model identifier. Expected a 'gemini-*' model name.",
        )
    return cleaned


def get_llm_provider(
    settings: Settings = Depends(get_settings),
    x_gemini_api_key: Optional[str] = Header(default=None, alias="X-Gemini-Api-Key"),
    x_gemini_model: Optional[str] = Header(default=None, alias="X-Gemini-Model"),
) -> LLMProvider:
    api_key = (x_gemini_api_key or "").strip() or settings.gemini_api_key
    raw_model = (x_gemini_model or "").strip()
    model = validate_model_name(raw_model) if raw_model else settings.gemini_model
    return GeminiService(
        api_key=api_key,
        model=model,
        fallback_models=settings.gemini_fallback_models,
    )


# Backward-compatible dependency alias
get_gemini_service = get_llm_provider
