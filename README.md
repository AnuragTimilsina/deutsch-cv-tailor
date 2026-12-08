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

- **Universal PDF & `.tex` Extraction Workbench:** Hybrid local `pypdf` + Gemini multimodal document reader handles digital LaTeX/Word PDFs locally via `pypdf` and falls back to Gemini visual extraction for scanned/Canva/Figma PDFs, with split-screen source verification and inline editing for Contact, Experience, Education, Projects, Publications, Skills, Languages, and Hobbies.
- **Master CV + up to 3 Side CVs:** Keep one complete Master CV and attach up to 3 specialized Side CVs (e.g. Research CV, Backend CV, German *Lebenslauf*) for richer verified context.
- **German (`de`), English (`en`), or Both (`both`):** Generates a German *Lebenslauf* (with optional photo box, personal details, and `Ort, Datum` footer), an English ATS CV, or both in parallel.
- **Interactive Gap-Filling Questionnaire & Editable Q&A Memory:** Identifies likely unmentioned experience vs. true gaps, asks 3–6 targeted questions, and remembers editable answers for future applications.
- **4 Overleaf-Style LaTeX CV Templates & Accent Themes:** Switch layouts and 5 curated accent colors live on Step 4 without re-running AI — **ATS Classic**, **Jake's Resume**, **German ModernCV**, and **Modern Sidebar (AltaCV)** — all available in both German and English and ready for 1-click **Overleaf Bundle (`.zip`)** upload.
- **CV Photo Studio & Edge-Case Sanitizer:** Upload and frame your portrait with an interactive drag-and-zoom cropper (`3:4 Portrait` or `1:1 Square`) from Step 1 or Step 4. Stored locally in gitignored `data/profile_photo.jpg` (never sent to Gemini) with EXIF auto-rotation, RGBA transparency flattening, CMYK/ICC-to-sRGB conversion, 16-bit scaling, EXIF/GPS stripping, and Pillow pre-masked **Rectangle / Rounded / Circle** frames (zero TikZ overhead).
- **Fast Direct LaTeX → PDF + VS Code-Style Editor:** Compiles locally via lightweight `tectonic` (or `xelatex`/`pdflatex`) — typically **~0.3s** after initial bundle warmup and instant on LRU cache hits — with an inline compile progress bar + **Cancel**, **Full PDF Preview** by default, a Split-Screen CodeMirror 6 LaTeX editor with syntax highlighting, live brace/environment linting, live layout/photo sync, and a compiler error console with **Jump to Line**.
- **ATS Heuristic Audit & Grounded Optimization:** Audits token-aware keyword coverage (with German umlaut folding), template layout compliance, `pypdf` text extraction, and LLM semantic alignment, proposing user-approvable suggestions before re-compiling. Post-generation entity grounding checks flag any unverified company or institution names in the changelog for human review. (Note: this is a practical self-audit heuristic, not a simulation of proprietary vendor ATS products.)
- **Application History & Live Diagnostics Log:** Pin, rename, and delete past applications in the sidebar, and inspect secret-redacted model fallbacks or compiler events via the in-app **Diagnostics Log**.
- **Portable AI Skill (`SKILL.md`):** Standalone Python CLI (`scripts/tailor_cli.py`) so AI coding agents can run the full workflow (`status`, `import-master`, `add-side-cv`, `analyze`, `tailor`, `ats-check`, `optimize`) without starting the web servers.

### Overleaf-Ready CV Templates

| Template | Layout | ATS | Photo Support | Best For |
|---|---|---|---|---|
| **ATS Classic** | Single-column, crisp ruled headings | ✅ ATS | Optional (`Rectangle` / `Rounded` / `Circle`) | General Germany & International roles |
| **Jake's Resume** | Dense 1-page small-caps layout | ✅ ATS | Photo-free (preserves saved photo) | Tech, Big Tech, CS/ML & Startups |
| **German ModernCV** | DACH left-date column & colored bars | ✅ ATS | Optional (`Rectangle` / `Rounded` / `Circle`) | German *Mittelstand* & Corporate roles |
| **Modern Sidebar** | 2-column tinted sidebar on page 1, clean multi-page overflow | 2-Col | Optional (great with `Circle` / `Rounded`) | Design-Forward & Startup roles |

