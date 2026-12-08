#!/usr/bin/env bash
set -euo pipefail

# Installs a pinned release of the lightweight Tectonic LaTeX engine (macOS & Linux)
# directly from official GitHub release archives (avoiding unpinned curl | sh).
# On Windows, install Tectonic from https://tectonic-typesetting.github.io or MiKTeX / TeX Live.

TECTONIC_VERSION="0.15.0"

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

OS="$(uname -s)"
ARCH="$(uname -m)"
ASSET=""
case "${OS}:${ARCH}" in
  Linux:x86_64)
    ASSET="tectonic-${TECTONIC_VERSION}-x86_64-unknown-linux-gnu.tar.gz"
    ;;
  Linux:aarch64|Linux:arm64)
    ASSET="tectonic-${TECTONIC_VERSION}-aarch64-unknown-linux-musl.tar.gz"
    ;;
  Darwin:arm64|Darwin:aarch64)
    ASSET="tectonic-${TECTONIC_VERSION}-aarch64-apple-darwin.tar.gz"
    ;;
  Darwin:x86_64)
    ASSET="tectonic-${TECTONIC_VERSION}-x86_64-apple-darwin.tar.gz"
    ;;
  *)
    echo "Unsupported OS/arch (${OS}/${ARCH}) for automated tectonic download." >&2
    echo "Install Tectonic manually (https://tectonic-typesetting.github.io) or TeX Live / MiKTeX." >&2
    exit 1
    ;;
esac

URL="https://github.com/tectonic-typesetting/tectonic/releases/download/tectonic%40${TECTONIC_VERSION}/${ASSET}"
mkdir -p "${TARGET_DIR}"

TMPDIR_WORK="$(mktemp -d)"
trap 'rm -rf "${TMPDIR_WORK}"' EXIT

echo "Downloading pinned Tectonic v${TECTONIC_VERSION} (${ASSET})..."
curl --proto '=https' --tlsv1.2 -fsSL -o "${TMPDIR_WORK}/${ASSET}" "${URL}"
tar -xzf "${TMPDIR_WORK}/${ASSET}" -C "${TMPDIR_WORK}" tectonic
mv "${TMPDIR_WORK}/tectonic" "${TARGET_DIR}/tectonic"
chmod +x "${TARGET_DIR}/tectonic"
echo "Installed tectonic v${TECTONIC_VERSION} at ${TARGET_DIR}/tectonic"
