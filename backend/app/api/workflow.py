from __future__ import annotations

import io
import re
import uuid
import zipfile

from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import Response

from app.api.deps import get_gemini_service, get_store
from app.renderers.latex_renderer import (
    PROFILE_PHOTO_FILENAME,
    compile_latex_to_pdf,
    render_cv_latex,
)
from app.renderers.template_registry import get_template_spec
from app.schemas.ats import ATSScoreReport
from app.schemas.cv import LayoutStyleOptions
from app.schemas.workflow import (
    AnalyzeRequest,
    AnalyzeResponse,
    ApplicationPatchRequest,
    ApplicationRecord,
    ApplicationSummary,
    CompileLatexRequest,
    ExportRequest,
    RenderPreviewRequest,
    RenderPreviewResponse,
    TailorRequest,
    TailorResponse,
)
from app.services.ats_scorer import run_ats_check
from app.services.cv_tailor import tailor_cv_for_languages
from app.services.gap_analyzer import analyze_job_and_gaps
from app.services.gemini_client import GeminiService
from app.services.photo_processor import render_framed_photo
from app.storage.local_store import LocalStore

router = APIRouter(prefix="/api", tags=["workflow"])


@router.get("/applications", response_model=list[ApplicationSummary])
def list_applications(
    store: LocalStore = Depends(get_store),
) -> list[ApplicationSummary]:
    return store.list_applications()


@router.get("/applications/{application_id}", response_model=ApplicationRecord)
def get_application(
    application_id: str,
    store: LocalStore = Depends(get_store),
) -> ApplicationRecord:
    try:
        return store.get_application(application_id)
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.patch("/applications/{application_id}", response_model=ApplicationRecord)
def patch_application(
    application_id: str,
    payload: ApplicationPatchRequest,
    store: LocalStore = Depends(get_store),
) -> ApplicationRecord:
    try:
        return store.update_application_meta(
            application_id,
            custom_title=payload.custom_title,
            pinned=payload.pinned,
        )
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.delete("/applications/{application_id}")
def delete_application(
    application_id: str,
    store: LocalStore = Depends(get_store),
) -> dict[str, str]:
    try:
        store.delete_application(application_id)
        return {"status": "deleted", "id": application_id}
    except KeyError as exc:
        raise HTTPException(status_code=404, detail=str(exc)) from exc


@router.post("/analyze", response_model=AnalyzeResponse)
def analyze_job(
    payload: AnalyzeRequest,
    store: LocalStore = Depends(get_store),
    gemini: GeminiService = Depends(get_gemini_service),
) -> AnalyzeResponse:
    master_cv = payload.master_cv or store.get_master_cv()
    side_cvs = store.get_active_side_cvs(payload.side_cv_ids)
    qa_memory = store.list_qa_memory()

    result = analyze_job_and_gaps(
        job=payload.job,
        master_cv=master_cv,
        side_cvs=side_cvs,
        qa_memory=qa_memory,
        language_mode=payload.language_mode,
        gemini=gemini,
    )

    store.save_application(
        ApplicationRecord(
            application_id=result.application_id,
            job=payload.job,
            job_requirements=result.job_requirements,
            language_mode=payload.language_mode,
            baseline_ats_score=result.baseline_ats_score,
            questions=result.questions,
        )
    )
    return result