> **Overleaf Export Safety:** All photo-capable templates wrap `\includegraphics` in `\IfFileExists{profile_photo.jpg}` so standalone `.tex` downloads always compile cleanly, while **Overleaf Bundle (`.zip`)** automatically packages `cv_*.tex`, compiled `.pdf` files, and the framed `profile_photo.jpg` together.

---

## Privacy, Security & Data Flow

**Local Storage, Cloud Gemini Inference:**
- **What stays strictly on your machine:** Your Master CV JSON, Side CVs, Q&A memory, application history, profile photo, rendered `.tex` files, and compiled PDFs are stored locally under `DATA_DIR` (defaults to gitignored `data/`, written atomically with `0700` directory / `0600` file permissions). Photo processing and LaTeX → PDF compilation happen 100% locally.
- **What is sent to the Google Gemini API:** Using your own `GEMINI_API_KEY`, the backend sends your CV text, active Side CV text, pasted job descriptions, and Q&A answers to Google's Gemini API for structuring, gap analysis, tailoring, and semantic ATS feedback. If you upload a **scanned or image-only PDF** where local `pypdf` extracts fewer than 120 characters, that PDF is sent as base64 to Gemini's multimodal endpoint for OCR/structuring. Your profile photo (`profile_photo.jpg`) is never uploaded to Gemini.
- **Localhost Hardening:** The FastAPI backend binds to `127.0.0.1` by default, enforces Host-header and CSRF/Origin checks, sandboxes LaTeX compilation (`-no-shell-escape`, `openin_any=p`/`openout_any=p`, static macro allowlist, no `lualatex`), redacts API keys and local paths in logs, and supports an optional `APP_API_TOKEN` plus moving `DATA_DIR` outside the repo in `backend/.env`.

---

## Prerequisites

- **Python 3.11+** (`python3 --version`)
- **Node.js 18+ & npm** (`node --version`)
- **Gemini API Key** — get a free key at [Google AI Studio](https://aistudio.google.com/apikey)
- **LaTeX Compiler** — installed automatically on macOS/Linux by `make setup` via a pinned `tectonic` release (no multi-GB TeX Live required; also supports existing `xelatex` or `pdflatex`). On Windows, install [Tectonic](https://tectonic-typesetting.github.io) or MiKTeX/TeX Live directly.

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
# Optional: move PII storage outside the git working tree
# DATA_DIR=~/.local/share/deutsch-cv-tailor
# Optional: require a shared secret token on all /api/* requests
# APP_API_TOKEN=replace-with-random-secret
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
| PDF compilation unavailable | Run `./scripts/setup_latex.sh` (macOS/Linux; installs pinned Tectonic `v0.15.0`) or install `tectonic` / TeX Live / MiKTeX, then restart the backend. Note: `tectonic` downloads required TeX packages on first use and caches them locally for offline reuse; adding brand-new packages in the editor requires network access once. |
| Need exact error details | Click **Diagnostics Log** in the top bar of the UI to inspect secret-redacted backend & AI events. |

---

## Architecture & Contributing

- **Pluggable LLM Providers:** Implement `LLMProvider` in [`backend/app/services/llm/base.py`](./backend/app/services/llm/base.py) and wire it in `get_llm_provider()` inside [`backend/app/api/deps.py`](./backend/app/api/deps.py) to add Ollama, OpenAI, or Anthropic.
- **Pluggable LaTeX Templates:** Add templates under [`backend/app/renderers/templates/`](./backend/app/renderers/templates/) and register them in [`backend/app/renderers/template_registry.py`](./backend/app/renderers/template_registry.py) (`GET /api/templates`).
- **Tests, Lint & Build:** Run `make test` (`pytest`), `make lint` (`ruff` + `tsc -b`), and `make build` (`tsc -b && vite build`).

See [CONTRIBUTING.md](./CONTRIBUTING.md) and [CODE_OF_CONDUCT.md](./CODE_OF_CONDUCT.md) for contributor guidelines.

## License
MIT — see [LICENSE](./LICENSE).
