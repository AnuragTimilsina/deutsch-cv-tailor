from __future__ import annotations

from fastapi import APIRouter, Depends

from app.api.deps import get_gemini_service, get_store
from app.schemas.ats import (
    ATSCheckRequest,
    ATSOptimizeRequest,
    ATSOptimizeResponse,
    ATSScoreReport,
)
from app.services.ats_scorer import optimize_cv_for_ats, run_ats_check
from app.services.gemini_client import GeminiService
from app.storage.local_store import LocalStore

router = APIRouter(prefix="/api", tags=["ats"])


@router.post("/ats-check", response_model=ATSScoreReport)
def ats_check(
    payload: ATSCheckRequest,
    store: LocalStore = Depends(get_store),
    gemini: GeminiService = Depends(get_gemini_service),
) -> ATSScoreReport:
    report, _, pdf_bytes, _ = run_ats_check(
        job_requirements=payload.job_requirements,
        tailored_cv=payload.tailored_cv,
        baseline_score=payload.baseline_score,
        german_options=payload.german_options,
        gemini=gemini,
    )
    if payload.application_id:
        try:
            rec = store.get_application(payload.application_id)
            rec.ats_reports[payload.tailored_cv.language] = report
            store.save_application(rec)
            if pdf_bytes:
                store.save_application_pdf(
                    payload.application_id, payload.tailored_cv.language, pdf_bytes
                )
        except KeyError:
            pass
    return report


@router.post("/ats-optimize", response_model=ATSOptimizeResponse)
def ats_optimize(
    payload: ATSOptimizeRequest,
    store: LocalStore = Depends(get_store),
    gemini: GeminiService = Depends(get_gemini_service),
) -> ATSOptimizeResponse:
    accepted_ids = set(payload.accepted_suggestion_ids)
    accepted = [s for s in payload.all_suggestions if s.id in accepted_ids]
    side_cvs = store.get_active_side_cvs()

    result, pdf_bytes = optimize_cv_for_ats(
        job_requirements=payload.job_requirements,
        master_cv=payload.master_cv,
        side_cvs=side_cvs,
        tailored_cv=payload.tailored_cv,
        accepted_suggestions=accepted,
        baseline_score=payload.baseline_score,
        german_options=payload.german_options,
        gemini=gemini,
    )

    if payload.application_id:
        try:
            rec = store.get_application(payload.application_id)
            lang = result.tailored_cv.language
            rec.tailored_cvs[lang] = result.tailored_cv
            rec.latex_sources[lang] = result.latex_source
            rec.ats_reports[lang] = result.ats_report
            store.save_application(rec)
            if pdf_bytes:
                store.save_application_pdf(payload.application_id, lang, pdf_bytes)
        except KeyError:
            pass

    return result
