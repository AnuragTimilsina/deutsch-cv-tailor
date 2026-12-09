from __future__ import annotations

import hashlib
import re
import time
from threading import Lock
from typing import Optional

import httpx

from app.services.llm.common import (
    PROVIDER_CATALOG,
    LLMAPIError,
    LLMConfigurationError,
    LLMProviderId,
    normalize_provider_id,
    validate_base_url,
)
from app.services.llm.ollama_client import list_ollama_models

_ANTHROPIC_VERSION = "2023-06-01"
_CACHE_TTL_SECONDS = 300.0
_MAX_DISCOVERED_MODELS = 150

_cache_lock = Lock()
_model_cache: dict[str, tuple[float, list[str]]] = {}

# Non-chat / non-text-generation model tokens to filter out from live catalogs
_EXCLUDED_SUBSTRINGS = (
    "embedding",
    "embed-",
    "moderation",
    "whisper",
    "tts",
    "dall-e",
    "imagen",
    "veo",
    "sora",
    "audio",
    "realtime",
    "transcribe",
    "speech",
    "aqa",
    "bisection",
    "robotics",
    "computer-use",
    "search-preview",
    "instruct",
    "babbage",
    "davinci",
)

_VERSION_RE = re.compile(r"(\d+(?:\.\d+)?)")


def clear_model_discovery_cache() -> None:
    with _cache_lock:
        _model_cache.clear()


def _cache_key(provider: LLMProviderId, api_key: Optional[str], base_url: str) -> str:
    key_hash = hashlib.sha256((api_key or "").encode("utf-8")).hexdigest()[:12]
    return f"{provider}|{base_url}|{key_hash}"


def _extract_version_tuple(model_id: str) -> tuple[float, ...]:
    nums = [float(m) for m in _VERSION_RE.findall(model_id)]
    # Ignore 8-digit date suffixes like 20250514 when comparing major/minor versions
    filtered = [n for n in nums if n < 1000]
    return tuple(filtered[:3]) if filtered else (0.0,)


def _is_chat_capable_name(model_id: str) -> bool:
    low = model_id.lower()
    return not any(tok in low for tok in _EXCLUDED_SUBSTRINGS)


def _fetch_gemini_models(api_key: str, timeout_seconds: float) -> list[str]:
    url = "https://generativelanguage.googleapis.com/v1beta/models"
    headers = {"x-goog-api-key": api_key}
    with httpx.Client(timeout=timeout_seconds) as client:
        resp = client.get(url, headers=headers, params={"pageSize": 200})

    if resp.status_code in (401, 403):
        raise LLMConfigurationError(
            f"Gemini API key rejected when listing models ({resp.status_code})."
        )
    if resp.status_code != 200:
        raise LLMAPIError(f"Gemini models endpoint returned HTTP {resp.status_code}.")

    data = resp.json()
    models: list[str] = []
    for item in data.get("models") or []:
        if not isinstance(item, dict):
            continue
        raw_name = str(item.get("name") or "")
        model_id = raw_name.removeprefix("models/").strip()
        if not model_id.startswith("gemini-"):
            continue
        methods = item.get("supportedGenerationMethods") or []
        if methods and "generateContent" not in methods:
            continue
        if not _is_chat_capable_name(model_id):
            continue
        models.append(model_id)

    # Newest versions first, preferring clean aliases over dated/experimental snapshots
    models.sort(
        key=lambda m: (
            _extract_version_tuple(m),
            0 if ("exp" in m or "preview" in m) else 1,
            m,
        ),
        reverse=True,
    )
    return models[:_MAX_DISCOVERED_MODELS]


def _fetch_openai_like_models(
    *,
    base_url: str,
    api_key: Optional[str],
    provider: LLMProviderId,
    timeout_seconds: float,
) -> list[str]:
    headers: dict[str, str] = {}
    if api_key:
        headers["Authorization"] = f"Bearer {api_key}"
    url = f"{base_url}/models"
    with httpx.Client(timeout=timeout_seconds) as client:
        resp = client.get(url, headers=headers)

    if resp.status_code in (401, 403):
        raise LLMConfigurationError(
            f"Authentication failed while listing models from {provider} ({resp.status_code})."
        )
    if resp.status_code != 200:
        raise LLMAPIError(f"{provider} /models endpoint returned HTTP {resp.status_code}.")

    data = resp.json()
    raw_items = data.get("data") if isinstance(data, dict) else data
    if not isinstance(raw_items, list):
        raise LLMAPIError(f"{provider} /models returned an unexpected payload shape.")

    models: list[str] = []
    for item in raw_items:
        mid = str(item.get("id") or "").strip() if isinstance(item, dict) else str(item).strip()
        if not mid or not _is_chat_capable_name(mid):
            continue
        if provider == "openai":
            low = mid.lower()
            if not low.startswith(("gpt-", "o1", "o3", "o4", "chatgpt-")):
                continue
        models.append(mid)

    if provider == "openai":
        models.sort(
            key=lambda m: (
                _extract_version_tuple(m),
                0 if re.search(r"202\d-\d{2}-\d{2}", m) else 1,
                m,
            ),
            reverse=True,
        )
    else:
        models = sorted(dict.fromkeys(models))
    return models[:_MAX_DISCOVERED_MODELS]


