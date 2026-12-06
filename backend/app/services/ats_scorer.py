from __future__ import annotations

import io
import re
from typing import Optional

from pydantic import BaseModel, Field
from pypdf import PdfReader

from app.renderers.latex_renderer import compile_latex_to_pdf, render_cv_latex
from app.schemas.ats import (
    ATSOptimizeResponse,
    ATSScoreReport,
    ATSSuggestion,
    FormatCheckItem,
    KeywordMatch,
)
from app.schemas.cv import GermanCVOptions, MasterCV, SideCV, TailoredCV
from app.schemas.job import ParsedJobRequirements
from app.services.gap_analyzer import format_side_cvs_context
from app.services.gemini_client import GeminiService


class _ATSSemanticOutput(BaseModel):
    semantic_score: int = Field(ge=0, le=100)
    summary: str = ""
    suggestions: list[ATSSuggestion] = Field(default_factory=list)


ATS_AUDIT_SYSTEM_INSTRUCTION = """You are an ATS (Applicant Tracking System) evaluator for German and international tech/academic roles.
Given a job's structured requirements, a tailored CV, and deterministic missing keywords:
1. Rate the semantic alignment (`semantic_score` 0-100) considering German/English equivalents, seniority fit, and impact clarity.
2. Provide a concise 2-sentence `summary`.
3. Propose up to 5 concrete, user-approvable `suggestions` (`rephrase_existing`, `transferable_skill`, or `coursework_highlight`) that could ethically improve the ATS score.
   - NEVER propose fabricating fake job titles, fake companies, or unverified years of experience.
   - Clearly explain the `rationale` and exact `proposed_addition` so the user can accept or reject each suggestion individually.
   - Use short IDs like sug-1, sug-2, etc."""

ATS_OPTIMIZE_SYSTEM_INSTRUCTION = """You are a grounded ATS CV optimizer.
Refine the tailored CV to maximize ATS keyword alignment with the target job description.
STRICT RULES:
1. You may rephrase existing verified bullets and reorganize the Skills section to mirror exact ATS keywords from the job description.
2. You MUST incorporate ONLY the user-approved suggestions listed under ACCEPTED SUGGESTIONS.
3. You MUST IGNORE any rejected/unlisted suggestions and NEVER fabricate unverified skills or experience.
4. Preserve the target language (`de` or `en`) and append a short note for each optimization to `changelog`."""


def _normalize_text(text: str) -> str:
    return re.sub(r"\s+", " ", text.lower()).strip()


def _evaluate_keywords(
    requirements: ParsedJobRequirements,
    cv_text: str,
) -> tuple[list[KeywordMatch], int]:
    norm_cv = _normalize_text(cv_text)
    tokens_seen: set[str] = set()
    ordered: list[tuple[str, str, float]] = []

    for kw in requirements.must_have_skills:
        clean = kw.strip()
        if clean and clean.lower() not in tokens_seen:
            tokens_seen.add(clean.lower())
            ordered.append((clean, "must_have", 2.0))

    for kw in requirements.ats_keywords:
        clean = kw.strip()
        if clean and clean.lower() not in tokens_seen:
            tokens_seen.add(clean.lower())
            ordered.append((clean, "general", 1.5))

    for kw in requirements.nice_to_have_skills:
        clean = kw.strip()
        if clean and clean.lower() not in tokens_seen:
            tokens_seen.add(clean.lower())
            ordered.append((clean, "nice_to_have", 1.0))

    if not ordered:
        return [], 80

    matches: list[KeywordMatch] = []
    total_weight = 0.0
    earned_weight = 0.0

    for kw, priority, weight in ordered:
        total_weight += weight
        low = kw.lower()
        if low in norm_cv:
            earned_weight += weight
            matches.append(
                KeywordMatch(
                    keyword=kw,
                    priority=priority,  # type: ignore[arg-type]
                    status="matched",
                    evidence="Exact match found in CV text.",
                )
            )
            continue

        # Check partial token overlap for multi-word skills
        words = [w for w in re.split(r"[\s/,-]+", low) if len(w) >= 3]
        if words and any(w in norm_cv for w in words):
            earned_weight += weight * 0.5
            matches.append(
                KeywordMatch(
                    keyword=kw,
                    priority=priority,  # type: ignore[arg-type]
                    status="partial",
                    evidence="Partial term overlap found; consider using exact phrasing.",
                )
            )
        else:
            matches.append(
                KeywordMatch(
                    keyword=kw,
                    priority=priority,  # type: ignore[arg-type]
                    status="missing",
                    evidence="Not found in current CV.",
                )
            )

    score = round((earned_weight / total_weight) * 100) if total_weight else 80
    return matches, max(0, min(100, score))


