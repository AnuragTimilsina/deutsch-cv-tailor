from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.cv import GermanCVOptions, LayoutStyleOptions, MasterCV, TailoredCV
from app.schemas.job import ParsedJobRequirements


class KeywordMatch(BaseModel):
    keyword: str
    priority: Literal["must_have", "nice_to_have", "general"] = "general"
    status: Literal["matched", "partial", "missing"]
    evidence: str = ""


class FormatCheckItem(BaseModel):
    name: str
    passed: bool
    detail: str


class ATSSuggestion(BaseModel):
    id: str = Field(max_length=64)
    keyword: str = Field(max_length=200)
    suggestion_type: Literal[
        "rephrase_existing", "transferable_skill", "coursework_highlight"
    ] = "rephrase_existing"
    rationale: str = Field(max_length=2000)
    proposed_addition: str = Field(max_length=2000)
    target_section: str = Field(default="skills", max_length=64)


class ATSScoreReport(BaseModel):
    language: Literal["de", "en"]
    overall_score: int = Field(ge=0, le=100)
    baseline_score: Optional[int] = Field(default=None, ge=0, le=100)
    score_delta: Optional[int] = None
    keyword_score: int = Field(ge=0, le=100)
    format_score: int = Field(ge=0, le=100)
    semantic_score: int = Field(ge=0, le=100)
    pdf_parseable: bool = True
    page_count: Optional[int] = None
    keywords: list[KeywordMatch] = Field(default_factory=list)
    format_checks: list[FormatCheckItem] = Field(default_factory=list)
    suggestions: list[ATSSuggestion] = Field(default_factory=list)
    summary: str = ""


class ATSCheckRequest(BaseModel):
    application_id: Optional[str] = Field(default=None, max_length=64)
    job_requirements: ParsedJobRequirements
    tailored_cv: TailoredCV
    baseline_score: Optional[int] = Field(default=None, ge=0, le=100)
    german_options: GermanCVOptions = Field(default_factory=GermanCVOptions)
    layout_options: LayoutStyleOptions = Field(default_factory=LayoutStyleOptions)


class ATSOptimizeRequest(BaseModel):
    application_id: Optional[str] = Field(default=None, max_length=64)
    job_requirements: ParsedJobRequirements
    master_cv: MasterCV
    tailored_cv: TailoredCV
    accepted_suggestion_ids: list[str] = Field(default_factory=list)
    all_suggestions: list[ATSSuggestion] = Field(default_factory=list)
    baseline_score: Optional[int] = Field(default=None, ge=0, le=100)
    german_options: GermanCVOptions = Field(default_factory=GermanCVOptions)
    layout_options: LayoutStyleOptions = Field(default_factory=LayoutStyleOptions)


class ATSOptimizeResponse(BaseModel):
    tailored_cv: TailoredCV
    ats_report: ATSScoreReport
    latex_source: str
    pdf_available: bool
    compiler_used: Optional[str] = None
