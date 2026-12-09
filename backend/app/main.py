from __future__ import annotations

import hmac
from typing import Optional

from fastapi import FastAPI, Header, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.datastructures import Headers, MutableHeaders
from starlette.middleware.trustedhost import TrustedHostMiddleware
from starlette.types import ASGIApp, Message, Receive, Scope, Send

from app.api.ats import router as ats_router
from app.api.profile import router as profile_router
from app.api.workflow import router as workflow_router
from app.config import REPO_ROOT, get_settings
from app.renderers.latex_renderer import find_latex_compiler
from app.renderers.template_registry import LatexTemplateSpecSchema, list_templates
from app.services.activity_log import ActivityLogEntry, activity_log
from app.services.llm.common import (
    LLMAPIError,
    LLMConfigurationError,
    normalize_provider_id,
)
from app.services.llm.discovery import list_provider_models
from app.services.llm.factory import (
    get_provider_default_base_url,
    get_provider_default_model,
    get_provider_env_key,
    get_providers_health,
    test_llm_connection,
)
from app.services.llm.ollama_client import list_ollama_models

_MUTATING_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
_CSRF_HEADER_NAME = "X-Requested-With"
_CSRF_HEADER_VALUE = "DeutschCVTailor"

_bootstrap_settings = get_settings()


class SecurityAndCSRFMiddleware:
    """Pure ASGI middleware defending local API routes against cross-site CSRF and optional token auth."""

    def __init__(self, app: ASGIApp) -> None:
        self.app = app

    async def __call__(self, scope: Scope, receive: Receive, send: Send) -> None:
        if scope["type"] != "http":
            await self.app(scope, receive, send)
            return

        path: str = scope.get("path", "")
        method: str = (scope.get("method") or "GET").upper()
        headers = Headers(scope=scope)

        async def _reject(status_code: int, detail: str) -> None:
            response = JSONResponse(status_code=status_code, content={"detail": detail})
            response.headers.setdefault("X-Content-Type-Options", "nosniff")
            response.headers.setdefault("Referrer-Policy", "no-referrer")
            await response(scope, receive, send)

        if path.startswith("/api/"):
            current_settings = get_settings()

            # 1. Optional bearer/header token auth when APP_API_TOKEN is configured
            expected_token = (current_settings.app_api_token or "").strip()
            if expected_token and path != "/api/health" and method != "OPTIONS":
                auth_header = headers.get("authorization", "")
                bearer = (
                    auth_header[7:].strip()
                    if auth_header.lower().startswith("bearer ")
                    else ""
                )
                provided = bearer or headers.get("x-app-token", "").strip()
                if not provided or not hmac.compare_digest(provided, expected_token):
                    await _reject(401, "Unauthorized: invalid or missing API token.")
                    return

            # 2. Cross-origin / CSRF protection for all mutating API requests
            if method in _MUTATING_METHODS:
                sec_fetch_site = (headers.get("sec-fetch-site") or "").strip().lower()
                if sec_fetch_site and sec_fetch_site not in ("same-origin", "same-site", "none"):
                    await _reject(403, "Forbidden: cross-site request blocked.")
                    return

                origin = (headers.get("origin") or "").strip()
                allowed_origins = set(current_settings.cors_origins)
                if origin and origin not in allowed_origins:
                    await _reject(403, "Forbidden: untrusted Origin header.")
                    return

                # For browser-originated requests (Origin / Referer / Sec-Fetch-Mode present),
                # require a non-simple custom header so CORS-simple form/fetch CSRF cannot succeed.
                is_browser_req = bool(
                    origin or headers.get("referer") or headers.get("sec-fetch-mode")
                )
                if is_browser_req:
                    csrf_hdr = (headers.get(_CSRF_HEADER_NAME) or "").strip()
                    if csrf_hdr != _CSRF_HEADER_VALUE:
                        await _reject(403, "Forbidden: missing required CSRF protection header.")
                        return

        async def send_with_security_headers(message: Message) -> None:
            if message["type"] == "http.response.start":
                resp_headers = MutableHeaders(scope=message)
                resp_headers.setdefault("X-Content-Type-Options", "nosniff")
                resp_headers.setdefault("Referrer-Policy", "no-referrer")
            await send(message)

        await self.app(scope, receive, send_with_security_headers)


app = FastAPI(
    title="Deutsch CV Tailor API",
    version="0.1.0",
    description="Open-source AI CV tailoring backend for German (Lebenslauf) and English ATS LaTeX CVs.",
)

# Registered innermost -> outermost (Starlette executes middleware in reverse order):
# TrustedHostMiddleware -> CORSMiddleware -> SecurityAndCSRFMiddleware -> routes
app.add_middleware(SecurityAndCSRFMiddleware)

app.add_middleware(
    CORSMiddleware,
    allow_origins=_bootstrap_settings.cors_origins,
    allow_credentials=False,
    allow_methods=["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"],
    allow_headers=[
        "Content-Type",
        "Authorization",
        _CSRF_HEADER_NAME,
        "X-App-Token",
        "X-LLM-Provider",
        "X-LLM-Api-Key",
        "X-LLM-Model",
        "X-LLM-Base-Url",
        "X-Gemini-Api-Key",
        "X-Gemini-Model",
    ],
    expose_headers=[
        "X-Compile-Cached",
        "X-Compile-Ms",
        "X-Compile-Engine",
        "X-Model-Used",
    ],
)

app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=_bootstrap_settings.allowed_hosts,
)


@app.exception_handler(LLMConfigurationError)
async def llm_config_error_handler(
    _request: Request, exc: LLMConfigurationError
) -> JSONResponse:
    activity_log.add("error", "config", str(exc))
    return JSONResponse(status_code=400, content={"detail": str(exc)})


@app.exception_handler(LLMAPIError)
async def llm_api_error_handler(
    _request: Request, exc: LLMAPIError
) -> JSONResponse:
    activity_log.add("error", "llm", str(exc))
    return JSONResponse(status_code=502, content={"detail": str(exc)})


@app.exception_handler(ValueError)
async def value_error_handler(_request: Request, exc: ValueError) -> JSONResponse:
    return JSONResponse(status_code=400, content={"detail": str(exc)})


@app.exception_handler(KeyError)
async def key_error_handler(_request: Request, exc: KeyError) -> JSONResponse:
    msg = str(exc.args[0]) if exc.args else "Resource not found."
    return JSONResponse(status_code=404, content={"detail": msg})


@app.get("/api/templates", response_model=list[LatexTemplateSpecSchema], tags=["templates"])
def get_templates() -> list[LatexTemplateSpecSchema]:
    return list_templates()


@app.get("/api/logs", response_model=list[ActivityLogEntry], tags=["diagnostics"])
def get_logs(limit: int = 60) -> list[ActivityLogEntry]:
    return activity_log.list_entries(limit=min(max(limit, 1), 120))


@app.delete("/api/logs", tags=["diagnostics"])
def clear_logs() -> dict[str, str]:
    activity_log.clear()
    return {"status": "cleared"}


@app.get("/api/health", tags=["health"])
def health() -> dict[str, object]:
    current_settings = get_settings()
    compiler_name, _compiler_path = find_latex_compiler()
    try:
        default_provider = normalize_provider_id(current_settings.llm_provider)
    except LLMConfigurationError:
        default_provider = "gemini"
    providers = get_providers_health(current_settings)
    any_configured = any(bool(p.get("configured")) for p in providers.values())
    return {
        "status": "ok",
        "default_provider": default_provider,
        "any_provider_configured": any_configured,
        "providers": providers,
        "gemini_configured": bool(current_settings.gemini_api_key),
        "default_model": get_provider_default_model(default_provider, current_settings),
        "latex_compiler": compiler_name,
        "max_side_cvs": current_settings.max_side_cvs,
    }


