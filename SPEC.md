# TurtleShell — Technical Specification & API Reference

## Overview
**TurtleShell** is a 100% serverless AWS peer-to-peer winter relief, multi-donor split-fulfillment (`5 + 10 + 5 = 20`), and street animal rescue platform built with zero background GPS tracking and unified member accounts.

## DynamoDB Single-Table Schema (`TurtleShellTable`)
| Entity | `PK` | `SK` | Key Attributes & `GSI1` |
|---|---|---|---|
| Member Profile | `USER#<userId>` | `PROFILE` | `name`, `entityType`, `notifyTier` (`ALL \| ROUTE \| NONE`), `homeGeohash` |
| Shelter Need | `NEED#<needId>` | `META` | `category`, `totalQty`, `remainingQty`, `urgencyScore`, `status`, `GSI1PK=GEO#<gh5>` |
| Donation Offer | `DONOR#<offerId>` | `META` | `category`, `availableQty`, `reservedQty`, `photoKey`, `aiVerified`, `GSI1PK=GEO#<gh5>` |
| Relay Bundle | `RELAY#<relayId>` | `META` | `volunteerId`, `needId`, `stops[]`, `handoverOtp` (4-digit), `detourKm`, `state` |
| Animal Rescue Pin | `ANIMAL#<pinId>` | `META` | `species`, `aiSummary`, `urgencyScore`, `photoKey`, `needs[]`, `status`, `GSI1PK=GEO#<gh5>` |

## API Endpoints (HTTP API v2 + Cognito JWT)
- `POST /uploads/presign` — 5-minute S3 `PutObject` presigned URL (`DONATION` or `ANIMAL`).
- `GET, POST /needs` — Public discovery + authenticated creation (`remainingQty = totalQty`).
- `GET, POST /donations` — Public discovery + authenticated surplus offers.
- `GET, POST /animals` — Public discovery + authenticated street animal rescue pins.
- `POST /optimizer/route-match` — Single-shot Amazon Location Service `CalculateRoute` + deterministic `5 + 10 + 5` bundle optimizer.
- `GET /relays`, `POST /relays/claim` — Atomic DynamoDB `TransactWriteItems` lock (`remainingQty >= :total` and `availableQty >= :q`), generating 4-digit `handoverOtp`. Returns `409 Conflict` on race condition.
- `POST /relays/{id}/confirm` — Validates 4-digit `handoverOtp` (`400` if invalid, `200 DONE` if valid).
- `GET, PUT /profile` — Manages `entityType` and 3-tier privacy (`ALL | ROUTE | NONE`).
