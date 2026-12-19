"""Unit tests for Rekognition + Bedrock AI verification pipeline."""

import io
import json
import os
import sys
import tempfile
import unittest

sys.path.insert(0, os.path.abspath(os.path.join(os.path.dirname(__file__), "..")))
os.environ["TURTLESHELL_LOCAL_TEST"] = "1"

from common.db import LocalTransactionalStore
from functions import animals, verify_media


class _StubRekognition:
    def __init__(self, mod_labels=None, labels=None) -> None:
        self._mod_labels = mod_labels or []
        self._labels = labels or []

    def detect_moderation_labels(self, **_kwargs):
        return {"ModerationLabels": self._mod_labels}

    def detect_labels(self, **_kwargs):
        return {"Labels": self._labels}


class _StubBedrock:
    def __init__(self, text: str) -> None:
        self._text = text

    def invoke_model(self, **_kwargs):
        payload = {"content": [{"text": self._text}]}
        return {"body": io.BytesIO(json.dumps(payload).encode("utf-8"))}


class TestVerifyMedia(unittest.TestCase):
    def setUp(self) -> None:
        self.tmp_db = tempfile.NamedTemporaryFile(delete=False, suffix=".sqlite3")
        self.tmp_db.close()
        os.environ["LOCAL_TEST_DB_PATH"] = self.tmp_db.name
        LocalTransactionalStore(self.tmp_db.name).clear()

    def tearDown(self) -> None:
        if os.path.exists(self.tmp_db.name):
            os.remove(self.tmp_db.name)

    def _create_animal(self, photo_key: str) -> str:
        res = animals.lambda_handler(
            {
                "requestContext": {
                    "http": {"method": "POST"},
                    "authorizer": {"jwt": {"claims": {"sub": "u_ai"}}},
                },
                "body": json.dumps(
                    {
                        "photoKey": photo_key,
                        "lat": 26.910,
                        "lng": 75.781,
                        "notes": "Shivering dog near gate",
                    }
                ),
            }
        )
        self.assertEqual(res["statusCode"], 201)
        return json.loads(res["body"])["pinId"]

    def test_markdown_fenced_bedrock_json_updates_animal(self) -> None:
        pin_id = self._create_animal("animals/dog_ok.jpg")
        rek = _StubRekognition(
            mod_labels=[],
            labels=[{"Name": "Dog", "Confidence": 98.2}, {"Name": "Pet", "Confidence": 95.0}],
        )
        bedrock = _StubBedrock(
            '```json\n{"aiSummary":"Cold-exposed stray dog near gate needs a warm blanket.","urgencyScore":9,"suggestedNeeds":["blanket","food"],"verified":true}\n```'
        )
        result = verify_media.process_media_object(
            bucket="turtleshell-media",
            key="animals/dog_ok.jpg",
            rekognition_client=rek,
            bedrock_client=bedrock,
        )
        self.assertEqual(result["status"], "ACTIVE")
        self.assertTrue(result["aiVerified"])
        self.assertEqual(result["urgencyScore"], 9)

        stored = LocalTransactionalStore(self.tmp_db.name).get_item(f"ANIMAL#{pin_id}", "META")
        self.assertEqual(stored["status"], "ACTIVE")
        self.assertEqual(stored["urgencyScore"], 9)
        self.assertIn("warm blanket", stored["aiSummary"])

    def test_unsafe_moderation_rejects_item(self) -> None:
        pin_id = self._create_animal("animals/unsafe.jpg")
        rek = _StubRekognition(
            mod_labels=[{"Name": "Graphic Violence", "Confidence": 91.5}],
            labels=[{"Name": "Dog", "Confidence": 80.0}],
        )
        result = verify_media.process_media_object(
            bucket="turtleshell-media",
            key="animals/unsafe.jpg",
            rekognition_client=rek,
            bedrock_client=_StubBedrock("{}"),
        )
        self.assertEqual(result["status"], "REJECTED")
        stored = LocalTransactionalStore(self.tmp_db.name).get_item(f"ANIMAL#{pin_id}", "META")
        self.assertEqual(stored["status"], "REJECTED")
        self.assertFalse(stored["aiVerified"])


if __name__ == "__main__":
    unittest.main()