@app.post("/api/llm/test", tags=["llm"])
def test_llm_endpoint(
    x_llm_provider: Optional[str] = Header(default=None, alias="X-LLM-Provider"),
    x_llm_api_key: Optional[str] = Header(default=None, alias="X-LLM-Api-Key"),
    x_llm_model: Optional[str] = Header(default=None, alias="X-LLM-Model"),
    x_llm_base_url: Optional[str] = Header(default=None, alias="X-LLM-Base-Url"),
    x_gemini_api_key: Optional[str] = Header(default=None, alias="X-Gemini-Api-Key"),
    x_gemini_model: Optional[str] = Header(default=None, alias="X-Gemini-Model"),
) -> dict[str, object]:
    current_settings = get_settings()
    provider = (x_llm_provider or "").strip() or None
    if provider is None and (x_gemini_api_key or x_gemini_model):
        provider = "gemini"
    api_key = (x_llm_api_key or "").strip() or (x_gemini_api_key or "").strip() or None
    model = (x_llm_model or "").strip() or (x_gemini_model or "").strip() or None
    base_url = (x_llm_base_url or "").strip() or None

    return test_llm_connection(
        settings=current_settings,
        provider=provider,
        api_key=api_key,
        model=model,
        base_url=base_url,
    )


@app.get("/api/llm/models", tags=["llm"])
def get_provider_models_endpoint(
    provider: Optional[str] = None,
    base_url: Optional[str] = None,
    refresh: bool = False,
    x_llm_provider: Optional[str] = Header(default=None, alias="X-LLM-Provider"),
    x_llm_api_key: Optional[str] = Header(default=None, alias="X-LLM-Api-Key"),
    x_llm_base_url: Optional[str] = Header(default=None, alias="X-LLM-Base-Url"),
    x_gemini_api_key: Optional[str] = Header(default=None, alias="X-Gemini-Api-Key"),
) -> dict[str, object]:
    current_settings = get_settings()
    pid = normalize_provider_id(provider or x_llm_provider or current_settings.llm_provider)
    api_key = (
        (x_llm_api_key or "").strip()
        or (x_gemini_api_key or "").strip()
        or get_provider_env_key(pid, current_settings)
    )
    resolved_base = (
        (base_url or "").strip()
        or (x_llm_base_url or "").strip()
        or get_provider_default_base_url(pid, current_settings)
    )
    try:
        models, from_cache = list_provider_models(
            provider=pid,
            api_key=api_key,
            base_url=resolved_base,
            use_cache=not refresh,
        )
        return {
            "reachable": True,
            "provider": pid,
            "models": models,
            "from_cache": from_cache,
            "error": None,
        }
    except LLMConfigurationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except LLMAPIError as exc:
        return {
            "reachable": False,
            "provider": pid,
            "models": [],
            "from_cache": False,
            "error": str(exc),
        }


@app.get("/api/llm/ollama-models", tags=["llm"])
def get_ollama_models(
    base_url: Optional[str] = None,
    x_llm_base_url: Optional[str] = Header(default=None, alias="X-LLM-Base-Url"),
) -> dict[str, object]:
    current_settings = get_settings()
    resolved_base = (base_url or x_llm_base_url or current_settings.ollama_base_url).strip()
    try:
        models = list_ollama_models(resolved_base)
        return {
            "reachable": True,
            "base_url": resolved_base.rstrip("/"),
            "models": models,
            "error": None,
        }
    except LLMConfigurationError as exc:
        raise HTTPException(status_code=400, detail=str(exc)) from exc
    except LLMAPIError as exc:
        return {
            "reachable": False,
            "base_url": resolved_base.rstrip("/"),
            "models": [],
            "error": str(exc),
        }


app.include_router(profile_router)
app.include_router(workflow_router)
app.include_router(ats_router)

# Single-server mode: serve the built React frontend (frontend/dist) directly from FastAPI
FRONTEND_DIST = REPO_ROOT / "frontend" / "dist"
if (FRONTEND_DIST / "assets").is_dir():
    app.mount(
        "/assets",
        StaticFiles(directory=str(FRONTEND_DIST / "assets")),
        name="frontend-assets",
    )


@app.get("/{full_path:path}", include_in_schema=False)
def serve_spa(full_path: str) -> FileResponse:
    if full_path.startswith("api/") or full_path == "api":
        raise HTTPException(status_code=404, detail="API route not found")
    index_file = FRONTEND_DIST / "index.html"
    if not index_file.is_file():
        raise HTTPException(
            status_code=404,
            detail="Frontend build not found. Run 'make build' or use 'make dev' for Vite dev mode.",
        )
    dist_root = FRONTEND_DIST.resolve()
    candidate = (dist_root / full_path).resolve()
    if full_path and candidate.is_file() and dist_root in candidate.parents:
        return FileResponse(str(candidate))
    return FileResponse(str(index_file))
