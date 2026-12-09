"""Pluggable LLM provider abstractions and adapters for Deutsch CV Tailor."""

from app.services.llm.anthropic_client import AnthropicService
from app.services.llm.base import LLMProvider
from app.services.llm.common import (
    PROVIDER_CATALOG,
    VALID_PROVIDERS,
    LLMAPIError,
    LLMConfigurationError,
    LLMProviderId,
    validate_base_url,
    validate_model_identifier,
)
from app.services.llm.discovery import (
    clear_model_discovery_cache,
    discover_fallback_models,
    list_provider_models,
    select_dynamic_fallbacks,
)
from app.services.llm.factory import (
    create_llm_provider,
    get_providers_health,
    test_llm_connection,
)
from app.services.llm.ollama_client import OllamaService, list_ollama_models
from app.services.llm.openai_client import OpenAICompatibleService

__all__ = [
    "AnthropicService",
    "LLMAPIError",
    "LLMConfigurationError",
    "LLMProvider",
    "LLMProviderId",
    "OllamaService",
    "OpenAICompatibleService",
    "PROVIDER_CATALOG",
    "VALID_PROVIDERS",
    "clear_model_discovery_cache",
    "create_llm_provider",
    "discover_fallback_models",
    "get_providers_health",
    "list_ollama_models",
    "list_provider_models",
    "select_dynamic_fallbacks",
    "test_llm_connection",
    "validate_base_url",
    "validate_model_identifier",
]
