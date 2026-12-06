# Contributing to Deutsch CV Tailor

Thank you for your interest in contributing to **Deutsch CV Tailor**! Whether you want to add a new LaTeX template, integrate a local LLM provider (like Ollama), improve German ATS rules, or polish the React UI, your PRs are welcome.

## Quick Local Setup

```bash
# 1. Fork and clone the repository
git clone git@github.com:AnuragTimilsina/deutsch-cv-tailor.git
cd deutsch-cv-tailor

# 2. Create sibling Python venv, install Python & npm deps, and install Tectonic
make setup

# 3. Configure Gemini API key (optional for running unit tests)
cp backend/.env.example backend/.env
```

## Running Tests & Builds

```bash
make test     # Runs backend pytest suite
make build    # Runs frontend TypeScript check + Vite build
```

## Good First Issues & Extension Points

1. **Add a new LaTeX CV Template** — Add a folder under `backend/app/renderers/templates/<template_id>/` containing `cv_de.tex.j2` and `cv_en.tex.j2`, and register it in `backend/app/renderers/template_registry.py`.
2. **Add a new LLM Provider (Ollama, OpenAI, Anthropic)** — Implement the `LLMProvider` Protocol in `backend/app/services/llm/base.py`.
3. **Improve German ATS Heuristics** — Enhance keyword/synonym matching and DACH CV checks in `backend/app/services/ats_scorer.py`.

## Pull Request Guidelines

- Keep PRs focused and atomic with clear commit messages (`feat(...)`, `fix(...)`, `docs(...)`, `refactor(...)`).
- Never commit personal CVs, `.pdf` exports, `data/`, or `.env` files (these are blocked by `.gitignore`).
- Include or update tests in `backend/app/tests/` for any backend behavior changes.
- Ensure both `make test` and `make build` pass before opening a PR.
