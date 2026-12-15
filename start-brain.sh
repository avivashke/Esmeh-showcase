#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")"

echo "========================================================"
echo "  Esmeh Local Brain - Boyka Sofa Guardian"
echo "========================================================"

if [ ! -x "brain/.venv/bin/python3" ]; then
  echo "[1/4] Creating Python virtual environment..."
  python3 -m venv brain/.venv
fi

echo "[2/4] Installing / verifying Python AI dependencies..."
brain/.venv/bin/pip install -q --upgrade pip
brain/.venv/bin/pip install -q -r brain/requirements.txt

if [ ! -f "dist/index.html" ] && command -v npm >/dev/null 2>&1; then
  echo "[3/4] Building Esmeh frontend..."
  npm install
  npm run build
fi

export ESMEH_PORT="${ESMEH_PORT:-8000}"
export ESMEH_TUNNEL="${ESMEH_TUNNEL:-1}"

echo "[4/4] Starting Esmeh Local Brain on http://127.0.0.1:${ESMEH_PORT}/brain-pc ..."
exec brain/.venv/bin/python3 -m uvicorn brain.server:app --host 127.0.0.1 --port "${ESMEH_PORT}"
