"""Unit tests for geohash encoding, Decimal serialization, and detour calculations."""

import json
import os
import sys
import unittest
from decimal import Decimal

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
os.environ["TURTLESHELL_LOCAL_TEST"] = "1"

from common.db import encode_geohash, geohash_neighbors, haversine_detour, haversine_km
from common.responses import json_response, sanitize_decimals


class TestCommonHelpers(unittest.TestCase):
    def test_jaipur_geohash_prefix_and_neighbors(self) -> None:
        gh = encode_geohash(26.9124, 75.7873, precision=5)
        self.assertEqual(len(gh), 5)
        self.assertTrue(gh.startswith("ts"))
        neighbors = geohash_neighbors(gh)
        self.assertIn(gh, neighbors)
        self.assertEqual(len(neighbors), 9)

    def test_decimal_serialization(self) -> None:
        payload = {
            "remainingQty": Decimal("20"),
            "detourKm": Decimal("1.45"),
            "nested": [{"qty": Decimal("5")}],
        }
        cleaned = sanitize_decimals(payload)
        self.assertIsInstance(cleaned["remainingQty"], int)
        self.assertEqual(cleaned["remainingQty"], 20)
        self.assertIsInstance(cleaned["detourKm"], float)
        self.assertEqual(cleaned["detourKm"], 1.45)

        resp = json_response(200, payload)
        decoded = json.loads(resp["body"])
        self.assertEqual(decoded["remainingQty"], 20)
        self.assertEqual(decoded["nested"][0]["qty"], 5)

    def test_haversine_detour_on_corridor(self) -> None:
        origin = (26.910, 75.780)
        dest = (26.930, 75.820)
        midpoint = (26.920, 75.800)
        far_point = (27.100, 76.100)
        mid_detour = haversine_detour(origin, dest, midpoint)
        far_detour = haversine_detour(origin, dest, far_point)
        self.assertLess(mid_detour, 0.5)
        self.assertGreater(far_detour, 15.0)
        self.assertGreater(haversine_km(origin[0], origin[1], dest[0], dest[1]), 3.0)


if __name__ == "__main__":
    unittest.main()
