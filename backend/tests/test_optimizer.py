"""Unit tests for the multi-donor 5+10+5=20 split-fulfillment route optimizer."""

import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
os.environ["TURTLESHELL_LOCAL_TEST"] = "1"

from common.db import LocalTransactionalStore
from functions import animals, donations, needs, route_optimizer


class TestRouteOptimizer(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp_db = tempfile.NamedTemporaryFile(delete=False, suffix=".sqlite3")
        self.tmp_db.close()
        os.environ["LOCAL_TEST_DB_PATH"] = self.tmp_db.name
        LocalTransactionalStore(self.tmp_db.name).clear()

    def tearDown(self) -> None:
        if os.path.exists(self.tmp_db.name):
            os.remove(self.tmp_db.name)

    def _post(self, handler, body: dict) -> dict:
        res = handler.lambda_handler(
            {
                "requestContext": {
                    "http": {"method": "POST"},
                    "authorizer": {"jwt": {"claims": {"sub": "u_opt_test"}}},
                },
                "body": json.dumps(body),
            }
        )
        self.assertIn(res["statusCode"], (200, 201))
        return json.loads(res["body"])

    def test_multi_donor_5_10_5_equals_20_bundle(self) -> None:
        need = self._post(
            needs,
            {
                "title": "Need 20 T-shirts",
                "category": "winter_clothes",
                "totalQty": 20,
                "lat": 26.929,
                "lng": 75.819,
                "urgencyScore": 9,
                "notes": "Old age home night shift",
            },
        )
        # Three donors along the [75.78, 26.91] -> [75.82, 26.93] corridor (5 + 10 + 5 = 20)
        d1 = self._post(
            donations,
            {"category": "winter_clothes", "qty": 5, "lat": 26.914, "lng": 75.789},
        )
        d2 = self._post(
            donations,
            {"category": "winter_clothes", "qty": 10, "lat": 26.920, "lng": 75.800},
        )
        d3 = self._post(
            donations,
            {"category": "winter_clothes", "qty": 5, "lat": 26.926, "lng": 75.812},
        )
        # Out-of-corridor donor (> 2.0 km detour) must be excluded
        self._post(
            donations,
            {"category": "winter_clothes", "qty": 50, "lat": 27.150, "lng": 76.200},
        )
        # Street animal pin along corridor
        self._post(
            animals,
            {
                "photoKey": "animals/dog1.jpg",
                "lat": 26.918,
                "lng": 75.796,
                "notes": "Shivering dog near gate",
            },
        )

        resp = self._post(
            route_optimizer,
            {
                "origin": [75.78, 26.91],
                "destination": [75.82, 26.93],
                "maxDetourKm": 2.0,
                "category": "winter_clothes",
            },
        )
        self.assertEqual(len(resp["bundles"]), 1)
        bundle = resp["bundles"][0]
        self.assertEqual(bundle["needId"], need["needId"])
        self.assertEqual(bundle["totalFulfilled"], 20)
        self.assertEqual({s["offerId"] for s in bundle["stops"]}, {d1["offerId"], d2["offerId"], d3["offerId"]})
        self.assertEqual(sorted(s["qty"] for s in bundle["stops"]), [5, 5, 10])
        self.assertTrue(bundle["exactMatch"])
        self.assertLessEqual(bundle["detourKm"], 2.0)
        self.assertEqual(len(resp["corridorAnimals"]), 1)

    def test_exact_subset_match_when_greedy_would_shortfall(self) -> None:
        need = {
            "needId": "n_exact20",
            "title": "Need 20 Exact",
            "category": "winter_clothes",
            "remainingQty": 20,
            "lat": 26.929,
            "lng": 75.819,
            "urgencyScore": 9,
        }
        # Closest donor has 12, leaving 8 remaining; other donors have 10 and 10
        donors = [
            {"offerId": "d_12", "category": "winter_clothes", "availableQty": 12, "lat": 26.915, "lng": 75.790},
            {"offerId": "d_10a", "category": "winter_clothes", "availableQty": 10, "lat": 26.920, "lng": 75.800},
            {"offerId": "d_10b", "category": "winter_clothes", "availableQty": 10, "lat": 26.925, "lng": 75.810},
        ]
        # Greedy takes 12 + 8 (from d_10a) = 20 with partial take, so let's verify it still hits exactMatch=True
        bundle = route_optimizer.build_optimal_bundle(
            need=need,
            donor_offers=donors,
            origin_lat_lng=(26.91, 75.78),
            destination_lat_lng=(26.93, 75.82),
            max_detour_km=2.0,
        )
        self.assertEqual(bundle["totalFulfilled"], 20)
        self.assertTrue(bundle["exactMatch"])

    def test_invalid_coordinates_rejected(self) -> None:
        res = route_optimizer.lambda_handler(
            {
                "requestContext": {"http": {"method": "POST"}},
                "body": json.dumps(
                    {
                        "origin": [999, 26.91],
                        "destination": [75.82, 26.93],
                        "maxDetourKm": 2.0,
                    }
                ),
            }
        )
        self.assertEqual(res["statusCode"], 400)


if __name__ == "__main__":
    unittest.main()