def _fetch_anthropic_models(api_key: str, base_url: str, timeout_seconds: float) -> list[str]:
    url = f"{base_url}/v1/models"
    headers = {
        "x-api-key": api_key,
        "anthropic-version": _ANTHROPIC_VERSION,
    }
    with httpx.Client(timeout=timeout_seconds) as client:
        resp = client.get(url, headers=headers, params={"limit": 100})

    if resp.status_code in (401, 403):
        raise LLMConfigurationError(
            f"Anthropic API key rejected when listing models ({resp.status_code})."
        )
    if resp.status_code != 200:
        raise LLMAPIError(f"Anthropic /v1/models returned HTTP {resp.status_code}.")

    data = resp.json()
    models: list[str] = []
    for item in data.get("data") or []:
        if isinstance(item, dict) and item.get("id"):
            mid = str(item["id"]).strip()
            if mid:
                models.append(mid)
    return models[:_MAX_DISCOVERED_MODELS]


def list_provider_models(
    *,
    provider: str,
    api_key: Optional[str] = None,
    base_url: Optional[str] = None,
    timeout_seconds: float = 6.0,
    use_cache: bool = True,
) -> tuple[list[str], bool]:
    """Fetch live available models from any supported provider.

    Returns `(models, from_cache)`.
    """
    pid = normalize_provider_id(provider)
    cleaned_key = (api_key or "").strip() or None

    if pid == "ollama":
        safe_url = validate_base_url(
            (base_url or "").strip() or PROVIDER_CATALOG["ollama"].default_base_url,
            allow_local=True,
        )
    elif pid == "openai_compatible":
        safe_url = validate_base_url(
            (base_url or "").strip() or PROVIDER_CATALOG["openai_compatible"].default_base_url,
            allow_local=True,
        )
    else:
        safe_url = PROVIDER_CATALOG[pid].default_base_url

    if PROVIDER_CATALOG[pid].requires_api_key and not cleaned_key:
        raise LLMConfigurationError(
            f"Enter your {PROVIDER_CATALOG[pid].label} API key first to fetch live models."
        )

    ckey = _cache_key(pid, cleaned_key, safe_url)
    now = time.monotonic()
    if use_cache:
        with _cache_lock:
            cached = _model_cache.get(ckey)
            if cached and (now - cached[0]) < _CACHE_TTL_SECONDS:
                return list(cached[1]), True

    try:
        if pid == "ollama":
            models = list_ollama_models(safe_url, timeout_seconds=timeout_seconds)
        elif pid == "gemini":
            assert cleaned_key is not None
            models = _fetch_gemini_models(cleaned_key, timeout_seconds=timeout_seconds)
        elif pid == "anthropic":
            assert cleaned_key is not None
            models = _fetch_anthropic_models(
                cleaned_key, safe_url, timeout_seconds=timeout_seconds
            )
        else:
            models = _fetch_openai_like_models(
                base_url=safe_url,
                api_key=cleaned_key,
                provider=pid,
                timeout_seconds=timeout_seconds,
            )
    except (LLMConfigurationError, LLMAPIError):
        raise
    except httpx.HTTPError as exc:
        raise LLMAPIError(f"Could not reach {PROVIDER_CATALOG[pid].label} to list models: {exc}") from exc

    with _cache_lock:
        _model_cache[ckey] = (time.monotonic(), list(models))
    return models, False


def select_dynamic_fallbacks(
    *,
    provider: LLMProviderId,
    current_model: str,
    available_models: list[str],
    max_fallbacks: int = 2,
) -> list[str]:
    """Automatically rank cheaper/faster fallback candidates from live discovered models.

    Never hardcodes future model names and avoids falling *up* to pricier flagship tiers.
    """
    if provider not in ("gemini", "openai", "anthropic"):
        return []

    current_low = current_model.strip().lower()
    candidates = [
        m for m in dict.fromkeys(available_models) if m.strip() and m.strip().lower() != current_low
    ]
    if not candidates:
        return []

    def _rank(model_id: str) -> tuple[int, tuple[float, ...], int, str]:
        low = model_id.lower()
        ver = _extract_version_tuple(low)
        is_dated = 1 if re.search(r"202\d-?\d{2}-?\d{2}", low) else 0
        is_preview = 1 if ("preview" in low or "exp" in low) else 0
        stability = -(is_dated + is_preview)

        if provider == "gemini":
            if "flash-lite" in low:
                tier = 4
            elif "flash" in low or "hydrogen" in low:
                tier = 3
            elif "pro" in low or "neon" in low:
                tier = 1
            else:
                tier = 2
            return (tier, ver, stability, low)

        if provider == "openai":
            if "mini" in low:
                tier = 4
            elif "nano" in low:
                tier = 3
            elif low.startswith("gpt-"):
                tier = 1
            else:
                tier = 0
            return (tier, ver, stability, low)

        # anthropic: prefer haiku (cheaper/faster), then sonnet; never fall up to opus
        if "haiku" in low:
            tier = 4
        elif "sonnet" in low:
            tier = 2
        elif "opus" in low:
            tier = 0
        else:
            tier = 1
        return (tier, ver, stability, low)

    filtered = (
        [m for m in candidates if "opus" not in m.lower()]
        if provider == "anthropic"
        else candidates
    )
    ranked = sorted(filtered, key=_rank, reverse=True)
    return ranked[:max_fallbacks]


def discover_fallback_models(
    *,
    provider: LLMProviderId,
    current_model: str,
    api_key: Optional[str],
    base_url: Optional[str] = None,
    max_fallbacks: int = 2,
    timeout_seconds: float = 4.0,
) -> list[str]:
    """Best-effort dynamic fallback discovery (cached 5 min, never raises on discovery errors)."""
    if provider not in ("gemini", "openai", "anthropic") or not api_key:
        return []
    try:
        available, _from_cache = list_provider_models(
            provider=provider,
            api_key=api_key,
            base_url=base_url,
            timeout_seconds=timeout_seconds,
            use_cache=True,
        )
        return select_dynamic_fallbacks(
            provider=provider,
            current_model=current_model,
            available_models=available,
            max_fallbacks=max_fallbacks,
        )
    except Exception:
        return []
