from __future__ import annotations

import io
import zipfile
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from PIL import Image
from pypdf import PdfReader

from app.api.deps import get_gemini_service, get_store
from app.main import app
from app.renderers.latex_renderer import (
    clear_pdf_compile_cache,
    compile_latex_to_pdf,
    escape_latex,
    find_latex_compiler,
    render_cv_latex,
)
from app.schemas.ats import ATSSuggestion
from app.schemas.cv import (
    ContactInfo,
    EducationItem,
    ExperienceItem,
    GermanCVOptions,
    LanguageMode,
    LayoutStyleOptions,
    MasterCV,
    ProjectItem,
    SideCVCreate,
    SkillGroup,
    SpokenLanguage,
    TailoredCV,
)
from app.schemas.job import ParsedJobRequirements, PastedJobInput
from app.schemas.workflow import GapItem, QuestionnaireQuestion
from app.services.ats_scorer import _ATSSemanticOutput, run_ats_check
from app.services.gap_analyzer import _GapAnalysisLLMOutput
from app.services.photo_processor import (
    MAX_PHOTO_BYTES,
    render_framed_photo,
    sanitize_and_normalize_photo,
)
from app.storage.local_store import LocalStore


def _sample_cv() -> MasterCV:
    return MasterCV(
        contact=ContactInfo(
            full_name="Max Müller",
            headline="M.Sc. Informatik · Werkstudent AI & Backend",
            email="max.mueller@example.de",
            phone="+49 170 1234567",
            location="Kaiserslautern, Deutschland",
            github="github.com/maxmueller",
            date_of_birth="12.04.2000",
            nationality="Deutsch",
        ),
        summary="Masterstudent der Informatik mit Fokus auf Python, FastAPI und Machine Learning (95% Testabdeckung).",
        experience=[
            ExperienceItem(
                role="Wissenschaftliche Hilfskraft (Hiwi)",
                company="RPTU Kaiserslautern-Landau",
                location="Kaiserslautern",
                start_date="04/2025",
                end_date="Heute",
                bullets=[
                    "Entwicklung einer FastAPI & React Web-Plattform für ML-Pipelines mit Docker & CI/CD.",
                    "Reduzierung der Latenz um 40% durch asynchrone Verarbeitung.",
                ],
            )
        ],
        education=[
            EducationItem(
                degree="M.Sc. Informatik",
                institution="RPTU Kaiserslautern-Landau",
                location="Kaiserslautern",
                start_date="10/2024",
                end_date="Heute",
                grade="1,3",
                thesis="LLM-gestützte Dokumentenanalyse",
            )
        ],
        projects=[
            ProjectItem(
                name="Deutsch CV Tailor",
                role="Creator",
                date="2026",
                tech_stack=["Python", "FastAPI", "React", "LaTeX"],
                bullets=["ATS-konforme Lebenslauf-Generierung auf Deutsch & Englisch."],
            )
        ],
        skills=[
            SkillGroup(category="Sprachen", items=["Python", "TypeScript", "SQL"]),
            SkillGroup(category="Frameworks & Tools", items=["FastAPI", "React", "Docker", "Git"]),
        ],
        languages=[
            SpokenLanguage(language="Deutsch", level="C1"),
            SpokenLanguage(language="Englisch", level="C1"),
        ],
    )


