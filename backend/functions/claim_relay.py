"""GET /relays, POST /relays/claim - Atomic DynamoDB TransactWriteItems claim guard."""

from __future__ import annotations

import secrets
import uuid
from datetime import datetime, timezone
from typing import Any

from botocore.exceptions import ClientError

from common.db import build_av, get_item, scan_by_prefix, table_name, transact_write_items
from common.responses import (
    error_response,
    get_user_id,
    json_response,
    map_dynamodb_error,
    parse_json_body,
)


def _generate_4_digit_otp() -> str:
    return f"{secrets.randbelow(9000) + 1000}"


def lambda_handler(event: dict[str, Any], _context: Any = None) -> dict[str, Any]:
    """Handle GET /relays and POST /relays/claim with strict ACID TransactWriteItems locking."""
    method = (
        event.get("requestContext", {}).get("http", {}).get("method")
        or event.get("httpMethod", "POST")
    ).upper()

    if method == "GET":
        relays = scan_by_prefix("RELAY#")
        relays.sort(key=lambda x: x.get("createdAt", ""), reverse=True)
        return json_response(200, {"relays": relays})

    if method != "POST":
        return error_response(405, f"Method {method} not allowed.")

    try:
        body = parse_json_body(event)
    except ValueError as exc:
        return error_response(400, str(exc))

    need_id = str(body.get("needId", "")).strip()
    stops = body.get("stops") or []
    detour_km = float(body.get("detourKm", 0.0))

    if not need_id or not isinstance(stops, list) or len(stops) == 0:
        return error_response(400, "needId and non-empty stops[] are required.")

    normalized_stops: list[dict[str, Any]] = []
    bundle_total = 0
    for stop in stops:
        offer_id = str(stop.get("offerId", "")).strip()
        try:
            qty = int(stop.get("qty", 0))
        except (TypeError, ValueError):
            return error_response(400, "Each stop must specify integer qty > 0.")
        if not offer_id or qty <= 0:
            return error_response(400, "Each stop must include valid offerId and qty > 0.")
        donor_item = get_item(f"DONOR#{offer_id}", "META")
        normalized_stops.append(
            {
                "offerId": offer_id,
                "qty": qty,
                "title": (donor_item or {}).get("title", f"{qty} items"),
                "lat": (donor_item or {}).get("lat", stop.get("lat")),
                "lng": (donor_item or {}).get("lng", stop.get("lng")),
            }
        )
        bundle_total += qty

    need_item = get_item(f"NEED#{need_id}", "META")
    if not need_item:
        return error_response(404, f"Need {need_id} not found.")

    relay_id = f"r_{uuid.uuid4().hex[:10]}"
    otp = _generate_4_digit_otp()
    volunteer_id = get_user_id(event)
    now_iso = datetime.now(timezone.utc).isoformat()
    tbl = table_name()

    transact_items: list[dict[str, Any]] = [
        {
            # 1. Atomically decrement shelter's remainingQty (prevents over-donation)
            "Update": {
                "TableName": tbl,
                "Key": {"PK": {"S": f"NEED#{need_id}"}, "SK": {"S": "META"}},
                "UpdateExpression": "SET remainingQty = remainingQty - :total",
                "ConditionExpression": "remainingQty >= :total",
                "ExpressionAttributeValues": {":total": {"N": str(bundle_total)}},
            }
        },
        *[
            # 2. Repeat conditional decrement for each donor offer (e.g. 5, 10, 5)
            {
                "Update": {
                    "TableName": tbl,
                    "Key": {"PK": {"S": f"DONOR#{stop['offerId']}"}, "SK": {"S": "META"}},
                    "UpdateExpression": (
                        "SET availableQty = availableQty - :q, "
                        "reservedQty = reservedQty + :q"
                    ),
                    "ConditionExpression": "availableQty >= :q",
                    "ExpressionAttributeValues": {":q": {"N": str(stop["qty"])}},
                }
            }
            for stop in normalized_stops
        ],
        {
            # 3. Create immutable Relay record with 4-digit handover OTP
            "Put": {
                "TableName": tbl,
                "ConditionExpression": "attribute_not_exists(PK)",
                "Item": {
                    "PK": {"S": f"RELAY#{relay_id}"},
                    "SK": {"S": "META"},
                    "entityType": {"S": "RELAY"},
                    "relayId": {"S": relay_id},
                    "volunteerId": {"S": volunteer_id},
                    "needId": {"S": need_id},
                    "needTitle": {"S": str(need_item.get("title", "Winter Relief Need"))},
                    "totalQty": {"N": str(bundle_total)},
                    "detourKm": {"N": str(round(detour_km, 2))},
                    "stops": build_av(normalized_stops),
                    "handoverOtp": {"S": otp},
                    "state": {"S": "CLAIMED"},
                    "createdAt": {"S": now_iso},
                },
            }
        },
    ]

    try:
        transact_write_items(transact_items)
    except ClientError as exc:
        return map_dynamodb_error(exc)

    return json_response(
        201,
        {
            "relayId": relay_id,
            "needId": need_id,
            "needTitle": need_item.get("title", "Winter Relief Need"),
            "stops": normalized_stops,
            "totalQty": bundle_total,
            "detourKm": round(detour_km, 2),
            "handoverOtp": otp,
            "state": "CLAIMED",
            "createdAt": now_iso,
        },
    )
