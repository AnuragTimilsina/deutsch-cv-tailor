from __future__ import annotations

import hashlib
import os
import re
import shutil
import subprocess
import sys
import tempfile
import time
from collections import OrderedDict
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from threading import BoundedSemaphore, Lock
from typing import Literal, Optional

from jinja2 import Environment, FileSystemLoader, StrictUndefined

from app.renderers.template_registry import (
    DEFAULT_TEMPLATE_ID,
    get_template_spec,
    hex_to_rgb_str,
    resolve_template_filename,
)
from app.schemas.cv import GermanCVOptions, LayoutStyleOptions, MasterCV
from app.services.activity_log import activity_log, sanitize_log_text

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
    '"': r"''",
}

# Normalize Unicode punctuation/symbols so pdfTeX (inputenc/T1) and XeTeX both compile cleanly
UNICODE_LATEX_MAP = {
    "\u2013": "--",      # en-dash
    "\u2014": "---",     # em-dash
    "\u2018": "`",       # left single quote
    "\u2019": "'",       # right single quote
    "\u201c": "``",      # left double quote
    "\u201d": "''",      # right double quote
    "\u201e": ",,",      # German opening double quote
    "\u2026": r"\ldots{}",
    "\u2022": r"\textbullet{}",
    "\u00b7": r"\textperiodcentered{}",
    "\u20ac": "EUR",
    "\u2264": r"$\le$",
    "\u2265": r"$\ge$",
    "\u00d7": r"$\times$",
    "\u2192": r"$\rightarrow$",
    "\u00a0": " ",
}

# LaTeX primitives that allow arbitrary file read/write, shell escape, or Lua execution
_FORBIDDEN_TEX_PATTERNS: list[tuple[re.Pattern[str], str]] = [
    (re.compile(r"\\write\s*18\b", re.IGNORECASE), r"\write18"),
    (re.compile(r"\\immediate\s*\\write\b", re.IGNORECASE), r"\immediate\write"),
    (re.compile(r"\\(openin|openout|newwrite|newread|closein|closeout)\b", re.IGNORECASE), "file I/O primitive"),
    (re.compile(r"\\read\b", re.IGNORECASE), r"\read"),
    (re.compile(r"\\catcode\b", re.IGNORECASE), r"\catcode"),
    (re.compile(r"\\(directlua|latelua|luaexec|luadirect)\b", re.IGNORECASE), "Lua execution primitive"),
    (re.compile(r"\\ShellEscape\b", re.IGNORECASE), r"\ShellEscape"),
    (re.compile(r"\\(include|includeonly|verbatiminput|lstinputlisting)\s*\{", re.IGNORECASE), "file inclusion primitive"),
    (re.compile(r"\\csname\b", re.IGNORECASE), r"\csname"),
]
_INPUT_CMD_RE = re.compile(r"\\input\s*\{([^}]*)\}|\\input\s+([^\s\\]+)", re.IGNORECASE)
_INCLUDEGRAPHICS_RE = re.compile(
    r"\\includegraphics(?:\s*\[[^\]]*\])?\s*\{([^}]*)\}", re.IGNORECASE
)
_USEPACKAGE_RE = re.compile(
    r"\\usepackage(?:\s*\[[^\]]*\])?\s*\{([^}]*)\}", re.IGNORECASE
)
_SAFE_INPUT_ALLOWLIST = {"glyphtounicode", "glyphtounicode.tex"}
_SAFE_ENV_KEYS = {
    "PATH",
    "HOME",
    "USER",
    "TMPDIR",
    "TEMP",
    "TMP",
    "LANG",
    "LC_ALL",
    "XDG_CACHE_HOME",
    "XDG_DATA_HOME",
    "TECTONIC_CACHE_DIR",
    "SYSTEMROOT",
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
    """Safely escape LaTeX special chars, ngerman babel quotes, and common Unicode symbols."""
    if not value:
        return ""
    text = str(value)
    out: list[str] = []
    for ch in text:
        if ch in LATEX_SPECIAL_CHARS:
            out.append(LATEX_SPECIAL_CHARS[ch])
        elif ch in UNICODE_LATEX_MAP:
            out.append(UNICODE_LATEX_MAP[ch])
        else:
            out.append(ch)
    return "".join(out)


def escape_latex_item(value: Optional[str]) -> str:
    """Escape a bullet item and guard leading '[' so \\item never parses it as an optional label."""
    escaped = escape_latex(value)
    if escaped.startswith("["):
        return "{[}" + escaped[1:]
    return escaped


def _strip_tex_comments(tex_source: str) -> str:
    """Remove unescaped % comments line-by-line before static security scanning."""
    cleaned_lines: list[str] = []
    for line in tex_source.splitlines():
        buf: list[str] = []
        i = 0
        while i < len(line):
            ch = line[i]
            if ch == "\\" and i + 1 < len(line):
                buf.append(ch)
                buf.append(line[i + 1])
                i += 2
                continue
            if ch == "%":
                break
            buf.append(ch)
            i += 1
        cleaned_lines.append("".join(buf))
    return "\n".join(cleaned_lines)


def validate_safe_latex(tex_source: str) -> None:
    """Reject dangerous TeX primitives and arbitrary filesystem access before compiling."""
    if not tex_source or len(tex_source) > 300_000:
        raise ValueError("LaTeX source is empty or exceeds the 300 KB safety limit.")

    active = _strip_tex_comments(tex_source)

    for pattern, label in _FORBIDDEN_TEX_PATTERNS:
        if pattern.search(active):
            raise ValueError(
                f"Blocked unsafe LaTeX command ({label}) for security reasons."
            )

    for m in _INPUT_CMD_RE.finditer(active):
        target = (m.group(1) or m.group(2) or "").strip()
        if target not in _SAFE_INPUT_ALLOWLIST:
            raise ValueError(
                f"Blocked unsafe \\input target '{target}'. External file inclusion is disabled."
            )

    for m in _USEPACKAGE_RE.finditer(active):
        pkgs = m.group(1)
        if ".." in pkgs or "/" in pkgs or "\\" in pkgs or "~" in pkgs:
            raise ValueError("Blocked unsafe path in \\usepackage declaration.")

    for m in _INCLUDEGRAPHICS_RE.finditer(active):
        target = m.group(1).strip()
        if target != PROFILE_PHOTO_FILENAME:
            raise ValueError(
                f"Blocked unsafe \\includegraphics target '{target}'. Only '{PROFILE_PHOTO_FILENAME}' is permitted."
            )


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
        undefined=StrictUndefined,
    )
    env.filters["tex"] = escape_latex
    env.filters["tex_item"] = escape_latex_item
    return env


