#!/usr/bin/env python3
"""Standalone Python CLI for Deutsch CV Tailor (used directly by SKILL.md or terminal users).

Calls backend/app/services directly without requiring the FastAPI or React servers to be running.
"""
from __future__ import annotations

import argparse
import json
import sys
from pathlib import Path

REPO_ROOT = Path(__file__).resolve().parents[1]
BACKEND_DIR = REPO_ROOT / "backend"
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.config import get_settings
from app.renderers.latex_renderer import (
    PROFILE_PHOTO_FILENAME,
    find_latex_compiler,
)
from app.schemas.cv import (
    GermanCVOptions,
    LanguageMode,
    LayoutStyleOptions,
    SideCVCreate,
)
from app.schemas.job import PastedJobInput
from app.schemas.workflow import ApplicationRecord, QuestionnaireAnswer
from app.services.ats_scorer import optimize_cv_for_ats, run_ats_check
from app.services.cv_importer import (
    extract_text_from_upload,
    import_master_cv_from_upload,
)
from app.services.cv_tailor import tailor_cv_for_languages
from app.services.gap_analyzer import analyze_job_and_gaps
from app.services.llm.base import LLMProvider
from app.services.llm.common import (
    VALID_PROVIDERS,
    LLMAPIError,
    LLMConfigurationError,
)
from app.services.llm.factory import (
    create_llm_provider,
    get_providers_health,
)
from app.services.llm.ollama_client import OllamaService
from app.services.photo_processor import render_framed_photo
from app.storage.local_store import LocalStore


def _get_runtime(
    provider_override: str | None = None,
    model_override: str | None = None,
    base_url_override: str | None = None,
) -> tuple[LocalStore, LLMProvider]:
    settings = get_settings()
    store = LocalStore(data_dir=settings.data_dir, max_side_cvs=settings.max_side_cvs)
    llm = create_llm_provider(
        settings=settings,
        provider=provider_override,
        model=model_override,
        base_url=base_url_override,
    )
    return store, llm


def _stage_photo_assets(
    store: LocalStore, layout_options: LayoutStyleOptions
) -> tuple[bool, dict[str, bytes] | None]:
    photo = store.get_profile_photo_bytes()
    if not photo:
        return False, None
    bg_hex = "#F3F6FA" if layout_options.template_id == "sidebar_modern" else "#FFFFFF"
    framed = render_framed_photo(
        photo,
        shape=layout_options.photo_shape,
        accent_hex=layout_options.accent_color,
        bg_hex=bg_hex,
    )
    return True, {PROFILE_PHOTO_FILENAME: framed}


def cmd_status(_args: argparse.Namespace) -> None:
    settings = get_settings()
    store = LocalStore(data_dir=settings.data_dir, max_side_cvs=settings.max_side_cvs)
    compiler_name, compiler_path = find_latex_compiler()
    providers = get_providers_health(settings)
    print(
        json.dumps(
            {
                "data_dir": str(settings.data_dir),
                "default_provider": settings.llm_provider,
                "gemini_configured": bool(settings.gemini_api_key),
                "configured_providers": [
                    pid for pid, info in providers.items() if info.get("configured")
                ],
                "default_model": settings.gemini_model,
                "latex_compiler": compiler_name,
                "latex_compiler_path": compiler_path,
                "has_profile_photo": store.has_profile_photo(),
                "side_cvs_count": len(store.list_side_cvs()),
                "qa_memory_count": len(store.list_qa_memory()),
                "applications_count": len(store.list_applications()),
            },
            indent=2,
        )
    )


def cmd_import_master(args: argparse.Namespace) -> None:
    store, llm = _get_runtime(args.provider, args.model, args.base_url)
    path = Path(args.file).expanduser().resolve()
    parsed = import_master_cv_from_upload(path.name, path.read_bytes(), llm)
    store.save_master_cv(parsed)
    print(f"Imported and saved Master CV from {path.name} -> {store.master_profile_path}")


def cmd_add_side_cv(args: argparse.Namespace) -> None:
    store, llm = _get_runtime(args.provider, args.model, args.base_url)
    path = Path(args.file).expanduser().resolve()
    raw_text, source_type = extract_text_from_upload(
        path.name, path.read_bytes(), gemini=llm
    )
    side = store.add_side_cv(
        SideCVCreate(
            label=args.label,
            content=raw_text,
            source_type=source_type,  # type: ignore[arg-type]
            filename=path.name,
            active=True,
        )
    )
    print(json.dumps(side.model_dump(), indent=2, ensure_ascii=False))


