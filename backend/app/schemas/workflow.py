from __future__ import annotations

from datetime import datetime, timezone
from typing import Literal, Optional

from pydantic import BaseModel, Field, model_validator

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

LangKey = Literal["de", "en"]


class GapItem(BaseModel):
    requirement: str = Field(max_length=500)
    category: Literal["likely_unmentioned", "hard_gap"]
    reason: str = Field(max_length=2000)
    found_in_side_cv: Optional[str] = Field(default=None, max_length=200)


class QuestionnaireQuestion(BaseModel):
    id: str = Field(max_length=64)
    question: str = Field(max_length=1000)
    target_requirement: str = Field(max_length=500)
    hint: str = Field(default="", max_length=1000)


class QuestionnaireAnswer(BaseModel):
    question_id: str = Field(max_length=64)
    question: str = Field(max_length=1000)
    answer: str = Field(max_length=5000)
    target_requirement: str = Field(default="", max_length=500)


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
    application_id: Optional[str] = Field(default=None, max_length=64)
    job: PastedJobInput
    job_requirements: ParsedJobRequirements
    language_mode: LanguageMode = LanguageMode.BOTH
    master_cv: Optional[MasterCV] = None
    side_cv_ids: Optional[list[str]] = None
    answers: list[QuestionnaireAnswer] = Field(default_factory=list)
    save_answers_to_memory: bool = True
    baseline_ats_score: Optional[int] = Field(default=None, ge=0, le=100)
    german_options: GermanCVOptions = Field(default_factory=GermanCVOptions)
    layout_options: LayoutStyleOptions = Field(default_factory=LayoutStyleOptions)


class TailorResponse(BaseModel):
    application_id: str
    language_mode: LanguageMode
    tailored_cvs: dict[LangKey, TailoredCV]
    latex_sources: dict[LangKey, str]
    ats_reports: dict[LangKey, ATSScoreReport] = Field(default_factory=dict)
    saved_memory_count: int = 0
    model_used: Optional[str] = None


class ExportRequest(BaseModel):
    application_id: Optional[str] = Field(default=None, max_length=64)
    tailored_cvs: dict[LangKey, TailoredCV]
    latex_overrides: dict[LangKey, str] = Field(default_factory=dict)
    german_options: GermanCVOptions = Field(default_factory=GermanCVOptions)
    layout_options: LayoutStyleOptions = Field(default_factory=LayoutStyleOptions)
    format: Literal["pdf", "tex", "zip"] = "pdf"
    language: Optional[LangKey] = None

    @model_validator(mode="after")
    def _check_language_keys_match(self) -> "ExportRequest":
        for key, tcv in self.tailored_cvs.items():
            if tcv.language != key:
                raise ValueError(
                    f"Language key mismatch: dict key '{key}' does not match TailoredCV.language '{tcv.language}'."
                )
        return self


class CompileLatexRequest(BaseModel):
    application_id: Optional[str] = Field(default=None, max_length=64)
    language: LangKey = "de"
    latex_source: str = Field(min_length=10, max_length=300_000)
    layout_options: LayoutStyleOptions = Field(default_factory=LayoutStyleOptions)


class RenderPreviewRequest(BaseModel):
    application_id: Optional[str] = Field(default=None, max_length=64)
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
    baseline_ats_score: Optional[int] = Field(default=None, ge=0, le=100)
    latest_ats_scores: dict[LangKey, int] = Field(default_factory=dict)
    updated_at: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )


class ApplicationPatchRequest(BaseModel):
    custom_title: Optional[str] = Field(default=None, max_length=200)
    pinned: Optional[bool] = None


class ApplicationRecord(BaseModel):
    application_id: str
    job: PastedJobInput
    job_requirements: ParsedJobRequirements
    custom_title: str = Field(default="", max_length=200)
    pinned: bool = False
    language_mode: LanguageMode = LanguageMode.BOTH
    baseline_ats_score: Optional[int] = Field(default=None, ge=0, le=100)
    selected_side_cv_ids: Optional[list[str]] = None
    german_options: GermanCVOptions = Field(default_factory=GermanCVOptions)
    layout_options: LayoutStyleOptions = Field(default_factory=LayoutStyleOptions)
    questions: list[QuestionnaireQuestion] = Field(default_factory=list)
    answers: list[QuestionnaireAnswer] = Field(default_factory=list)
    tailored_cvs: dict[LangKey, TailoredCV] = Field(default_factory=dict)
    latex_sources: dict[LangKey, str] = Field(default_factory=dict)
    ats_reports: dict[LangKey, ATSScoreReport] = Field(default_factory=dict)
    created_at: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )
    updated_at: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )
