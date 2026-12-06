from __future__ import annotations

import io
from pathlib import Path
from typing import Optional

from pypdf import PdfReader

from app.schemas.cv import MasterCV
from app.services.activity_log import activity_log
from app.services.gemini_client import GeminiService

IMPORT_SYSTEM_INSTRUCTION = """You are a precise CV parser for the German and international job markets.
Extract all factual information from the provided CV (whether PDF document, LaTeX source, or plain text) into the exact MasterCV JSON schema.
Rules:
- Read every page, column, header, sidebar, and bullet thoroughly.
- Preserve exact dates, company names, institutions, grades, degrees, metrics, links, and technical terms.
- Populate `skills` as categorized `SkillGroup` items (e.g. Programming Languages, Frameworks, Tools, Research Areas).
- Populate `publications` for any journal papers, conference papers, preprints, workshops, or posters (title, authors, venue, date, link, summary).
- Populate `hobbies` for any hobbies, personal interests, sports, or extracurricular interests listed on the CV.
- Never invent or embellish facts that are not in the source CV.
- If a field is absent, leave it as an empty string "" or empty list [].
- Strip LaTeX formatting commands when parsing .tex sources while keeping clean readable text."""


def is_pdf_upload(filename: str, content_bytes: bytes) -> bool:
    suffix = Path(filename or "").suffix.lower()
    return suffix == ".pdf" or content_bytes[:5] == b"%PDF-"


def extract_text_from_pdf_bytes(pdf_bytes: bytes) -> str:
    """Best-effort local text extraction using pypdf; returns '' on scanned or unreadable PDFs."""
    try:
        reader = PdfReader(io.BytesIO(pdf_bytes))
        if reader.is_encrypted:
            try:
                reader.decrypt("")
            except Exception:
                return ""
        pages: list[str] = []
        for page in reader.pages:
            try:
                text = page.extract_text() or ""
            except Exception:
                text = ""
            if text.strip():
                pages.append(text.strip())
        return "\n\n".join(pages).strip()
    except Exception:
        return ""


def _decode_text_bytes(content_bytes: bytes) -> str:
    for encoding in ("utf-8-sig", "utf-8", "cp1252", "latin-1"):
        try:
            return content_bytes.decode(encoding).strip()
        except UnicodeDecodeError:
            continue
    return content_bytes.decode("utf-8", errors="replace").strip()


def extract_text_from_upload(
    filename: str,
    content_bytes: bytes,
    gemini: Optional[GeminiService] = None,
) -> tuple[str, str]:
    """Extract text from PDF, .tex, or plain text upload.

    For PDFs, tries fast local pypdf first and automatically falls back to Gemini
    multimodal PDF reading when pypdf returns little/no text (scanned, Canva, Figma, or custom-font PDFs).
    """
    if not content_bytes:
        raise ValueError("Uploaded file is empty.")

    if is_pdf_upload(filename, content_bytes):
        text = extract_text_from_pdf_bytes(content_bytes)
        if len(text) >= 40:
            return text, "pdf"
        if gemini is not None and gemini.api_key:
            transcribed = gemini.extract_text_from_pdf(content_bytes)
            if transcribed:
                return transcribed, "pdf"
        if text:
            return text, "pdf"
        raise ValueError(
            "This PDF appears to be scanned or image-based. Configure GEMINI_API_KEY so Gemini can read it visually."
        )

    decoded = _decode_text_bytes(content_bytes)
    if not decoded:
        raise ValueError("Uploaded file is empty.")
    suffix = Path(filename or "").suffix.lower()
    source_type = "tex" if suffix == ".tex" else "text"
    return decoded, source_type


def import_master_cv_from_text(
    raw_text: str, gemini: GeminiService
) -> MasterCV:
    prompt = f"""Parse the following CV into the structured MasterCV schema.

=== CV SOURCE ===
{raw_text}
=== END CV SOURCE ==="""
    return gemini.generate_structured(
        system_instruction=IMPORT_SYSTEM_INSTRUCTION,
        prompt=prompt,
        response_model=MasterCV,
        temperature=0.1,
    )


def import_master_cv_from_upload(
    filename: str,
    content_bytes: bytes,
    gemini: GeminiService,
) -> MasterCV:
    """Import any CV upload (.pdf, .tex, .txt, .md) into MasterCV.

    Hybrid PDF strategy:
    - For digital/LaTeX/Word PDFs where pypdf extracts clean text (>= 150 chars),
      parses the extracted text directly (2-4s, high accuracy).
    - For scanned, image-only, Canva/Figma, or encrypted-text PDFs (< 150 chars),
      sends the raw PDF bytes to Gemini's native multimodal document reader.
    """
    if not content_bytes:
        raise ValueError("Uploaded file is empty.")

    if is_pdf_upload(filename, content_bytes):
        extracted = extract_text_from_pdf_bytes(content_bytes)
        if len(extracted) >= 150:
            activity_log.add(
                "info",
                "importer",
                f"Extracted {len(extracted)} chars locally from {filename} via pypdf; parsing into MasterCV.",
            )
            return import_master_cv_from_text(extracted, gemini)

        activity_log.add(
            "warning",
            "importer",
            f"Local pypdf extracted only {len(extracted)} chars from {filename}; switching to Gemini multimodal PDF vision.",
        )
        prompt = (
            "Parse the attached PDF CV completely into the structured MasterCV JSON schema. "
            "Read every page, column, header, sidebar, contact link, experience bullet, education entry, "
            "project, publication, skill group, spoken language, certification, and hobby/interest."
        )
        return gemini.generate_structured_from_pdf(
            system_instruction=IMPORT_SYSTEM_INSTRUCTION,
            prompt=prompt,
            pdf_bytes=content_bytes,
            response_model=MasterCV,
            temperature=0.1,
        )

    raw_text, _ = extract_text_from_upload(filename, content_bytes, gemini=gemini)
    return import_master_cv_from_text(raw_text, gemini)
