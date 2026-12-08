from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.ats import ATSScoreReport
from app.schemas.cv import (
    GermanCVOptions,
    LanguageMode,
    LayoutStyleOptions,
    MasterCV,
    QAMemoryEntry,
    SideCV,
    TailoredCV,
)
from app.schemas.job import ParsedJobRequirements, PastedJobInput


class GapItem(BaseModel):
    requirement: str
    category: Literal["likely_unmentioned", "hard_gap"]
    reason: str
    found_in_side_cv: Optional[str] = None


class QuestionnaireQuestion(BaseModel):
    id: str
    question: str
    target_requirement: str
    hint: str = ""


class QuestionnaireAnswer(BaseModel):
    question_id: str
    question: str
    answer: str
    target_requirement: str = ""


class AnalyzeRequest(BaseModel):
    job: PastedJobInput
    master_cv: Optional[MasterCV] = None
    side_cv_ids: Optional[list[str]] = None
    language_mode: LanguageMode = LanguageMode.BOTH


class AnalyzeResponse(BaseModel):
    application_id: str
    job_requirements: ParsedJobRequirements
    baseline_ats_score: int = Field(ge=0, le=100)
    strengths: list[str] = Field(default_factory=list)
    gaps: list[GapItem] = Field(default_factory=list)
    questions: list[QuestionnaireQuestion] = Field(default_factory=list)
    active_side_cvs_used: list[str] = Field(default_factory=list)


class TailorRequest(BaseModel):
    application_id: Optional[str] = None
    job: PastedJobInput
    job_requirements: ParsedJobRequirements
    language_mode: LanguageMode = LanguageMode.BOTH
    master_cv: Optional[MasterCV] = None
    side_cv_ids: Optional[list[str]] = None
    answers: list[QuestionnaireAnswer] = Field(default_factory=list)
    save_answers_to_memory: bool = True
    baseline_ats_score: Optional[int] = None
    german_options: GermanCVOptions = Field(default_factory=GermanCVOptions)


class TailorResponse(BaseModel):
    application_id: str
    language_mode: LanguageMode
    tailored_cvs: dict[str, TailoredCV]
    latex_sources: dict[str, str]
    ats_reports: dict[str, ATSScoreReport] = Field(default_factory=dict)
    saved_memory_count: int = 0


class ExportRequest(BaseModel):
    application_id: Optional[str] = None
    tailored_cvs: dict[str, TailoredCV]
    latex_overrides: dict[str, str] = Field(default_factory=dict)
    german_options: GermanCVOptions = Field(default_factory=GermanCVOptions)
    layout_options: LayoutStyleOptions = Field(default_factory=LayoutStyleOptions)
    format: Literal["pdf", "tex", "zip"] = "pdf"
    language: Optional[Literal["de", "en"]] = None


class CompileLatexRequest(BaseModel):
    application_id: Optional[str] = None
    language: Literal["de", "en"] = "de"
    latex_source: str = Field(min_length=10)
    layout_options: LayoutStyleOptions = Field(default_factory=LayoutStyleOptions)


class RenderPreviewRequest(BaseModel):
    application_id: Optional[str] = None
    tailored_cv: TailoredCV
    german_options: GermanCVOptions = Field(default_factory=GermanCVOptions)
    layout_options: LayoutStyleOptions = Field(default_factory=LayoutStyleOptions)


class RenderPreviewResponse(BaseModel):
    latex_source: str
    template_id: str
    photo_embedded: bool


class ProfileBundle(BaseModel):
    master_cv: MasterCV
    side_cvs: list[SideCV] = Field(default_factory=list)
    qa_memory: list[QAMemoryEntry] = Field(default_factory=list)
    has_photo: bool = False


class ApplicationSummary(BaseModel):
    application_id: str
    company: str = ""
    role_title: str = ""
    custom_title: str = ""
    pinned: bool = False
    language_mode: LanguageMode = LanguageMode.BOTH
    baseline_ats_score: Optional[int] = None
    latest_ats_scores: dict[str, int] = Field(default_factory=dict)
    updated_at: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )


class ApplicationPatchRequest(BaseModel):
    custom_title: Optional[str] = None
    pinned: Optional[bool] = None


class ApplicationRecord(BaseModel):
    application_id: str
    job: PastedJobInput
    job_requirements: ParsedJobRequirements
    custom_title: str = ""
    pinned: bool = False
    language_mode: LanguageMode = LanguageMode.BOTH
    baseline_ats_score: Optional[int] = None
    questions: list[QuestionnaireQuestion] = Field(default_factory=list)
    answers: list[QuestionnaireAnswer] = Field(default_factory=list)
    tailored_cvs: dict[str, TailoredCV] = Field(default_factory=dict)
    latex_sources: dict[str, str] = Field(default_factory=dict)
    ats_reports: dict[str, ATSScoreReport] = Field(default_factory=dict)
    created_at: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )
    updated_at: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )
