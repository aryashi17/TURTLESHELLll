"""Unit tests for presign_upload, profile privacy tiers, and geohash discovery queries."""

import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
os.environ["TURTLESHELL_LOCAL_TEST"] = "1"

from common.db import LocalTransactionalStore
from functions import donations, needs, presign_upload, profile


class TestEndpoints(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp_db = tempfile.NamedTemporaryFile(delete=False, suffix=".sqlite3")
        self.tmp_db.close()
        os.environ["LOCAL_TEST_DB_PATH"] = self.tmp_db.name
        LocalTransactionalStore(self.tmp_db.name).clear()

    def tearDown(self) -> None:
        if os.path.exists(self.tmp_db.name):
            os.remove(self.tmp_db.name)

    def test_presign_upload_validation_and_prefixes(self) -> None:
        res_animal = presign_upload.lambda_handler(
            {"body": json.dumps({"contentType": "image/jpeg", "entityType": "ANIMAL"})}
        )
        self.assertEqual(res_animal["statusCode"], 200)
        body_animal = json.loads(res_animal["body"])
        self.assertTrue(body_animal["photoKey"].startswith("animals/"))
        self.assertTrue(body_animal["photoKey"].endswith(".jpg"))

        res_bad = presign_upload.lambda_handler(
            {"body": json.dumps({"contentType": "application/pdf", "entityType": "DONATION"})}
        )
        self.assertEqual(res_bad["statusCode"], 400)

    def test_unified_profile_privacy_tiers(self) -> None:
        put_res = profile.lambda_handler(
            {
                "requestContext": {
                    "http": {"method": "PUT"},
                    "authorizer": {"jwt": {"claims": {"sub": "u_unified_1"}}},
                },
                "body": json.dumps(
                    {
                        "name": "Jaipur Old Age Home",
                        "entityType": "old_age_home",
                        "notifyTier": "NONE",
                        "lat": 26.9124,
                        "lng": 75.7873,
                    }
                ),
            }
        )
        self.assertEqual(put_res["statusCode"], 200)
        saved = json.loads(put_res["body"])
        self.assertEqual(saved["entityType"], "old_age_home")
        self.assertEqual(saved["notifyTier"], "NONE")
        self.assertEqual(len(saved["homeGeohash"]), 5)

        get_res = profile.lambda_handler(
            {
                "requestContext": {
                    "http": {"method": "GET"},
                    "authorizer": {"jwt": {"claims": {"sub": "u_unified_1"}}},
                }
            }
        )
        self.assertEqual(get_res["statusCode"], 200)
        self.assertEqual(json.loads(get_res["body"])["notifyTier"], "NONE")

    def test_geohash_gsi_discovery_filters_distant_items(self) -> None:
        needs.lambda_handler(
            {
                "requestContext": {
                    "http": {"method": "POST"},
                    "authorizer": {"jwt": {"claims": {"sub": "u1"}}},
                },
                "body": json.dumps(
                    {
                        "title": "Jaipur Need",
                        "category": "winter_clothes",
                        "totalQty": 10,
                        "lat": 26.9124,
                        "lng": 75.7873,
                    }
                ),
            }
        )
        needs.lambda_handler(
            {
                "requestContext": {
                    "http": {"method": "POST"},
                    "authorizer": {"jwt": {"claims": {"sub": "u2"}}},
                },
                "body": json.dumps(
                    {
                        "title": "Bengaluru Need",
                        "category": "blankets",
                        "totalQty": 5,
                        "lat": 12.9716,
                        "lng": 77.5946,
                    }
                ),
            }
        )
        res = needs.lambda_handler(
            {
                "requestContext": {"http": {"method": "GET"}},
                "queryStringParameters": {"lat": "26.9130", "lng": "75.7880"},
            }
        )
        self.assertEqual(res["statusCode"], 200)
        found = json.loads(res["body"])["needs"]
        self.assertEqual(len(found), 1)
        self.assertEqual(found[0]["title"], "Jaipur Need")

        don_res = donations.lambda_handler(
            {"requestContext": {"http": {"method": "GET"}}, "queryStringParameters": None}
        )
        self.assertEqual(don_res["statusCode"], 200)


if __name__ == "__main__":
    unittest.main()