class FakeGeminiService:
    api_key = "fake-key"
    model = "gemini-4-hydrogen"

    def generate_structured(self, *, system_instruction, prompt, response_model, temperature=0.2):
        if response_model is _GapAnalysisLLMOutput:
            return _GapAnalysisLLMOutput(
                job_requirements=ParsedJobRequirements(
                    role_title="Werkstudent Backend & AI",
                    company="Muster GmbH",
                    detected_language="de",
                    seniority="Working Student",
                    must_have_skills=["Python", "FastAPI", "Docker", "PostgreSQL"],
                    nice_to_have_skills=["Kubernetes", "React"],
                    ats_keywords=["REST API", "CI/CD", "Git"],
                    language_requirements=["Deutsch B2", "Englisch"],
                ),
                strengths=["Strong Python, FastAPI, React, and Docker background."],
                gaps=[
                    GapItem(
                        requirement="PostgreSQL",
                        category="likely_unmentioned",
                        reason="SQL is listed, but PostgreSQL is not explicitly mentioned.",
                    )
                ],
                questions=[
                    QuestionnaireQuestion(
                        id="q1",
                        question="Have you used PostgreSQL in any university or Hiwi projects?",
                        target_requirement="PostgreSQL",
                        hint="Mention schema design, queries, or SQLAlchemy if applicable.",
                    )
                ],
            )
        if response_model is TailoredCV:
            lang = "de" if '"de"' in prompt or "DE tailored CV" in prompt else "en"
            cv = _sample_cv()
            cv.skills[0].items.append("PostgreSQL")
            return TailoredCV(
                language=lang,
                cv=cv,
                changelog=["Added verified PostgreSQL experience from questionnaire."],
                side_cv_sources_used=["Research CV"],
            )
        if response_model is _ATSSemanticOutput:
            return _ATSSemanticOutput(
                semantic_score=88,
                summary="Strong keyword coverage and clean German/English ATS structure.",
                suggestions=[
                    ATSSuggestion(
                        id="sug-1",
                        keyword="REST API",
                        suggestion_type="rephrase_existing",
                        rationale="FastAPI work inherently involves REST APIs.",
                        proposed_addition="Explicitly mention REST API design in the Hiwi bullet.",
                        target_section="experience",
                    )
                ],
            )
        if response_model is MasterCV:
            return _sample_cv()
        raise AssertionError(f"Unexpected response_model: {response_model}")


    def generate_structured_from_pdf(
        self, *, system_instruction, prompt, pdf_bytes, response_model, temperature=0.1
    ):
        assert pdf_bytes.startswith(b"%PDF-")
        return _sample_cv()

    def extract_text_from_pdf(self, pdf_bytes: bytes) -> str:
        assert pdf_bytes.startswith(b"%PDF-")
        return "Max Müller — Scanned Side CV with PyTorch, FastAPI, Docker, Kubernetes."


def test_import_any_pdf_including_scanned_and_tex(tmp_path: Path) -> None:
    store = LocalStore(data_dir=tmp_path, max_side_cvs=3)
    app.dependency_overrides[get_store] = lambda: store
    app.dependency_overrides[get_gemini_service] = lambda: FakeGeminiService()

    try:
        client = TestClient(app)
        # Simulated scanned/image-only PDF where pypdf extracts no text
        scanned_pdf = b"%PDF-1.4\n%binary-image-only-stream\n%%EOF"
        resp = client.post(
            "/api/profile/import",
            files={"file": ("scanned_cv.pdf", scanned_pdf, "application/pdf")},
            data={"save": "true"},
        )
        assert resp.status_code == 200, resp.text
        assert resp.json()["contact"]["full_name"] == "Max Müller"

        # Scanned PDF uploaded as a Side CV falls back to Gemini visual extraction
        side_resp = client.post(
            "/api/profile/side-cvs/upload",
            files={"file": ("canva_side.pdf", scanned_pdf, "application/pdf")},
            data={"label": "Canva Research CV"},
        )
        assert side_resp.status_code == 200, side_resp.text
        assert "PyTorch" in side_resp.json()["content"]

        # .tex file import
        tex_resp = client.post(
            "/api/profile/import",
            files={"file": ("cv.tex", b"\\section{Experience} FastAPI", "application/x-tex")},
            data={"save": "true"},
        )
        assert tex_resp.status_code == 200, tex_resp.text
    finally:
        app.dependency_overrides.clear()


def test_local_store_side_cvs_limit_and_qa_memory(tmp_path: Path) -> None:
    store = LocalStore(data_dir=tmp_path, max_side_cvs=3)
    s1 = store.add_side_cv(SideCVCreate(label="Research CV", content="PyTorch and NLP thesis"))
    s2 = store.add_side_cv(SideCVCreate(label="SWE CV", content="FastAPI, Docker, PostgreSQL"))
    s3 = store.add_side_cv(SideCVCreate(label="German CV", content="Werkstudent Erfahrung"))

    assert len(store.list_side_cvs()) == 3
    with pytest.raises(ValueError, match="Maximum of 3"):
        store.add_side_cv(SideCVCreate(label="Fourth CV", content="Too many"))

    store.toggle_side_cv(s2.id, False)
    active = store.get_active_side_cvs()
    assert [a.id for a in active] == [s1.id, s3.id]

    store.delete_side_cv(s3.id)
    assert len(store.list_side_cvs()) == 2

    added = store.append_qa_memory(
        [
            ("Used PostgreSQL?", "Yes, with SQLAlchemy in a seminar project.", "PostgreSQL"),
            ("Used PostgreSQL?", "Yes, with SQLAlchemy in a seminar project.", "PostgreSQL"),
            ("Empty?", "   ", "Skip"),
        ]
    )
    assert added == 1
    assert len(store.list_qa_memory()) == 1


