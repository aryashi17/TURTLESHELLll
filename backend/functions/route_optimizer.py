"""POST /optimizer/route-match - Amazon Location Service + 5+10+5 Multi-Donor Bundle Optimizer."""

from __future__ import annotations

import itertools
import math
import os
from typing import Any

import boto3
from botocore.exceptions import ClientError

from common.db import haversine_detour, haversine_km, is_local_test_mode, scan_by_prefix
from common.responses import error_response, json_response, parse_json_body


def _calculate_route(origin_lng_lat: list[float], dest_lng_lat: list[float]) -> dict[str, Any]:
    """Call Amazon Location Service once for single-shot origin->destination geometry."""
    o_lng, o_lat = float(origin_lng_lat[0]), float(origin_lng_lat[1])
    d_lng, d_lat = float(dest_lng_lat[0]), float(dest_lng_lat[1])

    if is_local_test_mode():
        dist_km = round(haversine_km(o_lat, o_lng, d_lat, d_lng), 2)
        return {
            "provider": "local-geodesic-test",
            "distanceKm": dist_km,
            "durationMinutes": round((dist_km / 28.0) * 60.0, 1),
            "geometry": [
                [o_lng, o_lat],
                [(o_lng + d_lng) / 2.0, (o_lat + d_lat) / 2.0],
                [d_lng, d_lat],
            ],
        }

    calculator_name = os.environ["ROUTE_CALCULATOR_NAME"]
    client = boto3.client("location")
    resp = client.calculate_route(
        CalculatorName=calculator_name,
        DeparturePosition=[o_lng, o_lat],
        DestinationPosition=[d_lng, d_lat],
        TravelMode="Car",
        IncludeLegGeometry=True,
    )
    summary = resp.get("Summary", {})
    legs = resp.get("Legs", [])
    geometry: list[list[float]] = []
    for leg in legs:
        geometry.extend(leg.get("Geometry", {}).get("LineString", []))
    if not geometry:
        geometry = [[o_lng, o_lat], [d_lng, d_lat]]

    return {
        "provider": "amazon-location-service",
        "distanceKm": round(float(summary.get("Distance", 0.0)), 2),
        "durationMinutes": round(float(summary.get("DurationSeconds", 0.0)) / 60.0, 1),
        "geometry": geometry,
    }


def build_optimal_bundle(
    need: dict[str, Any],
    donor_offers: list[dict[str, Any]],
    origin_lat_lng: tuple[float, float],
    destination_lat_lng: tuple[float, float],
    max_detour_km: float,
    route_geometry: list[list[float]] | None = None,
) -> dict[str, Any]:
    """Deterministic multi-donor split-fulfillment solver (e.g. 5 + 10 + 5 = 20).

    Ranks partial donor offers inside the detour corridor by shortest detour first,
    then largest availableQty, accumulating stops up to exact remainingQty.
    """
    needed = int(need.get("remainingQty", 0))
    if needed <= 0:
        return {
            "needId": need["needId"],
            "title": need.get("title", ""),
            "category": need.get("category", ""),
            "neededQty": 0,
            "stops": [],
            "totalFulfilled": 0,
            "detourKm": 0.0,
            "score": 0.0,
        }

    # 1. Filter donor offers by matching category, availableQty > 0, and detour <= max_detour_km
    candidates: list[dict[str, Any]] = []
    for offer in donor_offers:
        if offer.get("category") != need.get("category"):
            continue
        avail = int(offer.get("availableQty", 0))
        if avail <= 0:
            continue
        detour = haversine_detour(
            origin_lat_lng,
            destination_lat_lng,
            (float(offer["lat"]), float(offer["lng"])),
            route_geometry=route_geometry,
        )
        if detour <= max_detour_km:
            copy_offer = dict(offer)
            copy_offer["availableQty"] = avail
            copy_offer["detourKm"] = detour
            candidates.append(copy_offer)

    # 2. Sort by best fit (closest detour first, then largest availableQty)
    candidates.sort(key=lambda x: (x["detourKm"], -x["availableQty"]))

    # 3. Greedy accumulation up to exact needed quantity (handles 5 + 10 + 5 = 20)
    def _to_stop(donor: dict[str, Any], take: int) -> dict[str, Any]:
        return {
            "offerId": donor["offerId"],
            "title": donor.get("title", f"{take} units"),
            "qty": take,
            "lat": float(donor["lat"]),
            "lng": float(donor["lng"]),
            "detourKm": round(float(donor["detourKm"]), 2),
        }

    stops: list[dict[str, Any]] = []
    total = 0
    for donor in candidates:
        take = min(int(donor["availableQty"]), needed - total)
        if take > 0:
            stops.append(_to_stop(donor, take))
            total += take
        if total == needed:
            break

    # 3b. If greedy fell short, try a bounded exact-subset search (e.g. 5 + 10 + 5 = 20)
    if total < needed and 1 < len(candidates) <= 15:
        best_subset: tuple[dict[str, Any], ...] | None = None
        best_key: tuple[int, float] | None = None
        for r in range(2, min(len(candidates), 5) + 1):
            for combo in itertools.combinations(candidates, r):
                if sum(int(d["availableQty"]) for d in combo) == needed:
                    detour_sum = round(sum(float(d["detourKm"]) for d in combo), 3)
                    key = (len(combo), detour_sum)
                    if best_key is None or key < best_key:
                        best_key = key
                        best_subset = combo
        if best_subset is not None:
            stops = [_to_stop(d, int(d["availableQty"])) for d in best_subset]
            total = needed

    # 4. Score bundle (0-10+ scale weighted by fulfillment ratio, detour penalty, winter urgency)
    need_detour = haversine_detour(
        origin_lat_lng,
        destination_lat_lng,
        (float(need["lat"]), float(need["lng"])),
        route_geometry=route_geometry,
    )
    stop_detours = sum(s["detourKm"] for s in stops)
    total_detour = round(stop_detours + need_detour, 2)
    urgency = float(need.get("urgencyScore", 5))
    exact_match = total == needed
    score = round(10.0 * (total / needed) - 0.5 * total_detour + 0.2 * urgency, 2)

    return {
        "needId": need["needId"],
        "title": need.get("title", ""),
        "category": need.get("category", ""),
        "needLocation": {"lat": float(need["lat"]), "lng": float(need["lng"])},
        "neededQty": needed,
        "urgencyScore": urgency,
        "stops": stops,
        "totalFulfilled": total,
        "exactMatch": exact_match,
        "detourKm": total_detour,
        "score": score,
    }


