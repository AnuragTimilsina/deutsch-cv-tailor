from __future__ import annotations

import os
from functools import lru_cache
from pathlib import Path
from typing import Optional

from pydantic_settings import BaseSettings, SettingsConfigDict

REPO_ROOT = Path(__file__).resolve().parents[2]
DEFAULT_DATA_DIR = REPO_ROOT / "data"


def ensure_private_dir(path: Path) -> Path:
    """Create a directory and tighten permissions to owner-only (0700) on POSIX."""
    path.mkdir(parents=True, exist_ok=True)
    if os.name == "posix":
        try:
            os.chmod(path, 0o700)
        except OSError:
            pass
    return path


class Settings(BaseSettings):
    model_config = SettingsConfigDict(
        env_file=(str(REPO_ROOT / ".env"), str(REPO_ROOT / "backend" / ".env")),
        env_file_encoding="utf-8",
        extra="ignore",
    )

    # Default LLM provider: gemini | openai | anthropic | ollama | openai_compatible
    llm_provider: str = "gemini"

    # Google Gemini (Free-tier friendly + native scanned PDF OCR)
    gemini_api_key: Optional[str] = None
    gemini_model: str = "gemini-3.5-flash-lite"
    gemini_fallback_models: list[str] = [
        "gemini-3.5-flash-lite",
        "gemini-4-hydrogen",
    ]

    # OpenAI (native scanned PDF OCR supported)
    openai_api_key: Optional[str] = None
    openai_model: str = "gpt-4.1-mini"
    openai_fallback_models: list[str] = [
        "gpt-4.1-mini",
        "gpt-4o-mini",
    ]

    # Anthropic Claude (native scanned PDF OCR supported)
    anthropic_api_key: Optional[str] = None
    anthropic_model: str = "claude-sonnet-4-20250514"
    anthropic_fallback_models: list[str] = [
        "claude-3-5-haiku-latest",
    ]

    # Ollama (100% local, zero API key required)
    ollama_base_url: str = "http://127.0.0.1:11434"
    ollama_model: str = "llama3.1:8b"

    # OpenAI-Compatible (OpenRouter, Groq, DeepSeek, Mistral, LM Studio, vLLM)
    openai_compat_base_url: Optional[str] = None
    openai_compat_api_key: Optional[str] = None
    openai_compat_model: str = "deepseek-chat"

    data_dir: Path = DEFAULT_DATA_DIR
    max_side_cvs: int = 3
    app_api_token: Optional[str] = None
    allowed_hosts: list[str] = [
        "127.0.0.1",
        "localhost",
        "[::1]",
        "testserver",
    ]
    cors_origins: list[str] = [
        "http://localhost:5173",
        "http://127.0.0.1:5173",
        "http://localhost:8000",
        "http://127.0.0.1:8000",
    ]


@lru_cache
def get_settings() -> Settings:
    settings = Settings()
    if not settings.data_dir.is_absolute():
        settings.data_dir = (REPO_ROOT / settings.data_dir).resolve()
    ensure_private_dir(settings.data_dir)
    return settings
