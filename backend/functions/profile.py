"""GET, PUT /profile - Unified member profile & 3-tier notification privacy preference."""

from __future__ import annotations

from datetime import datetime, timezone
from typing import Any

from common.db import encode_geohash, get_item, put_item
from common.responses import error_response, get_user_id, json_response, parse_json_body

_VALID_ENTITY_TYPES = {
    "individual",
    "ngo",
    "shelter",
    "old_age_home",
    "orphanage",
    "govt_school",
    "animal_welfare",
    "community_kitchen",
}
_VALID_NOTIFY_TIERS = {"ALL", "ROUTE", "NONE"}


def lambda_handler(event: dict[str, Any], _context: Any = None) -> dict[str, Any]:
    """Manage unified VerifiedMember profile (entityType never restricts permissions)."""
    method = (
        event.get("requestContext", {}).get("http", {}).get("method")
        or event.get("httpMethod", "GET")
    ).upper()
    user_id = get_user_id(event)
    pk = f"USER#{user_id}"

    if method == "GET":
        profile = get_item(pk, "PROFILE")
        if not profile:
            profile = {
                "PK": pk,
                "SK": "PROFILE",
                "userId": user_id,
                "name": "TurtleShell Member",
                "entityType": "individual",
                "notifyTier": "ROUTE",
                "homeGeohash": "",
                "verifiedBadge": True,
            }
        return json_response(200, profile)

    if method == "PUT":
        try:
            body = parse_json_body(event)
        except ValueError as exc:
            return error_response(400, str(exc))

        entity_type = str(body.get("entityType", "individual")).strip().lower()
        notify_tier = str(body.get("notifyTier", "ROUTE")).strip().upper()
        name = str(body.get("name", "TurtleShell Member")).strip() or "TurtleShell Member"

        if entity_type not in _VALID_ENTITY_TYPES:
            return error_response(400, f"entityType must be one of {sorted(_VALID_ENTITY_TYPES)}")
        if notify_tier not in _VALID_NOTIFY_TIERS:
            return error_response(400, f"notifyTier must be one of {sorted(_VALID_NOTIFY_TIERS)}")

        existing = get_item(pk, "PROFILE") or {}
        home_geohash = str(body.get("homeGeohash", "")).strip()
        if not home_geohash and body.get("lat") is not None and body.get("lng") is not None:
            try:
                lat = float(body["lat"])
                lng = float(body["lng"])
            except (TypeError, ValueError):
                return error_response(400, "lat and lng must be numeric.")
            if not (-90.0 <= lat <= 90.0 and -180.0 <= lng <= 180.0):
                return error_response(400, "lat must be in [-90, 90] and lng in [-180, 180].")
            home_geohash = encode_geohash(lat, lng, precision=5)

        profile = {
            "PK": pk,
            "SK": "PROFILE",
            "userId": user_id,
            "name": name,
            "entityType": entity_type,
            "notifyTier": notify_tier,
            "homeGeohash": home_geohash,
            "verifiedBadge": bool(existing.get("verifiedBadge", False)),
            "volunteerVerified": bool(existing.get("volunteerVerified", False)),
            "ngoVerified": bool(existing.get("ngoVerified", False)),
            "updatedAt": datetime.now(timezone.utc).isoformat(),
        }
        put_item(profile)
        return json_response(200, profile)

    return error_response(405, f"Method {method} not allowed.")