def cmd_analyze(args: argparse.Namespace) -> None:
    store, gemini = _get_runtime(args.provider, args.model, args.base_url)
    jd_text = Path(args.jd_file).expanduser().resolve().read_text(encoding="utf-8")
    job = PastedJobInput(
        description=jd_text,
        role_title=args.role or "",
        company=args.company or "",
    )
    lang_mode = LanguageMode(args.lang)
    side_cvs = store.get_active_side_cvs()
    result = analyze_job_and_gaps(
        job=job,
        master_cv=store.get_master_cv(),
        side_cvs=side_cvs,
        qa_memory=store.list_qa_memory(),
        language_mode=lang_mode,
        gemini=gemini,
    )
    store.save_application(
        ApplicationRecord(
            application_id=result.application_id,
            job=job,
            job_requirements=result.job_requirements,
            language_mode=lang_mode,
            baseline_ats_score=result.baseline_ats_score,
            selected_side_cv_ids=[s.id for s in side_cvs],
            questions=result.questions,
        )
    )
    print(result.model_dump_json(indent=2))


def cmd_tailor(args: argparse.Namespace) -> None:
    store, gemini = _get_runtime(args.provider, args.model, args.base_url)
    rec = store.get_application(args.app_id)
    answers: list[QuestionnaireAnswer] = []
    if args.answers_file:
        raw_ans = json.loads(
            Path(args.answers_file).expanduser().resolve().read_text(encoding="utf-8")
        )
        answers = [QuestionnaireAnswer.model_validate(item) for item in raw_ans]
        if args.save_memory:
            store.append_qa_memory(
                [
                    (a.question, a.answer, a.target_requirement)
                    for a in answers
                    if a.answer.strip()
                ]
            )

    lang_mode = LanguageMode(args.lang) if args.lang else rec.language_mode
    opts = GermanCVOptions(
        include_photo_placeholder=args.de_photo,
        include_personal_details=args.de_personal,
        include_signature_block=not args.no_de_signature,
    )
    layout = LayoutStyleOptions(
        template_id=args.template,
        accent_color=args.accent,
        include_photo=args.include_photo or store.has_profile_photo(),
        photo_shape=args.photo_shape,
    )
    has_photo, assets = _stage_photo_assets(store, layout)

    side_cvs = store.get_active_side_cvs(rec.selected_side_cv_ids)
    tailored = tailor_cv_for_languages(
        language_mode=lang_mode,
        job=rec.job,
        job_requirements=rec.job_requirements,
        master_cv=store.get_master_cv(),
        side_cvs=side_cvs,
        qa_memory=store.list_qa_memory(),
        answers=answers,
        gemini=gemini,
    )

    out_dir = (
        Path(args.out_dir).expanduser().resolve()
        if args.out_dir
        else (store.applications_dir / rec.application_id)
    )
    out_dir.mkdir(parents=True, exist_ok=True)

    summary = {}
    for lang, tcv in tailored.items():
        report, tex, pdf_bytes, compiler_used = run_ats_check(
            job_requirements=rec.job_requirements,
            tailored_cv=tcv,
            baseline_score=rec.baseline_ats_score,
            german_options=opts,
            layout_options=layout,
            has_photo=has_photo,
            photo_assets=assets,
            gemini=gemini,
        )
        rec.tailored_cvs[lang] = tcv
        rec.latex_sources[lang] = tex
        rec.ats_reports[lang] = report
        tex_path = out_dir / f"cv_{lang}.tex"
        tex_path.write_text(tex, encoding="utf-8")
        pdf_path = None
        if pdf_bytes:
            pdf_path = out_dir / f"cv_{lang}.pdf"
            pdf_path.write_bytes(pdf_bytes)
        summary[lang] = {
            "ats_score": report.overall_score,
            "score_delta": report.score_delta,
            "tex_path": str(tex_path),
            "pdf_path": str(pdf_path) if pdf_path else None,
            "compiler_used": compiler_used,
            "suggestions": [s.model_dump() for s in report.suggestions],
        }

    rec.answers = answers
    rec.language_mode = lang_mode
    rec.german_options = opts
    rec.layout_options = layout
    store.save_application(rec)
    print(json.dumps({"application_id": rec.application_id, "outputs": summary}, indent=2))


