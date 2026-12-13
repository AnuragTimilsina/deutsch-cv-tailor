#!/usr/bin/env bash
set -euo pipefail

# Installs a pinned release of the lightweight Tectonic LaTeX engine (macOS & Linux)
# directly from official GitHub release archives (avoiding unpinned curl | sh).
# On Windows, install Tectonic from https://tectonic-typesetting.github.io or MiKTeX / TeX Live.
# Finally prewarms the Tectonic bundle cache with a minimal document using the
# packages the CV templates load, so the first runtime compile does not spend its
# timeout downloading support files.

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

TMPDIR_WORK=""
PREWARM_DIR=""
cleanup() {
  if [[ -n "${TMPDIR_WORK}" ]]; then rm -rf "${TMPDIR_WORK}"; fi
  if [[ -n "${PREWARM_DIR}" ]]; then rm -rf "${PREWARM_DIR}"; fi
}
trap cleanup EXIT

TECTONIC_BIN=""
if [[ -x "${TARGET_DIR}/tectonic" ]]; then
  TECTONIC_BIN="${TARGET_DIR}/tectonic"
  echo "tectonic already installed at: ${TECTONIC_BIN}"
elif command -v tectonic >/dev/null 2>&1; then
  TECTONIC_BIN="$(command -v tectonic)"
  echo "tectonic already installed at: ${TECTONIC_BIN}"
fi

if [[ -z "${TECTONIC_BIN}" ]]; then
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

  echo "Downloading pinned Tectonic v${TECTONIC_VERSION} (${ASSET})..."
  curl --proto '=https' --tlsv1.2 -fsSL -o "${TMPDIR_WORK}/${ASSET}" "${URL}"
  tar -xzf "${TMPDIR_WORK}/${ASSET}" -C "${TMPDIR_WORK}" tectonic
  mv "${TMPDIR_WORK}/tectonic" "${TARGET_DIR}/tectonic"
  chmod +x "${TARGET_DIR}/tectonic"
  TECTONIC_BIN="${TARGET_DIR}/tectonic"
  echo "Installed tectonic v${TECTONIC_VERSION} at ${TECTONIC_BIN}"
fi

PREWARM_DIR="$(mktemp -d)"
cat > "${PREWARM_DIR}/prewarm.tex" <<'TEX'
\documentclass[10pt,a4paper]{article}
\usepackage[T1]{fontenc}
\usepackage[utf8]{inputenc}
\usepackage[ngerman]{babel}
\usepackage[a4paper,left=1.15cm,right=1.15cm,top=1cm,bottom=1cm]{geometry}
\usepackage[hidelinks]{hyperref}
\usepackage{enumitem}
\usepackage{graphicx}
\usepackage{iftex}
\usepackage{titlesec}
\usepackage{xcolor}
\begin{document}
Hello.
\begin{itemize}[leftmargin=*]
\item Warm.
\end{itemize}
\end{document}
TEX
"${TECTONIC_BIN}" "${PREWARM_DIR}/prewarm.tex" --outdir "${PREWARM_DIR}"
echo "Prewarmed the Tectonic bundle cache."
