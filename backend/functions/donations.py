"""GET, POST /donations - Offer and browse surplus winter goods."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from common.db import encode_geohash, put_item, query_by_geohash, scan_by_prefix
from common.responses import error_response, get_user_id, json_response, parse_json_body


def lambda_handler(event: dict[str, Any], _context: Any = None) -> dict[str, Any]:
    """Handle GET /donations and POST /donations."""
    method = (
        event.get("requestContext", {}).get("http", {}).get("method")
        or event.get("httpMethod", "GET")
    ).upper()

    if method == "GET":
        params = event.get("queryStringParameters") or {}
        gh5 = params.get("geohash")
        if not gh5 and params.get("lat") and params.get("lng"):
            gh5 = encode_geohash(float(params["lat"]), float(params["lng"]), precision=5)

        if gh5:
            items = query_by_geohash(gh5[:5], entity_prefix="DONOR#")
        else:
            items = scan_by_prefix("DONOR#")

        items.sort(key=lambda x: x.get("createdAt", ""), reverse=True)
        return json_response(200, {"donations": items})

    if method == "POST":
        try:
            body = parse_json_body(event)
        except ValueError as exc:
            return error_response(400, str(exc))

        category = str(body.get("category", "")).strip()
        photo_key = str(body.get("photoKey", "")).strip()
        notes = str(body.get("notes", "")).strip()
        title = str(body.get("title", "")).strip()

        try:
            qty = int(body.get("qty", 0))
            lat = float(body["lat"])
            lng = float(body["lng"])
        except (KeyError, TypeError, ValueError):
            return error_response(400, "category, qty (>0), lat, and lng are required.")

        if not category or qty <= 0:
            return error_response(400, "category and positive qty are required.")

        offer_id = f"d_{uuid.uuid4().hex[:10]}"
        gh5 = encode_geohash(lat, lng, precision=5)
        now_iso = datetime.now(timezone.utc).isoformat()
        user_id = get_user_id(event)

        item = {
            "PK": f"DONOR#{offer_id}",
            "SK": "META",
            "GSI1PK": f"GEO#{gh5}",
            "GSI1SK": f"DONOR#{offer_id}",
            "entityType": "DONATION",
            "offerId": offer_id,
            "donorId": user_id,
            "title": title or f"{qty} {category.replace('_', ' ')}",
            "category": category,
            "availableQty": qty,
            "reservedQty": 0,
            "photoKey": photo_key,
            "aiVerified": False,
            "aiSummary": None,
            "urgencyScore": None,
            "status": "PENDING_AI" if photo_key else "OPEN",
            "lat": lat,
            "lng": lng,
            "geohash": gh5,
            "notes": notes,
            "createdAt": now_iso,
        }
        put_item(item)
        return json_response(201, item)

    return error_response(405, f"Method {method} not allowed.")
