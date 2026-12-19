"""GET, POST /needs - Create and list shelter/NGO/community winter relief needs."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from common.db import encode_geohash, put_item, query_by_geohash, scan_by_prefix
from common.responses import error_response, get_user_id, json_response, parse_json_body


def _effective_status(item: dict[str, Any]) -> str:
    remaining = int(item.get("remainingQty", 0))
    total = int(item.get("totalQty", 0))
    if remaining <= 0:
        return "FULFILLED"
    if remaining < total:
        return "PARTIAL"
    return "OPEN"


def lambda_handler(event: dict[str, Any], _context: Any = None) -> dict[str, Any]:
    """Handle GET /needs and POST /needs."""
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
            items = query_by_geohash(gh5[:5], entity_prefix="NEED#")
        else:
            items = scan_by_prefix("NEED#")

        for item in items:
            item["status"] = _effective_status(item)
        items.sort(key=lambda x: (-float(x.get("urgencyScore", 5)), x.get("createdAt", "")))
        return json_response(200, {"needs": items})

    if method == "POST":
        try:
            body = parse_json_body(event)
        except ValueError as exc:
            return error_response(400, str(exc))

        title = str(body.get("title", "")).strip()
        category = str(body.get("category", "")).strip()
        resident_type = str(body.get("residentType", "shelter")).strip().lower()
        item_type = str(body.get("itemType", "")).strip()
        notes = str(body.get("notes", "")).strip()

        try:
            total_qty = int(body.get("totalQty", 0))
            lat = float(body["lat"])
            lng = float(body["lng"])
            urgency_score = float(body.get("urgencyScore", 7))
        except (KeyError, TypeError, ValueError):
            return error_response(400, "title, category, totalQty (>0), lat, and lng are required.")

        if not title or not category or total_qty <= 0:
            return error_response(400, "title, category, and positive totalQty are required.")

        need_id = f"n_{uuid.uuid4().hex[:10]}"
        gh5 = encode_geohash(lat, lng, precision=5)
        now_iso = datetime.now(timezone.utc).isoformat()
        user_id = get_user_id(event)

        item = {
            "PK": f"NEED#{need_id}",
            "SK": "META",
            "GSI1PK": f"GEO#{gh5}",
            "GSI1SK": f"NEED#{need_id}",
            "entityType": "NEED",
            "needId": need_id,
            "createdBy": user_id,
            "residentType": resident_type,
            "itemType": item_type or title,
            "title": title,
            "category": category,
            "totalQty": total_qty,
            "remainingQty": total_qty,
            "fulfilledQty": 0,
            "urgencyScore": urgency_score,
            "status": "OPEN",
            "lat": lat,
            "lng": lng,
            "geohash": gh5,
            "notes": notes,
            "createdAt": now_iso,
        }
        put_item(item)
        return json_response(201, item)

    return error_response(405, f"Method {method} not allowed.")
