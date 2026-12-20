"""POST /relays/{id}/confirm - 4-digit OTP handover verification & completion."""

from __future__ import annotations

from datetime import datetime, timezone
import hmac
from typing import Any

from botocore.exceptions import ClientError

from common.db import get_item, table_name, transact_write_items, update_item_fields
from common.responses import error_response, get_user_id, json_response, map_dynamodb_error, parse_json_body


def _extract_relay_id(event: dict[str, Any]) -> str:
    path_params = event.get("pathParameters") or {}
    if path_params.get("id"):
        return str(path_params["id"]).strip()
    raw_path = event.get("rawPath") or event.get("path") or ""
    parts = [p for p in raw_path.split("/") if p]
    if len(parts) >= 3 and parts[-1] == "confirm":
        return parts[-2]
    return ""


def lambda_handler(event: dict[str, Any], _context: Any = None) -> dict[str, Any]:
    """Validate 4-digit handoverOtp, mark relay DONE, and update shelter fulfilled totals."""
    relay_id = _extract_relay_id(event)
    if not relay_id:
        return error_response(400, "Missing relay id in path.")

    try:
        body = parse_json_body(event)
    except ValueError as exc:
        return error_response(400, str(exc))

    otp = str(body.get("otp", "")).strip()
    if not otp:
        return error_response(400, "4-digit handover otp is required.", code="INVALID_OTP_FORMAT")
    if len(otp) != 4 or not otp.isdigit():
        return error_response(400, "Handover OTP must be exactly 4 digits.", code="INVALID_OTP_FORMAT")

    relay = get_item(f"RELAY#{relay_id}", "META")
    if not relay:
        return error_response(404, f"Relay {relay_id} not found.")

    user_id = get_user_id(event)
    if relay.get("volunteerId") and relay.get("volunteerId") != user_id:
        return error_response(403, "Not authorized to confirm this relay.")

    if relay.get("state") == "DONE":
        return error_response(409, "Relay handover was already confirmed.", code="ALREADY_DONE")

    attempts = int(relay.get("otpAttempts", 0))
    if attempts >= 5:
        return error_response(429, "Too many failed OTP attempts. Relay locked.", code="OTP_LOCKED")

    expected_otp = str(relay.get("handoverOtp", ""))
    if not hmac.compare_digest(otp, expected_otp):
        update_item_fields(f"RELAY#{relay_id}", "META", {"otpAttempts": attempts + 1})
        return error_response(400, "Invalid 4-digit handover OTP.", code="INVALID_OTP")

    confirmed_at = datetime.now(timezone.utc).isoformat()
    need_id = str(relay.get("needId", ""))
    total_qty = int(relay.get("totalQty", 0))
    tbl = table_name()
    need_status: str | None = None
    fulfilled_qty: int | None = None
    remaining_qty: int | None = None

    if need_id and total_qty > 0:
        transact_items = [
            {
                "Update": {
                    "TableName": tbl,
                    "Key": {"PK": {"S": f"RELAY#{relay_id}"}, "SK": {"S": "META"}},
                    "UpdateExpression": "SET #st = :done, confirmedAt = :ts",
                    "ConditionExpression": "#st <> :done AND handoverOtp = :otp",
                    "ExpressionAttributeNames": {"#st": "state"},
                    "ExpressionAttributeValues": {
                        ":done": {"S": "DONE"},
                        ":ts": {"S": confirmed_at},
                        ":otp": {"S": otp},
                    },
                }
            },
            {
                "Update": {
                    "TableName": tbl,
                    "Key": {"PK": {"S": f"NEED#{need_id}"}, "SK": {"S": "META"}},
                    "UpdateExpression": "SET fulfilledQty = if_not_exists(fulfilledQty, :zero) + :q",
                    "ExpressionAttributeValues": {
                        ":q": {"N": str(total_qty)},
                        ":zero": {"N": "0"},
                    },
                }
            },
        ]
        try:
            transact_write_items(transact_items)
        except ClientError as exc:
            return map_dynamodb_error(exc)

        updated_need = get_item(f"NEED#{need_id}", "META")
        if updated_need:
            remaining_qty = int(updated_need.get("remainingQty", 0))
            fulfilled_qty = int(updated_need.get("fulfilledQty", 0))
            total = int(updated_need.get("totalQty", 0))
            need_status = (
                "FULFILLED" if remaining_qty <= 0 else ("PARTIAL" if remaining_qty < total else "OPEN")
            )
            update_item_fields(f"NEED#{need_id}", "META", {"status": need_status})
    else:
        update_item_fields(
            f"RELAY#{relay_id}", "META", {"state": "DONE", "confirmedAt": confirmed_at}
        )

    payload: dict[str, Any] = {
        "relayId": relay_id,
        "state": "DONE",
        "confirmedAt": confirmed_at,
    }
    if need_id:
        payload["needId"] = need_id
    if need_status is not None:
        payload["needStatus"] = need_status
    if fulfilled_qty is not None:
        payload["fulfilledQty"] = fulfilled_qty
    if remaining_qty is not None:
        payload["remainingQty"] = remaining_qty

    return json_response(200, payload)
