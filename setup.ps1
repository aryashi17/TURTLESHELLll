<#
.SYNOPSIS
    One-file setup & build script for TurtleShell (Windows PowerShell).
.DESCRIPTION
    Checks prerequisites, creates Python .venv, installs backend & frontend dependencies,
    copies frontend/.env.example -> frontend/.env (if missing), runs backend unit tests,
    runs the atomic concurrency + OTP handover proof, and builds the frontend.
#>

param(
    [switch]$SkipTests,
    [switch]$SkipFrontendBuild
)

$ErrorActionPreference = "Stop"
$RepoRoot = Split-Path -Parent $MyInvocation.MyCommand.Path
Set-Location $RepoRoot

function Write-Step($Title) {
    Write-Host ""
    Write-Host "==> $Title" -ForegroundColor Cyan
}

function Require-Command($Name, $Hint) {
    if (-not (Get-Command $Name -ErrorAction SilentlyContinue)) {
        Write-Host "ERROR: '$Name' is not installed or not in PATH." -ForegroundColor Red
        Write-Host "  $Hint" -ForegroundColor Yellow
        exit 1
    }
}

Write-Host "TurtleShell One-Command Setup & Build" -ForegroundColor Green
Write-Host "Root: $RepoRoot" -ForegroundColor DarkGray

# 1. Prerequisites
Write-Step "Checking prerequisites"
Require-Command "python" "Install Python 3.11+ from https://www.python.org/downloads/ (check 'Add Python to PATH')."
Require-Command "node" "Install Node.js 18+ from https://nodejs.org/."
Require-Command "npm" "npm ships with Node.js 18+ from https://nodejs.org/."

$pyVer = & python --version 2>&1
$nodeVer = & node --version 2>&1
Write-Host "  Python: $pyVer" -ForegroundColor Gray
Write-Host "  Node:   $nodeVer" -ForegroundColor Gray

if (Get-Command "aws" -ErrorAction SilentlyContinue) {
    Write-Host "  AWS CLI: found" -ForegroundColor Gray
} else {
    Write-Host "  AWS CLI: not found (optional; needed only for live AWS deploy/seed)" -ForegroundColor DarkYellow
}
if (Get-Command "sam" -ErrorAction SilentlyContinue) {
    Write-Host "  SAM CLI: found" -ForegroundColor Gray
} else {
    Write-Host "  SAM CLI: not found (optional; needed only for 'sam build' / 'sam deploy')" -ForegroundColor DarkYellow
}

# 2. Python virtual environment + backend deps
Write-Step "Setting up Python virtual environment (.venv)"
$VenvDir = Join-Path $RepoRoot ".venv"
$VenvPython = Join-Path $VenvDir "Scripts\python.exe"

if (-not (Test-Path $VenvPython)) {
    & python -m venv $VenvDir
    if ($LASTEXITCODE -ne 0) { throw "Failed to create virtual environment." }
    Write-Host "  Created .venv" -ForegroundColor Green
} else {
    Write-Host "  Reusing existing .venv" -ForegroundColor Gray
}

Write-Step "Installing backend dependencies"
& $VenvPython -m pip install --upgrade pip --quiet
if ($LASTEXITCODE -ne 0) { throw "Failed to upgrade pip." }
& $VenvPython -m pip install -r (Join-Path $RepoRoot "backend\requirements.txt") --quiet
if ($LASTEXITCODE -ne 0) { throw "Failed to install backend/requirements.txt." }
Write-Host "  Backend packages ready." -ForegroundColor Green

# 3. Frontend environment template (never overwrite an existing .env)
Write-Step "Preparing frontend/.env"
$EnvExample = Join-Path $RepoRoot "frontend\.env.example"
$EnvTarget = Join-Path $RepoRoot "frontend\.env"
if (-not (Test-Path $EnvTarget) -and (Test-Path $EnvExample)) {
    Copy-Item $EnvExample $EnvTarget
    Write-Host "  Created frontend/.env from .env.example (fill with your team's live AWS values)." -ForegroundColor Yellow
} elseif (Test-Path $EnvTarget) {
    Write-Host "  Keeping existing frontend/.env (not overwritten)." -ForegroundColor Gray
}

# 4. Frontend install & production build
Write-Step "Installing frontend dependencies"
Push-Location (Join-Path $RepoRoot "frontend")
try {
    & npm install
    if ($LASTEXITCODE -ne 0) { throw "npm install failed." }

    if (-not $SkipFrontendBuild) {
        Write-Step "Building frontend production bundle"
        & npm run build
        if ($LASTEXITCODE -ne 0) { throw "npm run build failed." }
        Write-Host "  Frontend build succeeded (frontend/dist)." -ForegroundColor Green
    } else {
        Write-Host "  Skipping frontend build (-SkipFrontendBuild)." -ForegroundColor DarkYellow
    }
} finally {
    Pop-Location
}

# 5. Verification suite (unit tests + atomic concurrency & OTP proof)
if (-not $SkipTests) {
    Write-Step "Running backend unit tests"
    & $VenvPython -m unittest discover -s (Join-Path $RepoRoot "backend\tests") -p "test_*.py" -v
    if ($LASTEXITCODE -ne 0) { throw "Backend unit tests failed." }

    Write-Step "Running atomic concurrency & OTP handover proof (--local-test)"
    & $VenvPython (Join-Path $RepoRoot "scripts\test_concurrency.py") --local-test --workers 4 --verify-otp
    if ($LASTEXITCODE -ne 0) { throw "Concurrency proof failed." }
} else {
    Write-Host "  Skipping tests (-SkipTests)." -ForegroundColor DarkYellow
}

Write-Host ""
Write-Host "=====================================================" -ForegroundColor Green
Write-Host "  TurtleShell setup & build COMPLETE!" -ForegroundColor Green
Write-Host "=====================================================" -ForegroundColor Green
Write-Host ""
Write-Host "Next steps:" -ForegroundColor White
Write-Host "  1. Fill real AWS IDs in frontend\.env (ask your team lead privately; never commit .env)." -ForegroundColor Gray
Write-Host "  2. Start the frontend:" -ForegroundColor Gray
Write-Host "       cd frontend; npm run dev" -ForegroundColor Cyan
Write-Host "  3. Re-run concurrency + OTP proof anytime:" -ForegroundColor Gray
Write-Host "       .\.venv\Scripts\python.exe scripts\test_concurrency.py --local-test --workers 8 --verify-otp" -ForegroundColor Cyan
Write-Host "  4. Deploy backend to AWS (when SAM CLI + AWS creds are configured):" -ForegroundColor Gray
Write-Host "       cd infra; sam build; sam deploy --guided" -ForegroundColor Cyan
Write-Host ""
