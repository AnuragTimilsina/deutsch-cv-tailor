VENV ?= ../.venv-deutsch-cv-tailor
VENV_ABS := $(abspath $(VENV))
PYTHON := $(VENV_ABS)/bin/python
PIP := $(VENV_ABS)/bin/pip
PYTEST := $(VENV_ABS)/bin/pytest
RUFF := $(VENV_ABS)/bin/ruff
UVICORN := $(VENV_ABS)/bin/uvicorn

.PHONY: setup setup-venv setup-latex setup-frontend start dev dev-backend dev-frontend test lint build status

setup: setup-venv setup-latex setup-frontend build

setup-venv:
	@python3 -c 'import sys; assert sys.version_info >= (3, 11), f"Python 3.11+ required, found {sys.version}"'
	@if [ ! -d "$(VENV_ABS)" ]; then python3 -m venv "$(VENV_ABS)"; fi
	"$(PIP)" install -r requirements.txt

setup-latex:
	./scripts/setup_latex.sh "$(VENV_ABS)/bin"

setup-frontend:
	@if [ -f frontend/package-lock.json ]; then cd frontend && npm ci; else cd frontend && npm install; fi

# Single-command production-style launcher (serves React + FastAPI at http://127.0.0.1:8000)
start:
	./scripts/start.sh

# Single-terminal hot-reload dev launcher (FastAPI :8000 + Vite :5173)
dev:
	./scripts/dev.sh

dev-backend:
	cd backend && "$(UVICORN)" app.main:app --reload --host 127.0.0.1 --port 8000

dev-frontend:
	cd frontend && npm run dev

test:
	cd backend && "$(PYTEST)" -v app/tests/

lint:
	"$(RUFF)" check backend/app scripts/tailor_cli.py
	cd frontend && npm run typecheck

build:
	cd frontend && npm run build

status:
	"$(PYTHON)" scripts/tailor_cli.py status
