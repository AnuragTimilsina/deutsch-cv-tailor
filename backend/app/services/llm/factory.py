from __future__ import annotations

import time
from typing import Optional

from pydantic import BaseModel

from app.config import Settings
from app.services.gemini_client import GeminiService
from app.services.llm.anthropic_client import AnthropicService
from app.services.llm.base import LLMProvider
from app.services.llm.common import (
    PROVIDER_CATALOG,
    VALID_PROVIDERS,
    LLMConfigurationError,
    LLMProviderId,
    normalize_provider_id,
    validate_base_url,
    validate_model_identifier,
)
from app.services.llm.ollama_client import OllamaService, list_ollama_models
from app.services.llm.openai_client import OpenAICompatibleService


class _PingResponse(BaseModel):
    status: str = "ok"


def get_provider_default_model(provider: LLMProviderId, settings: Settings) -> str:
    if provider == "gemini":
        return settings.gemini_model
    if provider == "openai":
        return settings.openai_model
    if provider == "anthropic":
        return settings.anthropic_model
    if provider == "ollama":
        return settings.ollama_model
    return settings.openai_compat_model


def get_provider_env_key(provider: LLMProviderId, settings: Settings) -> Optional[str]:
    if provider == "gemini":
        return (settings.gemini_api_key or "").strip() or None
    if provider == "openai":
        return (settings.openai_api_key or "").strip() or None
    if provider == "anthropic":
        return (settings.anthropic_api_key or "").strip() or None
    if provider == "openai_compatible":
        return (settings.openai_compat_api_key or "").strip() or None
    return None


def get_provider_default_base_url(provider: LLMProviderId, settings: Settings) -> str:
    if provider == "ollama":
        return settings.ollama_base_url
    if provider == "openai_compatible":
        return (settings.openai_compat_base_url or "").strip() or PROVIDER_CATALOG[
            "openai_compatible"
        ].default_base_url
    return PROVIDER_CATALOG[provider].default_base_url


def is_provider_configured_in_env(provider: LLMProviderId, settings: Settings) -> bool:
    if provider == "ollama":
        # Ollama is considered explicitly configured in .env only when selected as LLM_PROVIDER
        return (settings.llm_provider or "").strip().lower() == "ollama"
    if provider == "openai_compatible":
        return bool(
            (settings.openai_compat_base_url or "").strip()
            and (
                (settings.openai_compat_api_key or "").strip()
                or (settings.llm_provider or "").strip().lower() == "openai_compatible"
            )
        )
    return bool(get_provider_env_key(provider, settings))


def get_providers_health(settings: Settings) -> dict[str, dict[str, object]]:
    out: dict[str, dict[str, object]] = {}
    for pid in VALID_PROVIDERS:
        spec = PROVIDER_CATALOG[pid]
        out[pid] = {
            "id": spec.id,
            "label": spec.label,
            "configured": is_provider_configured_in_env(pid, settings),
            "default_model": get_provider_default_model(pid, settings),
            "preset_models": list(spec.preset_models),
            "requires_api_key": spec.requires_api_key,
            "supports_pdf": spec.supports_pdf,
            "default_base_url": get_provider_default_base_url(pid, settings),
        }
    return out


def create_llm_provider(
    *,
    settings: Settings,
    provider: Optional[str] = None,
    api_key: Optional[str] = None,
    model: Optional[str] = None,
    base_url: Optional[str] = None,
) -> LLMProvider:
    pid = normalize_provider_id(provider or settings.llm_provider)
    raw_model = (model or "").strip() or get_provider_default_model(pid, settings)
    resolved_model = validate_model_identifier(pid, raw_model)
    resolved_key = (api_key or "").strip() or get_provider_env_key(pid, settings)

    if pid == "gemini":
        return GeminiService(
            api_key=resolved_key,
            model=resolved_model,
            fallback_models=settings.gemini_fallback_models,
        )

    if pid == "openai":
        return OpenAICompatibleService(
            api_key=resolved_key,
            model=resolved_model,
            base_url=PROVIDER_CATALOG["openai"].default_base_url,
            provider_id="openai",
            fallback_models=settings.openai_fallback_models,
        )

    if pid == "anthropic":
        return AnthropicService(
            api_key=resolved_key,
            model=resolved_model,
            base_url=PROVIDER_CATALOG["anthropic"].default_base_url,
            fallback_models=settings.anthropic_fallback_models,
        )

    if pid == "ollama":
        resolved_base = (base_url or "").strip() or get_provider_default_base_url("ollama", settings)
        return OllamaService(
            model=resolved_model,
            base_url=resolved_base,
        )

    # openai_compatible
    resolved_base = (base_url or "").strip() or get_provider_default_base_url(
        "openai_compatible", settings
    )
    if not resolved_base:
        raise LLMConfigurationError(
            "OpenAI-Compatible Base URL is required (e.g. https://openrouter.ai/api/v1)."
        )
    safe_base = validate_base_url(resolved_base, allow_local=True)
    return OpenAICompatibleService(
        api_key=resolved_key,
        model=resolved_model,
        base_url=safe_base,
        provider_id="openai_compatible",
    )


