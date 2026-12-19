"""GET, POST /animals - Pin and browse street animals needing winter rescue."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone
from typing import Any

from common.db import encode_geohash, put_item, query_by_geohash, scan_by_prefix
from common.responses import error_response, get_user_id, json_response, parse_json_body


def lambda_handler(event: dict[str, Any], _context: Any = None) -> dict[str, Any]:
    """Handle GET /animals and POST /animals."""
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
            items = query_by_geohash(gh5[:5], entity_prefix="ANIMAL#")
        else:
            items = scan_by_prefix("ANIMAL#")

        items.sort(key=lambda x: (-float(x.get("urgencyScore") or 0), x.get("createdAt", "")))
        return json_response(200, {"animals": items})

    if method == "POST":
        try:
            body = parse_json_body(event)
        except ValueError as exc:
            return error_response(400, str(exc))

        photo_key = str(body.get("photoKey", "")).strip()
        notes = str(body.get("notes", "")).strip()
        species = str(body.get("species", "Dog")).strip()
        needs = body.get("needs") or ["blanket", "food"]

        try:
            lat = float(body["lat"])
            lng = float(body["lng"])
        except (KeyError, TypeError, ValueError):
            return error_response(400, "photoKey, lat, and lng are required.")

        if not photo_key:
            return error_response(400, "photoKey is required for animal rescue verification.")

        pin_id = f"a_{uuid.uuid4().hex[:10]}"
        gh5 = encode_geohash(lat, lng, precision=5)
        now_iso = datetime.now(timezone.utc).isoformat()
        user_id = get_user_id(event)

        item = {
            "PK": f"ANIMAL#{pin_id}",
            "SK": "META",
            "GSI1PK": f"GEO#{gh5}",
            "GSI1SK": f"ANIMAL#{pin_id}",
            "entityType": "ANIMAL",
            "pinId": pin_id,
            "pinnedBy": user_id,
            "species": species,
            "photoKey": photo_key,
            "aiVerified": False,
            "aiSummary": None,
            "urgencyScore": None,
            "needs": needs,
            "status": "PENDING_AI",
            "lat": lat,
            "lng": lng,
            "geohash": gh5,
            "notes": notes,
            "createdAt": now_iso,
        }
        put_item(item)
        return json_response(201, item)

    return error_response(405, f"Method {method} not allowed.")
