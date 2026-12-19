# TurtleShell — Demo & Deployment Checklist

## 1. Required AWS Environment Variables
### Backend Lambda Environment (`infra/template.yaml` populates automatically on `sam deploy`)
| Variable | Purpose | Example Value |
|---|---|---|
| `TABLE_NAME` | DynamoDB single table | `TurtleShellTable` |
| `MEDIA_BUCKET` | Private S3 upload bucket | `<stack-name>-mediabucket-...` |
| `BEDROCK_MODEL_ID` | Enabled Bedrock model in region | `anthropic.claude-3-haiku-20240307-v1:0` |
| `ROUTE_CALCULATOR_NAME` | Amazon Location Route Calculator | `turtleshell-route-calc-prod` |
| `SNS_TOPIC_ARN` | Opt-in cold-wave alert SNS topic | `arn:aws:sns:ap-south-1:...:turtleshell-urgent-alerts-prod` |

### Frontend (`frontend/.env`)
Copy `frontend/.env.example` to `frontend/.env` and fill from `sam deploy` Stack Outputs:
```dotenv
VITE_API_BASE_URL=https://<api-id>.execute-api.ap-south-1.amazonaws.com
VITE_COGNITO_USER_POOL_ID=ap-south-1_XXXXXXXXX
VITE_COGNITO_CLIENT_ID=xxxxxxxxxxxxxxxxxxxxxxxxxx
```

## 2. Exact Verification & Deployment Commands
```powershell
# 1. Backend unit tests (all slices)
python -m unittest discover -s backend/tests -p "test_*.py" -v

# 2. Local atomic concurrency proof (no AWS creds needed)
python scripts/test_concurrency.py --local-test

# 3. Deploy AWS serverless stack (requires AWS CLI creds + AWS SAM CLI)
cd infra
sam build
sam deploy --guided

# 4. Seed live DynamoDB table (after sam deploy)
$env:TABLE_NAME="TurtleShellTable"
python scripts/seed_demo.py

# 5. Live API concurrency proof (with Cognito ID token)
$env:TURTLESHELL_API_URL="https://<api-id>.execute-api.ap-south-1.amazonaws.com"
$env:TURTLESHELL_JWT="<cognito-id-token>"
python scripts/test_concurrency.py

# 6. Frontend production build (requires Node.js 18+ / npm)
cd frontend
npm install
npm run build
```

## 3. 3-Step Live AWS Console Check (For the Demo Video)
1. **Amazon DynamoDB → `TurtleShellTable` → Explore table items:**
   Show `NEED#n_oldage20` (`remainingQty` updated `20 -> 0`), `DONOR#d_donor5a` / `d_donor10b` / `d_donor5c` (`availableQty = 0`, `reservedQty = 5/10/5`), `RELAY#r_...` (`state = DONE` after OTP handover), and `ANIMAL#a_...` (`aiSummary`, `urgencyScore`).
2. **AWS Lambda → `VerifyMediaFunction` → Monitor → View CloudWatch Logs:**
   Show the S3 `PutObject` trigger execution logging `DetectModerationLabels`, `DetectLabels` (`Dog` / `Clothing`), and the structured JSON output returned by `BedrockRuntime.InvokeModel`.
3. **Amazon Location Service & API Gateway:**
   Show `turtleshell-route-calc-prod` receiving a single-shot `CalculateRoute` call during *"I'm Heading Out"* (zero background tracking) and `TurtleShellHttpApi` enforcing the Cognito JWT authorizer.
