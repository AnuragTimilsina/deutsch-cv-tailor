from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Literal

from pydantic import BaseModel


class LatexTemplateSpecSchema(BaseModel):
    id: str
    name: str
    short_name: str
    description: str
    de_template: str
    en_template: str
    supports_photo: bool = True
    ats_optimized: bool = True
    default_photo_shape: Literal["rectangle", "rounded", "circle"] = "rounded"
    recommended_for: str = ""


@dataclass(frozen=True)
class LatexTemplateSpec:
    id: str
    name: str
    short_name: str
    description: str
    de_template: str
    en_template: str
    supports_photo: bool = True
    ats_optimized: bool = True
    default_photo_shape: Literal["rectangle", "rounded", "circle"] = "rounded"
    recommended_for: str = ""


DEFAULT_TEMPLATE_ID = "ats_classic"

ACCENT_PRESETS: dict[str, tuple[int, int, int]] = {
    "#183A63": (24, 58, 99),    # Prussian Blue (default)
    "#263238": (38, 50, 56),    # Slate Charcoal
    "#0F5132": (15, 81, 50),    # Forest Emerald
    "#6B1D2F": (107, 29, 47),   # Academic Burgundy
    "#111827": (17, 24, 39),    # Classic Black
}


def hex_to_rgb_str(hex_color: str) -> str:
    """Safely convert #RRGGBB into 'R, G, B' for LaTeX xcolor RGB definition."""
    clean = (hex_color or "").strip().upper()
    if clean in ACCENT_PRESETS:
        r, g, b = ACCENT_PRESETS[clean]
        return f"{r}, {g}, {b}"
    raw = clean.lstrip("#")
    if len(raw) == 6 and all(c in "0123456789ABCDEF" for c in raw):
        return f"{int(raw[0:2], 16)}, {int(raw[2:4], 16)}, {int(raw[4:6], 16)}"
    return "24, 58, 99"


TEMPLATE_REGISTRY: dict[str, LatexTemplateSpec] = {
    "ats_classic": LatexTemplateSpec(
        id="ats_classic",
        name="ATS Classic (Single-Column)",
        short_name="ATS Classic",
        description="Clean single-column engineering & academic layout with German Lebenslauf toggles and optional photo.",
        de_template="cv_de.tex.j2",
        en_template="cv_en.tex.j2",
        supports_photo=True,
        ats_optimized=True,
        default_photo_shape="rounded",
        recommended_for="General Germany & International",
    ),
    "jakes_resume": LatexTemplateSpec(
        id="jakes_resume",
        name="Jake's Resume (Overleaf CS/ML)",
        short_name="Jake's Resume",
        description="Iconic Overleaf dense 1-page software & ML engineering format with ruled small-caps headings. Photo-free for maximum ATS density.",
        de_template="jakes_resume.tex.j2",
        en_template="jakes_resume.tex.j2",
        supports_photo=False,
        ats_optimized=True,
        default_photo_shape="rectangle",
        recommended_for="Tech, Big Tech & Startups",
    ),
    "german_moderncv": LatexTemplateSpec(
        id="german_moderncv",
        name="German ModernCV (DACH Classic)",
        short_name="German ModernCV",
        description="Classic German Lebenslauf with colored section bars, left-aligned timeline column, framed Bewerbungsfoto, and Ort/Datum footer.",
        de_template="german_moderncv.tex.j2",
        en_template="german_moderncv.tex.j2",
        supports_photo=True,
        ats_optimized=False,
        default_photo_shape="rectangle",
        recommended_for="German Mittelstand & Corporate",
    ),
    "sidebar_modern": LatexTemplateSpec(
        id="sidebar_modern",
        name="Modern Sidebar (AltaCV Style)",
        short_name="Modern Sidebar",
        description="Sleek 2-column Overleaf design with a tinted left sidebar for circular photo, contact, skills & languages, and crisp right experience column.",
        de_template="sidebar_modern.tex.j2",
        en_template="sidebar_modern.tex.j2",
        supports_photo=True,
        ats_optimized=False,
        default_photo_shape="circle",
        recommended_for="Design-Forward & Startup Roles",
    ),
}


def get_template_spec(template_id: str = DEFAULT_TEMPLATE_ID) -> LatexTemplateSpec:
    spec = TEMPLATE_REGISTRY.get(template_id)
    if spec is None:
        valid = ", ".join(TEMPLATE_REGISTRY.keys())
        raise ValueError(f"Unknown template_id '{template_id}'. Valid templates: {valid}")
    return spec


def list_templates() -> list[LatexTemplateSpecSchema]:
    return [LatexTemplateSpecSchema(**asdict(spec)) for spec in TEMPLATE_REGISTRY.values()]


def resolve_template_filename(
    language: Literal["de", "en"],
    template_id: str = DEFAULT_TEMPLATE_ID,
) -> str:
    spec = get_template_spec(template_id)
    return spec.de_template if language == "de" else spec.en_template
