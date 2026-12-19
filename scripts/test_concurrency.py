"""Parallel concurrency proof script for TurtleShell atomic TransactWriteItems guard.

Fires concurrent claim requests against the same 20-unit need (5 + 10 + 5) and proves:
- Exactly 1 request succeeds (HTTP 201 / 200)
- All concurrent competing requests receive HTTP 409 Conflict
- Total allocated quantity never exceeds 20
"""

from __future__ import annotations

import argparse
import json
import os
import sys
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BACKEND_DIR = os.path.join(ROOT, "backend")
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from scripts.seed_demo import seed_all


def _fire_http_claim(api_base_url: str, jwt_token: str, payload: dict) -> tuple[int, dict]:
    req = urllib.request.Request(
        url=f"{api_base_url.rstrip('/')}/relays/claim",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {jwt_token}",
        },
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            return resp.status, json.loads(resp.read().decode("utf-8"))
    except urllib.error.HTTPError as err:
        body = err.read().decode("utf-8")
        try:
            parsed = json.loads(body)
        except json.JSONDecodeError:
            parsed = {"raw": body}
        return err.code, parsed


def _fire_lambda_claim(payload: dict, worker_idx: int) -> tuple[int, dict]:
    from functions import claim_relay

    event = {
        "requestContext": {
            "http": {"method": "POST"},
            "authorizer": {"jwt": {"claims": {"sub": f"volunteer_{worker_idx}"}}},
        },
        "headers": {"x-test-user": f"volunteer_{worker_idx}"},
        "body": json.dumps(payload),
    }
    res = claim_relay.lambda_handler(event)
    return res["statusCode"], json.loads(res["body"])


def main() -> None:
    parser = argparse.ArgumentParser(description="Verify atomic concurrency lock on 20-unit claim.")
    parser.add_argument(
        "--local-test",
        action="store_true",
        help="Run against local transactional SQLite store when AWS credentials are inactive.",
    )
    parser.add_argument(
        "--workers",
        type=int,
        default=4,
        help="Number of simultaneous parallel claim requests to fire (default: 4).",
    )
    parser.add_argument(
        "--api-url",
        default=os.environ.get("TURTLESHELL_API_URL", ""),
        help="Optional live API Gateway base URL (requires --jwt or TURTLESHELL_JWT).",
    )
    parser.add_argument(
        "--jwt",
        default=os.environ.get("TURTLESHELL_JWT", ""),
        help="Cognito ID Token for live HTTP API testing.",
    )
    args = parser.parse_args()

    if args.local_test:
        os.environ["TURTLESHELL_LOCAL_TEST"] = "1"

    use_http = bool(args.api_url and args.jwt and not args.local_test)
    if not use_http:
        seed_all(local_test=args.local_test)

    claim_payload = {
        "needId": "n_oldage20",
        "stops": [
            {"offerId": "d_donor5a", "qty": 5},
            {"offerId": "d_donor10b", "qty": 10},
            {"offerId": "d_donor5c", "qty": 5},
        ],
        "detourKm": 1.4,
    }

    with ThreadPoolExecutor(max_workers=args.workers) as pool:
        if use_http:
            futures = [
                pool.submit(_fire_http_claim, args.api_url, args.jwt, claim_payload)
                for _ in range(args.workers)
            ]
        else:
            futures = [
                pool.submit(_fire_lambda_claim, claim_payload, idx)
                for idx in range(args.workers)
            ]
        results = [f.result() for f in futures]

    successes = [r for r in results if r[0] in (200, 201)]
    conflicts = [r for r in results if r[0] == 409]
    total_allocated = sum(int(r[1].get("totalQty", 20)) for r in successes)

    print(f"Fired {args.workers} parallel /relays/claim requests against 20-unit need n_oldage20:")
    for idx, (status, body) in enumerate(results, start=1):
        print(f"  Request #{idx}: HTTP {status} -> {json.dumps(body)}")

    assert len(successes) == 1, f"Expected exactly 1 winner, got {len(successes)}"
    assert len(conflicts) == args.workers - 1, f"Expected {args.workers - 1} conflicts, got {len(conflicts)}"
    assert total_allocated <= 20, f"Over-allocation detected: {total_allocated}"

    if not use_http:
        from common.db import get_item

        need_after = get_item("NEED#n_oldage20", "META")
        assert int(need_after["remainingQty"]) == 0, f"Unexpected remainingQty: {need_after['remainingQty']}"
        print(
            f"PROOF PASSED: Need remainingQty={need_after['remainingQty']}, "
            f"winners={len(successes)}, conflicts={len(conflicts)}, total_allocated={total_allocated}/20."
        )
    else:
        print(
            f"LIVE HTTP PROOF PASSED: winners={len(successes)}, "
            f"conflicts={len(conflicts)}, total_allocated={total_allocated}/20."
        )


if __name__ == "__main__":
    main()