def lambda_handler(event: dict[str, Any], _context: Any = None) -> dict[str, Any]:
    """Handle POST /optimizer/route-match."""
    try:
        body = parse_json_body(event)
    except ValueError as exc:
        return error_response(400, str(exc))

    origin = body.get("origin")
    destination = body.get("destination")
    if (
        not isinstance(origin, list)
        or not isinstance(destination, list)
        or len(origin) != 2
        or len(destination) != 2
    ):
        return error_response(400, "origin and destination must be [lng, lat] pairs.")

    try:
        o_lng, o_lat = float(origin[0]), float(origin[1])
        d_lng, d_lat = float(destination[0]), float(destination[1])
    except (TypeError, ValueError):
        return error_response(400, "origin and destination coordinates must be valid numbers.")

    if (
        not all(math.isfinite(v) for v in (o_lng, o_lat, d_lng, d_lat))
        or not (-180.0 <= o_lng <= 180.0 and -180.0 <= d_lng <= 180.0)
        or not (-90.0 <= o_lat <= 90.0 and -90.0 <= d_lat <= 90.0)
    ):
        return error_response(400, "origin and destination must be valid [lng, lat] coordinates.")

    try:
        max_detour_km = float(body.get("maxDetourKm", 2.0))
    except (TypeError, ValueError):
        return error_response(400, "maxDetourKm must be a number.")
    if not math.isfinite(max_detour_km) or max_detour_km <= 0:
        return error_response(400, "maxDetourKm must be a positive number.")

    category_filter = str(body.get("category", "")).strip()

    try:
        route = _calculate_route(origin, destination)
    except ClientError as exc:
        msg = exc.response.get("Error", {}).get("Message", "Route calculation failed.")
        return error_response(400, f"Amazon Location Service error: {msg}")
    origin_lat_lng = (float(origin[1]), float(origin[0]))
    dest_lat_lng = (float(destination[1]), float(destination[0]))
    geometry = route["geometry"]

    all_needs = scan_by_prefix("NEED#")
    open_needs = [
        n
        for n in all_needs
        if int(n.get("remainingQty", 0)) > 0
        and (not category_filter or n.get("category") == category_filter)
    ]
    donor_offers = [
        d for d in scan_by_prefix("DONOR#") if int(d.get("availableQty", 0)) > 0
    ]

    bundles: list[dict[str, Any]] = []
    for need in open_needs:
        bundle = build_optimal_bundle(
            need=need,
            donor_offers=donor_offers,
            origin_lat_lng=origin_lat_lng,
            destination_lat_lng=dest_lat_lng,
            max_detour_km=max_detour_km,
            route_geometry=geometry,
        )
        if bundle["totalFulfilled"] > 0:
            bundles.append(bundle)

    bundles.sort(key=lambda b: (-b["score"], -b["totalFulfilled"], b["detourKm"]))

    # Also return street animal pins inside the same zero-tracking detour buffer
    animals = scan_by_prefix("ANIMAL#")
    corridor_animals: list[dict[str, Any]] = []
    for animal in animals:
        if animal.get("status") == "RESCUED" or animal.get("status") == "REJECTED":
            continue
        detour = haversine_detour(
            origin_lat_lng,
            dest_lat_lng,
            (float(animal["lat"]), float(animal["lng"])),
            route_geometry=geometry,
        )
        if detour <= max_detour_km:
            pin_copy = dict(animal)
            pin_copy["detourKm"] = round(detour, 2)
            corridor_animals.append(pin_copy)
    corridor_animals.sort(key=lambda a: (-float(a.get("urgencyScore") or 0), a["detourKm"]))

    return json_response(
        200,
        {
            "route": route,
            "bundles": bundles,
            "corridorAnimals": corridor_animals,
        },
    )
