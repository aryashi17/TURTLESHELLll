"""GET /relays, POST /relays/claim - Atomic DynamoDB TransactWriteItems claim guard."""

from __future__ import annotations

import math
import secrets
import uuid
from datetime import datetime, timezone
from typing import Any

from botocore.exceptions import ClientError

from common.db import build_av, get_item, scan_by_prefix, table_name, transact_write_items, update_item_fields
from common.responses import (
    error_response,
    get_user_id,
    json_response,
    map_dynamodb_error,
    parse_json_body,
)


def _generate_4_digit_otp() -> str:
    return f"{secrets.randbelow(9000) + 1000}"


def _sync_need_status(need_id: str) -> str | None:
    updated_need = get_item(f"NEED#{need_id}", "META")
    if not updated_need:
        return None
    remaining = int(updated_need.get("remainingQty", 0))
    total = int(updated_need.get("totalQty", 0))
    new_status = "FULFILLED" if remaining <= 0 else ("PARTIAL" if remaining < total else "OPEN")
    update_item_fields(f"NEED#{need_id}", "META", {"status": new_status})
    return new_status


def lambda_handler(event: dict[str, Any], _context: Any = None) -> dict[str, Any]:
    """Handle GET /relays and POST /relays/claim with strict ACID TransactWriteItems locking."""
    method = (
        event.get("requestContext", {}).get("http", {}).get("method")
        or event.get("httpMethod", "POST")
    ).upper()

    if method == "GET":
        user_id = get_user_id(event)
        relays = [
            {k: v for k, v in r.items() if k not in ("handoverOtp", "pickupOtp", "deliveryOtp")}
            for r in scan_by_prefix("RELAY#")
            if r.get("volunteerId") == user_id
        ]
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
    try:
        detour_km = float(body.get("detourKm", 0.0))
    except (TypeError, ValueError):
        return error_response(400, "detourKm must be a valid number.", code="INVALID_DETOUR")
    if not math.isfinite(detour_km) or detour_km < 0:
        return error_response(400, "detourKm must be a finite non-negative number.", code="INVALID_DETOUR")

    if not need_id or not isinstance(stops, list) or len(stops) == 0:
        return error_response(400, "needId and non-empty stops[] are required.")

    need_item = get_item(f"NEED#{need_id}", "META")
    if not need_item:
        return error_response(404, f"Need {need_id} not found.", code="NEED_NOT_FOUND")

    need_category = str(need_item.get("category", "")).strip()
    seen_offer_ids: set[str] = set()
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
        if offer_id in seen_offer_ids:
            return error_response(
                400,
                f"Duplicate offerId {offer_id} in stops[]. Combine quantities per donor.",
                code="DUPLICATE_STOP",
            )
        seen_offer_ids.add(offer_id)

        donor_item = get_item(f"DONOR#{offer_id}", "META")
        if not donor_item:
            return error_response(404, f"Donation offer {offer_id} not found.", code="DONOR_NOT_FOUND")

        donor_category = str(donor_item.get("category", "")).strip()
        if need_category and donor_category and donor_category != need_category:
            return error_response(
                400,
                f"Offer {offer_id} category '{donor_category}' does not match need category '{need_category}'.",
                code="CATEGORY_MISMATCH",
            )

        normalized_stops.append(
            {
                "offerId": offer_id,
                "qty": qty,
                "title": donor_item.get("title", f"{qty} items"),
                "lat": donor_item.get("lat", stop.get("lat")),
                "lng": donor_item.get("lng", stop.get("lng")),
            }
        )
        bundle_total += qty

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
                        "reservedQty = if_not_exists(reservedQty, :zero) + :q"
                    ),
                    "ConditionExpression": "availableQty >= :q",
                    "ExpressionAttributeValues": {
                        ":q": {"N": str(stop["qty"])},
                        ":zero": {"N": "0"},
                    },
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

    _sync_need_status(need_id)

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
