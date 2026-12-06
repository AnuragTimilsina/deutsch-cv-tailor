# Deutsch CV Tailor

An open-source AI CV tailoring studio and portable AI skill (`SKILL.md`) built for the German and international job markets.

Paste any job description, bring your **Master CV** plus up to **3 Side CVs** for richer verified context, answer targeted AI-generated gap-filling questions, compile **ATS-friendly LaTeX CVs directly to PDF** in **German (*Lebenslauf*)**, **English**, or **Both**, and run a final **ATS Score Check & User-Approved Optimization** loop.

## Key Features
- **Paste-Based Job Description Input:** No fragile scraping—paste any German or English job posting directly.
- **German (`de`), English (`en`), or Both (`both`):** Generate a German *Lebenslauf* (with optional photo box, personal details, and `Ort, Datum` footer), an English ATS CV, or both consistently from the same verified facts.
- **Master CV + up to 3 Side CVs:** Import your Master CV from `.pdf` or `.tex`, and attach up to 3 specialized Side CVs (e.g., Research CV, Backend CV, German CV) so gap analysis and tailoring leverage all of your verified experience.
- **AI Gap-Filling Questionnaire & Q&A Memory:** Identifies likely unmentioned experience vs. true gaps, asks 3–6 targeted questions, and optionally remembers your answers for future applications.
- **Direct LaTeX → PDF Compilation:** Ships with clean single-column ATS LaTeX templates (`cv_de.tex.j2`, `cv_en.tex.j2`) and a lightweight `tectonic` installer (`scripts/setup_latex.sh`) so `.tex` compiles directly to `.pdf` locally.
- **Final ATS Score Check & Grounded Optimization:** Audits keyword coverage, semantic alignment, and real PDF text parseability (`pypdf`), then lets you approve or reject individual ATS improvement suggestions before re-compiling.
- **Portable AI Skill (`SKILL.md`):** Standalone Python CLI (`scripts/tailor_cli.py`) so AI coding agents can run the entire workflow without starting the web servers.

## Tech Stack
- **Frontend:** React + Vite + TypeScript (`frontend/`)
- **Backend:** FastAPI + Pydantic + Jinja2 + `pypdf` (`backend/`)
- **LLM:** Google Gemini API (`google-genai`, default `gemini-4-hydrogen`) via `backend/.env` or session Settings modal
- **PDF Engine:** LaTeX via `tectonic` (auto-fallback to `xelatex` / `pdflatex` / `lualatex`)

## Quick Start

### 1. Create a Sibling Virtual Environment & Install Dependencies
```bash
# From the parent directory of deutsch-cv-tailor/
python3 -m venv ../.venv-deutsch-cv-tailor
../.venv-deutsch-cv-tailor/bin/pip install -r requirements.txt
```

### 2. Install Lightweight LaTeX Compiler (`tectonic`)
```bash
./scripts/setup_latex.sh
```
This installs `tectonic` directly into `../.venv-deutsch-cv-tailor/bin/tectonic` (no multi-GB TeX Live required).

### 3. Configure Gemini API Key
```bash
cp backend/.env.example backend/.env
# Edit backend/.env and set GEMINI_API_KEY=...
```
*(Or enter your key per session in the React **Settings & API Key** modal.)*

### 4. Run Backend & Frontend
```bash
# Terminal 1 — FastAPI backend (http://127.0.0.1:8000)
cd backend
../../.venv-deutsch-cv-tailor/bin/uvicorn app.main:app --reload

# Terminal 2 — React frontend (http://localhost:5173)
cd frontend
npm install
npm run dev
```

### 5. Run Standalone Skill CLI (Optional)
```bash
../.venv-deutsch-cv-tailor/bin/python scripts/tailor_cli.py status
```

## Running Tests
```bash
../.venv-deutsch-cv-tailor/bin/pytest -v backend/app/tests/
cd frontend && npm run build
```

## License
MIT — see [LICENSE](./LICENSE).