def test_latex_escaping_and_templates() -> None:
    escaped = escape_latex("C++ & Python 100% #1 _test $50 {ok} ~ ^ \\")
    assert r"\&" in escaped
    assert r"\%" in escaped
    assert r"\#" in escaped
    assert r"\_" in escaped
    assert r"\$" in escaped
    assert r"\textbackslash{}" in escaped

    cv = _sample_cv()
    tex_en = render_cv_latex(cv, language="en")
    assert r"\section{Experience}" in tex_en
    assert r"95\%" in tex_en

    tex_de = render_cv_latex(
        cv,
        language="de",
        german_options=GermanCVOptions(
            include_photo_placeholder=True,
            include_personal_details=True,
            include_signature_block=True,
            signature_place="Kaiserslautern",
            signature_date="06.12.2026",
        ),
    )
    assert r"\section{Berufserfahrung}" in tex_de
    assert "Bewerbungsfoto" in tex_de
    assert "Geburtsdatum" in tex_de
    assert "Kaiserslautern, 06.12.2026" in tex_de


def test_direct_latex_to_pdf_compilation_and_ats_parseability() -> None:
    compiler_name, _ = find_latex_compiler()
    if not compiler_name:
        pytest.skip("No LaTeX compiler installed")

    cv = _sample_cv()
    tex_de = render_cv_latex(cv, language="de")
    result = compile_latex_to_pdf(tex_de)
    if not result.success and (
        "this bundle isn't cached" in result.log
        or "failed to download" in result.log
    ):
        pytest.skip("Tectonic TeX assets not cached yet in this network environment")
    assert result.success, result.log
    assert result.pdf_bytes is not None
    assert result.pdf_bytes.startswith(b"%PDF")

    reader = PdfReader(io.BytesIO(result.pdf_bytes))
    assert len(reader.pages) >= 1
    extracted = "\n".join(p.extract_text() or "" for p in reader.pages)
    normalized = extracted.replace(" ", "").lower()
    assert "max" in normalized
    assert "fastapi" in normalized

    # Regression check: long CV in sidebar_modern must flow cleanly from page 1 (never blank page 1)
    long_cv = _sample_cv()
    long_cv.experience = long_cv.experience * 8
    tex_sidebar = render_cv_latex(
        long_cv,
        language="de",
        layout_options=LayoutStyleOptions(
            template_id="sidebar_modern",
            include_photo=False,
        ),
        has_photo=False,
    )
    sb_res = compile_latex_to_pdf(tex_sidebar)
    assert sb_res.success and sb_res.pdf_bytes is not None, sb_res.log
    sb_reader = PdfReader(io.BytesIO(sb_res.pdf_bytes))
    assert len(sb_reader.pages) >= 2
    assert len((sb_reader.pages[0].extract_text() or "").strip()) > 200
    assert len((sb_reader.pages[1].extract_text() or "").strip()) > 100


