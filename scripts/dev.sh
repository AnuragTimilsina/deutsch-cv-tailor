#!/usr/bin/env bash
set -euo pipefail

# Single-terminal hot-reload dev launcher for contributors:
# Starts FastAPI (uvicorn --reload on :8000) and Vite (:5173) together,
# and cleanly stops both processes on Ctrl+C.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
VENV_DIR="${VENV:-$(cd "${REPO_ROOT}/.." && pwd)/.venv-deutsch-cv-tailor}"
UVICORN="${VENV_DIR}/bin/uvicorn"

if [[ ! -x "${UVICORN}" ]]; then
  echo "Virtual environment not found at ${VENV_DIR}. Run 'make setup' first."
  exit 1
fi

cleanup() {
  echo ""
  echo "Stopping backend and frontend servers..."
  kill 0 2>/dev/null || true
}
trap cleanup INT TERM EXIT

echo "Starting FastAPI backend -> http://127.0.0.1:8000"
(cd "${REPO_ROOT}/backend" && "${UVICORN}" app.main:app --reload --port 8000) &

echo "Starting React Vite dev server -> http://localhost:5173"
(cd "${REPO_ROOT}/frontend" && npm run dev) &

wait
