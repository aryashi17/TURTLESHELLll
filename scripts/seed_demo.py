"""Seed realistic TurtleShell winter demo scenario into DynamoDB (or --local-test store).

Seeds:
- Old Age Home needing 20 T-shirts (winter_clothes) + 3 partial donor offers (5, 10, 5)
- Orphanage needing 15 Sweaters & Jackets (winter_clothes) + matching donors (10, 5)
- Government School needing 12 Warm Blankets (blankets) + matching donors (8, 4)
- NGO Night Shelter needing 10 Hot Meal Packs (food) + matching donor (10)
- Diverse winter street animal rescue pins (Dog, Cat, Cow / Calf)
"""

from __future__ import annotations

import argparse
import os
import sys
from datetime import datetime, timezone

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), ".."))
BACKEND_DIR = os.path.join(ROOT, "backend")
if BACKEND_DIR not in sys.path:
    sys.path.insert(0, BACKEND_DIR)


def seed_all(local_test: bool = False) -> dict[str, str]:
    """Insert deterministic demo entities using shared DynamoDB single-table helpers."""
    if local_test:
        os.environ["TURTLESHELL_LOCAL_TEST"] = "1"
    from common.db import LocalTransactionalStore, encode_geohash, put_item

    if local_test:
        LocalTransactionalStore().clear()

    now_iso = datetime.now(timezone.utc).isoformat()

    needs_specs = [
        (
            "n_oldage20",
            "old_age_home",
            "Old Age Home: Need 20 T-shirts",
            "winter_clothes",
            "T-Shirts",
            20,
            9,
            26.9290,
            75.8190,
            "Night shift residents urgently need warm cotton/fleece T-shirts",
        ),
        (
            "n_orphanage15",
            "orphanage",
            "Orphanage: Need 15 Sweaters & Jackets",
            "winter_clothes",
            "Sweaters & Jackets",
            15,
            9,
            26.9245,
            75.8095,
            "Children aged 6-14 at Ashray Orphanage need warm sweaters and hooded jackets",
        ),
        (
            "n_school12",
            "govt_school",
            "Govt School: Need 12 Warm Blankets",
            "blankets",
            "Blankets & Quilts",
            12,
            8,
            26.9185,
            75.7985,
            "Morning shift students and hostel wing need heavy fleece blankets",
        ),
        (
            "n_ngo10",
            "ngo",
            "NGO Rain Basera: Need 10 Hot Meal Packs",
            "food",
            "Hot Meals",
            10,
            8,
            26.9155,
            75.7915,
            "Evening community meal distribution near railway station",
        ),
    ]
    for (
        need_id,
        resident_type,
        title,
        category,
        item_type,
        total_qty,
        urgency,
        lat,
        lng,
        notes,
    ) in needs_specs:
        gh5 = encode_geohash(lat, lng)
        put_item(
            {
                "PK": f"NEED#{need_id}",
                "SK": "META",
                "GSI1PK": f"GEO#{gh5}",
                "GSI1SK": f"NEED#{need_id}",
                "entityType": "NEED",
                "needId": need_id,
                "createdBy": f"{resident_type}_jaipur",
                "residentType": resident_type,
                "itemType": item_type,
                "title": title,
                "category": category,
                "totalQty": total_qty,
                "remainingQty": total_qty,
                "fulfilledQty": 0,
                "urgencyScore": urgency,
                "status": "OPEN",
                "lat": lat,
                "lng": lng,
                "geohash": gh5,
                "notes": notes,
                "createdAt": now_iso,
            }
        )

    donor_specs = [
        ("d_donor5a", "Donor A (MI Road): 5 T-shirts", "winter_clothes", 5, 26.9140, 75.7890),
        ("d_donor10b", "Donor B (Bapu Nagar): 10 T-shirts", "winter_clothes", 10, 26.9200, 75.8000),
        ("d_donor5c", "Donor C (Malviya Nagar): 5 T-shirts", "winter_clothes", 5, 26.9260, 75.8120),
        ("d_sweater10", "Donor D (Civil Lines): 10 Wool Sweaters", "winter_clothes", 10, 26.9165, 75.7925),
        ("d_jacket5", "Donor E (C-Scheme): 5 Winter Jackets", "winter_clothes", 5, 26.9220, 75.8040),
        ("d_blanket8", "Donor F (Vaishali): 8 Fleece Blankets", "blankets", 8, 26.9170, 75.7945),
        ("d_quilt4", "Donor G (Tonk Road): 4 Heavy Quilts", "blankets", 4, 26.9210, 75.8020),
        ("d_food10", "Community Kitchen: 10 Hot Meal Boxes", "food", 10, 26.9145, 75.7895),
    ]
    for offer_id, title, category, qty, lat, lng in donor_specs:
        gh5 = encode_geohash(lat, lng)
        put_item(
            {
                "PK": f"DONOR#{offer_id}",
                "SK": "META",
                "GSI1PK": f"GEO#{gh5}",
                "GSI1SK": f"DONOR#{offer_id}",
                "entityType": "DONATION",
                "offerId": offer_id,
                "donorId": f"user_{offer_id}",
                "title": title,
                "category": category,
                "availableQty": qty,
                "reservedQty": 0,
                "photoKey": f"donations/{offer_id}.jpg",
                "aiVerified": True,
                "aiSummary": f"Verified {category.replace('_', ' ')} bundle ({qty} units).",
                "urgencyScore": 7,
                "status": "OPEN",
                "lat": lat,
                "lng": lng,
                "geohash": gh5,
                "notes": "Packed and ready for commuter pickup",
                "createdAt": now_iso,
            }
        )

    animal_specs = [
        (
            "a_dog1",
            "Dog",
            26.9175,
            75.7950,
            "Shivering stray dog near university gate in cold wind",
            9,
            ["blanket", "food"],
        ),
        (
            "a_cat1",
            "Cat",
            26.9235,
            75.8065,
            "Cold-exposed stray cat and kittens sheltering behind clinic",
            8,
            ["blanket", "foster"],
        ),
        (
            "a_cow1",
            "Cow / Calf",
            26.9195,
            75.8010,
            "Young calf shivering near roadside market needing jute/blanket cover",
            8,
            ["blanket", "food"],
        ),
    ]
    for pin_id, species, lat, lng, summary, urgency, needs_list in animal_specs:
        gh5 = encode_geohash(lat, lng)
        put_item(
            {
                "PK": f"ANIMAL#{pin_id}",
                "SK": "META",
                "GSI1PK": f"GEO#{gh5}",
                "GSI1SK": f"ANIMAL#{pin_id}",
                "entityType": "ANIMAL",
                "pinId": pin_id,
                "pinnedBy": "commuter_jaipur",
                "species": species,
                "photoKey": f"animals/{pin_id}.jpg",
                "aiVerified": True,
                "aiSummary": summary,
                "urgencyScore": urgency,
                "needs": needs_list,
                "status": "ACTIVE",
                "lat": lat,
                "lng": lng,
                "geohash": gh5,
                "notes": summary,
                "createdAt": now_iso,
            }
        )

    return {
        "needIds": "n_oldage20,n_orphanage15,n_school12,n_ngo10",
        "offerIds": "d_donor5a..d_food10 (8 offers)",
        "animalIds": "a_dog1,a_cat1,a_cow1",
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Seed TurtleShell winter demo records.")
    parser.add_argument(
        "--local-test",
        action="store_true",
        help="Seed into the local transactional SQLite store instead of live AWS DynamoDB.",
    )
    args = parser.parse_args()
    summary = seed_all(local_test=args.local_test)
    mode = "LOCAL-TEST" if args.local_test else "AWS-DYNAMODB"
    print(f"[{mode}] Seeded TurtleShell demo dataset:")
    print(f"  Needs: {summary['needIds']}")
    print(f"  Donors: {summary['offerIds']}")
    print(f"  Street Animal Pins: {summary['animalIds']}")


if __name__ == "__main__":
    main()