def test_ats_check_and_api_workflow(tmp_path: Path) -> None:
    store = LocalStore(data_dir=tmp_path, max_side_cvs=3)
    store.save_master_cv(_sample_cv())
    store.add_side_cv(SideCVCreate(label="Research CV", content="PyTorch, REST API, Docker"))

    app.dependency_overrides[get_store] = lambda: store
    app.dependency_overrides[get_gemini_service] = lambda: FakeGeminiService()

    try:
        client = TestClient(app)
        health = client.get("/api/health")
        assert health.status_code == 200
        assert health.json()["max_side_cvs"] == 3

        analyze = client.post(
            "/api/analyze",
            json={
                "job": {
                    "description": "Wir suchen einen Werkstudent Backend & AI mit Python, FastAPI, Docker, PostgreSQL und REST API Erfahrung.",
                    "role_title": "Werkstudent Backend & AI",
                    "company": "Muster GmbH",
                },
                "language_mode": "both",
            },
        )
        assert analyze.status_code == 200
        a_data = analyze.json()
        assert a_data["active_side_cvs_used"] == ["Research CV"]
        assert len(a_data["questions"]) == 1

        tailor = client.post(
            "/api/tailor",
            json={
                "application_id": a_data["application_id"],
                "job": {
                    "description": "Wir suchen einen Werkstudent Backend & AI mit Python, FastAPI, Docker, PostgreSQL und REST API Erfahrung.",
                    "role_title": "Werkstudent Backend & AI",
                    "company": "Muster GmbH",
                },
                "job_requirements": a_data["job_requirements"],
                "language_mode": "both",
                "answers": [
                    {
                        "question_id": "q1",
                        "question": "Have you used PostgreSQL?",
                        "answer": "Yes, built PostgreSQL schemas in a seminar project.",
                        "target_requirement": "PostgreSQL",
                    }
                ],
                "save_answers_to_memory": True,
                "baseline_ats_score": a_data["baseline_ats_score"],
            },
        )
        assert tailor.status_code == 200
        t_data = tailor.json()
        assert set(t_data["tailored_cvs"].keys()) == {"de", "en"}
        assert t_data["saved_memory_count"] == 1
        assert "de" in t_data["ats_reports"]
        assert "en" in t_data["ats_reports"]

        export_tex = client.post(
            "/api/export",
            json={
                "application_id": a_data["application_id"],
                "tailored_cvs": t_data["tailored_cvs"],
                "format": "tex",
                "language": "de",
            },
        )
        assert export_tex.status_code == 200
        assert r"\documentclass" in export_tex.text

        optimize = client.post(
            "/api/ats-optimize",
            json={
                "application_id": a_data["application_id"],
                "job_requirements": a_data["job_requirements"],
                "master_cv": _sample_cv().model_dump(),
                "tailored_cv": t_data["tailored_cvs"]["de"],
                "accepted_suggestion_ids": ["sug-1"],
                "all_suggestions": t_data["ats_reports"]["de"]["suggestions"],
                "baseline_score": a_data["baseline_ats_score"],
            },
        )
        assert optimize.status_code == 200
        opt_data = optimize.json()
        assert opt_data["ats_report"]["overall_score"] >= 0

        apps_list = client.get("/api/applications")
        assert apps_list.status_code == 200
        assert len(apps_list.json()) == 1

        patch_resp = client.patch(
            f"/api/applications/{a_data['application_id']}",
            json={"custom_title": "Pinned AI Role", "pinned": True},
        )
        assert patch_resp.status_code == 200
        assert patch_resp.json()["pinned"] is True
        assert patch_resp.json()["custom_title"] == "Pinned AI Role"

        del_resp = client.delete(f"/api/applications/{a_data['application_id']}")
        assert del_resp.status_code == 200
        assert client.get("/api/applications").json() == []

        logs_resp = client.get("/api/logs")
        assert logs_resp.status_code == 200
        assert isinstance(logs_resp.json(), list)

        tpl_resp = client.get("/api/templates")
        assert tpl_resp.status_code == 200
        assert any(t["id"] == "ats_classic" for t in tpl_resp.json())
    finally:
        app.dependency_overrides.clear()


def _make_png_bytes(size=(200, 260), mode="RGBA", color=(20, 90, 180, 0)) -> bytes:
    img = Image.new(mode, size, color)
    buf = io.BytesIO()
    img.save(buf, format="PNG")
    return buf.getvalue()


