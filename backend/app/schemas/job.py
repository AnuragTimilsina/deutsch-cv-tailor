from __future__ import annotations

from typing import Literal

from pydantic import BaseModel, Field


class PastedJobInput(BaseModel):
    description: str = Field(
        min_length=20,
        max_length=50_000,
        description="Pasted job description text",
    )
    role_title: str = Field(default="", max_length=200)
    company: str = Field(default="", max_length=200)
    source_url: str = Field(default="", max_length=500)


class ParsedJobRequirements(BaseModel):
    role_title: str = ""
    company: str = ""
    detected_language: Literal["de", "en", "mixed"] = "en"
    seniority: str = ""
    must_have_skills: list[str] = Field(default_factory=list)
    nice_to_have_skills: list[str] = Field(default_factory=list)
    responsibilities: list[str] = Field(default_factory=list)
    ats_keywords: list[str] = Field(default_factory=list)
    language_requirements: list[str] = Field(default_factory=list)