def _evaluate_format(
    cv: MasterCV,
    pdf_bytes: Optional[bytes],
) -> tuple[list[FormatCheckItem], int, bool, Optional[int], str]:
    checks: list[FormatCheckItem] = []

    has_contact = bool(cv.contact.full_name.strip() and cv.contact.email.strip())
    checks.append(
        FormatCheckItem(
            name="Contact Header",
            passed=has_contact,
            detail="Full name and email present." if has_contact else "Missing name or email.",
        )
    )

    has_core_sections = bool(cv.experience or cv.projects) and bool(cv.education) and bool(cv.skills)
    checks.append(
        FormatCheckItem(
            name="Standard ATS Sections",
            passed=has_core_sections,
            detail="Core sections (Experience/Projects, Education, Skills) present."
            if has_core_sections
            else "Missing one or more standard ATS sections.",
        )
    )

    checks.append(
        FormatCheckItem(
            name="Single-Column Layout",
            passed=True,
            detail="Single-column LaTeX template ensures clean top-to-bottom ATS reading order.",
        )
    )

    pdf_parseable = False
    page_count: Optional[int] = None
    extracted_pdf_text = ""

    if pdf_bytes:
        try:
            reader = PdfReader(io.BytesIO(pdf_bytes))
            page_count = len(reader.pages)
            extracted_pdf_text = "\n".join(
                (p.extract_text() or "") for p in reader.pages
            ).strip()
            pdf_parseable = len(extracted_pdf_text) > 100
        except Exception:
            pdf_parseable = False

        checks.append(
            FormatCheckItem(
                name="PDF Text Parseability",
                passed=pdf_parseable,
                detail="Compiled PDF contains cleanly extractable selectable text."
                if pdf_parseable
                else "Could not extract sufficient text from compiled PDF.",
            )
        )
        length_ok = page_count is not None and 1 <= page_count <= 2
        checks.append(
            FormatCheckItem(
                name="Page Length (1–2 Pages)",
                passed=length_ok,
                detail=f"Compiled to {page_count} page(s)."
                if page_count is not None
                else "Page count unavailable.",
            )
        )
    else:
        checks.append(
            FormatCheckItem(
                name="PDF Compilation",
                passed=False,
                detail="LaTeX compiler unavailable; scored against structured CV text.",
            )
        )

    passed_count = sum(1 for c in checks if c.passed)
    format_score = round((passed_count / len(checks)) * 100) if checks else 100
    return checks, format_score, pdf_parseable, page_count, extracted_pdf_text


