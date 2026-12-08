from __future__ import annotations

import shutil
import subprocess
import sys
import tempfile
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Literal, Optional

from jinja2 import Environment, FileSystemLoader

from app.renderers.template_registry import (
    DEFAULT_TEMPLATE_ID,
    get_template_spec,
    hex_to_rgb_str,
    resolve_template_filename,
)
from app.schemas.cv import GermanCVOptions, LayoutStyleOptions, MasterCV
from app.services.activity_log import activity_log

TEMPLATES_DIR = Path(__file__).resolve().parent / "templates"
PROFILE_PHOTO_FILENAME = "profile_photo.jpg"

LATEX_SPECIAL_CHARS = {
    "\\": r"\textbackslash{}",
    "&": r"\&",
    "%": r"\%",
    "$": r"\$",
    "#": r"\#",
    "_": r"\_",
    "{": r"\{",
    "}": r"\}",
    "~": r"\textasciitilde{}",
    "^": r"\textasciicircum{}",
}

SECTION_LABELS: dict[str, dict[str, str]] = {
    "de": {
        "summary": "Kurzprofil",
        "experience": "Berufserfahrung",
        "education": "Ausbildung",
        "projects": "Projekte",
        "publications": "Publikationen",
        "skills": r"Kenntnisse \& Technologien",
        "languages": "Sprachkenntnisse",
        "certifications": r"Zertifikate \& Auszeichnungen",
        "hobbies": r"Interessen \& Hobbys",
        "contact": "Kontakt",
        "grade": "Note",
        "thesis": "Abschlussarbeit",
        "dob": "Geburtsdatum",
        "nationality": "Staatsangehörigkeit",
        "work_permit": "Arbeitserlaubnis",
        "photo_placeholder": "Bewerbungsfoto",
    },
    "en": {
        "summary": "Professional Summary",
        "experience": "Experience",
        "education": "Education",
        "projects": "Projects",
        "publications": "Publications",
        "skills": "Technical Skills",
        "languages": "Languages",
        "certifications": r"Certifications \& Awards",
        "hobbies": r"Interests \& Hobbies",
        "contact": "Contact",
        "grade": "Grade",
        "thesis": "Thesis",
        "dob": "Date of Birth",
        "nationality": "Nationality",
        "work_permit": "Work Permit",
        "photo_placeholder": "Profile Photo",
    },
}


def escape_latex(value: Optional[str]) -> str:
    """Safely escape LaTeX special characters while preserving UTF-8 German umlauts."""
    if not value:
        return ""
    text = str(value)
    return "".join(LATEX_SPECIAL_CHARS.get(ch, ch) for ch in text)


def _create_jinja_env() -> Environment:
    env = Environment(
        loader=FileSystemLoader(str(TEMPLATES_DIR)),
        block_start_string=r"\BLOCK{",
        block_end_string="}",
        variable_start_string=r"\VAR{",
        variable_end_string="}",
        comment_start_string=r"\#{",
        comment_end_string="}",
        line_statement_prefix="%%",
        line_comment_prefix="%#",
        trim_blocks=True,
        lstrip_blocks=True,
        autoescape=False,
    )
    env.filters["tex"] = escape_latex
    return env


_JINJA_ENV = _create_jinja_env()


def find_latex_compiler() -> tuple[Optional[str], Optional[str]]:
    """Locate an available LaTeX compiler (checks active venv bin first, then PATH).

    Returns (compiler_name, executable_path).
    """
    venv_bin = Path(sys.executable).resolve().parent
    sibling_venv_bin = (
        Path(__file__).resolve().parents[4] / ".venv-deutsch-cv-tailor" / "bin"
    )

    candidates = ["tectonic", "xelatex", "pdflatex", "lualatex"]
    for name in candidates:
        for directory in (venv_bin, sibling_venv_bin):
            candidate_path = directory / name
            if candidate_path.is_file() and candidate_path.stat().st_mode & 0o111:
                return name, str(candidate_path)
        found = shutil.which(name)
        if found:
            return name, found
    return None, None


