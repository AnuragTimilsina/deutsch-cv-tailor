from __future__ import annotations

from typing import Optional

from fastapi import Depends, Header

from app.config import Settings, get_settings
from app.services.gemini_client import GeminiService
from app.storage.local_store import LocalStore


def get_store(settings: Settings = Depends(get_settings)) -> LocalStore:
    return LocalStore(
        data_dir=settings.data_dir,
        max_side_cvs=settings.max_side_cvs,
    )


def get_gemini_service(
    settings: Settings = Depends(get_settings),
    x_gemini_api_key: Optional[str] = Header(default=None, alias="X-Gemini-Api-Key"),
    x_gemini_model: Optional[str] = Header(default=None, alias="X-Gemini-Model"),
) -> GeminiService:
    api_key = (x_gemini_api_key or "").strip() or settings.gemini_api_key
    model = (x_gemini_model or "").strip() or settings.gemini_model
    return GeminiService(api_key=api_key, model=model)
