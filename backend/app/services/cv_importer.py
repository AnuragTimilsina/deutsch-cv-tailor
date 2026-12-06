from __future__ import annotations

import io
from pathlib import Path

from pypdf import PdfReader

from app.schemas.cv import MasterCV
from app.services.gemini_client import GeminiService

IMPORT_SYSTEM_INSTRUCTION = """You are a precise CV parser for the German and international job markets.
Extract all factual information from the provided CV text (which may come from a PDF or LaTeX source) into the exact MasterCV JSON schema.
Rules:
- Preserve exact dates, company names, institutions, grades, degrees, metrics, and technical terms.
- Never invent or embellish facts that are not in the source text.
- If a field is absent, leave it as an empty string or empty list.
- Strip LaTeX formatting commands when parsing .tex sources while keeping clean readable text."""


def extract_text_from_pdf_bytes(pdf_bytes: bytes) -> str:
    reader = PdfReader(io.BytesIO(pdf_bytes))
    pages: list[str] = []
    for page in reader.pages:
        text = page.extract_text() or ""
        if text.strip():
            pages.append(text.strip())
    return "\n\n".join(pages).strip()


def extract_text_from_upload(filename: str, content_bytes: bytes) -> tuple[str, str]:
    """Returns (extracted_text, source_type) where source_type is 'pdf', 'tex', or 'text'."""
    suffix = Path(filename).suffix.lower()
    if suffix == ".pdf":
        text = extract_text_from_pdf_bytes(content_bytes)
        if not text:
            raise ValueError(
                "Could not extract selectable text from PDF. Please upload a text-based PDF or .tex file."
            )
        return text, "pdf"
    decoded = content_bytes.decode("utf-8", errors="replace").strip()
    if not decoded:
        raise ValueError("Uploaded file is empty.")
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
