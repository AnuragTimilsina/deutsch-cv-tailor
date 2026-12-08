from __future__ import annotations

from fastapi import APIRouter, Depends

from app.api.deps import get_gemini_service, get_store
from app.api.workflow import _photo_assets
from app.schemas.ats import (
    ATSCheckRequest,
    ATSOptimizeRequest,
    ATSOptimizeResponse,
    ATSScoreReport,
)
from app.services.activity_log import activity_log
from app.services.ats_scorer import optimize_cv_for_ats, run_ats_check
from app.services.llm.base import LLMProvider
from app.storage.local_store import LocalStore

router = APIRouter(prefix="/api", tags=["ats"])


@router.post("/ats-check", response_model=ATSScoreReport)
def ats_check(
    payload: ATSCheckRequest,
    store: LocalStore = Depends(get_store),
    gemini: LLMProvider = Depends(get_gemini_service),
) -> ATSScoreReport:
    assets = _photo_assets(store, payload.layout_options)
    report, _, pdf_bytes, _ = run_ats_check(
        job_requirements=payload.job_requirements,
        tailored_cv=payload.tailored_cv,
        baseline_score=payload.baseline_score,
        german_options=payload.german_options,
        layout_options=payload.layout_options,
        has_photo=assets is not None,
        photo_assets=assets,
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
            activity_log.add(
                "warning",
                "storage",
                f"Skipped persisting ATS check: application '{payload.application_id}' not found.",
            )
    return report


@router.post("/ats-optimize", response_model=ATSOptimizeResponse)
def ats_optimize(
    payload: ATSOptimizeRequest,
    store: LocalStore = Depends(get_store),
    gemini: LLMProvider = Depends(get_gemini_service),
) -> ATSOptimizeResponse:
    persisted_rec = None
    if payload.application_id:
        try:
            persisted_rec = store.get_application(payload.application_id)
        except KeyError:
            activity_log.add(
                "warning",
                "storage",
                f"ATS optimize: application '{payload.application_id}' not found on disk; using request payload.",
            )

    # Prefer server-persisted suggestions and side_cv selection when application_id exists
    # so client-tampered proposed_addition strings cannot inject arbitrary text (#30, #80, #81)
    accepted_ids = set(payload.accepted_suggestion_ids)
    lang_key = payload.tailored_cv.language
    source_suggestions = (
        persisted_rec.ats_reports[lang_key].suggestions
        if persisted_rec is not None and lang_key in persisted_rec.ats_reports
        else payload.all_suggestions
    )
    accepted = [s for s in source_suggestions if s.id in accepted_ids]

    selected_side_ids = (
        persisted_rec.selected_side_cv_ids if persisted_rec is not None else None
    )
    side_cvs = store.get_active_side_cvs(selected_side_ids)
    master_cv = store.get_master_cv() if (persisted_rec is not None and store.master_profile_path.exists()) else payload.master_cv
    job_reqs = persisted_rec.job_requirements if persisted_rec is not None else payload.job_requirements
    assets = _photo_assets(store, payload.layout_options)

    result, pdf_bytes = optimize_cv_for_ats(
        job_requirements=job_reqs,
        master_cv=master_cv,
        side_cvs=side_cvs,
        tailored_cv=payload.tailored_cv,
        accepted_suggestions=accepted,
        baseline_score=payload.baseline_score,
        german_options=payload.german_options,
        layout_options=payload.layout_options,
        has_photo=assets is not None,
        photo_assets=assets,
        gemini=gemini,
    )

    if persisted_rec is not None:
        lang = result.tailored_cv.language
        persisted_rec.tailored_cvs[lang] = result.tailored_cv
        persisted_rec.latex_sources[lang] = result.latex_source
        persisted_rec.ats_reports[lang] = result.ats_report
        persisted_rec.layout_options = payload.layout_options
        persisted_rec.german_options = payload.german_options
        store.save_application(persisted_rec)
        if pdf_bytes:
            store.save_application_pdf(persisted_rec.application_id, lang, pdf_bytes)

    return result
