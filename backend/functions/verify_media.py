"""S3 PutObject Trigger -> Amazon Rekognition -> Amazon Bedrock -> DynamoDB & SNS."""

from __future__ import annotations

import json
import os
import re
from typing import Any
from urllib.parse import unquote_plus

import boto3

from common.db import is_local_test_mode, scan_by_prefix, update_item_fields

_ANIMAL_LABELS = {
    "Dog",
    "Cat",
    "Pet",
    "Animal",
    "Puppy",
    "Kitten",
    "Canine",
    "Cow",
    "Cattle",
    "Livestock",
    "Goat",
    "Bird",
    "Mammal",
    "Wildlife",
}
_DONATION_LABELS = {
    "Clothing",
    "Apparel",
    "Jacket",
    "Blanket",
    "Shirt",
    "T-Shirt",
    "Sweater",
    "Coat",
    "Textile",
    "Hoodie",
    "Food",
    "Meal",
    "First Aid",
    "Medicine",
    "Pillow",
    "Bedding",
}


def parse_bedrock_json(raw_text: str) -> dict[str, Any]:
    """Safely parse Bedrock JSON output, stripping markdown code fences if present."""
    cleaned = raw_text.strip()
    if cleaned.startswith("```"):
        cleaned = re.sub(r"^```(?:json)?\s*", "", cleaned, flags=re.IGNORECASE)
        cleaned = re.sub(r"\s*```$", "", cleaned)
    try:
        data = json.loads(cleaned)
        if isinstance(data, dict):
            return data
    except json.JSONDecodeError:
        match = re.search(r"\{.*\}", cleaned, flags=re.DOTALL)
        if match:
            try:
                data = json.loads(match.group(0))
                if isinstance(data, dict):
                    return data
            except json.JSONDecodeError:
                pass
    raise ValueError(f"Could not parse Bedrock JSON response: {raw_text[:200]}")


def _invoke_bedrock_triage(
    entity_type: str,
    notes: str,
    labels: list[str],
    bedrock_client: Any = None,
) -> dict[str, Any]:
    """Invoke Amazon Bedrock to summarize, auto-tag, and score Winter Urgency (1-10)."""
    model_id = os.environ.get("BEDROCK_MODEL_ID", "anthropic.claude-3-haiku-20240307-v1:0")
    system_prompt = "You are a winter relief triage assistant. Respond ONLY with valid JSON."
    user_prompt = (
        f'Entity={entity_type}, UserNote="{notes}", RekognitionLabels={json.dumps(labels)}.\n'
        'Return: {"aiSummary":"1-sentence summary","urgencyScore":1-10,'
        '"suggestedNeeds":["blanket","food","foster"],"verified":true}'
    )

    client = bedrock_client or boto3.client("bedrock-runtime")
    if model_id.startswith("amazon.nova"):
        body = {
            "system": [{"text": system_prompt}],
            "messages": [{"role": "user", "content": [{"text": user_prompt}]}],
            "inferenceConfig": {"maxTokens": 256, "temperature": 0.1},
        }
        response = client.invoke_model(
            modelId=model_id,
            contentType="application/json",
            accept="application/json",
            body=json.dumps(body),
        )
        payload = json.loads(response["body"].read())
        raw_text = payload["output"]["message"]["content"][0]["text"]
    else:
        body = {
            "anthropic_version": "bedrock-2023-05-31",
            "max_tokens": 256,
            "temperature": 0.1,
            "system": system_prompt,
            "messages": [{"role": "user", "content": user_prompt}],
        }
        response = client.invoke_model(
            modelId=model_id,
            contentType="application/json",
            accept="application/json",
            body=json.dumps(body),
        )
        payload = json.loads(response["body"].read())
        raw_text = payload["content"][0]["text"]

    parsed = parse_bedrock_json(raw_text)
    urgency = max(1, min(10, int(parsed.get("urgencyScore", 6))))
    return {
        "aiSummary": str(parsed.get("aiSummary", "Verified winter relief submission.")),
        "urgencyScore": urgency,
        "suggestedNeeds": list(parsed.get("suggestedNeeds") or []),
        "verified": bool(parsed.get("verified", True)),
    }


def _find_item_by_photo_key(photo_key: str) -> dict[str, Any] | None:
    prefix = "ANIMAL#" if photo_key.startswith("animals/") else "DONOR#"
    for item in scan_by_prefix(prefix):
        if item.get("photoKey") == photo_key:
            return item
    return None