def run_ats_check(
    *,
    job_requirements: ParsedJobRequirements,
    tailored_cv: TailoredCV,
    baseline_score: Optional[int] = None,
    german_options: Optional[GermanCVOptions] = None,
    gemini: Optional[GeminiService] = None,
) -> tuple[ATSScoreReport, str, Optional[bytes], Optional[str]]:
    """Compile LaTeX -> PDF (if compiler available) and compute hybrid ATS score."""
    tex_source = render_cv_latex(
        tailored_cv.cv,
        language=tailored_cv.language,
        german_options=german_options,
    )
    compile_res = compile_latex_to_pdf(tex_source)

    format_checks, format_score, pdf_parseable, page_count, pdf_text = _evaluate_format(
        tailored_cv.cv, compile_res.pdf_bytes
    )

    eval_corpus = pdf_text if pdf_parseable else tailored_cv.cv.model_dump_json()
    keywords, keyword_score = _evaluate_keywords(job_requirements, eval_corpus)

    missing_or_partial = [
        k.keyword for k in keywords if k.status in ("missing", "partial")
    ]

    semantic_score = keyword_score
    summary = "Deterministic ATS keyword and format audit completed."
    suggestions: list[ATSSuggestion] = []

    if gemini is not None and gemini.api_key:
        prompt = f"""Evaluate ATS fit and suggest user-approvable improvements.
Language of CV: {tailored_cv.language}
Deterministic Keyword Score: {keyword_score}/100
Missing or partial keywords: {missing_or_partial}

=== JOB REQUIREMENTS ===
{job_requirements.model_dump_json(indent=2)}

=== TAILORED CV (JSON) ===
{tailored_cv.cv.model_dump_json(indent=2)}
"""
        try:
            sem = gemini.generate_structured(
                system_instruction=ATS_AUDIT_SYSTEM_INSTRUCTION,
                prompt=prompt,
                response_model=_ATSSemanticOutput,
                temperature=0.2,
            )
            semantic_score = sem.semantic_score
            summary = sem.summary
            suggestions = sem.suggestions[:5]
        except Exception:
            pass

    overall = round(0.55 * keyword_score + 0.25 * semantic_score + 0.20 * format_score)
    overall = max(0, min(100, overall))
    delta = (overall - baseline_score) if baseline_score is not None else None

    report = ATSScoreReport(
        language=tailored_cv.language,
        overall_score=overall,
        baseline_score=baseline_score,
        score_delta=delta,
        keyword_score=keyword_score,
        format_score=format_score,
        semantic_score=semantic_score,
        pdf_parseable=pdf_parseable,
        page_count=page_count,
        keywords=keywords,
        format_checks=format_checks,
        suggestions=suggestions,
        summary=summary,
    )
    return report, tex_source, compile_res.pdf_bytes, compile_res.compiler_used


def optimize_cv_for_ats(
    *,
    job_requirements: ParsedJobRequirements,
    master_cv: MasterCV,
    side_cvs: list[SideCV],
    tailored_cv: TailoredCV,
    accepted_suggestions: list[ATSSuggestion],
    baseline_score: Optional[int],
    german_options: Optional[GermanCVOptions],
    gemini: GeminiService,
) -> tuple[ATSOptimizeResponse, Optional[bytes]]:
    accepted_text = (
        "\n".join(
            f"- [{s.target_section}] {s.keyword}: {s.proposed_addition} (Reason: {s.rationale})"
            for s in accepted_suggestions
        )
        if accepted_suggestions
        else "None (only tighten phrasing & exact ATS keywords from already-verified facts)."
    )

    prompt = f"""Optimize this {tailored_cv.language.upper()} tailored CV for ATS score.

=== TARGET JOB REQUIREMENTS ===
{job_requirements.model_dump_json(indent=2)}

=== CURRENT TAILORED CV ===
{tailored_cv.model_dump_json(indent=2)}

=== VERIFIED MASTER CV ===
{master_cv.model_dump_json(indent=2)}

=== ACTIVE SIDE CVs (verified context) ===
{format_side_cvs_context(side_cvs)}

=== USER-ACCEPTED ATS SUGGESTIONS ===
{accepted_text}
"""
    optimized = gemini.generate_structured(
        system_instruction=ATS_OPTIMIZE_SYSTEM_INSTRUCTION,
        prompt=prompt,
        response_model=TailoredCV,
        temperature=0.2,
    )
    optimized.language = tailored_cv.language

    report, tex_source, pdf_bytes, compiler_used = run_ats_check(
        job_requirements=job_requirements,
        tailored_cv=optimized,
        baseline_score=baseline_score,
        german_options=german_options,
        gemini=gemini,
    )

    # Filter out suggestions whose keywords the user already just accepted & applied
    applied_keywords = {s.keyword.strip().lower() for s in accepted_suggestions if s.keyword.strip()}
    if applied_keywords:
        report.suggestions = [
            s for s in report.suggestions if s.keyword.strip().lower() not in applied_keywords
        ]

    return (
        ATSOptimizeResponse(
            tailored_cv=optimized,
            ats_report=report,
            latex_source=tex_source,
            pdf_available=pdf_bytes is not None,
            compiler_used=compiler_used,
        ),
        pdf_bytes,
    )
