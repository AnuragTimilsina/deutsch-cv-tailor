from __future__ import annotations

import uuid
from pydantic import BaseModel, Field

from app.schemas.cv import LanguageMode, MasterCV, QAMemoryEntry, SideCV
from app.schemas.job import ParsedJobRequirements, PastedJobInput
from app.schemas.workflow import (
    AnalyzeResponse,
    GapItem,
    QuestionnaireQuestion,
)
from app.services.gemini_client import GeminiService


class _GapAnalysisLLMOutput(BaseModel):
    job_requirements: ParsedJobRequirements
    strengths: list[str] = Field(default_factory=list)
    gaps: list[GapItem] = Field(default_factory=list)
    questions: list[QuestionnaireQuestion] = Field(default_factory=list)


ANALYZE_SYSTEM_INSTRUCTION = """You are an expert German & international career coach and ATS specialist.
Your task:
1. Parse the pasted job description into structured requirements (must_have_skills, nice_to_have_skills, responsibilities, ats_keywords, language_requirements, seniority, detected_language).
2. Compare the job requirements against ALL verified user context:
   - Master CV
   - Up to 3 active Side CVs (additional verified experience/projects/metrics)
   - Previously saved Q&A Memory
3. Identify strengths and genuine gaps:
   - If a requirement is already covered in a Side CV, note that in `found_in_side_cv` (the side CV's label) instead of asking the user about it again!
   - Classify remaining gaps as `likely_unmentioned` (user's background suggests they may have done this in a project/course/job without spelling it out) vs `hard_gap` (genuinely absent).
4. Generate 3 to 6 concise, targeted questionnaire questions to uncover missing concrete details, tools, coursework, or metrics for `likely_unmentioned` gaps (and high-impact missing requirements).
   - Never ask questions already answered in the Master CV, active Side CVs, or Q&A Memory.
   - Keep each question practical, specific, and quick to answer in 1–2 sentences.
   - Use short IDs like q1, q2, q3..."""


def format_side_cvs_context(side_cvs: list[SideCV]) -> str:
    if not side_cvs:
        return "None provided."
    blocks: list[str] = []
    for idx, scv in enumerate(side_cvs, start=1):
        blocks.append(
            f"--- Side CV {idx}: {scv.label} ({scv.source_type}) ---\n{scv.content[:8000]}"
        )
    return "\n\n".join(blocks)


def format_qa_memory_context(qa_memory: list[QAMemoryEntry]) -> str:
    if not qa_memory:
        return "None provided."
    return "\n".join(
        f"- Q: {item.question}\n  A: {item.answer}" for item in qa_memory[-30:]
    )


def compute_quick_baseline_ats_score(
    requirements: ParsedJobRequirements,
    master_cv: MasterCV,
    side_cvs: list[SideCV],
) -> int:
    """Fast deterministic baseline keyword coverage score before tailoring."""
    corpus_parts = [master_cv.model_dump_json().lower()]
    corpus_parts.extend(scv.content.lower() for scv in side_cvs)
    corpus = "\n".join(corpus_parts)

    must_haves = [k.strip() for k in requirements.must_have_skills if k.strip()]
    nice_haves = [k.strip() for k in requirements.nice_to_have_skills if k.strip()]
    ats_kw = [k.strip() for k in requirements.ats_keywords if k.strip()]

    weighted_terms: list[tuple[str, float]] = []
    seen: set[str] = set()
    for term in must_haves:
        low = term.lower()
        if low not in seen:
            seen.add(low)
            weighted_terms.append((low, 2.0))
    for term in ats_kw:
        low = term.lower()
        if low not in seen:
            seen.add(low)
            weighted_terms.append((low, 1.5))
    for term in nice_haves:
        low = term.lower()
        if low not in seen:
            seen.add(low)
            weighted_terms.append((low, 1.0))

    if not weighted_terms:
        return 60

    total_weight = sum(w for _, w in weighted_terms)
    matched_weight = sum(w for term, w in weighted_terms if term in corpus)
    ratio = matched_weight / total_weight
    return max(10, min(98, round(ratio * 100)))


def analyze_job_and_gaps(
    *,
    job: PastedJobInput,
    master_cv: MasterCV,
    side_cvs: list[SideCV],
    qa_memory: list[QAMemoryEntry],
    language_mode: LanguageMode,
    gemini: GeminiService,
) -> AnalyzeResponse:
    prompt = f"""Analyze this job posting against the user's Master CV, active Side CVs, and Q&A memory.
Requested target CV language mode: {language_mode.value}

=== JOB METADATA ===
Role title hint: {job.role_title or "(not provided)"}
Company hint: {job.company or "(not provided)"}

=== PASTED JOB DESCRIPTION ===
{job.description}

=== MASTER CV (JSON) ===
{master_cv.model_dump_json(indent=2)}

=== ACTIVE SIDE CVs (additional verified context) ===
{format_side_cvs_context(side_cvs)}

=== SAVED Q&A MEMORY ===
{format_qa_memory_context(qa_memory)}
"""
    llm_result = gemini.generate_structured(
        system_instruction=ANALYZE_SYSTEM_INSTRUCTION,
        prompt=prompt,
        response_model=_GapAnalysisLLMOutput,
        temperature=0.2,
    )

    # Preserve user metadata hints if LLM left them blank
    if job.role_title and not llm_result.job_requirements.role_title:
        llm_result.job_requirements.role_title = job.role_title
    if job.company and not llm_result.job_requirements.company:
        llm_result.job_requirements.company = job.company

    baseline_score = compute_quick_baseline_ats_score(
        llm_result.job_requirements, master_cv, side_cvs
    )

    return AnalyzeResponse(
        application_id=f"app-{uuid.uuid4().hex[:10]}",
        job_requirements=llm_result.job_requirements,
        baseline_ats_score=baseline_score,
        strengths=llm_result.strengths,
        gaps=llm_result.gaps,
        questions=llm_result.questions[:6],
        active_side_cvs_used=[s.label for s in side_cvs],
    )
