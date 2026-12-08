#!/usr/bin/env bash
set -euo pipefail

# Single-terminal hot-reload dev launcher for contributors:
# Starts FastAPI (uvicorn --reload on :8000) and Vite (:5173) together,
# tracks child PIDs explicitly (never signaling the parent make group),
# and stops both cleanly if either exits or on Ctrl+C.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
VENV_DIR="${VENV:-$(cd "${REPO_ROOT}/.." && pwd)/.venv-deutsch-cv-tailor}"
UVICORN="${VENV_DIR}/bin/uvicorn"

if [[ ! -x "${UVICORN}" ]]; then
  echo "Virtual environment not found at ${VENV_DIR}. Run 'make setup' first." >&2
  exit 1
fi

if [[ ! -d "${REPO_ROOT}/frontend/node_modules" ]]; then
  echo "Frontend dependencies missing. Run 'make setup-frontend' first." >&2
  exit 1
fi

check_port_free() {
  local port="$1"
  if command -v lsof >/dev/null 2>&1 && lsof -iTCP:"${port}" -sTCP:LISTEN -t >/dev/null 2>&1; then
    echo "Port ${port} is already in use. Stop the existing process before running 'make dev'." >&2
    exit 1
  fi
}

check_port_free 8000
check_port_free 5173

BACKEND_PID=""
FRONTEND_PID=""

cleanup() {
  trap - INT TERM EXIT
  echo ""
  echo "Stopping backend and frontend servers..."
  if [[ -n "${BACKEND_PID}" ]] && kill -0 "${BACKEND_PID}" 2>/dev/null; then
    kill "${BACKEND_PID}" 2>/dev/null || true
  fi
  if [[ -n "${FRONTEND_PID}" ]] && kill -0 "${FRONTEND_PID}" 2>/dev/null; then
    kill "${FRONTEND_PID}" 2>/dev/null || true
  fi
  wait 2>/dev/null || true
}
trap cleanup INT TERM EXIT

echo "Starting FastAPI backend -> http://127.0.0.1:8000"
(cd "${REPO_ROOT}/backend" && exec "${UVICORN}" app.main:app --reload --host 127.0.0.1 --port 8000) &
BACKEND_PID=$!

echo "Starting React Vite dev server -> http://localhost:5173"
(cd "${REPO_ROOT}/frontend" && exec npm run dev) &
FRONTEND_PID=$!

# Monitor both children so if either crashes, the other shuts down cleanly
while kill -0 "${BACKEND_PID}" 2>/dev/null && kill -0 "${FRONTEND_PID}" 2>/dev/null; do
  sleep 1
done

echo "A dev server exited unexpectedly; shutting down..." >&2
exit 1
