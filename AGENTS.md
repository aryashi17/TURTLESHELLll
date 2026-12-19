# AGENTS.md — TurtleShell Engineering Contract

## Workspace & Layout
Root directory: `turtleshell/`

```text
turtleshell/
├── AGENTS.md
├── SPEC.md
├── DEMO_CHECKLIST.md
├── infra/
│   ├── template.yaml                 # AWS SAM template (DynamoDB, S3, Cognito, HTTP API, Location, SNS, Lambdas)
│   └── samconfig.toml                # SAM deployment configuration (default region: ap-south-1)
├── backend/
│   ├── requirements.txt              # boto3>=1.34 (zero heavy ML deps for <250ms cold starts)
│   ├── common/
│   │   ├── db.py                     # DynamoDB single-table client, Decimal helpers, geohash, detour math, --local-test store
│   │   └── responses.py              # CORS JSON responses, Decimal->int/float, 409 TransactionCanceledException mapping
│   ├── functions/
│   │   ├── presign_upload.py         # POST /uploads/presign
│   │   ├── needs.py                  # GET, POST /needs
│   │   ├── donations.py              # GET, POST /donations
│   │   ├── animals.py                # GET, POST /animals
│   │   ├── verify_media.py           # S3 PutObject -> Rekognition -> Bedrock -> DynamoDB (+ SNS alert)
│   │   ├── route_optimizer.py        # POST /optimizer/route-match (Amazon Location Service + 5+10+5 solver)
│   │   ├── claim_relay.py            # GET /relays, POST /relays/claim (TransactWriteItems atomic lock)
│   │   ├── confirm_relay.py          # POST /relays/{id}/confirm (4-digit OTP handover)
│   │   └── profile.py                # GET, PUT /profile (unified member profile & 3-tier notifyTier)
│   └── tests/                        # Python unittest suite
├── frontend/                         # React + Vite + Tailwind CSS + aws-amplify + Leaflet
└── scripts/
    ├── seed_demo.py                  # Seeds Old Age Home (20 T-shirts), 3 donors (5/10/5), 2 winter dogs
    └── test_concurrency.py           # Fires concurrent /relays/claim requests proving total allocated <= 20
```

## Exact Commands
- **Run all backend unit tests:**
  `python -m unittest discover -s backend/tests -p "test_*.py" -v`
- **Run local concurrency proof (when AWS credentials are not active):**
  `python scripts/test_concurrency.py --local-test`
- **Run live concurrency proof (against deployed API/DynamoDB):**
  `python scripts/test_concurrency.py`
- **Seed demo scenario (local test DB or live AWS DynamoDB):**
  `python scripts/seed_demo.py --local-test`
  `python scripts/seed_demo.py`
- **Frontend build & dev:**
  `cd frontend && npm install && npm run build`
  `cd frontend && npm run dev`
- **Deploy serverless backend via SAM:**
  `cd infra && sam build && sam deploy --guided`

## Required Environment Variables
### Backend Lambdas (configured in `infra/template.yaml`)
- `TABLE_NAME` — DynamoDB single table name (`TurtleShellTable`)
- `MEDIA_BUCKET` — Private S3 bucket for donation and animal rescue photos
- `BEDROCK_MODEL_ID` — Bedrock model ID enabled in region (e.g. `anthropic.claude-3-haiku-20240307-v1:0` or `amazon.nova-micro-v1:0`)
- `ROUTE_CALCULATOR_NAME` — Amazon Location Service Route Calculator resource name
- `SNS_TOPIC_ARN` — Urgent cold-wave alert SNS topic ARN
- `LOCAL_TEST_DB_PATH` — Optional SQLite path used ONLY when explicit `--local-test` / `TURTLESHELL_LOCAL_TEST=1` test mode is enabled

### Frontend (`frontend/.env`)
- `VITE_API_BASE_URL` — HTTP API Gateway invoke URL (no trailing slash)
- `VITE_COGNITO_USER_POOL_ID` — Amazon Cognito User Pool ID
- `VITE_COGNITO_CLIENT_ID` — Amazon Cognito App Client ID (no client secret)

## Non-Negotiable Constraints
1. **No fake/mocked core logic:** Real `boto3` AWS SDK calls for DynamoDB (`TransactWriteItems`), S3, Rekognition, Bedrock Runtime, Amazon Location Service (`CalculateRoute`), and SNS. Explicit `--local-test` fallback is permitted ONLY for local unit/concurrency verification when AWS credentials are unavailable.
2. **Zero background GPS tracking:** Never use `navigator.geolocation.watchPosition` or store continuous location history. Use only the one-shot `"I'm Heading Out"` origin + destination corridor lookup and the 3-tier opt-in privacy toggle (`ALL` | `ROUTE` | `NONE`).
3. **Atomic Concurrency Guard:** Every `/relays/claim` operation MUST execute `dynamodb.transact_write_items` with `ConditionExpression: "remainingQty >= :total"` on `NEED#<id>` and `"availableQty >= :q"` on each `DONOR#<id>`. Catch `TransactionCanceledException` and return HTTP `409 Conflict`.
4. **Unified Roles:** Every authenticated Cognito `VerifiedMember` can raise needs, donate surplus goods, pin street animals, or claim delivery relays. `entityType` (`individual | ngo | shelter | old_age_home`) is descriptive only and never restricts permissions.
5. **Least-Privilege IAM & Safe Serialization:** No wildcard admin policies in `infra/template.yaml`. Always convert DynamoDB `Decimal` values to `int`/`float` in `backend/common/responses.py`.
