from __future__ import annotations

import io
from pathlib import Path

import pytest
from fastapi.testclient import TestClient
from pypdf import PdfReader

from app.api.deps import get_gemini_service, get_store
from app.main import app
from app.renderers.latex_renderer import (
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
    assert "Max" in extracted
    assert "FastAPI" in extracted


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