def render_cv_latex(
    cv: MasterCV,
    language: Literal["de", "en"] = "en",
    german_options: Optional[GermanCVOptions] = None,
    template_id: str = DEFAULT_TEMPLATE_ID,
    layout_options: Optional[LayoutStyleOptions] = None,
    has_photo: bool = False,
) -> str:
    """Render a MasterCV into a clean LaTeX document using the chosen Overleaf-style template."""
    opts = german_options or GermanCVOptions()
    layout = layout_options or LayoutStyleOptions(template_id=template_id)
    effective_template_id = layout.template_id or template_id
    spec = get_template_spec(effective_template_id)

    template_name = resolve_template_filename(
        language, template_id=spec.id
    )
    template = _JINJA_ENV.get_template(template_name)

    sig_date = opts.signature_date.strip() or date.today().strftime("%d.%m.%Y")
    sig_place = opts.signature_place.strip() or cv.contact.location

    show_real_photo = bool(spec.supports_photo and layout.include_photo and has_photo)
    show_photo_placeholder = bool(
        spec.supports_photo
        and not show_real_photo
        and not has_photo
        and (opts.include_photo_placeholder or layout.include_photo)
    )
    use_tikz_photo = show_real_photo and layout.photo_shape in ("rounded", "circle")

    return template.render(
        cv=cv,
        lang=language,
        labels=SECTION_LABELS["de" if language == "de" else "en"],
        opts=opts,
        layout=layout,
        accent_rgb=hex_to_rgb_str(layout.accent_color),
        show_real_photo=show_real_photo,
        show_photo_placeholder=show_photo_placeholder,
        show_photo_box=show_real_photo or show_photo_placeholder,
        photo_shape=layout.photo_shape,
        photo_filename=PROFILE_PHOTO_FILENAME,
        use_tikz_photo=use_tikz_photo,
        signature_place=sig_place,
        signature_date=sig_date,
    )


@dataclass
class CompileResult:
    pdf_bytes: Optional[bytes]
    compiler_used: Optional[str]
    log: str
    success: bool


def compile_latex_to_pdf(
    tex_source: str,
    timeout_seconds: int = 90,
    assets: Optional[dict[str, bytes]] = None,
) -> CompileResult:
    """Compile a LaTeX string directly into PDF bytes using tectonic or TeX Live.

    Optional `assets` dict (e.g. {"profile_photo.jpg": jpeg_bytes}) is staged inside
    the temporary compilation directory so relative \\includegraphics calls resolve cleanly.
    """
    compiler_name, compiler_path = find_latex_compiler()
    if not compiler_name or not compiler_path:
        msg = "No LaTeX compiler found. Run scripts/setup_latex.sh to install tectonic."
        activity_log.add("warning", "latex", msg)
        return CompileResult(
            pdf_bytes=None,
            compiler_used=None,
            log=msg,
            success=False,
        )

    with tempfile.TemporaryDirectory(prefix="deutsch_cv_") as tmpdir:
        tmp_path = Path(tmpdir)
        tex_file = tmp_path / "cv.tex"
        pdf_file = tmp_path / "cv.pdf"
        tex_file.write_text(tex_source, encoding="utf-8")

        if assets:
            for rel_name, asset_bytes in assets.items():
                safe_name = Path(rel_name).name
                if safe_name and asset_bytes:
                    (tmp_path / safe_name).write_bytes(asset_bytes)

        if compiler_name == "tectonic":
            cmd = [compiler_path, str(tex_file), "--outdir", str(tmp_path)]
        else:
            cmd = [
                compiler_path,
                "-interaction=nonstopmode",
                "-halt-on-error",
                "-output-directory",
                str(tmp_path),
                str(tex_file),
            ]

        try:
            proc = subprocess.run(
                cmd,
                cwd=str(tmp_path),
                capture_output=True,
                text=True,
                timeout=timeout_seconds,
                check=False,
            )
            combined_log = ((proc.stdout or "") + "\n" + (proc.stderr or "")).strip()
            if proc.returncode == 0 and pdf_file.exists():
                activity_log.add(
                    "info",
                    "latex",
                    f"Compiled LaTeX to PDF successfully using {compiler_name}.",
                )
                return CompileResult(
                    pdf_bytes=pdf_file.read_bytes(),
                    compiler_used=compiler_name,
                    log=combined_log,
                    success=True,
                )
            activity_log.add(
                "error",
                "latex",
                f"LaTeX compilation failed ({compiler_name}, exit {proc.returncode}).",
                combined_log[:400],
            )
            return CompileResult(
                pdf_bytes=None,
                compiler_used=compiler_name,
                log=combined_log or f"{compiler_name} exited with code {proc.returncode}",
                success=False,
            )
        except subprocess.TimeoutExpired:
            return CompileResult(
                pdf_bytes=None,
                compiler_used=compiler_name,
                log=f"LaTeX compilation timed out after {timeout_seconds}s.",
                success=False,
            )