def test_photo_sanitizer_edge_cases() -> None:
    # 1. Transparent RGBA PNG flattened onto crisp white + cropped to 600x800 baseline JPEG
    rgba = Image.new("RGBA", (300, 400), (0, 0, 0, 0))
    for x in range(100, 200):
        for y in range(100, 300):
            rgba.putpixel((x, y), (30, 60, 120, 255))
    buf = io.BytesIO()
    rgba.save(buf, format="PNG")

    out_portrait = sanitize_and_normalize_photo(buf.getvalue(), aspect="portrait")
    out_img = Image.open(io.BytesIO(out_portrait))
    assert out_img.format == "JPEG"
    assert out_img.mode == "RGB"
    assert out_img.size == (600, 800)
    # Top-left transparent corner should be flattened to white
    r, g, b = out_img.getpixel((5, 5))
    assert r > 245 and g > 245 and b > 245
    assert len(out_img.getexif()) == 0

    # 2. Square aspect produces 600x600
    out_square = sanitize_and_normalize_photo(buf.getvalue(), aspect="square")
    sq_img = Image.open(io.BytesIO(out_square))
    assert sq_img.size == (600, 600)

    # 3. CMYK JPEG converted cleanly to RGB
    cmyk = Image.new("CMYK", (240, 320), (0, 50, 100, 0))
    cmyk_buf = io.BytesIO()
    cmyk.save(cmyk_buf, format="JPEG")
    out_cmyk = sanitize_and_normalize_photo(cmyk_buf.getvalue(), aspect="portrait")
    assert Image.open(io.BytesIO(out_cmyk)).mode == "RGB"

    # 4. EXIF Orientation=6 (rotated phone photo) auto-transposed upright & EXIF stripped
    phone = Image.new("RGB", (400, 300), (255, 255, 255))
    # Draw red bar on the left side (which becomes top after 90-deg CW rotation)
    for x in range(0, 80):
        for y in range(0, 300):
            phone.putpixel((x, y), (220, 20, 20))
    exif = phone.getexif()
    exif[274] = 6  # Orientation: Rotate 90 CW
    phone_buf = io.BytesIO()
    phone.save(phone_buf, format="JPEG", exif=exif)
    out_phone = sanitize_and_normalize_photo(phone_buf.getvalue(), aspect="square")
    phone_img = Image.open(io.BytesIO(out_phone))
    assert len(phone_img.getexif()) == 0
    # Top-center should now be reddish after auto-orientation
    tr, tg, tb = phone_img.getpixel((300, 20))
    assert tr > 180 and tg < 80

    # 5. Animated GIF extracts frame 0 cleanly
    f1 = Image.new("RGB", (180, 180), (10, 180, 40))
    f2 = Image.new("RGB", (180, 180), (200, 10, 10))
    gif_buf = io.BytesIO()
    f1.save(gif_buf, format="GIF", save_all=True, append_images=[f2])
    out_gif = sanitize_and_normalize_photo(gif_buf.getvalue(), aspect="square")
    gif_img = Image.open(io.BytesIO(out_gif))
    gr, gg, gb = gif_img.getpixel((300, 300))
    assert gg > 150 and gr < 60

    # 6. Rejection edge cases
    with pytest.raises(ValueError, match="empty"):
        sanitize_and_normalize_photo(b"")
    with pytest.raises(ValueError, match="10 MB"):
        sanitize_and_normalize_photo(b"x" * (MAX_PHOTO_BYTES + 1))
    with pytest.raises(ValueError, match="SVG/HTML"):
        sanitize_and_normalize_photo(b"<svg xmlns='http://www.w3.org/2000/svg'></svg>")
    with pytest.raises(ValueError, match="corrupted"):
        sanitize_and_normalize_photo(b"not-a-real-image-payload-12345")
    with pytest.raises(ValueError, match="too small"):
        sanitize_and_normalize_photo(_make_png_bytes(size=(32, 32), mode="RGB", color=(10, 20, 30)))


def test_all_four_overleaf_templates_and_photo_modes() -> None:
    cv = _sample_cv()
    template_ids = ["ats_classic", "jakes_resume", "german_moderncv", "sidebar_modern"]

    for tid in template_ids:
        for lang in ("de", "en"):
            for shape in ("rectangle", "rounded", "circle"):
                tex = render_cv_latex(
                    cv,
                    language=lang,
                    layout_options=LayoutStyleOptions(
                        template_id=tid,
                        accent_color="#0F5132",
                        include_photo=True,
                        photo_shape=shape,
                    ),
                    has_photo=True,
                )
                assert r"\documentclass" in tex
                assert "15, 81, 50" in tex  # #0F5132 RGB accent
                assert "Max Müller" in tex
                assert r"95\%" in tex  # escaped special char

                # Zero TikZ overhead in all templates (shapes are pre-masked in Pillow)
                assert r"\usepackage{tikz}" not in tex

                if tid == "jakes_resume":
                    assert "profile_photo.jpg" not in tex
                else:
                    assert r"\IfFileExists{profile_photo.jpg}" in tex

    # When user has uploaded a photo but explicitly disables Show Photo, no placeholder should appear
    tex_hidden = render_cv_latex(
        cv,
        language="de",
        german_options=GermanCVOptions(include_photo_placeholder=True),
        layout_options=LayoutStyleOptions(
            template_id="ats_classic",
            include_photo=False,
        ),
        has_photo=True,
    )
    assert "Bewerbungsfoto" not in tex_hidden
    assert "profile_photo.jpg" not in tex_hidden