def cmd_ats_check(args: argparse.Namespace) -> None:
    store, gemini = _get_runtime(args.provider, args.model, args.base_url)
    rec = store.get_application(args.app_id)
    lang = args.lang
    if lang not in rec.tailored_cvs:
        raise KeyError(f"No tailored '{lang}' CV found for application '{args.app_id}'.")
    tcv = rec.tailored_cvs[lang]
    layout = LayoutStyleOptions(
        template_id=args.template or rec.layout_options.template_id,
        accent_color=args.accent or rec.layout_options.accent_color,
        include_photo=rec.layout_options.include_photo,
        photo_shape=args.photo_shape or rec.layout_options.photo_shape,
    )
    has_photo, assets = _stage_photo_assets(store, layout)
    report, tex, pdf_bytes, compiler_used = run_ats_check(
        job_requirements=rec.job_requirements,
        tailored_cv=tcv,
        baseline_score=rec.baseline_ats_score,
        german_options=rec.german_options,
        layout_options=layout,
        has_photo=has_photo,
        photo_assets=assets,
        gemini=gemini if (gemini.api_key or isinstance(gemini, OllamaService)) else None,
    )
    rec.ats_reports[lang] = report
    rec.latex_sources[lang] = tex
    store.save_application(rec)
    if pdf_bytes:
        store.save_application_pdf(rec.application_id, lang, pdf_bytes)
    print(
        json.dumps(
            {
                "application_id": rec.application_id,
                "language": lang,
                "compiler_used": compiler_used,
                "ats_report": report.model_dump(),
            },
            indent=2,
            ensure_ascii=False,
        )
    )


def cmd_optimize(args: argparse.Namespace) -> None:
    store, gemini = _get_runtime(args.provider, args.model, args.base_url)
    rec = store.get_application(args.app_id)
    lang = args.lang
    if lang not in rec.tailored_cvs or lang not in rec.ats_reports:
        raise KeyError(
            f"Application '{args.app_id}' does not have a tailored '{lang}' CV + ATS report yet."
        )
    tcv = rec.tailored_cvs[lang]
    report = rec.ats_reports[lang]
    accepted_ids = set(args.accept or [])
    accepted = [s for s in report.suggestions if s.id in accepted_ids]

    layout = rec.layout_options
    has_photo, assets = _stage_photo_assets(store, layout)
    side_cvs = store.get_active_side_cvs(rec.selected_side_cv_ids)

    opt, pdf_bytes = optimize_cv_for_ats(
        job_requirements=rec.job_requirements,
        master_cv=store.get_master_cv(),
        side_cvs=side_cvs,
        tailored_cv=tcv,
        accepted_suggestions=accepted,
        baseline_score=rec.baseline_ats_score,
        german_options=rec.german_options,
        layout_options=layout,
        has_photo=has_photo,
        photo_assets=assets,
        gemini=gemini,
    )
    rec.tailored_cvs[lang] = opt.tailored_cv
    rec.latex_sources[lang] = opt.latex_source
    rec.ats_reports[lang] = opt.ats_report
    store.save_application(rec)

    out_dir = (
        Path(args.out_dir).expanduser().resolve()
        if args.out_dir
        else (store.applications_dir / rec.application_id)
    )
    out_dir.mkdir(parents=True, exist_ok=True)
    tex_path = out_dir / f"cv_{lang}.tex"
    tex_path.write_text(opt.latex_source, encoding="utf-8")
    pdf_path = None
    if pdf_bytes:
        store.save_application_pdf(rec.application_id, lang, pdf_bytes)
        pdf_path = out_dir / f"cv_{lang}.pdf"
        pdf_path.write_bytes(pdf_bytes)

    print(
        json.dumps(
            {
                "application_id": rec.application_id,
                "language": lang,
                "new_ats_score": opt.ats_report.overall_score,
                "score_delta": opt.ats_report.score_delta,
                "pdf_available": opt.pdf_available,
                "tex_path": str(tex_path),
                "pdf_path": str(pdf_path) if pdf_path else None,
            },
            indent=2,
        )
    )


