#!/usr/bin/env bash
set -euo pipefail

# Installs the lightweight Tectonic LaTeX engine directly into the sibling venv bin/
# (or a specified target directory) so Deutsch CV Tailor can compile LaTeX -> PDF
# directly without requiring a multi-GB system TeX Live installation.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd "${SCRIPT_DIR}/.." && pwd)"
SIBLING_VENV_BIN="$(cd "${REPO_ROOT}/.." && pwd)/.venv-deutsch-cv-tailor/bin"

TARGET_DIR="${1:-}"
if [[ -z "${TARGET_DIR}" ]]; then
  if [[ -d "${SIBLING_VENV_BIN}" ]]; then
    TARGET_DIR="${SIBLING_VENV_BIN}"
  else
    TARGET_DIR="${HOME}/.local/bin"
  fi
fi

if [[ -x "${TARGET_DIR}/tectonic" ]]; then
  echo "tectonic already installed at: ${TARGET_DIR}/tectonic"
  exit 0
fi

if command -v tectonic >/dev/null 2>&1; then
  echo "tectonic already installed at: $(command -v tectonic)"
  exit 0
fi

mkdir -p "${TARGET_DIR}"

echo "Installing tectonic standalone binary into ${TARGET_DIR}..."
(cd "${TARGET_DIR}" && curl --proto '=https' --tlsv1.2 -fsSL https://drop-sh.fullyjustified.net | sh)
chmod +x "${TARGET_DIR}/tectonic"
echo "Installed tectonic at ${TARGET_DIR}/tectonic"