@router.post("/tailor", response_model=TailorResponse)
def tailor_cv(
    payload: TailorRequest,
    store: LocalStore = Depends(get_store),
    gemini: GeminiService = Depends(get_gemini_service),
) -> TailorResponse:
    master_cv = payload.master_cv or store.get_master_cv()
    side_cvs = store.get_active_side_cvs(payload.side_cv_ids)
    qa_memory = store.list_qa_memory()

    saved_count = 0
    if payload.save_answers_to_memory and payload.answers:
        saved_count = store.append_qa_memory(
            [
                (a.question, a.answer, a.target_requirement)
                for a in payload.answers
                if a.answer.strip()
            ]
        )
        qa_memory = store.list_qa_memory()

    tailored_cvs = tailor_cv_for_languages(
        language_mode=payload.language_mode,
        job=payload.job,
        job_requirements=payload.job_requirements,
        master_cv=master_cv,
        side_cvs=side_cvs,
        qa_memory=qa_memory,
        answers=payload.answers,
        gemini=gemini,
    )

    app_id = payload.application_id or f"app-{uuid.uuid4().hex[:10]}"
    latex_sources: dict[str, str] = {}
    ats_reports: dict[str, ATSScoreReport] = {}

    for lang, tcv in tailored_cvs.items():
        report, tex_source, pdf_bytes, _ = run_ats_check(
            job_requirements=payload.job_requirements,
            tailored_cv=tcv,
            baseline_score=payload.baseline_ats_score,
            german_options=payload.german_options,
            gemini=gemini,
        )
        latex_sources[lang] = tex_source
        ats_reports[lang] = report
        if pdf_bytes:
            store.save_application_pdf(app_id, lang, pdf_bytes)

    try:
        existing = store.get_application(app_id)
        existing.answers = payload.answers
        existing.tailored_cvs = tailored_cvs
        existing.latex_sources = latex_sources
        existing.ats_reports = ats_reports
        existing.language_mode = payload.language_mode
        store.save_application(existing)
    except KeyError:
        store.save_application(
            ApplicationRecord(
                application_id=app_id,
                job=payload.job,
                job_requirements=payload.job_requirements,
                language_mode=payload.language_mode,
                baseline_ats_score=payload.baseline_ats_score,
                answers=payload.answers,
                tailored_cvs=tailored_cvs,
                latex_sources=latex_sources,
                ats_reports=ats_reports,
            )
        )

    return TailorResponse(
        application_id=app_id,
        language_mode=payload.language_mode,
        tailored_cvs=tailored_cvs,
        latex_sources=latex_sources,
        ats_reports=ats_reports,
        saved_memory_count=saved_count,
    )


def _photo_assets(
    store: LocalStore,
    layout_options: LayoutStyleOptions | None = None,
) -> dict[str, bytes] | None:
    photo = store.get_profile_photo_bytes()
    if not photo:
        return None
    opts = layout_options or LayoutStyleOptions()
    bg_hex = "#F3F6FA" if opts.template_id == "sidebar_modern" else "#FFFFFF"
    framed = render_framed_photo(
        photo,
        shape=opts.photo_shape,
        accent_hex=opts.accent_color,
        bg_hex=bg_hex,
    )
    return {PROFILE_PHOTO_FILENAME: framed}


@router.post("/render", response_model=RenderPreviewResponse)
def render_template_preview(
    payload: RenderPreviewRequest,
    store: LocalStore = Depends(get_store),
) -> RenderPreviewResponse:
    has_photo = store.has_profile_photo()
    spec = get_template_spec(payload.layout_options.template_id)
    tex = render_cv_latex(
        payload.tailored_cv.cv,
        language=payload.tailored_cv.language,
        german_options=payload.german_options,
        layout_options=payload.layout_options,
        has_photo=has_photo,
    )
    if payload.application_id:
        try:
            rec = store.get_application(payload.application_id)
            rec.latex_sources[payload.tailored_cv.language] = tex
            store.save_application(rec)
        except KeyError:
            pass
    return RenderPreviewResponse(
        latex_source=tex,
        template_id=spec.id,
        photo_embedded=bool(
            spec.supports_photo and payload.layout_options.include_photo and has_photo
        ),
    )


