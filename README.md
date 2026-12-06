# Deutsch CV Tailor

[![CI](https://github.com/AnuragTimilsina/deutsch-cv-tailor/actions/workflows/ci.yml/badge.svg)](https://github.com/AnuragTimilsina/deutsch-cv-tailor/actions/workflows/ci.yml)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](./LICENSE)

An open-source AI CV tailoring studio and portable AI skill (`SKILL.md`) built for the German and international job markets.

Paste any job description, bring your **Master CV** plus up to **3 Side CVs** for richer verified context, answer targeted AI-generated gap-filling questions, edit and compile **ATS-friendly LaTeX CVs directly to PDF** in **German (*Lebenslauf*)**, **English**, or **Both**, and run a final **ATS Score Audit & User-Approved Optimization** loop.

## Key Features
- **Universal PDF & `.tex` Extraction Workbench:** Hybrid `pypdf` + Gemini multimodal document reader handles digital LaTeX/Word PDFs in ~2s and scanned/Canva/Figma PDFs visually, with a split-screen source-to-cards verifier covering Contact, Experience, Education, Projects, Publications, Skills, Languages, and Hobbies.
- **Master CV + up to 3 Side CVs:** Attach specialized Side CVs (e.g., Research CV, Backend CV, German CV) that automatically enrich gap analysis and grounded tailoring.
- **German (`de`), English (`en`), or Both (`both`):** Generates a German *Lebenslauf* (with optional photo box, personal details, and `Ort, Datum` footer), an English ATS CV, or both in sync.
- **AI Gap-Filling Questionnaire & Q&A Memory:** Identifies likely unmentioned experience vs. true gaps, asks 3–6 targeted questions, and optionally remembers your answers for future applications.
- **Direct LaTeX → PDF + Inline Split Editor:** Single-column ATS LaTeX templates (`cv_de.tex.j2`, `cv_en.tex.j2`) compiled locally via lightweight `tectonic`, with an inline **Edit** mode opening a side-by-side editor & manual **Recompile** PDF preview.
- **Final ATS Score Audit & Grounded Optimization:** Audits keyword coverage, semantic alignment, and `pypdf` PDF parseability, proposing user-approvable suggestions before re-compiling.
- **Live Diagnostics Log:** Sanitized backend + in-app Diagnostics Log (`GET /api/logs`) showing model fallbacks, PDF extraction mode, and LaTeX compiler messages.
- **Portable AI Skill (`SKILL.md`):** Standalone Python CLI (`scripts/tailor_cli.py`) so AI coding agents can run the entire workflow without starting the web servers.

## Quick Start

```bash
# 1. One-command setup (creates sibling ../.venv-deutsch-cv-tailor, installs Python deps, Tectonic, and npm packages)
make setup

# 2. Configure your Gemini API key (or enter it per session in the UI Settings modal)
cp backend/.env.example backend/.env
# Edit backend/.env and set GEMINI_API_KEY=...

# 3. Run Backend (Terminal 1) & Frontend (Terminal 2)
make dev-backend
make dev-frontend
```

Try it immediately with the anonymized demo fixtures in [`examples/`](./examples/) (`sample_master_cv.json` and `sample_jd_de.txt`).

## Architecture & Extension Points

- **Pluggable LLM Providers:** Implement the `LLMProvider` protocol in [`backend/app/services/llm/base.py`](./backend/app/services/llm/base.py) to add Ollama, OpenAI, or Anthropic.
- **Pluggable LaTeX Templates:** Register new templates in [`backend/app/renderers/template_registry.py`](./backend/app/renderers/template_registry.py) (exposed via `GET /api/templates`).
- **Standalone Skill CLI:** Run `make status` or `python scripts/tailor_cli.py --help`.

## Testing & Contributing

```bash
make test    # Backend pytest suite
make build   # Frontend TypeScript + Vite production build
```

See [CONTRIBUTING.md](./CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) for guidelines and good first issues.

## License
MIT — see [LICENSE](./LICENSE).