_JINJA_ENV = _create_jinja_env()


def find_latex_compiler() -> tuple[Optional[str], Optional[str]]:
    """Locate a safe LaTeX compiler (tectonic, xelatex, or pdflatex — excludes lualatex)."""
    venv_bin = Path(sys.executable).resolve().parent
    search_dirs: list[Path] = [venv_bin]
    parents = Path(__file__).resolve().parents
    if len(parents) > 4:
        for sub in ("bin", "Scripts"):
            candidate_dir = parents[4] / ".venv-deutsch-cv-tailor" / sub
            if candidate_dir.is_dir():
                search_dirs.append(candidate_dir)

    # Deliberately excludes lualatex to eliminate \directlua execution risk
    candidates = ["tectonic", "xelatex", "pdflatex"]
    exts = ("", ".exe") if os.name == "nt" else ("",)
    for name in candidates:
        for directory in search_dirs:
            for ext in exts:
                candidate_path = directory / f"{name}{ext}"
                if candidate_path.is_file() and (
                    os.name == "nt" or bool(candidate_path.stat().st_mode & 0o111)
                ):
                    return name, str(candidate_path)
        found = shutil.which(name)
        if found:
            return name, found
    return None, None


def render_cv_latex(
    cv: MasterCV,
    language: Literal["de", "en"] = "en",
    german_options: Optional[GermanCVOptions] = None,
    template_id: Optional[str] = None,
    layout_options: Optional[LayoutStyleOptions] = None,
    has_photo: bool = False,
) -> str:
    """Render a MasterCV into a clean LaTeX document using the chosen Overleaf-style template."""
    opts = german_options or GermanCVOptions()
    if layout_options is not None:
        layout = layout_options
        effective_template_id = template_id or layout.template_id
    else:
        effective_template_id = template_id or DEFAULT_TEMPLATE_ID
        layout = LayoutStyleOptions(template_id=effective_template_id)

    spec = get_template_spec(effective_template_id)
    template_name = resolve_template_filename(language, template_id=spec.id)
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
        signature_place=sig_place,
        signature_date=sig_date,
    )


_PDF_CACHE_MAX = 32
_pdf_compile_cache: OrderedDict[str, tuple[bytes, str]] = OrderedDict()
_pdf_cache_lock = Lock()
_compile_semaphore = BoundedSemaphore(2)


def clear_pdf_compile_cache() -> None:
    """Clear the in-memory compiled PDF cache (mainly for tests)."""
    with _pdf_cache_lock:
        _pdf_compile_cache.clear()


def _build_compile_cache_key(
    tex_source: str, assets: Optional[dict[str, bytes]]
) -> str:
    h = hashlib.sha256()
    h.update(tex_source.encode("utf-8"))
    if assets:
        for name in sorted(assets.keys()):
            data = assets[name]
            if data:
                h.update(b"\x00")
                h.update(Path(name).name.encode("utf-8"))
                h.update(b"\x00")
                h.update(hashlib.sha256(data).digest())
    return h.hexdigest()


