from __future__ import annotations

from pathlib import Path

from fastapi import FastAPI, HTTPException, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from fastapi.staticfiles import StaticFiles

from app.api.ats import router as ats_router
from app.api.profile import router as profile_router
from app.api.workflow import router as workflow_router
from app.config import REPO_ROOT, get_settings
from app.renderers.latex_renderer import find_latex_compiler
from app.renderers.template_registry import list_templates
from app.services.activity_log import ActivityLogEntry, activity_log
from app.services.gemini_client import GeminiAPIError, GeminiConfigurationError

settings = get_settings()

app = FastAPI(
    title="Deutsch CV Tailor API",
    version="0.1.0",
    description="Open-source AI CV tailoring backend for German (Lebenslauf) and English ATS LaTeX CVs.",
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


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


@app.get("/api/templates", tags=["templates"])
def get_templates() -> list[dict[str, object]]:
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
    compiler_name, compiler_path = find_latex_compiler()
    return {
        "status": "ok",
        "gemini_configured": bool(settings.gemini_api_key),
        "default_model": settings.gemini_model,
        "latex_compiler": compiler_name,
        "latex_compiler_path": compiler_path,
        "max_side_cvs": settings.max_side_cvs,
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
    candidate = (FRONTEND_DIST / full_path).resolve()
    if (
        full_path
        and candidate.is_file()
        and FRONTEND_DIST.resolve() in candidate.parents
    ):
        return FileResponse(str(candidate))
    return FileResponse(str(index_file))
