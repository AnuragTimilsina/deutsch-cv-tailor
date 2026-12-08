from __future__ import annotations

import hmac
from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles
from starlette.middleware.trustedhost import TrustedHostMiddleware

from app.api.ats import router as ats_router
from app.api.profile import router as profile_router
from app.api.workflow import router as workflow_router
from app.config import REPO_ROOT, get_settings
from app.renderers.latex_renderer import find_latex_compiler
from app.renderers.template_registry import LatexTemplateSpecSchema, list_templates
from app.services.activity_log import ActivityLogEntry, activity_log
from app.services.gemini_client import GeminiAPIError, GeminiConfigurationError

_MUTATING_METHODS = {"POST", "PUT", "PATCH", "DELETE"}
_CSRF_HEADER_NAME = "X-Requested-With"
_CSRF_HEADER_VALUE = "DeutschCVTailor"

_bootstrap_settings = get_settings()

app = FastAPI(
    title="Deutsch CV Tailor API",
    version="0.1.0",
    description="Open-source AI CV tailoring backend for German (Lebenslauf) and English ATS LaTeX CVs.",
)

app.add_middleware(
    TrustedHostMiddleware,
    allowed_hosts=_bootstrap_settings.allowed_hosts,
)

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


@app.middleware("http")
async def security_and_csrf_middleware(request: Request, call_next):
    """Defend local API routes against DNS rebinding, cross-site CSRF, and optional token auth."""
    path = request.url.path
    if path.startswith("/api/"):
        current_settings = get_settings()

        # 1. Optional bearer/header token auth when APP_API_TOKEN is configured
        expected_token = (current_settings.app_api_token or "").strip()
        if expected_token and path != "/api/health" and request.method != "OPTIONS":
            auth_header = request.headers.get("authorization", "")
            bearer = (
                auth_header[7:].strip()
                if auth_header.lower().startswith("bearer ")
                else ""
            )
            provided = bearer or request.headers.get("x-app-token", "").strip()
            if not provided or not hmac.compare_digest(provided, expected_token):
                return JSONResponse(
                    status_code=401,
                    content={"detail": "Unauthorized: invalid or missing API token."},
                )

        # 2. Cross-origin / CSRF protection for all mutating API requests
        if request.method in _MUTATING_METHODS:
            sec_fetch_site = (request.headers.get("sec-fetch-site") or "").strip().lower()
            if sec_fetch_site and sec_fetch_site not in ("same-origin", "same-site", "none"):
                return JSONResponse(
                    status_code=403,
                    content={"detail": "Forbidden: cross-site request blocked."},
                )

            origin = (request.headers.get("origin") or "").strip()
            allowed_origins = set(current_settings.cors_origins)
            if origin and origin not in allowed_origins:
                return JSONResponse(
                    status_code=403,
                    content={"detail": "Forbidden: untrusted Origin header."},
                )

            # For browser-originated requests (Origin / Referer / Sec-Fetch-Mode present),
            # require a non-simple custom header so CORS-simple form/fetch CSRF cannot succeed.
            is_browser_req = bool(
                origin
                or request.headers.get("referer")
                or request.headers.get("sec-fetch-mode")
            )
            if is_browser_req:
                csrf_hdr = (request.headers.get(_CSRF_HEADER_NAME) or "").strip()
                if csrf_hdr != _CSRF_HEADER_VALUE:
                    return JSONResponse(
                        status_code=403,
                        content={
                            "detail": "Forbidden: missing required CSRF protection header."
                        },
                    )

    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("Referrer-Policy", "no-referrer")
    return response


@app.exception_handler(GeminiConfigurationError)
async def gemini_config_error_handler(
    _request: Request, exc: GeminiConfigurationError
) -> JSONResponse:
    activity_log.add("error", "config", str(exc))
    return JSONResponse(status_code=400, content={"detail": str(exc)})


@app.exception_handler(GeminiAPIError)
async def gemini_api_error_handler(
    _request: Request, exc: GeminiAPIError
) -> JSONResponse:
    activity_log.add("error", "gemini", str(exc))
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
    return {
        "status": "ok",
        "gemini_configured": bool(current_settings.gemini_api_key),
        "default_model": current_settings.gemini_model,
        "latex_compiler": compiler_name,
        "max_side_cvs": current_settings.max_side_cvs,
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
