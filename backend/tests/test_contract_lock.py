"""API Contract Lock, CORS header, and edge-case validation tests for TurtleShell."""

from __future__ import annotations

import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
os.environ["TURTLESHELL_LOCAL_TEST"] = "1"

from common.db import LocalTransactionalStore
from functions import animals, claim_relay, confirm_relay, donations, needs, profile, route_optimizer


def _invoke(handler, method: str, body: dict | None = None, path_params: dict | None = None) -> tuple[int, dict, dict]:
    event = {
        "requestContext": {
            "http": {"method": method},
            "authorizer": {"jwt": {"claims": {"sub": "u_contract_test"}}},
        },
        "pathParameters": path_params or {},
        "body": json.dumps(body) if body is not None else "",
    }
    res = handler.lambda_handler(event)
    return res["statusCode"], res["headers"], json.loads(res["body"])


def _assert_cors(test_case: unittest.TestCase, headers: dict) -> None:
    test_case.assertIn("Access-Control-Allow-Origin", headers)
    test_case.assertIn("Access-Control-Allow-Headers", headers)
    test_case.assertIn("Authorization", headers["Access-Control-Allow-Headers"])
    test_case.assertIn("Content-Type", headers["Access-Control-Allow-Headers"])
    test_case.assertIn("Access-Control-Allow-Methods", headers)
    test_case.assertEqual(headers["Content-Type"], "application/json")


