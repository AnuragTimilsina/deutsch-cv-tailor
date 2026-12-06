from __future__ import annotations

from typing import Literal, Optional

from pydantic import BaseModel, Field

from app.schemas.cv import GermanCVOptions, MasterCV, TailoredCV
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
    id: str
    keyword: str
    suggestion_type: Literal[
        "rephrase_existing", "transferable_skill", "coursework_highlight"
    ] = "rephrase_existing"
    rationale: str
    proposed_addition: str
    target_section: str = "skills"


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
    application_id: Optional[str] = None
    job_requirements: ParsedJobRequirements
    tailored_cv: TailoredCV
    baseline_score: Optional[int] = None
    german_options: GermanCVOptions = Field(default_factory=GermanCVOptions)


class ATSOptimizeRequest(BaseModel):
    application_id: Optional[str] = None
    job_requirements: ParsedJobRequirements
    master_cv: MasterCV
    tailored_cv: TailoredCV
    accepted_suggestion_ids: list[str] = Field(default_factory=list)
    all_suggestions: list[ATSSuggestion] = Field(default_factory=list)
    baseline_score: Optional[int] = None
    german_options: GermanCVOptions = Field(default_factory=GermanCVOptions)


class ATSOptimizeResponse(BaseModel):
    tailored_cv: TailoredCV
    ats_report: ATSScoreReport
    latex_source: str
    pdf_available: bool
    compiler_used: Optional[str] = None
