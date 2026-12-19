#!/usr/bin/env bash
set -euo pipefail

# One-file setup & build script for TurtleShell (macOS / Linux / Git Bash).
REPO_ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$REPO_ROOT"

step() { printf "\n\033[36m==> %s\033[0m\n" "$1"; }
require_cmd() {
  if ! command -v "$1" >/dev/null 2>&1; then
    printf "\033[31mERROR:\033[0m '%s' is not installed or not in PATH.\n  %s\n" "$1" "$2"
    exit 1
  fi
}

SKIP_TESTS=0
SKIP_BUILD=0
for arg in "$@"; do
  case "$arg" in
    --skip-tests) SKIP_TESTS=1 ;;
    --skip-frontend-build) SKIP_BUILD=1 ;;
  esac
done

echo "TurtleShell One-Command Setup & Build"
step "Checking prerequisites"
PYTHON_BIN="$(command -v python3 || command -v python || true)"
if [[ -z "$PYTHON_BIN" ]]; then
  echo "ERROR: python3/python is not installed or not in PATH."
  exit 1
fi
require_cmd node "Install Node.js 18+ from https://nodejs.org/."
require_cmd npm "npm ships with Node.js 18+ from https://nodejs.org/."
echo "  Python: $($PYTHON_BIN --version)"
echo "  Node:   $(node --version)"

step "Setting up Python virtual environment (.venv)"
if [[ ! -d ".venv" ]]; then
  "$PYTHON_BIN" -m venv .venv
fi
VENV_PY=".venv/bin/python"
[[ -x ".venv/Scripts/python.exe" ]] && VENV_PY=".venv/Scripts/python.exe"

step "Installing backend dependencies"
"$VENV_PY" -m pip install --upgrade pip --quiet
"$VENV_PY" -m pip install -r backend/requirements.txt --quiet

step "Preparing frontend/.env"
if [[ ! -f "frontend/.env" && -f "frontend/.env.example" ]]; then
  cp frontend/.env.example frontend/.env
  echo "  Created frontend/.env from .env.example (fill with your team's live AWS values)."
else
  echo "  Keeping existing frontend/.env."
fi

step "Installing frontend dependencies"
(
  cd frontend
  npm install
  if [[ "$SKIP_BUILD" -eq 0 ]]; then
    step "Building frontend production bundle"
    npm run build
  fi
)

if [[ "$SKIP_TESTS" -eq 0 ]]; then
  step "Running backend unit tests"
  "$VENV_PY" -m unittest discover -s backend/tests -p "test_*.py" -v

  step "Running atomic concurrency & OTP handover proof (--local-test)"
  "$VENV_PY" scripts/test_concurrency.py --local-test --workers 4 --verify-otp
fi

cat <<'EOF'

=====================================================
  TurtleShell setup & build COMPLETE!
=====================================================

Next steps:
  1. Fill real AWS IDs in frontend/.env (never commit .env).
  2. Start the frontend:
       cd frontend && npm run dev
  3. Re-run concurrency + OTP proof anytime:
       .venv/bin/python scripts/test_concurrency.py --local-test --workers 8 --verify-otp
  4. Deploy backend to AWS (when SAM CLI + AWS creds are configured):
       cd infra && sam build && sam deploy --guided
EOF
