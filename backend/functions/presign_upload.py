"""POST /uploads/presign - Generate 5-minute S3 presigned PUT URLs for photo uploads."""

from __future__ import annotations

import os
import uuid
from typing import Any

import boto3

from common.db import is_local_test_mode
from common.responses import error_response, json_response, parse_json_body

_ALLOWED_TYPES = {
    "image/jpeg": "jpg",
    "image/jpg": "jpg",
    "image/png": "png",
    "image/webp": "webp",
}
_ENTITY_PREFIX = {
    "ANIMAL": "animals",
    "DONATION": "donations",
}


def lambda_handler(event: dict[str, Any], _context: Any = None) -> dict[str, Any]:
    """Return a 5-minute S3 PutObject presigned URL and photoKey."""
    try:
        body = parse_json_body(event)
    except ValueError as exc:
        return error_response(400, str(exc))

    content_type = str(body.get("contentType", "image/jpeg")).lower().strip()
    entity_type = str(body.get("entityType", "")).upper().strip()

    if content_type not in _ALLOWED_TYPES:
        return error_response(400, f"Unsupported contentType: {content_type}")
    if entity_type not in _ENTITY_PREFIX:
        return error_response(400, "entityType must be ANIMAL or DONATION.")

    ext = _ALLOWED_TYPES[content_type]
    photo_key = f"{_ENTITY_PREFIX[entity_type]}/{uuid.uuid4().hex}.{ext}"
    bucket = os.environ.get("MEDIA_BUCKET", "turtleshell-media-local")

    if is_local_test_mode():
        upload_url = f"https://{bucket}.s3.amazonaws.com/{photo_key}?localTest=1"
        return json_response(200, {"uploadUrl": upload_url, "photoKey": photo_key})

    s3 = boto3.client("s3")
    upload_url = s3.generate_presigned_url(
        ClientMethod="put_object",
        Params={
            "Bucket": bucket,
            "Key": photo_key,
            "ContentType": content_type,
        },
        ExpiresIn=300,
    )
    return json_response(200, {"uploadUrl": upload_url, "photoKey": photo_key})
