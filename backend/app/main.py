from __future__ import annotations

from fastapi import FastAPI, Request
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse

from app.api.ats import router as ats_router
from app.api.profile import router as profile_router
from app.api.workflow import router as workflow_router
from app.config import get_settings
from app.renderers.latex_renderer import find_latex_compiler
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
    return JSONResponse(status_code=400, content={"detail": str(exc)})


@app.exception_handler(GeminiAPIError)
async def gemini_api_error_handler(
    _request: Request, exc: GeminiAPIError
) -> JSONResponse:
    return JSONResponse(status_code=502, content={"detail": str(exc)})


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
