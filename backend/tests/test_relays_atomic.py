"""Unit tests for atomic TransactWriteItems claim guard and 4-digit OTP handover."""

import json
import os
import sys
import tempfile
import unittest
from concurrent.futures import ThreadPoolExecutor

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
os.environ["TURTLESHELL_LOCAL_TEST"] = "1"

from common.db import LocalTransactionalStore
from functions import claim_relay, confirm_relay, donations, needs


class TestAtomicRelays(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp_db = tempfile.NamedTemporaryFile(delete=False, suffix=".sqlite3")
        self.tmp_db.close()
        os.environ["LOCAL_TEST_DB_PATH"] = self.tmp_db.name
        LocalTransactionalStore(self.tmp_db.name).clear()

    def tearDown(self) -> None:
        if os.path.exists(self.tmp_db.name):
            os.remove(self.tmp_db.name)

    def _post(self, handler, body: dict, path_params: dict | None = None) -> tuple[int, dict]:
        event = {
            "requestContext": {
                "http": {"method": "POST"},
                "authorizer": {"jwt": {"claims": {"sub": "u_tester"}}},
            },
            "body": json.dumps(body),
            "pathParameters": path_params or {},
        }
        res = handler.lambda_handler(event)
        return res["statusCode"], json.loads(res["body"])

    def _seed_20_need_and_5_10_5_donors(self) -> tuple[str, list[str]]:
        code, need = self._post(
            needs,
            {
                "title": "Need 20 T-shirts",
                "category": "winter_clothes",
                "totalQty": 20,
                "lat": 26.9124,
                "lng": 75.7873,
                "notes": "Old age home night shift",
            },
        )
        self.assertEqual(code, 201)
        donor_ids = []
        for qty, lat, lng in [(5, 26.913, 75.788), (10, 26.916, 75.795), (5, 26.921, 75.805)]:
            d_code, donor = self._post(
                donations,
                {"category": "winter_clothes", "qty": qty, "lat": lat, "lng": lng},
            )
            self.assertEqual(d_code, 201)
            donor_ids.append(donor["offerId"])
        return need["needId"], donor_ids

    def test_parallel_claims_one_200_one_409_never_exceeds_20(self) -> None:
        need_id, donor_ids = self._seed_20_need_and_5_10_5_donors()
        payload = {
            "needId": need_id,
            "stops": [
                {"offerId": donor_ids[0], "qty": 5},
                {"offerId": donor_ids[1], "qty": 10},
                {"offerId": donor_ids[2], "qty": 5},
            ],
            "detourKm": 1.4,
        }

        with ThreadPoolExecutor(max_workers=2) as pool:
            futures = [pool.submit(self._post, claim_relay, payload) for _ in range(2)]
            results = [f.result() for f in futures]

        statuses = sorted(r[0] for r in results)
        self.assertEqual(statuses, [201, 409])

        store = LocalTransactionalStore(self.tmp_db.name)
        need_after = store.get_item(f"NEED#{need_id}", "META")
        self.assertEqual(need_after["remainingQty"], 0)
        for d_id, expected_reserved in zip(donor_ids, [5, 10, 5]):
            d_item = store.get_item(f"DONOR#{d_id}", "META")
            self.assertEqual(d_item["availableQty"], 0)
            self.assertEqual(d_item["reservedQty"], expected_reserved)

    def test_otp_confirm_wrong_returns_400_right_marks_done(self) -> None:
        need_id, donor_ids = self._seed_20_need_and_5_10_5_donors()
        code, claim = self._post(
            claim_relay,
            {
                "needId": need_id,
                "stops": [
                    {"offerId": donor_ids[0], "qty": 5},
                    {"offerId": donor_ids[1], "qty": 10},
                    {"offerId": donor_ids[2], "qty": 5},
                ],
            },
        )
        self.assertEqual(code, 201)
        relay_id = claim["relayId"]
        otp = claim["handoverOtp"]
        self.assertEqual(len(otp), 4)

        wrong_otp = "0000" if otp != "0000" else "9999"
        bad_code, bad_body = self._post(
            confirm_relay, {"otp": wrong_otp}, path_params={"id": relay_id}
        )
        self.assertEqual(bad_code, 400)
        self.assertEqual(bad_body["code"], "INVALID_OTP")

        ok_code, ok_body = self._post(
            confirm_relay, {"otp": otp}, path_params={"id": relay_id}
        )
        self.assertEqual(ok_code, 200)
        self.assertEqual(ok_body["state"], "DONE")

        store = LocalTransactionalStore(self.tmp_db.name)
        need_after = store.get_item(f"NEED#{need_id}", "META")
        self.assertEqual(need_after["fulfilledQty"], 20)
        self.assertEqual(need_after["status"], "FULFILLED")


if __name__ == "__main__":
    unittest.main()
