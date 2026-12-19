# TurtleShell

**Serverless Peer-to-Peer Winter Relief, Multi-Donor Split-Fulfillment & Street Animal Rescue Platform**
*Built for Winter Hacks by WeMakeDevs x AWS Builder Center (Dec 20, 2026)*

## Architecture Overview
TurtleShell unifies winter goods donation, multi-donor route optimization (`5 + 10 + 5 = 20`), and street animal rescue inside one **zero-tracking, 100% serverless AWS application**:

1. **Frontend (`frontend/`)**: React + Vite + Tailwind CSS + Leaflet + AWS Amplify Auth (`Cognito` JWT).
   - **Live Relief Map**: Color-coded pins (Blue = Shelter Need, Green = Surplus Donation, Amber = Street Animal Rescue) backed by DynamoDB 5-char Geohash (`GSI1`).
   - **Action Hub**: Unified 3-card form (`Raise a Need`, `Offer Surplus Goods`, `Pin a Street Animal`) with direct S3 presigned `PUT` photo upload.
   - **My Relays**: Multi-donor pickup stop tracker and 4-digit OTP handover confirmation.
   - **Zero-Tracking Commute Flow**: One-shot `"I'm Heading Out"` origin-to-destination route lookup via Amazon Location Service (`geo:CalculateRoute`) + 3-tier opt-in privacy toggle (`Browse Only` | `Along My Route` | `All Urgent Alerts`).
2. **Backend (`backend/`)**: AWS Lambda (Python 3.12) + Amazon API Gateway (HTTP API v2) + Amazon DynamoDB single-table (`TurtleShellTable`).
   - **Atomic Concurrency Guard**: `POST /relays/claim` executes `dynamodb.transact_write_items` with `ConditionExpression: "remainingQty >= :total"` and `"availableQty >= :q"`, mapping `TransactionCanceledException` to HTTP `409 Conflict`.
   - **Multi-Donor Split-Fulfillment Optimizer**: `POST /optimizer/route-match` ranks donor offers within the commuter's detour corridor and solves `5 + 10 + 5 = 20` bundles deterministically.
   - **Automated AI Triage Pipeline**: `S3 PutObject` triggers `verify_media.py` → `Amazon Rekognition` (`DetectModerationLabels` + `DetectLabels`) → `Amazon Bedrock` (`InvokeModel` JSON triage summary + Winter Urgency Score `1–10`) → `DynamoDB` + `Amazon SNS`.
3. **Infrastructure (`infra/template.yaml`)**: AWS SAM template with least-privilege IAM roles (no wildcard admin permissions).

## Quickstart & Verification
See [AGENTS.md](AGENTS.md), [SPEC.md](SPEC.md), and [DEMO_CHECKLIST.md](DEMO_CHECKLIST.md).

### One-Command Setup (Recommended After Cloning)
```powershell
# Windows PowerShell (creates .venv, installs backend & frontend deps, copies .env template, runs tests, builds frontend)
.\setup.ps1
```
```bash
# macOS / Linux / Git Bash
chmod +x setup.sh && ./setup.sh
```
After setup finishes, paste your team's live AWS values into `frontend/.env` (never commit it) and start the app:
```powershell
cd frontend
npm run dev
```

### Manual Commands
```powershell
# Run all backend unit tests
python -m unittest discover -s backend/tests -p "test_*.py" -v

# Seed demo data & run atomic concurrency + OTP proof locally
python scripts/seed_demo.py --local-test
python scripts/test_concurrency.py --local-test --workers 8 --verify-otp

# Build frontend
cd frontend
npm install
npm run build
```
