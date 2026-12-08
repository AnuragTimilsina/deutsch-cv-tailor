from __future__ import annotations

from datetime import datetime, timezone
from enum import Enum
from typing import Literal, Optional

from pydantic import BaseModel, Field


class LanguageMode(str, Enum):
    DE = "de"
    EN = "en"
    BOTH = "both"


class ContactInfo(BaseModel):
    full_name: str = ""
    headline: str = ""
    email: str = ""
    phone: str = ""
    location: str = ""
    linkedin: str = ""
    github: str = ""
    website: str = ""
    # Optional German Lebenslauf fields
    date_of_birth: str = ""
    nationality: str = ""
    work_permit: str = ""


class ExperienceItem(BaseModel):
    role: str
    company: str
    location: str = ""
    start_date: str = ""
    end_date: str = ""
    bullets: list[str] = Field(default_factory=list)


class EducationItem(BaseModel):
    degree: str
    institution: str
    location: str = ""
    start_date: str = ""
    end_date: str = ""
    grade: str = ""
    thesis: str = ""
    highlights: list[str] = Field(default_factory=list)


class ProjectItem(BaseModel):
    name: str
    role: str = ""
    date: str = ""
    tech_stack: list[str] = Field(default_factory=list)
    link: str = ""
    bullets: list[str] = Field(default_factory=list)


class SkillGroup(BaseModel):
    category: str
    items: list[str] = Field(default_factory=list)


class SpokenLanguage(BaseModel):
    language: str
    level: str


class CertificationItem(BaseModel):
    name: str
    issuer: str = ""
    date: str = ""


class PublicationItem(BaseModel):
    title: str
    authors: str = ""
    venue: str = ""
    date: str = ""
    link: str = ""
    summary: str = ""


class MasterCV(BaseModel):
    contact: ContactInfo = Field(default_factory=ContactInfo)
    summary: str = ""
    experience: list[ExperienceItem] = Field(default_factory=list)
    education: list[EducationItem] = Field(default_factory=list)
    projects: list[ProjectItem] = Field(default_factory=list)
    publications: list[PublicationItem] = Field(default_factory=list)
    skills: list[SkillGroup] = Field(default_factory=list)
    languages: list[SpokenLanguage] = Field(default_factory=list)
    certifications: list[CertificationItem] = Field(default_factory=list)
    hobbies: list[str] = Field(default_factory=list)
    additional_notes: str = ""


class SideCV(BaseModel):
    id: str
    label: str
    source_type: Literal["pdf", "tex", "text"] = "text"
    filename: str = ""
    content: str
    active: bool = True
    created_at: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )


class SideCVCreate(BaseModel):
    label: str = Field(min_length=1, max_length=100)
    content: str = Field(min_length=1)
    source_type: Literal["pdf", "tex", "text"] = "text"
    filename: str = ""
    active: bool = True


class SideCVToggle(BaseModel):
    active: bool


class QAMemoryEntry(BaseModel):
    id: str
    question: str
    answer: str
    topic: str = ""
    created_at: str = Field(
        default_factory=lambda: datetime.now(timezone.utc).isoformat()
    )


class QAMemoryUpdate(BaseModel):
    answer: str = Field(min_length=1)


class GermanCVOptions(BaseModel):
    include_photo_placeholder: bool = False
    include_personal_details: bool = False
    include_signature_block: bool = True
    signature_place: str = ""
    signature_date: str = ""


class LayoutStyleOptions(BaseModel):
    template_id: str = "ats_classic"
    accent_color: str = "#183A63"
    include_photo: bool = False
    photo_shape: Literal["rectangle", "rounded", "circle"] = "rounded"


class TailoredCV(BaseModel):
    language: Literal["de", "en"]
    cv: MasterCV
    changelog: list[str] = Field(default_factory=list)
    side_cv_sources_used: list[str] = Field(default_factory=list)
