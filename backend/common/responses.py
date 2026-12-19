"""Shared responses and Decimal-safe JSON helpers for TurtleShell Lambdas."""

from __future__ import annotations

import json
import os
from decimal import Decimal
from typing import Any

from botocore.exceptions import ClientError


def _cors_origin() -> str:
    return os.environ.get("CORS_ALLOW_ORIGIN", "*")


CORS_HEADERS = {
    "Access-Control-Allow-Origin": _cors_origin(),
    "Access-Control-Allow-Headers": "Authorization,Content-Type",
    "Access-Control-Allow-Methods": "GET,POST,PUT,OPTIONS",
    "Content-Type": "application/json",
}


def sanitize_decimals(value: Any) -> Any:
    """Recursively convert DynamoDB Decimal instances into int or float."""
    if isinstance(value, Decimal):
        return int(value) if value % 1 == 0 else float(value)
    if isinstance(value, list):
        return [sanitize_decimals(item) for item in value]
    if isinstance(value, dict):
        return {k: sanitize_decimals(v) for k, v in value.items()}
    return value


def json_response(status_code: int, body: dict[str, Any] | list[Any]) -> dict[str, Any]:
    """Return an HTTP API Gateway v2 JSON response with CORS headers."""
    origin = _cors_origin()
    headers = dict(CORS_HEADERS)
    headers["Access-Control-Allow-Origin"] = origin
    if origin != "*":
        headers["Vary"] = "Origin"
    return {
        "statusCode": status_code,
        "headers": headers,
        "body": json.dumps(sanitize_decimals(body)),
    }


def error_response(status_code: int, message: str, code: str | None = None) -> dict[str, Any]:
    """Return a structured JSON error payload."""
    payload: dict[str, Any] = {"error": message}
    if code:
        payload["code"] = code
    return json_response(status_code, payload)


def map_dynamodb_error(exc: ClientError) -> dict[str, Any]:
    """Map DynamoDB TransactionCanceledException to HTTP 409 Conflict."""
    error_code = exc.response.get("Error", {}).get("Code", "DynamoDBError")
    if error_code == "TransactionCanceledException":
        return error_response(
            409,
            "One or more donation bundles were already claimed by another volunteer.",
            code="CONFLICT",
        )
    if error_code == "ConditionalCheckFailedException":
        return error_response(409, "Item state changed concurrently.", code="CONFLICT")
    return error_response(500, f"Database error: {error_code}", code=error_code)


def parse_json_body(event: dict[str, Any]) -> dict[str, Any]:
    """Parse API Gateway JSON request body safely."""
    raw = event.get("body")
    if raw is None or raw == "":
        return {}
    if isinstance(raw, dict):
        return raw
    try:
        parsed = json.loads(raw)
        if not isinstance(parsed, dict):
            raise ValueError("JSON body must be an object.")
        return parsed
    except json.JSONDecodeError as exc:
        raise ValueError(f"Invalid JSON body: {exc}") from exc


def get_user_id(event: dict[str, Any]) -> str:
    """Extract authenticated Cognito user ID (sub) from HTTP API JWT claims."""
    claims = (
        event.get("requestContext", {})
        .get("authorizer", {})
        .get("jwt", {})
        .get("claims", {})
    )
    sub = claims.get("sub") or claims.get("cognito:username")
    if sub:
        return str(sub)
    if os.environ.get("TURTLESHELL_LOCAL_TEST") == "1":
        headers = {k.lower(): v for k, v in (event.get("headers") or {}).items()}
        return headers.get("x-test-user", "u_local_member")
    return "anonymous"
