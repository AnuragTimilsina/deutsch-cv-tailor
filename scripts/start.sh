#!/usr/bin/env bash
set -euo pipefail

# Single-server launcher for end users:
# Builds frontend/dist if missing (or when --build is passed), then serves both
# the React UI and FastAPI backend together at http://127.0.0.1:8000.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
VENV_DIR="${VENV:-$(cd "${REPO_ROOT}/.." && pwd)/.venv-deutsch-cv-tailor}"
UVICORN="${VENV_DIR}/bin/uvicorn"
PORT="${PORT:-8000}"

if [[ ! -x "${UVICORN}" ]]; then
  echo "Virtual environment not found at ${VENV_DIR}. Run 'make setup' first."
  exit 1
fi

if [[ ! -f "${REPO_ROOT}/frontend/dist/index.html" || "${1:-}" == "--build" ]]; then
  echo "Building React frontend..."
  (cd "${REPO_ROOT}/frontend" && npm run build)
fi

echo "Starting Deutsch CV Tailor at http://127.0.0.1:${PORT} (Press Ctrl+C to stop)"
cd "${REPO_ROOT}/backend"
exec "${UVICORN}" app.main:app --host 127.0.0.1 --port "${PORT}"
