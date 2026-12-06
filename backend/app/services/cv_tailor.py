from __future__ import annotations

from typing import Literal

from app.schemas.cv import LanguageMode, MasterCV, QAMemoryEntry, SideCV, TailoredCV
from app.schemas.job import ParsedJobRequirements, PastedJobInput
from app.schemas.workflow import QuestionnaireAnswer
from app.services.gap_analyzer import (
    format_qa_memory_context,
    format_side_cvs_context,
)
from app.services.gemini_client import GeminiService

TAILOR_SYSTEM_INSTRUCTION = """You are an expert CV writer specializing in the German and international job markets.
Produce a strictly grounded, ATS-optimized tailored CV matching the target job description.

CRITICAL GROUNDING RULES (NEVER VIOLATE):
1. ZERO FABRICATION: Every job title, company, date, degree, metric, project, and skill MUST come strictly from the Master CV, the active Side CVs, the Q&A memory, or the user's questionnaire answers.
2. You MAY reorder sections/bullets, emphasize relevant achievements, align terminology with exact ATS keywords from the job description where factually accurate, and pull verified details from the active Side CVs or questionnaire answers.
3. If you pull experience, projects, or metrics from an active Side CV, include that Side CV's label in `side_cv_sources_used` and mention it in `changelog`.
4. Keep bullets concise, action-oriented, and quantifiable where metrics exist (target 1–2 pages total).

LANGUAGE RULES:
- If target language is `de` (German Lebenslauf):
  - Write ALL summary, role titles (keeping standard English tech terms like Machine Learning, FastAPI, Docker, CI/CD where natural in Germany), bullets, skill category names, and education highlights in crisp, natural professional German.
  - Use concise German Lebenslauf style (no first-person "Ich"; nominal/participial or clean active phrasing like "Entwicklung einer...", "Implementierung von...", "Optimierung der...").
- If target language is `en` (English CV):
  - Write ALL content in crisp, professional English starting bullets with strong action verbs ("Engineered...", "Implemented...", "Reduced...")."""


def _format_answers(answers: list[QuestionnaireAnswer]) -> str:
    answered = [a for a in answers if a.answer.strip()]
    if not answered:
        return "No questionnaire answers provided."
    return "\n".join(
        f"- Q ({a.target_requirement or a.question_id}): {a.question}\n  A: {a.answer.strip()}"
        for a in answered
    )


def tailor_single_language(
    *,
    target_language: Literal["de", "en"],
    job: PastedJobInput,
    job_requirements: ParsedJobRequirements,
    master_cv: MasterCV,
    side_cvs: list[SideCV],
    qa_memory: list[QAMemoryEntry],
    answers: list[QuestionnaireAnswer],
    gemini: GeminiService,
) -> TailoredCV:
    lang_label = "German (Lebenslauf)" if target_language == "de" else "English (CV)"
    prompt = f"""Tailor the user's CV in {lang_label} (`language` = "{target_language}") for the job below.

=== TARGET JOB REQUIREMENTS ===
{job_requirements.model_dump_json(indent=2)}

=== PASTED JOB DESCRIPTION ===
{job.description}

=== MASTER CV ===
{master_cv.model_dump_json(indent=2)}

=== ACTIVE SIDE CVs (verified additional context) ===
{format_side_cvs_context(side_cvs)}

=== SAVED Q&A MEMORY ===
{format_qa_memory_context(qa_memory)}

=== NEW QUESTIONNAIRE ANSWERS FOR THIS APPLICATION ===
{_format_answers(answers)}

Return a valid TailoredCV JSON object with `language` set to "{target_language}", `cv` containing the tailored MasterCV structure, `changelog` listing concrete edits made and why, and `side_cv_sources_used` listing any Side CV labels whose details were incorporated.
"""
    result = gemini.generate_structured(
        system_instruction=TAILOR_SYSTEM_INSTRUCTION,
        prompt=prompt,
        response_model=TailoredCV,
        temperature=0.25,
    )
    result.language = target_language
    return result


def tailor_cv_for_languages(
    *,
    language_mode: LanguageMode,
    job: PastedJobInput,
    job_requirements: ParsedJobRequirements,
    master_cv: MasterCV,
    side_cvs: list[SideCV],
    qa_memory: list[QAMemoryEntry],
    answers: list[QuestionnaireAnswer],
    gemini: GeminiService,
) -> dict[str, TailoredCV]:
    targets: list[Literal["de", "en"]] = (
        ["de", "en"]
        if language_mode == LanguageMode.BOTH
        else [language_mode.value]  # type: ignore[list-item]
    )
    outputs: dict[str, TailoredCV] = {}
    for lang in targets:
        outputs[lang] = tailor_single_language(
            target_language=lang,
            job=job,
            job_requirements=job_requirements,
            master_cv=master_cv,
            side_cvs=side_cvs,
            qa_memory=qa_memory,
            answers=answers,
            gemini=gemini,
        )
    return outputs