def main() -> None:
    parser = argparse.ArgumentParser(
        prog="tailor_cli",
        description="Standalone CLI for Deutsch CV Tailor (DE/EN/Both ATS LaTeX CV builder).",
    )
    sub = parser.add_subparsers(dest="command", required=True)

    def _add_llm_flags(p: argparse.ArgumentParser) -> None:
        p.add_argument(
            "--provider",
            choices=list(VALID_PROVIDERS),
            default=None,
            help="LLM provider override (defaults to LLM_PROVIDER in backend/.env)",
        )
        p.add_argument("--model", default=None, help="Model ID override")
        p.add_argument("--base-url", default=None, help="Base URL for ollama or openai_compatible")

    p_status = sub.add_parser("status", help="Show local profile, LLM providers, and LaTeX compiler status")
    p_status.set_defaults(func=cmd_status)

    p_imp = sub.add_parser("import-master", help="Import an existing PDF or .tex CV into Master CV")
    p_imp.add_argument("file", help="Path to PDF or .tex CV")
    _add_llm_flags(p_imp)
    p_imp.set_defaults(func=cmd_import_master)

    p_side = sub.add_parser("add-side-cv", help="Add a Side CV (max 3) for additional verified context")
    p_side.add_argument("file", help="Path to PDF, .tex, or .txt CV")
    p_side.add_argument("--label", required=True, help="Label e.g. 'Research CV'")
    _add_llm_flags(p_side)
    p_side.set_defaults(func=cmd_add_side_cv)

    p_an = sub.add_parser("analyze", help="Analyze pasted JD file against Master + Side CVs and generate questionnaire")
    p_an.add_argument("jd_file", help="Path to text file containing the pasted job description")
    p_an.add_argument("--lang", choices=["de", "en", "both"], default="both")
    p_an.add_argument("--role", default="")
    p_an.add_argument("--company", default="")
    _add_llm_flags(p_an)
    p_an.set_defaults(func=cmd_analyze)

    p_ta = sub.add_parser("tailor", help="Tailor CV in DE/EN/Both, compile LaTeX -> PDF, and run ATS check")
    p_ta.add_argument("app_id", help="Application ID from analyze")
    p_ta.add_argument("--answers-file", default=None, help="Optional JSON file of QuestionnaireAnswer items")
    p_ta.add_argument("--lang", choices=["de", "en", "both"], default=None)
    p_ta.add_argument("--template", default="ats_classic")
    p_ta.add_argument("--accent", default="#183A63")
    p_ta.add_argument("--include-photo", action="store_true")
    p_ta.add_argument("--photo-shape", choices=["rectangle", "rounded", "circle"], default="rounded")
    p_ta.add_argument("--out-dir", default=None)
    p_ta.add_argument("--save-memory", action="store_true")
    p_ta.add_argument("--de-photo", action="store_true")
    p_ta.add_argument("--de-personal", action="store_true")
    p_ta.add_argument("--no-de-signature", action="store_true")
    _add_llm_flags(p_ta)
    p_ta.set_defaults(func=cmd_tailor)

    p_ats = sub.add_parser("ats-check", help="Run ATS score & PDF parseability check on a tailored application")
    p_ats.add_argument("app_id", help="Application ID")
    p_ats.add_argument("--lang", choices=["de", "en"], required=True)
    p_ats.add_argument("--template", default=None)
    p_ats.add_argument("--accent", default=None)
    p_ats.add_argument("--photo-shape", choices=["rectangle", "rounded", "circle"], default=None)
    _add_llm_flags(p_ats)
    p_ats.set_defaults(func=cmd_ats_check)

    p_opt = sub.add_parser("optimize", help="Run grounded ATS optimization with approved suggestion IDs")
    p_opt.add_argument("app_id")
    p_opt.add_argument("--lang", choices=["de", "en"], required=True)
    p_opt.add_argument("--accept", nargs="*", default=[], help="Approved suggestion IDs e.g. sug-1 sug-2")
    p_opt.add_argument("--out-dir", default=None)
    _add_llm_flags(p_opt)
    p_opt.set_defaults(func=cmd_optimize)

    args = parser.parse_args()
    try:
        args.func(args)
    except FileNotFoundError as exc:
        print(f"Error: file not found: {exc.filename or exc}", file=sys.stderr)
        sys.exit(2)
    except KeyError as exc:
        msg = str(exc.args[0]) if exc.args else str(exc)
        print(f"Error: {msg}", file=sys.stderr)
        sys.exit(3)
    except (ValueError, LLMConfigurationError) as exc:
        print(f"Error: {exc}", file=sys.stderr)
        sys.exit(4)
    except LLMAPIError as exc:
        print(f"LLM API error: {exc}", file=sys.stderr)
        sys.exit(5)


if __name__ == "__main__":
    main()