def test_llm_connection(
    *,
    settings: Settings,
    provider: Optional[str] = None,
    api_key: Optional[str] = None,
    model: Optional[str] = None,
    base_url: Optional[str] = None,
) -> dict[str, object]:
    """Run a fast connectivity & auth check against the selected provider."""
    pid = normalize_provider_id(provider or settings.llm_provider)
    llm = create_llm_provider(
        settings=settings,
        provider=pid,
        api_key=api_key,
        model=model,
        base_url=base_url,
    )
    t0 = time.perf_counter()

    if pid == "ollama":
        assert isinstance(llm, OllamaService)
        installed = list_ollama_models(llm.base_url)
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        if llm.model not in installed:
            hint = (
                f"Connected to Ollama ({len(installed)} installed), but '{llm.model}' is not pulled yet. "
                f"Run `ollama pull {llm.model}` or pick an installed model."
                if installed
                else f"Connected to Ollama, but no models are installed yet. Run `ollama pull {llm.model}`."
            )
            return {
                "ok": False,
                "provider": pid,
                "model": llm.model,
                "latency_ms": elapsed_ms,
                "detail": hint,
            }
        return {
            "ok": True,
            "provider": pid,
            "model": llm.model,
            "latency_ms": elapsed_ms,
            "detail": f"Connected to local Ollama ({len(installed)} models available).",
        }

    if isinstance(llm, GeminiService):
        llm.generate_structured(
            system_instruction="Respond with JSON matching the schema.",
            prompt='Return {"status": "ok"}.',
            response_model=_PingResponse,
            temperature=0.0,
            timeout=10.0,
            deadline_seconds=22.0,
        )
        elapsed_ms = int((time.perf_counter() - t0) * 1000)
        used_model = llm.last_model_used or llm.model
        if llm.last_fallback_notes:
            notes = "; ".join(llm.last_fallback_notes)
            detail = (
                f"Connected via fallback {used_model} in {elapsed_ms} ms "
                f"(primary unavailable — {notes})."
            )
        else:
            detail = f"Connected to Google Gemini ({used_model}) in {elapsed_ms} ms."
        return {
            "ok": True,
            "provider": pid,
            "model": used_model,
            "latency_ms": elapsed_ms,
            "detail": detail,
        }

    # For HTTP adapters, tighten timeout/deadline & disable long retry loops during connection test
    if isinstance(llm, (OpenAICompatibleService, AnthropicService)):
        llm._timeout = 10.0
        llm._deadline_seconds = 22.0
        llm._max_retries = 0

    llm.generate_structured(
        system_instruction="Respond with JSON matching the schema.",
        prompt='Return {"status": "ok"}.',
        response_model=_PingResponse,
        temperature=0.0,
    )
    elapsed_ms = int((time.perf_counter() - t0) * 1000)
    used_model = getattr(llm, "last_model_used", None) or llm.model
    fallback_notes = getattr(llm, "last_fallback_notes", None) or []
    if fallback_notes:
        notes = "; ".join(fallback_notes)
        detail = (
            f"Connected via fallback {used_model} in {elapsed_ms} ms "
            f"(primary unavailable — {notes})."
        )
    else:
        detail = f"Connected to {PROVIDER_CATALOG[pid].label} ({used_model}) in {elapsed_ms} ms."
    return {
        "ok": True,
        "provider": pid,
        "model": used_model,
        "latency_ms": elapsed_ms,
        "detail": detail,
    }
