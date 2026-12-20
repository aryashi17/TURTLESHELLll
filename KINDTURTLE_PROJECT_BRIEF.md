# KindTurtle — Complete Project Brief & Technical Summary

**Tagline:** *"Let's Bring Happiness to Someone's Face"*  
**Platform:** Privacy-First, 100% Free Winter Relief, Donation Relay & Street Animal Rescue Platform

---

## 1. Core Problem & Mission
KindTurtle connects **verified donors**, **verified volunteers**, and **verified NGOs / shelters / old-age homes / orphanages / schools / colleges** so surplus winter goods (blankets, sweaters, jackets, bedding, food, medical packs) and street animal rescue support reach the exact people and animals who need them—with **zero middleman fees**, **zero background GPS tracking**, and **zero fake fulfillment**.

---

## 2. End-to-End Architecture & Tech Stack

### Frontend (`frontend/`)
- **Framework:** React 18 + Vite + Tailwind CSS
- **Authentication:** Amazon Cognito via `aws-amplify` v6 (`aws-amplify/auth`)
- **Maps & Location:** Leaflet + OpenStreetMap tiles (one-shot `navigator.geolocation.getCurrentPosition` only; `watchPosition` is strictly forbidden)
- **UI Design:** Flat dark charcoal Reddit-style layout (`#0B1416` canvas, `#0D1113` panels, `#1A282D` action pills, `1px solid #272729` hairline dividers, `#14B8A6` verified badges, `#FF5A1F` / `#FF4500` primary CTAs & active upvotes)

### Backend & AWS Infrastructure (`backend/`, `infra/template.yaml`)
- **API:** AWS API Gateway (HTTP API) + Cognito JWT Authorizer
- **Compute:** Python AWS Lambdas (`boto3>=1.34`, lightweight for `<250ms` cold starts)
- **Database:** Amazon DynamoDB Single-Table (`TurtleShellTable`) with `TransactWriteItems` + `ConditionExpression`
- **Media & AI Triage:** Private S3 bucket (`POST /uploads/presign` → direct S3 `PUT`) → Amazon Rekognition + Amazon Bedrock
- **Routing:** Amazon Location Service (`CalculateRoute`) + multi-donor `5 + 10 + 5` split-fulfillment optimizer
- **Alerts:** Amazon SNS cold-wave alerts with 3-tier privacy (`NONE | ROUTE | ALL`)

---

## 3. Key Features & Trust Guardrails

1. **Universal Admin Verification (`AdminVerification.jsx`)**
   - Every user (Donor, Volunteer, NGO, Shelter, School, Institute, College) starts unverified.
   - Members submit their organization/role and ID reference; Admins review and approve/reject in the **Admin Verify** portal.
2. **Guided 4-Step Donation Flow (`DonationWizard.jsx`)**
   - Arrow-progress stepper: `1. Service Mode` → `2. Item & Attributes` (`category`, `itemType`, `ageGroup`, `condition`, `qty`) → `3. Location & Photo` (S3 presigned upload) → `4. Verify & Confirm`.
3. **Corridor & Vicinity Matching (`HeadingOutDrawer.jsx`, `route_optimizer.py`)**
   - Volunteers enter their **origin → destination** travel path (or check their vicinity) to see top matching pickups along their route.
   - Supports multi-donor split fulfillment (e.g., `5 + 10 + 5 = 20` units).
4. **Atomic Concurrency Guard (`claim_relay.py`)**
   - Uses DynamoDB `TransactWriteItems` with `ConditionExpression` (`remainingQty >= :total` and `availableQty >= :q`), returning `HTTP 409 Conflict` on race conditions so stock can never be over-claimed.
5. **Dual-OTP Handover & Truthful Impact (`confirm_relay.py`, `MyRelays.jsx`, `ImpactDashboard.jsx`)**
   - **Gate 1 (Pickup OTP):** Donor → Volunteer handover.
   - **Gate 2 (Delivery OTP):** Volunteer → NGO handover (sent only to the NGO; never returned to the volunteer client).
   - Needs are only marked fulfilled and counted in **Impact Dashboard** after NGO-confirmed delivery (`DELIVERED` / `DONE`).
6. **Pin Street Animal + AI Triage (`ActionHub.jsx`, `verify_media.py`)**
   - Species selector, immediate need chips (`Blanket`, `Food`, `Foster`, `Vet Care`), coordinates/one-shot GPS, and S3 photo upload (`POST /uploads/presign` → `POST /animals` → S3 `PUT`) triggering Rekognition + Bedrock triage.

---

## 4. API Endpoints Summary
- `GET /needs`, `POST /needs` — List and publish winter relief needs
- `GET /donations`, `POST /donations` — List and offer surplus donations
- `GET /animals`, `POST /animals` — List and pin street animals for AI triage
- `POST /uploads/presign` — Generate S3 presigned upload URL
- `POST /optimizer/route-match` — Match donations & needs along volunteer's route
- `GET /relays`, `POST /relays/claim` — View and atomically claim delivery relays
- `POST /relays/{id}/confirm` — 4-digit OTP handover confirmation
- `GET /profile`, `PUT /profile` — Member profile, `notifyTier` (`NONE | ROUTE | ALL`), and verification status

---

## 5. Exact Commands
- **Frontend dev:** `cd frontend && npm run dev`
- **Frontend build:** `cd frontend && npm run build`
- **Backend unit tests:** `python -m unittest discover -s backend/tests -p "test_*.py" -v`
- **Concurrency proof:** `python scripts/test_concurrency.py`
- **Deploy AWS backend:** `cd infra && sam build && sam deploy --guided`