def test_profile_photo_api_render_and_overleaf_zip_export(tmp_path: Path) -> None:
    store = LocalStore(data_dir=tmp_path, max_side_cvs=3)
    store.save_master_cv(_sample_cv())
    app.dependency_overrides[get_store] = lambda: store

    try:
        client = TestClient(app)

        # All 4 Overleaf templates exposed via /api/templates
        tpl_resp = client.get("/api/templates")
        assert tpl_resp.status_code == 200
        tpl_ids = [t["id"] for t in tpl_resp.json()]
        assert tpl_ids == ["ats_classic", "jakes_resume", "german_moderncv", "sidebar_modern"]

        # Initially no photo saved
        assert client.get("/api/profile").json()["has_photo"] is False
        assert client.get("/api/profile/photo").status_code == 404

        # Reject SVG upload with 400
        bad_resp = client.post(
            "/api/profile/photo",
            files={"file": ("avatar.svg", b"<svg></svg>", "image/svg+xml")},
            data={"aspect": "portrait"},
        )
        assert bad_resp.status_code == 400

        # Upload valid RGBA PNG photo
        png_bytes = _make_png_bytes(size=(240, 320), mode="RGBA", color=(40, 80, 140, 200))
        up_resp = client.post(
            "/api/profile/photo",
            files={"file": ("headshot.png", png_bytes, "image/png")},
            data={"aspect": "portrait"},
        )
        assert up_resp.status_code == 200, up_resp.text
        assert up_resp.json()["has_photo"] is True
        assert client.get("/api/profile").json()["has_photo"] is True

        # Fetch saved photo back as baseline JPEG
        photo_resp = client.get("/api/profile/photo")
        assert photo_resp.status_code == 200
        assert photo_resp.headers["content-type"].startswith("image/jpeg")
        assert Image.open(io.BytesIO(photo_resp.content)).size == (600, 800)

        # POST /api/render with german_moderncv + photo enabled
        tailored_de = TailoredCV(language="de", cv=_sample_cv(), changelog=["Init"])
        tailored_en = TailoredCV(language="en", cv=_sample_cv(), changelog=["Init"])
        render_resp = client.post(
            "/api/render",
            json={
                "tailored_cv": tailored_de.model_dump(),
                "layout_options": {
                    "template_id": "german_moderncv",
                    "accent_color": "#6B1D2F",
                    "include_photo": True,
                    "photo_shape": "rounded",
                },
            },
        )
        assert render_resp.status_code == 200, render_resp.text
        r_data = render_resp.json()
        assert r_data["template_id"] == "german_moderncv"
        assert r_data["photo_embedded"] is True
        assert "107, 29, 47" in r_data["latex_source"]  # #6B1D2F RGB
        assert r"\IfFileExists{profile_photo.jpg}" in r_data["latex_source"]

        # POST /api/export format=zip bundles profile_photo.jpg + cv_de.tex + cv_en.tex
        zip_resp = client.post(
            "/api/export",
            json={
                "tailored_cvs": {
                    "de": tailored_de.model_dump(),
                    "en": tailored_en.model_dump(),
                },
                "layout_options": {
                    "template_id": "sidebar_modern",
                    "accent_color": "#183A63",
                    "include_photo": True,
                    "photo_shape": "circle",
                },
                "format": "zip",
            },
        )
        assert zip_resp.status_code == 200, zip_resp.text
        with zipfile.ZipFile(io.BytesIO(zip_resp.content)) as zf:
            names = set(zf.namelist())
            assert "cv_de.tex" in names
            assert "cv_en.tex" in names
            assert "profile_photo.jpg" in names
            assert r"\IfFileExists{profile_photo.jpg}" in zf.read("cv_de.tex").decode("utf-8")

        # Delete photo
        del_resp = client.delete("/api/profile/photo")
        assert del_resp.status_code == 200
        assert del_resp.json()["has_photo"] is False
        assert client.get("/api/profile/photo").status_code == 404
    finally:
        app.dependency_overrides.clear()


