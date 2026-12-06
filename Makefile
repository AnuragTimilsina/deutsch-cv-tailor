VENV ?= ../.venv-deutsch-cv-tailor
PYTHON := $(VENV)/bin/python
PIP := $(VENV)/bin/pip
PYTEST := $(VENV)/bin/pytest
UVICORN := $(VENV)/bin/uvicorn

.PHONY: setup setup-venv setup-latex setup-frontend dev-backend dev-frontend test build status

setup: setup-venv setup-latex setup-frontend

setup-venv:
	@if [ ! -d "$(VENV)" ]; then python3 -m venv "$(VENV)"; fi
	$(PIP) install -r requirements.txt

setup-latex:
	./scripts/setup_latex.sh

setup-frontend:
	cd frontend && npm install

dev-backend:
	cd backend && ../$(UVICORN) app.main:app --reload --port 8000

dev-frontend:
	cd frontend && npm run dev

test:
	cd backend && ../$(PYTEST) -v app/tests/

build:
	cd frontend && npm run build

status:
	$(PYTHON) scripts/tailor_cli.py status
