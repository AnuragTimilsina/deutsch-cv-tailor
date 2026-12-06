from __future__ import annotations

from dataclasses import asdict, dataclass
from typing import Literal


@dataclass(frozen=True)
class LatexTemplateSpec:
    id: str
    name: str
    description: str
    de_template: str
    en_template: str
    ats_optimized: bool = True


DEFAULT_TEMPLATE_ID = "ats_classic"

TEMPLATE_REGISTRY: dict[str, LatexTemplateSpec] = {
    "ats_classic": LatexTemplateSpec(
        id="ats_classic",
        name="ATS Classic (Single-Column)",
        description="Clean single-column engineering & academic LaTeX template with German Lebenslauf toggles.",
        de_template="cv_de.tex.j2",
        en_template="cv_en.tex.j2",
        ats_optimized=True,
    ),
}


def list_templates() -> list[dict[str, object]]:
    return [asdict(spec) for spec in TEMPLATE_REGISTRY.values()]


def resolve_template_filename(
    language: Literal["de", "en"],
    template_id: str = DEFAULT_TEMPLATE_ID,
) -> str:
    spec = TEMPLATE_REGISTRY.get(template_id) or TEMPLATE_REGISTRY[DEFAULT_TEMPLATE_ID]
    return spec.de_template if language == "de" else spec.en_template
