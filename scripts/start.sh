#!/usr/bin/env bash
set -euo pipefail

# Single-server launcher for end users:
# Rebuilds frontend/dist when missing, when frontend sources are newer than dist/index.html,
# or when --build is passed; then serves React + FastAPI at http://127.0.0.1:8000.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
VENV_DIR="${VENV:-$(cd "${REPO_ROOT}/.." && pwd)/.venv-deutsch-cv-tailor}"
UVICORN="${VENV_DIR}/bin/uvicorn"
PORT="${PORT:-8000}"

if [[ ! -x "${UVICORN}" ]]; then
  echo "Virtual environment not found at ${VENV_DIR}. Run 'make setup' first." >&2
  exit 1
fi

if command -v lsof >/dev/null 2>&1 && lsof -iTCP:"${PORT}" -sTCP:LISTEN -t >/dev/null 2>&1; then
  echo "Port ${PORT} is already in use. Set PORT=8001 or stop the existing server." >&2
  exit 1
fi

DIST_INDEX="${REPO_ROOT}/frontend/dist/index.html"
NEEDS_BUILD=0
if [[ ! -f "${DIST_INDEX}" || "${1:-}" == "--build" ]]; then
  NEEDS_BUILD=1
elif [[ -n "$(find "${REPO_ROOT}/frontend/src" "${REPO_ROOT}/frontend/index.html" -newer "${DIST_INDEX}" 2>/dev/null | head -n 1)" ]]; then
  NEEDS_BUILD=1
fi

if [[ "${NEEDS_BUILD}" == "1" ]]; then
  if [[ ! -d "${REPO_ROOT}/frontend/node_modules" ]]; then
    echo "Frontend dependencies missing. Run 'make setup-frontend' first." >&2
    exit 1
  fi
  echo "Building React frontend..."
  (cd "${REPO_ROOT}/frontend" && npm run build)
fi

echo "Starting Deutsch CV Tailor at http://127.0.0.1:${PORT} (Press Ctrl+C to stop)"
cd "${REPO_ROOT}/backend"
exec "${UVICORN}" app.main:app --host 127.0.0.1 --port "${PORT}"