@router.post("/export")
def export_cv(
    payload: ExportRequest,
    store: LocalStore = Depends(get_store),
) -> Response:
    if not payload.tailored_cvs:
        raise HTTPException(status_code=400, detail="No tailored CVs provided.")

    assets = _photo_assets(store, payload.layout_options)
    has_photo = assets is not None

    if payload.format == "zip":
        buf = io.BytesIO()
        include_photo_asset = False
        with zipfile.ZipFile(buf, "w", zipfile.ZIP_DEFLATED) as zf:
            for lang, tcv in payload.tailored_cvs.items():
                tex = payload.latex_overrides.get(lang) or render_cv_latex(
                    tcv.cv,
                    language=tcv.language,
                    german_options=payload.german_options,
                    layout_options=payload.layout_options,
                    has_photo=has_photo,
                )
                if PROFILE_PHOTO_FILENAME in tex and has_photo:
                    include_photo_asset = True
                zf.writestr(f"cv_{lang}.tex", tex)
                compiled = compile_latex_to_pdf(tex, assets=assets)
                if compiled.success and compiled.pdf_bytes:
                    zf.writestr(f"cv_{lang}.pdf", compiled.pdf_bytes)
                    if payload.application_id:
                        store.save_application_pdf(
                            payload.application_id, lang, compiled.pdf_bytes
                        )
            if include_photo_asset and assets:
                zf.writestr(PROFILE_PHOTO_FILENAME, assets[PROFILE_PHOTO_FILENAME])
        return Response(
            content=buf.getvalue(),
            media_type="application/zip",
            headers={
                "Content-Disposition": 'attachment; filename="deutsch_cv_overleaf_bundle.zip"'
            },
        )

    lang_key = payload.language or next(iter(payload.tailored_cvs.keys()))
    if lang_key not in payload.tailored_cvs:
        raise HTTPException(
            status_code=404, detail=f"Language '{lang_key}' not in tailored_cvs."
        )

    tcv = payload.tailored_cvs[lang_key]
    tex = payload.latex_overrides.get(lang_key) or render_cv_latex(
        tcv.cv,
        language=tcv.language,
        german_options=payload.german_options,
        layout_options=payload.layout_options,
        has_photo=has_photo,
    )

    if payload.format == "tex":
        return Response(
            content=tex.encode("utf-8"),
            media_type="application/x-tex; charset=utf-8",
            headers={
                "Content-Disposition": f'attachment; filename="cv_{lang_key}.tex"'
            },
        )

    compiled = compile_latex_to_pdf(tex, assets=assets)
    if not compiled.success or not compiled.pdf_bytes:
        raise HTTPException(
            status_code=503,
            detail=f"PDF compilation failed ({compiled.compiler_used or 'no compiler'}): {compiled.log[:400]}",
        )
    if payload.application_id:
        store.save_application_pdf(payload.application_id, lang_key, compiled.pdf_bytes)

    return Response(
        content=compiled.pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'inline; filename="cv_{lang_key}.pdf"'
        },
    )


def _extract_latex_error_info(log: str, compiler: str | None) -> dict[str, object]:
    """Extract summary message, line number, and full compiler log for UI debugging."""
    error_line: int | None = None
    summary = ""

    m_file = re.search(r"error:\s*cv\.tex:(\d+):\s*(.+)", log)
    if m_file:
        error_line = int(m_file.group(1))
        summary = f"Line {error_line}: {m_file.group(2).strip()}"
    else:
        m_bang = re.search(r"^!\s*(.+)$", log, flags=re.MULTILINE)
        m_line = re.search(r"^l\.(\d+)\b", log, flags=re.MULTILINE)
        if m_line:
            error_line = int(m_line.group(1))
        if m_bang:
            prefix = f"Line {error_line}: " if error_line else ""
            summary = f"{prefix}{m_bang.group(1).strip()}"

    if not summary:
        summary = f"LaTeX compilation failed ({compiler or 'no compiler'})."

    return {
        "message": summary,
        "compiler": compiler or "unknown",
        "error_line": error_line,
        "full_log": log[:16000],
    }


@router.post("/export/compile-tex")
def compile_custom_tex(
    payload: CompileLatexRequest,
    store: LocalStore = Depends(get_store),
) -> Response:
    compiled = compile_latex_to_pdf(
        payload.latex_source,
        assets=_photo_assets(store, payload.layout_options),
    )
    if not compiled.success or not compiled.pdf_bytes:
        raise HTTPException(
            status_code=422,
            detail=_extract_latex_error_info(compiled.log, compiled.compiler_used),
        )
    if payload.application_id:
        try:
            rec = store.get_application(payload.application_id)
            rec.latex_sources[payload.language] = payload.latex_source
            store.save_application(rec)
            store.save_application_pdf(
                payload.application_id, payload.language, compiled.pdf_bytes
            )
        except KeyError:
            pass
    return Response(
        content=compiled.pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'inline; filename="cv_{payload.language}.pdf"',
            "X-Compile-Cached": "true" if compiled.cached else "false",
            "X-Compile-Ms": str(compiled.duration_ms),
            "X-Compile-Engine": compiled.compiler_used or "unknown",
        },
    )