class TestApiContractLock(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp_db = tempfile.NamedTemporaryFile(delete=False, suffix=".sqlite3")
        self.tmp_db.close()
        os.environ["LOCAL_TEST_DB_PATH"] = self.tmp_db.name
        LocalTransactionalStore(self.tmp_db.name).clear()

    def tearDown(self) -> None:
        if os.path.exists(self.tmp_db.name):
            os.remove(self.tmp_db.name)

    def test_end_to_end_contract_fields_and_cors(self) -> None:
        # 1. Needs contract
        code, headers, need = _invoke(
            needs,
            "POST",
            {
                "title": "Old Age Home: Need 20 T-shirts",
                "category": "winter_clothes",
                "residentType": "old_age_home",
                "totalQty": 20,
                "lat": 26.929,
                "lng": 75.819,
                "urgencyScore": 9,
            },
        )
        self.assertEqual(code, 201)
        _assert_cors(self, headers)
        for key in (
            "needId",
            "title",
            "category",
            "totalQty",
            "remainingQty",
            "fulfilledQty",
            "urgencyScore",
            "status",
            "lat",
            "lng",
            "geohash",
        ):
            self.assertIn(key, need)
        self.assertEqual(need["remainingQty"], 20)

        # 2. Donations contract (5 + 10 + 5)
        donor_ids = []
        for qty, lat, lng in [(5, 26.914, 75.789), (10, 26.920, 75.800), (5, 26.926, 75.812)]:
            code, headers, don = _invoke(
                donations,
                "POST",
                {"category": "winter_clothes", "qty": qty, "lat": lat, "lng": lng},
            )
            self.assertEqual(code, 201)
            _assert_cors(self, headers)
            for key in ("offerId", "title", "category", "availableQty", "reservedQty", "status", "geohash"):
                self.assertIn(key, don)
            donor_ids.append(don["offerId"])

        # 3. Animals contract
        code, headers, anim = _invoke(
            animals,
            "POST",
            {"species": "Dog", "photoKey": "animals/test.jpg", "lat": 26.918, "lng": 75.796},
        )
        self.assertEqual(code, 201)
        _assert_cors(self, headers)
        for key in ("pinId", "species", "photoKey", "aiVerified", "status", "geohash"):
            self.assertIn(key, anim)

        # 4. Route optimizer contract
        code, headers, opt = _invoke(
            route_optimizer,
            "POST",
            {
                "origin": [75.78, 26.91],
                "destination": [75.82, 26.93],
                "maxDetourKm": 2.0,
                "category": "winter_clothes",
            },
        )
        self.assertEqual(code, 200)
        _assert_cors(self, headers)
        for key in ("route", "bundles", "corridorAnimals"):
            self.assertIn(key, opt)
        bundle = opt["bundles"][0]
        for key in (
            "needId",
            "title",
            "category",
            "neededQty",
            "stops",
            "totalFulfilled",
            "exactMatch",
            "detourKm",
            "score",
        ):
            self.assertIn(key, bundle)
        self.assertTrue(bundle["exactMatch"])
        self.assertEqual(bundle["totalFulfilled"], 20)

        # 5. Claim relay contract + status sync
        code, headers, claim = _invoke(
            claim_relay,
            "POST",
            {
                "needId": need["needId"],
                "detourKm": bundle["detourKm"],
                "stops": [{"offerId": s["offerId"], "qty": s["qty"]} for s in bundle["stops"]],
            },
        )
        self.assertEqual(code, 201)
        _assert_cors(self, headers)
        for key in ("relayId", "needId", "needTitle", "stops", "totalQty", "detourKm", "handoverOtp", "state", "createdAt"):
            self.assertIn(key, claim)
        self.assertEqual(len(claim["handoverOtp"]), 4)
        self.assertTrue(claim["handoverOtp"].isdigit())

        need_after_claim = LocalTransactionalStore(self.tmp_db.name).get_item(f"NEED#{need['needId']}", "META")
        self.assertEqual(need_after_claim["remainingQty"], 0)
        self.assertEqual(need_after_claim["status"], "FULFILLED")

        # 6. Confirm relay contract (invalid format -> wrong -> right -> duplicate)
        code, headers, err = _invoke(
            confirm_relay, "POST", {"otp": "12"}, path_params={"id": claim["relayId"]}
        )
        self.assertEqual(code, 400)
        self.assertEqual(err["code"], "INVALID_OTP_FORMAT")
        _assert_cors(self, headers)

        wrong_otp = "0000" if claim["handoverOtp"] != "0000" else "9999"
        code, headers, err = _invoke(
            confirm_relay, "POST", {"otp": wrong_otp}, path_params={"id": claim["relayId"]}
        )
        self.assertEqual(code, 400)
        self.assertEqual(err["code"], "INVALID_OTP")
        _assert_cors(self, headers)

        code, headers, ok = _invoke(
            confirm_relay, "POST", {"otp": claim["handoverOtp"]}, path_params={"id": claim["relayId"]}
        )
        self.assertEqual(code, 200)
        _assert_cors(self, headers)
        self.assertEqual(ok["state"], "DONE")
        self.assertEqual(ok["fulfilledQty"], 20)
        self.assertEqual(ok["needStatus"], "FULFILLED")

        code, headers, dup = _invoke(
            confirm_relay, "POST", {"otp": claim["handoverOtp"]}, path_params={"id": claim["relayId"]}
        )
        self.assertEqual(code, 409)
        self.assertEqual(dup["code"], "ALREADY_DONE")
        _assert_cors(self, headers)

        # 7. Profile contract
        code, headers, prof = _invoke(
            profile, "PUT", {"name": "Jaipur Shelter", "entityType": "old_age_home", "notifyTier": "ROUTE"}
        )
        self.assertEqual(code, 200)
        _assert_cors(self, headers)
        for key in ("userId", "name", "entityType", "notifyTier", "verifiedBadge"):
            self.assertIn(key, prof)

    def test_claim_rejects_duplicate_stop_missing_donor_and_category_mismatch(self) -> None:
        _, _, need = _invoke(
            needs,
            "POST",
            {"title": "Need 10 Blankets", "category": "blankets", "totalQty": 10, "lat": 26.92, "lng": 75.80},
        )
        _, _, blanket_donor = _invoke(
            donations,
            "POST",
            {"category": "blankets", "qty": 10, "lat": 26.92, "lng": 75.80},
        )
        _, _, clothes_donor = _invoke(
            donations,
            "POST",
            {"category": "winter_clothes", "qty": 10, "lat": 26.92, "lng": 75.80},
        )

        # Duplicate stop -> 400 DUPLICATE_STOP
        code, _, body = _invoke(
            claim_relay,
            "POST",
            {
                "needId": need["needId"],
                "stops": [
                    {"offerId": blanket_donor["offerId"], "qty": 5},
                    {"offerId": blanket_donor["offerId"], "qty": 5},
                ],
            },
        )
        self.assertEqual(code, 400)
        self.assertEqual(body["code"], "DUPLICATE_STOP")

        # Missing donor -> 404 DONOR_NOT_FOUND
        code, _, body = _invoke(
            claim_relay,
            "POST",
            {"needId": need["needId"], "stops": [{"offerId": "d_does_not_exist", "qty": 5}]},
        )
        self.assertEqual(code, 404)
        self.assertEqual(body["code"], "DONOR_NOT_FOUND")

        # Category mismatch -> 400 CATEGORY_MISMATCH
        code, _, body = _invoke(
            claim_relay,
            "POST",
            {"needId": need["needId"], "stops": [{"offerId": clothes_donor["offerId"], "qty": 10}]},
        )
        self.assertEqual(code, 400)
        self.assertEqual(body["code"], "CATEGORY_MISMATCH")

        # Invalid detourKm -> 400 INVALID_DETOUR
        code, _, body = _invoke(
            claim_relay,
            "POST",
            {
                "needId": need["needId"],
                "detourKm": -1.5,
                "stops": [{"offerId": blanket_donor["offerId"], "qty": 5}],
            },
        )
        self.assertEqual(code, 400)
        self.assertEqual(body["code"], "INVALID_DETOUR")


if __name__ == "__main__":
    unittest.main()
