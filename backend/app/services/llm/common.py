from __future__ import annotations

import ipaddress
import json
import re
from dataclasses import dataclass
from typing import Any, Literal, TypeVar
from urllib.parse import urlparse

from pydantic import BaseModel

T = TypeVar("T", bound=BaseModel)

LLMProviderId = Literal["gemini", "openai", "anthropic", "ollama", "openai_compatible"]
VALID_PROVIDERS: tuple[LLMProviderId, ...] = (
    "gemini",
    "openai",
    "anthropic",
    "ollama",
    "openai_compatible",
)

_MODEL_NAME_RE = re.compile(r"^[a-zA-Z0-9][a-zA-Z0-9._:/@-]{1,119}$")
_LOOPBACK_HOSTS = {"localhost", "127.0.0.1", "::1"}


class LLMConfigurationError(RuntimeError):
    """Raised when an LLM provider is missing an API key, invalid URL, or unsupported capability."""


class LLMAPIError(RuntimeError):
    """Raised when an upstream LLM API request fails or returns invalid structured output."""


@dataclass(frozen=True)
class ProviderSpec:
    id: LLMProviderId
    label: str
    default_model: str
    preset_models: tuple[str, ...]
    requires_api_key: bool
    supports_pdf: bool
    default_base_url: str = ""


PROVIDER_CATALOG: dict[LLMProviderId, ProviderSpec] = {
    "gemini": ProviderSpec(
        id="gemini",
        label="Google Gemini",
        default_model="gemini-3.5-flash-lite",
        preset_models=(
            "gemini-3.5-flash-lite",
            "gemini-4-hydrogen",
            "gemini-4-neon",
            "gemini-4-carbon",
        ),
        requires_api_key=True,
        supports_pdf=True,
    ),
    "openai": ProviderSpec(
        id="openai",
        label="OpenAI",
        default_model="gpt-4.1-mini",
        preset_models=(
            "gpt-4.1-mini",
            "gpt-4.1",
            "gpt-4o-mini",
            "gpt-4o",
            "o4-mini",
        ),
        requires_api_key=True,
        supports_pdf=True,
        default_base_url="https://api.openai.com/v1",
    ),
    "anthropic": ProviderSpec(
        id="anthropic",
        label="Anthropic Claude",
        default_model="claude-sonnet-4-20250514",
        preset_models=(
            "claude-sonnet-4-20250514",
            "claude-3-7-sonnet-latest",
            "claude-3-5-haiku-latest",
        ),
        requires_api_key=True,
        supports_pdf=True,
        default_base_url="https://api.anthropic.com",
    ),
    "ollama": ProviderSpec(
        id="ollama",
        label="Ollama (Local)",
        default_model="llama3.1:8b",
        preset_models=(
            "llama3.1:8b",
            "qwen2.5:14b",
            "mistral:7b",
            "gemma2:9b",
        ),
        requires_api_key=False,
        supports_pdf=False,
        default_base_url="http://127.0.0.1:11434",
    ),
    "openai_compatible": ProviderSpec(
        id="openai_compatible",
        label="OpenAI-Compatible",
        default_model="deepseek-chat",
        preset_models=(
            "openai/gpt-4.1-mini",
            "anthropic/claude-sonnet-4",
            "llama-3.3-70b-versatile",
            "deepseek-chat",
            "mistral-large-latest",
        ),
        requires_api_key=False,
        supports_pdf=False,
        default_base_url="https://openrouter.ai/api/v1",
    ),
}


def normalize_provider_id(raw: str | None) -> LLMProviderId:
    cleaned = (raw or "gemini").strip().lower()
    if cleaned not in PROVIDER_CATALOG:
        raise LLMConfigurationError(
            f"Unsupported LLM provider '{cleaned}'. Supported: {', '.join(VALID_PROVIDERS)}."
        )
    return cleaned  # type: ignore[return-value]


def validate_model_identifier(provider: LLMProviderId, model: str) -> str:
    cleaned = model.strip()
    if not cleaned or ".." in cleaned or not _MODEL_NAME_RE.match(cleaned):
        if provider == "gemini":
            raise LLMConfigurationError(
                "Invalid Gemini model identifier. Expected a 'gemini-*' model name."
            )
        raise LLMConfigurationError(
            f"Invalid model identifier '{cleaned}' for provider '{provider}'."
        )
    if provider == "gemini" and not cleaned.startswith("gemini-"):
        raise LLMConfigurationError(
            "Invalid Gemini model identifier. Expected a 'gemini-*' model name."
        )
    return cleaned


def validate_base_url(raw_url: str, *, allow_local: bool = True) -> str:
    """Validate an LLM endpoint base URL against SSRF / cloud-metadata abuse."""
    cleaned = (raw_url or "").strip().rstrip("/")
    if not cleaned:
        raise LLMConfigurationError("Base URL cannot be empty.")

    parsed = urlparse(cleaned)
    scheme = (parsed.scheme or "").lower()
    host = (parsed.hostname or "").strip().lower()

    if scheme not in ("http", "https") or not host:
        raise LLMConfigurationError(
            "Invalid Base URL. Expected an https:// URL or a local http://127.0.0.1 URL."
        )
    if parsed.username or parsed.password:
        raise LLMConfigurationError("Base URL must not embed credentials.")

    is_loopback = host in _LOOPBACK_HOSTS
    if not is_loopback:
        try:
            ip = ipaddress.ip_address(host)
            is_loopback = ip.is_loopback
            if ip.is_link_local or ip.is_unspecified or ip.is_multicast:
                raise LLMConfigurationError(
                    f"Blocked unsafe Base URL host '{host}' (link-local/metadata addresses are disallowed)."
                )
            if ip.is_private and not is_loopback:
                raise LLMConfigurationError(
                    f"Blocked private network Base URL host '{host}'. Use localhost/127.0.0.1 or a public https:// endpoint."
                )
        except ValueError:
            # Domain name rather than IP literal — reject link-local metadata hostnames
            if host in ("metadata.google.internal", "metadata"):
                raise LLMConfigurationError(
                    f"Blocked unsafe Base URL host '{host}'."
                ) from None

    if is_loopback:
        if not allow_local:
            raise LLMConfigurationError("Localhost Base URLs are not permitted for this provider.")
        return cleaned

    if scheme != "https":
        raise LLMConfigurationError(
            "Remote LLM Base URLs must use https:// (plain http:// is allowed only for localhost/127.0.0.1)."
        )

    return cleaned


def strip_json_fences(raw_text: str) -> str:
    """Extract JSON content if wrapped in Markdown code fences anywhere in the response."""
    text = (raw_text or "").strip()
    fence_match = re.search(
        r"```(?:json)?\s*([\s\S]*?)\s*```", text, flags=re.IGNORECASE
    )
    if fence_match:
        return fence_match.group(1).strip()
    return text


def extract_first_json_object(text: str) -> Any:
    """Use Python's balanced JSONDecoder instead of greedy regex matching."""
    decoder = json.JSONDecoder()
    idx = text.find("{")
    while idx != -1:
        try:
            obj, _end = decoder.raw_decode(text, idx)
            if isinstance(obj, dict):
                return obj
        except json.JSONDecodeError:
            pass
        idx = text.find("{", idx + 1)
    raise ValueError("No valid JSON object found in model output.")


def parse_structured_output(raw_text: str, response_model: type[T]) -> T:
    """Parse and validate a JSON string into the target Pydantic model."""
    cleaned = strip_json_fences(raw_text)
    try:
        return response_model.model_validate_json(cleaned)
    except Exception:
        salvaged = extract_first_json_object(cleaned)
        return response_model.model_validate(salvaged)