def _sanitized_tex_env() -> dict[str, str]:
    env = {k: v for k, v in os.environ.items() if k in _SAFE_ENV_KEYS}
    # Restrict TeX file reads/writes to current temp directory and disable shell escape
    env["openin_any"] = "p"
    env["openout_any"] = "p"
    env["shell_escape"] = "f"
    return env


@dataclass
class CompileResult:
    pdf_bytes: Optional[bytes]
    compiler_used: Optional[str]
    log: str
    success: bool
    cached: bool = False
    duration_ms: int = 0
    compiler_missing: bool = False


def compile_latex_to_pdf(
    tex_source: str,
    timeout_seconds: int = 90,
    assets: Optional[dict[str, bytes]] = None,
) -> CompileResult:
    """Validate and compile LaTeX directly into PDF bytes using tectonic, xelatex, or pdflatex."""
    t0 = time.perf_counter()

    # Enforce TeX security guardrails before touching disk or subprocesses
    validate_safe_latex(tex_source)

    cache_key = _build_compile_cache_key(tex_source, assets)
    with _pdf_cache_lock:
        cached_entry = _pdf_compile_cache.get(cache_key)
        if cached_entry is not None:
            _pdf_compile_cache.move_to_end(cache_key)
            pdf_bytes, compiler_used = cached_entry
            elapsed_ms = int((time.perf_counter() - t0) * 1000)
            return CompileResult(
                pdf_bytes=pdf_bytes,
                compiler_used=compiler_used,
                log="Served from compiled PDF cache.",
                success=True,
                cached=True,
                duration_ms=elapsed_ms,
            )

    compiler_name, compiler_path = find_latex_compiler()
    if not compiler_name or not compiler_path:
        msg = "No LaTeX compiler found. Run scripts/setup_latex.sh to install tectonic."
        activity_log.add("warning", "latex", msg)
        return CompileResult(
            pdf_bytes=None,
            compiler_used=None,
            log=msg,
            success=False,
            compiler_missing=True,
        )

    with _compile_semaphore:
        with tempfile.TemporaryDirectory(prefix="deutsch_cv_") as tmpdir:
            tmp_path = Path(tmpdir)
            tex_file = tmp_path / "cv.tex"
            pdf_file = tmp_path / "cv.pdf"
            tex_file.write_text(tex_source, encoding="utf-8")

            if assets:
                for rel_name, asset_bytes in assets.items():
                    safe_name = Path(rel_name).name
                    if safe_name == PROFILE_PHOTO_FILENAME and asset_bytes:
                        (tmp_path / safe_name).write_bytes(asset_bytes)

            if compiler_name == "tectonic":
                cmd = [compiler_path, str(tex_file), "--outdir", str(tmp_path)]
            else:
                cmd = [
                    compiler_path,
                    "-no-shell-escape",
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
                    encoding="utf-8",
                    errors="replace",
                    timeout=timeout_seconds,
                    check=False,
                    env=_sanitized_tex_env(),
                )
                combined_log = sanitize_log_text(
                    ((proc.stdout or "") + "\n" + (proc.stderr or "")).strip()
                )
                elapsed_ms = int((time.perf_counter() - t0) * 1000)
                if proc.returncode == 0 and pdf_file.exists():
                    pdf_data = pdf_file.read_bytes()
                    with _pdf_cache_lock:
                        _pdf_compile_cache[cache_key] = (pdf_data, compiler_name)
                        while len(_pdf_compile_cache) > _PDF_CACHE_MAX:
                            _pdf_compile_cache.popitem(last=False)
                    activity_log.add(
                        "info",
                        "latex",
                        f"Compiled LaTeX to PDF successfully using {compiler_name} ({elapsed_ms} ms).",
                    )
                    return CompileResult(
                        pdf_bytes=pdf_data,
                        compiler_used=compiler_name,
                        log=combined_log,
                        success=True,
                        cached=False,
                        duration_ms=elapsed_ms,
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
                    duration_ms=elapsed_ms,
                )
            except subprocess.TimeoutExpired as exc:
                partial_out = (
                    (exc.stdout.decode("utf-8", errors="replace") if isinstance(exc.stdout, bytes) else (exc.stdout or ""))
                    + "\n"
                    + (exc.stderr.decode("utf-8", errors="replace") if isinstance(exc.stderr, bytes) else (exc.stderr or ""))
                ).strip()
                safe_partial = sanitize_log_text(partial_out)[:400]
                msg = f"LaTeX compilation timed out after {timeout_seconds}s."
                activity_log.add("error", "latex", msg, safe_partial)
                return CompileResult(
                    pdf_bytes=None,
                    compiler_used=compiler_name,
                    log=f"{msg}\n{safe_partial}".strip(),
                    success=False,
                    duration_ms=int((time.perf_counter() - t0) * 1000),
                )