def process_media_object(
    bucket: str,
    key: str,
    rekognition_client: Any = None,
    bedrock_client: Any = None,
    sns_client: Any = None,
) -> dict[str, Any]:
    """Run Rekognition safety + labels -> Bedrock triage -> DynamoDB update -> SNS alert."""
    item = _find_item_by_photo_key(key)
    if not item:
        return {"photoKey": key, "status": "ITEM_NOT_FOUND"}

    entity_type = "ANIMAL" if key.startswith("animals/") else "DONATION"
    rek = rekognition_client or boto3.client("rekognition")

    # 1. Safety Check: reject if unsafe content confidence > 80%
    mod_resp = rek.detect_moderation_labels(
        Image={"S3Object": {"Bucket": bucket, "Name": key}}
    )
    unsafe = [
        lbl
        for lbl in mod_resp.get("ModerationLabels", [])
        if float(lbl.get("Confidence", 0.0)) > 80.0
    ]
    if unsafe:
        update_item_fields(
            item["PK"],
            item["SK"],
            {
                "status": "REJECTED",
                "aiVerified": False,
                "aiSummary": "Flagged by automated content moderation.",
            },
        )
        return {"photoKey": key, "status": "REJECTED", "moderationLabels": unsafe}

    # 2. Label Extraction
    labels_resp = rek.detect_labels(
        Image={"S3Object": {"Bucket": bucket, "Name": key}},
        MaxLabels=10,
        MinConfidence=65.0,
    )
    detected_names = [lbl["Name"] for lbl in labels_resp.get("Labels", []) if "Name" in lbl]
    expected_set = _ANIMAL_LABELS if entity_type == "ANIMAL" else _DONATION_LABELS
    matched = [name for name in detected_names if name in expected_set]

    if not matched:
        update_item_fields(
            item["PK"],
            item["SK"],
            {
                "status": "NEEDS_REVIEW",
                "aiVerified": False,
                "rekognitionLabels": detected_names,
                "aiSummary": f"No matching {entity_type.lower()} labels detected in photo.",
            },
        )
        return {"photoKey": key, "status": "NEEDS_REVIEW", "labels": detected_names}

    # 3. Bedrock Urgency & Summary Prompt
    triage = _invoke_bedrock_triage(
        entity_type=entity_type,
        notes=str(item.get("notes", "")),
        labels=detected_names,
        bedrock_client=bedrock_client,
    )
    new_status = "ACTIVE" if entity_type == "ANIMAL" else "OPEN"
    updates: dict[str, Any] = {
        "aiVerified": bool(triage["verified"]),
        "aiSummary": triage["aiSummary"],
        "urgencyScore": triage["urgencyScore"],
        "rekognitionLabels": detected_names,
        "status": new_status,
    }
    if entity_type == "ANIMAL" and triage["suggestedNeeds"]:
        updates["needs"] = triage["suggestedNeeds"]

    update_item_fields(item["PK"], item["SK"], updates)

    # 4. Opt-In SNS Alert for high urgency (>= 8)
    topic_arn = os.environ.get("SNS_TOPIC_ARN", "")
    if triage["urgencyScore"] >= 8 and topic_arn and not is_local_test_mode():
        sns = sns_client or boto3.client("sns")
        sns.publish(
            TopicArn=topic_arn,
            Subject=f"TurtleShell Urgent {entity_type} Alert (Score {triage['urgencyScore']}/10)",
            Message=json.dumps(
                {
                    "entityType": entity_type,
                    "pk": item["PK"],
                    "geohash": item.get("geohash", ""),
                    "urgencyScore": triage["urgencyScore"],
                    "aiSummary": triage["aiSummary"],
                }
            ),
            MessageAttributes={
                "notifyTierScope": {"DataType": "String", "StringValue": "ALL_OR_CORRIDOR"},
                "geohash": {"DataType": "String", "StringValue": str(item.get("geohash", "na"))},
            },
        )

    return {
        "photoKey": key,
        "status": new_status,
        "aiVerified": bool(triage["verified"]),
        "urgencyScore": triage["urgencyScore"],
        "aiSummary": triage["aiSummary"],
        "labels": detected_names,
    }


def lambda_handler(event: dict[str, Any], _context: Any = None) -> dict[str, Any]:
    """AWS Lambda entrypoint triggered by S3 ObjectCreated events."""
    results: list[dict[str, Any]] = []
    for record in event.get("Records", []):
        bucket = record["s3"]["bucket"]["name"]
        key = unquote_plus(record["s3"]["object"]["key"])
        results.append(process_media_object(bucket=bucket, key=key))
    return {"processed": results}
