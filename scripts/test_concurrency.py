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
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BACKEND_DIR = os.path.join(ROOT, "backend")
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)
if ROOT not in sys.path:
    sys.path.insert(0, ROOT)

from scripts.seed_demo import seed_all


def _fire_http_request(
    api_base_url: str, jwt_token: str, path: str, payload: dict
) -> tuple[int, dict, float]:
    req = urllib.request.Request(
        url=f"{api_base_url.rstrip('/')}{path}",
        data=json.dumps(payload).encode("utf-8"),
        headers={
            "Content-Type": "application/json",
            "Authorization": f"Bearer {jwt_token}",
        },
        method="POST",
    )
    t0 = time.perf_counter()
    try:
        with urllib.request.urlopen(req, timeout=15) as resp:
            elapsed_ms = (time.perf_counter() - t0) * 1000.0
            return resp.status, json.loads(resp.read().decode("utf-8")), elapsed_ms
    except urllib.error.HTTPError as err:
        elapsed_ms = (time.perf_counter() - t0) * 1000.0
        body = err.read().decode("utf-8")
        try:
            parsed = json.loads(body)
        except json.JSONDecodeError:
            parsed = {"raw": body}
        return err.code, parsed, elapsed_ms


def _fire_http_claim(api_base_url: str, jwt_token: str, payload: dict) -> tuple[int, dict, float]:
    return _fire_http_request(api_base_url, jwt_token, "/relays/claim", payload)


def _fire_lambda_claim(payload: dict, worker_idx: int) -> tuple[int, dict, float]:
    from functions import claim_relay

    event = {
        "requestContext": {
            "http": {"method": "POST"},
            "authorizer": {"jwt": {"claims": {"sub": f"volunteer_{worker_idx}"}}},
        },
        "headers": {"x-test-user": f"volunteer_{worker_idx}"},
        "body": json.dumps(payload),
    }
    t0 = time.perf_counter()
    res = claim_relay.lambda_handler(event)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    return res["statusCode"], json.loads(res["body"]), elapsed_ms


def _fire_lambda_confirm(relay_id: str, otp: str) -> tuple[int, dict, float]:
    from functions import confirm_relay

    event = {
        "requestContext": {
            "http": {"method": "POST"},
            "authorizer": {"jwt": {"claims": {"sub": "shelter_receiver"}}},
        },
        "pathParameters": {"id": relay_id},
        "body": json.dumps({"otp": otp}),
    }
    t0 = time.perf_counter()
    res = confirm_relay.lambda_handler(event)
    elapsed_ms = (time.perf_counter() - t0) * 1000.0
    return res["statusCode"], json.loads(res["body"]), elapsed_ms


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
        "--verify-otp",
        action="store_true",
        help="Also verify wrong OTP (400), right OTP (200 DONE), and duplicate OTP (409) on winner.",
    )
    parser.add_argument(
        "--save-output",
        default="",
        help="Optional file path to save proof output for demo evidence.",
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

    lines: list[str] = []
    def emit(line: str) -> None:
        lines.append(line)
        print(line)

    mode_label = "LIVE-HTTP" if use_http else ("LOCAL-TEST" if args.local_test else "AWS-DYNAMODB")
    emit(f"[{mode_label}] {datetime.now(timezone.utc).isoformat()}")
    emit(f"Fired {args.workers} parallel /relays/claim requests against 20-unit need n_oldage20:")
    for idx, (status, body, elapsed_ms) in enumerate(results, start=1):
        emit(f"  Request #{idx} ({elapsed_ms:.1f} ms): HTTP {status} -> {json.dumps(body)}")

    assert len(successes) == 1, f"Expected exactly 1 winner, got {len(successes)}"
    assert len(conflicts) == args.workers - 1, f"Expected {args.workers - 1} conflicts, got {len(conflicts)}"
    assert total_allocated <= 20, f"Over-allocation detected: {total_allocated}"

    winner = successes[0][1]
    if not use_http:
        from common.db import get_item

        need_after = get_item("NEED#n_oldage20", "META")
        assert int(need_after["remainingQty"]) == 0, f"Unexpected remainingQty: {need_after['remainingQty']}"
        for offer_id, expected_reserved in [("d_donor5a", 5), ("d_donor10b", 10), ("d_donor5c", 5)]:
            donor_after = get_item(f"DONOR#{offer_id}", "META")
            assert int(donor_after["availableQty"]) == 0, f"Unexpected availableQty for {offer_id}"
            assert int(donor_after["reservedQty"]) == expected_reserved, f"Unexpected reservedQty for {offer_id}"
        emit(
            f"PROOF PASSED: Need remainingQty={need_after['remainingQty']} (status={need_after.get('status')}), "
            f"winners={len(successes)}, conflicts={len(conflicts)}, total_allocated={total_allocated}/20."
        )
    else:
        emit(
            f"LIVE HTTP PROOF PASSED: winners={len(successes)}, "
            f"conflicts={len(conflicts)}, total_allocated={total_allocated}/20."
        )

    if args.verify_otp:
        relay_id = winner["relayId"]
        right_otp = str(winner["handoverOtp"])
        wrong_otp = "0000" if right_otp != "0000" else "9999"

        if use_http:
            bad_code, bad_body, _ = _fire_http_request(
                args.api_url, args.jwt, f"/relays/{relay_id}/confirm", {"otp": wrong_otp}
            )
            ok_code, ok_body, _ = _fire_http_request(
                args.api_url, args.jwt, f"/relays/{relay_id}/confirm", {"otp": right_otp}
            )
            dup_code, dup_body, _ = _fire_http_request(
                args.api_url, args.jwt, f"/relays/{relay_id}/confirm", {"otp": right_otp}
            )
        else:
            bad_code, bad_body, _ = _fire_lambda_confirm(relay_id, wrong_otp)
            ok_code, ok_body, _ = _fire_lambda_confirm(relay_id, right_otp)
            dup_code, dup_body, _ = _fire_lambda_confirm(relay_id, right_otp)

        emit(f"OTP CHECK ({relay_id}):")
        emit(f"  Wrong OTP ({wrong_otp}) -> HTTP {bad_code} {json.dumps(bad_body)}")
        emit(f"  Right OTP ({right_otp}) -> HTTP {ok_code} {json.dumps(ok_body)}")
        emit(f"  Replay OTP ({right_otp}) -> HTTP {dup_code} {json.dumps(dup_body)}")

        assert bad_code == 400 and bad_body.get("code") == "INVALID_OTP"
        assert ok_code == 200 and ok_body.get("state") == "DONE"
        assert dup_code == 409 and dup_body.get("code") == "ALREADY_DONE"
        emit("OTP HANDOVER PROOF PASSED: Wrong rejected (400), Right completed (200 DONE), Replay blocked (409).")

    if args.save_output:
        with open(args.save_output, "w", encoding="utf-8") as fh:
            fh.write("\n".join(lines) + "\n")
        print(f"Saved proof report to {args.save_output}")


if __name__ == "__main__":
    main()
