<p align="center">
  <img src="./frontend/public/logo.svg" alt="Deutsch CV Tailor Logo" width="96" height="96" />
</p>

<h1 align="center">Deutsch CV Tailor</h1>

<p align="center">
  <a href="https://github.com/AnuragTimilsina/deutsch-cv-tailor/actions/workflows/ci.yml"><img src="https://github.com/AnuragTimilsina/deutsch-cv-tailor/actions/workflows/ci.yml/badge.svg" alt="CI" /></a>
  <a href="./LICENSE"><img src="https://img.shields.io/badge/License-MIT-blue.svg" alt="License: MIT" /></a>
</p>

An open-source AI CV tailoring studio and portable AI skill (`SKILL.md`) built for the German and international job markets.

Paste any job description, bring your **Master CV** plus up to **3 Side CVs**, answer targeted AI-generated gap-filling questions, edit and compile **ATS-friendly LaTeX CVs directly to PDF** in **German (*Lebenslauf*)**, **English**, or **Both**, and run a final **ATS Score Audit & User-Approved Optimization** loop.

---

## Features

- **Universal PDF & `.tex` Extraction Workbench:** Hybrid `pypdf` + Gemini multimodal document reader handles digital LaTeX/Word PDFs in ~2s and scanned/Canva/Figma PDFs visually, with split-screen source verification and inline editing for Contact, Experience, Education, Projects, Publications, Skills, Languages, and Hobbies.
- **Master CV + up to 3 Side CVs:** Keep one complete Master CV and attach up to 3 specialized Side CVs (e.g. Research CV, Backend CV, German *Lebenslauf*) for richer verified context.
- **German (`de`), English (`en`), or Both (`both`):** Generates a German *Lebenslauf* (with optional photo box, personal details, and `Ort, Datum` footer), an English ATS CV, or both in sync.
- **Interactive Gap-Filling Questionnaire & Editable Q&A Memory:** Identifies likely unmentioned experience vs. true gaps, asks 3–6 targeted questions, and remembers editable answers for future applications.
- **Direct LaTeX → PDF + VS Code-Style Editor:** Compiles locally via lightweight `tectonic` (or `pdflatex`/`xelatex`), opens **Full PDF Preview** by default, and includes a CodeMirror 6 LaTeX editor with syntax highlighting, live brace/environment linting, manual **Recompile**, and a full compiler error console with **Jump to Line**.
- **Final ATS Score Audit & Grounded Optimization:** Audits keyword coverage, semantic alignment, and `pypdf` PDF parseability, proposing user-approvable suggestions before re-compiling.
- **Application History & Live Diagnostics Log:** Pin, rename, and delete past applications in the sidebar, and inspect sanitized model fallbacks or compiler logs via the in-app **Diagnostics Log**.
- **Portable AI Skill (`SKILL.md`):** Standalone Python CLI (`scripts/tailor_cli.py`) so AI coding agents can run the workflow without starting the web servers.

---

## Prerequisites

- **Python 3.11+** (`python3 --version`)
- **Node.js 18+ & npm** (`node --version`)
- **Gemini API Key** — get a free key at [Google AI Studio](https://aistudio.google.com/apikey)
- **LaTeX Compiler** — installed automatically by `make setup` via lightweight `tectonic` (no multi-GB TeX Live required; also supports existing `pdflatex` / `xelatex` / `lualatex`)

---

## Step-by-Step Setup & Running Locally

### 1. Clone the Repository
```bash
git clone https://github.com/AnuragTimilsina/deutsch-cv-tailor.git
cd deutsch-cv-tailor
```

### 2. Install Everything (Recommended — One Command)
```bash
make setup
```
This creates a sibling Python virtual environment at `../.venv-deutsch-cv-tailor` (outside the Git repo), installs Python dependencies from `requirements.txt`, installs `tectonic` into the venv's `bin/`, and installs frontend npm packages.

<details>
<summary>Manual Setup (if you don't have <code>make</code>, e.g. Windows)</summary>

```bash
# 1. Create a sibling Python virtual environment
python3 -m venv ../.venv-deutsch-cv-tailor

# 2. Install Python dependencies
# macOS / Linux:
../.venv-deutsch-cv-tailor/bin/pip install -r requirements.txt
# Windows (PowerShell):
..\.venv-deutsch-cv-tailor\Scripts\pip install -r requirements.txt

# 3. Install lightweight LaTeX compiler (macOS / Linux)
./scripts/setup_latex.sh
# Windows: install tectonic (https://tectonic-typesetting.github.io) or MiKTeX / TeX Live

# 4. Install frontend dependencies
cd frontend && npm install
```

</details>

### 3. Configure Your Gemini API Key
```bash
cp backend/.env.example backend/.env
```
Open `backend/.env` and add your key:
```env
GEMINI_API_KEY=your_api_key_here
GEMINI_MODEL=gemini-3.5-flash-lite
```
> **Tip:** You can also skip editing `.env` and enter your key per browser session in the **Settings & API Key** modal in the UI. `gemini-3.5-flash-lite` works on Free Tier out of the box and automatically serves as a fast fallback if a Paid-tier model hits rate limits.

### 4. Start the App (One Command)

**Option A — End Users (Single Server, Recommended):**
```bash
make start
```
Builds the React app (if needed) and serves both the UI and FastAPI API together at **[http://127.0.0.1:8000](http://127.0.0.1:8000)**.

**Option B — Contributors (Hot-Reload Dev Mode):**
```bash
make dev
```
Starts both FastAPI (`http://127.0.0.1:8000`) and Vite (`http://localhost:5173`) in one terminal, and cleanly stops both on `Ctrl+C`. Open **[http://localhost:5173](http://localhost:5173)** in your browser.

*(Or run them separately with `make dev-backend` and `make dev-frontend`.)*

### 5. Try With Demo Data (Optional)
Don't want to upload your own CV yet? Use the anonymized demo files in [`examples/`](./examples/):
- [`examples/sample_master_cv.json`](./examples/sample_master_cv.json)
- [`examples/sample_jd_de.txt`](./examples/sample_jd_de.txt)

---

## Standalone Skill CLI (Optional)

Run the full workflow directly from your terminal or an AI coding agent without starting the web servers:
```bash
make status
../.venv-deutsch-cv-tailor/bin/python scripts/tailor_cli.py --help
```

---

## Troubleshooting

| Issue | Fix |
|---|---|
| `GEMINI_API_KEY is not configured` | Add your key to `backend/.env` or open **Settings & API Key** in the UI. |
| `429 Rate limit exceeded` on Free Tier | Switch model to `gemini-3.5-flash-lite` in `backend/.env` or Settings (auto-fallback handles this automatically). |
| PDF compilation unavailable | Run `./scripts/setup_latex.sh` (or install `tectonic` / `texlive`) and restart `make dev-backend`. Note: `tectonic` downloads its TeX bundle once on the first compile, then works offline. |
| Need exact error details | Click **Diagnostics Log** in the top bar of the UI to inspect sanitized backend & AI events. |

---

## Architecture & Contributing

- **Pluggable LLM Providers:** Implement `LLMProvider` in [`backend/app/services/llm/base.py`](./backend/app/services/llm/base.py) to add Ollama, OpenAI, or Anthropic.
- **Pluggable LaTeX Templates:** Register new templates in [`backend/app/renderers/template_registry.py`](./backend/app/renderers/template_registry.py) (`GET /api/templates`).
- **Tests & Build:** Run `make test` (`pytest`) and `make build` (`tsc -b && vite build`).

See [CONTRIBUTING.md](./CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) for contributor guidelines.

## License
MIT — see [LICENSE](./LICENSE).