def test_pillow_framed_photo_shapes_and_lru_pdf_cache(monkeypatch, tmp_path: Path) -> None:
    # 1. Pillow pre-masked photo framing (rectangle / rounded / circle) on white & sidebar bg
    base_jpg = sanitize_and_normalize_photo(
        _make_png_bytes(size=(300, 400), mode="RGB", color=(35, 75, 135)),
        aspect="portrait",
    )

    rect_bytes = render_framed_photo(
        base_jpg, shape="rectangle", accent_hex="#0F5132", bg_hex="#FFFFFF"
    )
    rect_img = Image.open(io.BytesIO(rect_bytes))
    assert rect_img.size == (600, 800)

    rounded_bytes = render_framed_photo(
        base_jpg, shape="rounded", accent_hex="#183A63", bg_hex="#FFFFFF"
    )
    rounded_img = Image.open(io.BytesIO(rounded_bytes))
    assert rounded_img.size == (600, 800)
    # Corner pixel outside rounded mask should match white background
    rr, rg, rb = rounded_img.getpixel((2, 2))
    assert rr > 240 and rg > 240 and rb > 240

    circle_bytes = render_framed_photo(
        base_jpg, shape="circle", accent_hex="#6B1D2F", bg_hex="#F3F6FA"
    )
    circle_img = Image.open(io.BytesIO(circle_bytes))
    assert circle_img.size == (600, 600)
    # Corner pixel outside circle mask should match sidebar tint (#F3F6FA -> 243, 246, 250)
    cr, cg, cb = circle_img.getpixel((2, 2))
    assert abs(cr - 243) <= 8 and abs(cg - 246) <= 8 and abs(cb - 250) <= 8

    # 2. LRU PDF compile cache avoids re-invoking subprocess on identical (tex, assets)
    clear_pdf_compile_cache()
    compile_calls = {"count": 0}

    class FakeProc:
        returncode = 0
        stdout = "ok"
        stderr = ""

    def fake_run(cmd, *args, cwd=None, **kwargs):
        compile_calls["count"] += 1
        assert cwd is not None
        (Path(cwd) / "cv.pdf").write_bytes(b"%PDF-1.4\n%fake-compiled\n%%EOF")
        return FakeProc()

    monkeypatch.setattr(
        "app.renderers.latex_renderer.find_latex_compiler",
        lambda: ("tectonic", "/usr/bin/fake-tectonic"),
    )
    monkeypatch.setattr("app.renderers.latex_renderer.subprocess.run", fake_run)

    r1 = compile_latex_to_pdf(r"\documentclass{article}\begin{document}Hi\end{document}", assets={"profile_photo.jpg": circle_bytes})
    assert r1.success and r1.cached is False
    assert compile_calls["count"] == 1

    r2 = compile_latex_to_pdf(r"\documentclass{article}\begin{document}Hi\end{document}", assets={"profile_photo.jpg": circle_bytes})
    assert r2.success and r2.cached is True
    assert compile_calls["count"] == 1

    # Different framed photo asset invalidates cache key cleanly
    r3 = compile_latex_to_pdf(r"\documentclass{article}\begin{document}Hi\end{document}", assets={"profile_photo.jpg": rounded_bytes})
    assert r3.success and r3.cached is False
    assert compile_calls["count"] == 2

    # 3. /api/export/compile-tex accepts layout_options and emits X-Compile-Cached header
    store = LocalStore(data_dir=tmp_path, max_side_cvs=3)
    store.save_profile_photo(base_jpg)
    app.dependency_overrides[get_store] = lambda: store
    try:
        client = TestClient(app)
        payload = {
            "language": "de",
            "latex_source": r"\documentclass{article}\begin{document}Test\end{document}",
            "layout_options": {
                "template_id": "sidebar_modern",
                "accent_color": "#6B1D2F",
                "include_photo": True,
                "photo_shape": "circle",
            },
        }
        res1 = client.post("/api/export/compile-tex", json=payload)
        assert res1.status_code == 200
        assert res1.headers.get("X-Compile-Cached") == "false"

        res2 = client.post("/api/export/compile-tex", json=payload)
        assert res2.status_code == 200
        assert res2.headers.get("X-Compile-Cached") == "true"
    finally:
        app.dependency_overrides.clear()
        clear_pdf_compile_cache()
