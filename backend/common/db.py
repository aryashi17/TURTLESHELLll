"""Single-table DynamoDB helpers, geohash utilities, detour math, and local-test transactional store."""

from __future__ import annotations

import json
import math
import os
import re
import sqlite3
import tempfile
import threading
from decimal import Decimal
from typing import Any

import boto3
from botocore.exceptions import ClientError

_BASE32 = "0123456789bcdefghjkmnpqrstuvwxyz"
_BASE32_MAP = {ch: idx for idx, ch in enumerate(_BASE32)}
_EARTH_RADIUS_KM = 6371.0

_LOCAL_LOCK = threading.RLock()


def table_name() -> str:
    """Return configured DynamoDB single-table name."""
    return os.environ.get("TABLE_NAME", "TurtleShellTable")


def is_local_test_mode() -> bool:
    """Return True only when explicit local-test mode is enabled."""
    return os.environ.get("TURTLESHELL_LOCAL_TEST") == "1"


def encode_geohash(lat: float, lng: float, precision: int = 5) -> str:
    """Encode latitude/longitude into a standard base32 geohash string."""
    lat_range = [-90.0, 90.0]
    lng_range = [-180.0, 180.0]
    bits = [16, 8, 4, 2, 1]
    bit = 0
    ch = 0
    even = True
    geohash: list[str] = []

    while len(geohash) < precision:
        if even:
            mid = (lng_range[0] + lng_range[1]) / 2.0
            if lng >= mid:
                ch |= bits[bit]
                lng_range[0] = mid
            else:
                lng_range[1] = mid
        else:
            mid = (lat_range[0] + lat_range[1]) / 2.0
            if lat >= mid:
                ch |= bits[bit]
                lat_range[0] = mid
            else:
                lat_range[1] = mid
        even = not even
        if bit < 4:
            bit += 1
        else:
            geohash.append(_BASE32[ch])
            bit = 0
            ch = 0
    return "".join(geohash)


def decode_geohash_bbox(geohash: str) -> tuple[float, float, float, float]:
    """Decode geohash into (min_lat, max_lat, min_lng, max_lng)."""
    lat_range = [-90.0, 90.0]
    lng_range = [-180.0, 180.0]
    even = True
    for char in geohash:
        val = _BASE32_MAP[char]
        for mask in (16, 8, 4, 2, 1):
            if even:
                mid = (lng_range[0] + lng_range[1]) / 2.0
                if val & mask:
                    lng_range[0] = mid
                else:
                    lng_range[1] = mid
            else:
                mid = (lat_range[0] + lat_range[1]) / 2.0
                if val & mask:
                    lat_range[0] = mid
                else:
                    lat_range[1] = mid
            even = not even
    return lat_range[0], lat_range[1], lng_range[0], lng_range[1]


def geohash_neighbors(geohash: str) -> list[str]:
    """Return center geohash plus its 8 adjacent cells at the same precision."""
    min_lat, max_lat, min_lng, max_lng = decode_geohash_bbox(geohash)
    lat = (min_lat + max_lat) / 2.0
    lng = (min_lng + max_lng) / 2.0
    d_lat = max_lat - min_lat
    d_lng = max_lng - min_lng
    precision = len(geohash)
    cells: list[str] = []
    for dy in (-1, 0, 1):
        for dx in (-1, 0, 1):
            n_lat = max(-89.9999, min(89.9999, lat + dy * d_lat))
            n_lng = ((lng + dx * d_lng + 180.0) % 360.0) - 180.0
            code = encode_geohash(n_lat, n_lng, precision=precision)
            if code not in cells:
                cells.append(code)
    return cells


def haversine_km(lat1: float, lng1: float, lat2: float, lng2: float) -> float:
    """Great-circle distance in kilometers between two (lat, lng) coordinates."""
    phi1 = math.radians(lat1)
    phi2 = math.radians(lat2)
    d_phi = math.radians(lat2 - lat1)
    d_lambda = math.radians(lng2 - lng1)
    a = (
        math.sin(d_phi / 2.0) ** 2
        + math.cos(phi1) * math.cos(phi2) * math.sin(d_lambda / 2.0) ** 2
    )
    return 2.0 * _EARTH_RADIUS_KM * math.asin(min(1.0, math.sqrt(a)))


def haversine_detour(
    origin: tuple[float, float] | list[float],
    destination: tuple[float, float] | list[float],
    waypoint: tuple[float, float],
    route_geometry: list[list[float]] | None = None,
) -> float:
    """Calculate added detour distance (km) to visit waypoint along an origin->destination route.

    Note: origin/destination passed as [lng, lat] (GeoJSON/Amazon Location order) or (lat, lng)
    are normalized via `normalize_lng_lat` by callers; this helper expects (lat, lng) pairs,
    except route_geometry which uses Amazon Location Service [lng, lat] vertices.
    """
    o_lat, o_lng = float(origin[0]), float(origin[1])
    d_lat, d_lng = float(destination[0]), float(destination[1])
    w_lat, w_lng = float(waypoint[0]), float(waypoint[1])

    if route_geometry and len(route_geometry) >= 2:
        # Find minimum extra detour across consecutive route segments [lng, lat]
        best_detour = float("inf")
        for idx in range(len(route_geometry) - 1):
            p1_lng, p1_lat = float(route_geometry[idx][0]), float(route_geometry[idx][1])
            p2_lng, p2_lat = float(route_geometry[idx + 1][0]), float(route_geometry[idx + 1][1])
            seg_dist = haversine_km(p1_lat, p1_lng, p2_lat, p2_lng)
            via_wp = haversine_km(p1_lat, p1_lng, w_lat, w_lng) + haversine_km(
                w_lat, w_lng, p2_lat, p2_lng
            )
            detour = max(0.0, via_wp - seg_dist)
            if detour < best_detour:
                best_detour = detour
        return round(best_detour, 3)

    direct = haversine_km(o_lat, o_lng, d_lat, d_lng)
    via = haversine_km(o_lat, o_lng, w_lat, w_lng) + haversine_km(
        w_lat, w_lng, d_lat, d_lng
    )
    return round(max(0.0, via - direct), 3)


def to_dynamodb_decimals(value: Any) -> Any:
    """Convert floats into Decimal recursively for boto3 DynamoDB Resource writes."""
    if isinstance(value, bool):
        return value
    if isinstance(value, float):
        return Decimal(str(value))
    if isinstance(value, list):
        return [to_dynamodb_decimals(v) for v in value]
    if isinstance(value, dict):
        return {k: to_dynamodb_decimals(v) for k, v in value.items()}
    return value


def _deserialize_av(av: dict[str, Any]) -> Any:
    """Convert DynamoDB AttributeValue dict into plain Python types."""
    if "S" in av:
        return av["S"]
    if "N" in av:
        num = Decimal(av["N"])
        return int(num) if num % 1 == 0 else float(num)
    if "BOOL" in av:
        return bool(av["BOOL"])
    if "NULL" in av:
        return None
    if "L" in av:
        return [_deserialize_av(item) for item in av["L"]]
    if "M" in av:
        return {k: _deserialize_av(v) for k, v in av["M"].items()}
    raise ValueError(f"Unsupported AttributeValue: {av}")


def _serialize_av(val: Any) -> dict[str, Any]:
    """Convert plain Python value into DynamoDB AttributeValue dict."""
    if isinstance(val, bool):
        return {"BOOL": val}
    if val is None:
        return {"NULL": True}
    if isinstance(val, (int, float, Decimal)):
        return {"N": str(val)}
    if isinstance(val, str):
        return {"S": val}
    if isinstance(val, list):
        return {"L": [_serialize_av(v) for v in val]}
    if isinstance(val, dict):
        return {"M": {k: _serialize_av(v) for k, v in val.items()}}
    return {"S": str(val)}


# ---------------------------------------------------------------------------
# Explicit --local-test Transactional SQLite Store (NEVER used in AWS prod)
# ---------------------------------------------------------------------------
class LocalTransactionalStore:
    """Thread- and multi-process-safe SQLite store mimicking DynamoDB single-table ops."""

    def __init__(self, db_path: str | None = None) -> None:
        default_path = os.path.join(tempfile.gettempdir(), "turtleshell_local_test.sqlite3")
        self.db_path = db_path or os.environ.get("LOCAL_TEST_DB_PATH", default_path)
        self._init_schema()

    def _connect(self) -> sqlite3.Connection:
        conn = sqlite3.connect(self.db_path, timeout=30.0, isolation_level=None)
        conn.execute("PRAGMA journal_mode=WAL;")
        conn.execute("PRAGMA busy_timeout=30000;")
        return conn

    def _init_schema(self) -> None:
        with _LOCAL_LOCK:
            conn = self._connect()
            try:
                conn.execute(
                    """
                    CREATE TABLE IF NOT EXISTS items (
                        pk TEXT NOT NULL,
                        sk TEXT NOT NULL,
                        gsi1pk TEXT,
                        gsi1sk TEXT,
                        data TEXT NOT NULL,
                        PRIMARY KEY (pk, sk)
                    );
                    """
                )
            finally:
                conn.close()

    def clear(self) -> None:
        """Delete all local test rows."""
        with _LOCAL_LOCK:
            conn = self._connect()
            try:
                conn.execute("DELETE FROM items;")
            finally:
                conn.close()

    def put_item(self, item: dict[str, Any]) -> None:
        with _LOCAL_LOCK:
            conn = self._connect()
            try:
                conn.execute("BEGIN IMMEDIATE;")
                self._put_row(conn, item)
                conn.execute("COMMIT;")
            except Exception:
                conn.execute("ROLLBACK;")
                raise
            finally:
                conn.close()

    def _put_row(self, conn: sqlite3.Connection, item: dict[str, Any]) -> None:
        pk = item["PK"]
        sk = item["SK"]
        gsi1pk = item.get("GSI1PK")
        gsi1sk = item.get("GSI1SK")
        conn.execute(
            """
            INSERT INTO items (pk, sk, gsi1pk, gsi1sk, data)
            VALUES (?, ?, ?, ?, ?)
            ON CONFLICT(pk, sk) DO UPDATE SET
                gsi1pk=excluded.gsi1pk,
                gsi1sk=excluded.gsi1sk,
                data=excluded.data;
            """,
            (pk, sk, gsi1pk, gsi1sk, json.dumps(item, default=str)),
        )

    def get_item(self, pk: str, sk: str) -> dict[str, Any] | None:
        with _LOCAL_LOCK:
            conn = self._connect()
            try:
                row = conn.execute(
                    "SELECT data FROM items WHERE pk = ? AND sk = ?;", (pk, sk)
                ).fetchone()
                return json.loads(row[0]) if row else None
            finally:
                conn.close()

    def scan_by_prefix(self, pk_prefix: str) -> list[dict[str, Any]]:
        with _LOCAL_LOCK:
            conn = self._connect()
            try:
                rows = conn.execute(
                    "SELECT data FROM items WHERE pk LIKE ?;", (f"{pk_prefix}%",)
                ).fetchall()
                return [json.loads(r[0]) for r in rows]
            finally:
                conn.close()

    def query_gsi1(self, gsi1pk: str, sk_prefix: str | None = None) -> list[dict[str, Any]]:
        with _LOCAL_LOCK:
            conn = self._connect()
            try:
                if sk_prefix:
                    rows = conn.execute(
                        "SELECT data FROM items WHERE gsi1pk = ? AND gsi1sk LIKE ?;",
                        (gsi1pk, f"{sk_prefix}%"),
                    ).fetchall()
                else:
                    rows = conn.execute(
                        "SELECT data FROM items WHERE gsi1pk = ?;", (gsi1pk,)
                    ).fetchall()
                return [json.loads(r[0]) for r in rows]
            finally:
                conn.close()

    def update_fields(self, pk: str, sk: str, updates: dict[str, Any]) -> dict[str, Any] | None:
        with _LOCAL_LOCK:
            conn = self._connect()
            try:
                conn.execute("BEGIN IMMEDIATE;")
                row = conn.execute(
                    "SELECT data FROM items WHERE pk = ? AND sk = ?;", (pk, sk)
                ).fetchone()
                if not row:
                    conn.execute("ROLLBACK;")
                    return None
                item = json.loads(row[0])
                item.update(updates)
                self._put_row(conn, item)
                conn.execute("COMMIT;")
                return item
            except Exception:
                conn.execute("ROLLBACK;")
                raise
            finally:
                conn.close()

    def transact_write_items(self, transact_items: list[dict[str, Any]]) -> None:
        """Execute atomic TransactWriteItems with ConditionExpression checks."""
        with _LOCAL_LOCK:
            conn = self._connect()
            try:
                conn.execute("BEGIN IMMEDIATE;")
                staged: list[dict[str, Any]] = []
                for entry in transact_items:
                    if "Update" in entry:
                        spec = entry["Update"]
                        pk = _deserialize_av(spec["Key"]["PK"])
                        sk = _deserialize_av(spec["Key"]["SK"])
                        row = conn.execute(
                            "SELECT data FROM items WHERE pk = ? AND sk = ?;", (pk, sk)
                        ).fetchone()
                        if not row:
                            raise ClientError(
                                {"Error": {"Code": "TransactionCanceledException", "Message": "Missing item"}},
                                "TransactWriteItems",
                            )
                        item = json.loads(row[0])
                        values = {
                            k: _deserialize_av(v)
                            for k, v in spec.get("ExpressionAttributeValues", {}).items()
                        }
                        names = spec.get("ExpressionAttributeNames", {})
                        cond = spec.get("ConditionExpression")
                        if cond and not self._eval_condition(item, cond, values, names):
                            raise ClientError(
                                {
                                    "Error": {
                                        "Code": "TransactionCanceledException",
                                        "Message": f"Condition failed: {cond}",
                                    }
                                },
                                "TransactWriteItems",
                            )
                        self._apply_update(item, spec["UpdateExpression"], values, names)
                        staged.append(item)
                    elif "Put" in entry:
                        spec = entry["Put"]
                        item = {k: _deserialize_av(v) for k, v in spec["Item"].items()}
                        pk = item["PK"]
                        sk = item["SK"]
                        existing = conn.execute(
                            "SELECT 1 FROM items WHERE pk = ? AND sk = ?;", (pk, sk)
                        ).fetchone()
                        cond = spec.get("ConditionExpression", "")
                        if "attribute_not_exists(PK)" in cond and existing is not None:
                            raise ClientError(
                                {
                                    "Error": {
                                        "Code": "TransactionCanceledException",
                                        "Message": "Item already exists",
                                    }
                                },
                                "TransactWriteItems",
                            )
                        staged.append(item)
                for item in staged:
                    self._put_row(conn, item)
                conn.execute("COMMIT;")
            except Exception:
                conn.execute("ROLLBACK;")
                raise
            finally:
                conn.close()

    @staticmethod
    def _resolve_attr(token: str, names: dict[str, str]) -> str:
        token = token.strip()
        return names.get(token, token)

    def _eval_condition(
        self,
        item: dict[str, Any],
        expr: str,
        values: dict[str, Any],
        names: dict[str, str],
    ) -> bool:
        parts = [p.strip() for p in re.split(r"\s+AND\s+", expr)]
        for part in parts:
            match = re.match(r"^([#\w]+)\s*(>=|<=|<>|=|>|<)\s*(:\w+)$", part)
            if not match:
                raise ValueError(f"Unsupported ConditionExpression: {part}")
            attr = self._resolve_attr(match.group(1), names)
            op = match.group(2)
            rhs = values[match.group(3)]
            lhs = item.get(attr)
            if lhs is None:
                return False
            if op == ">=" and not (lhs >= rhs):
                return False
            if op == "<=" and not (lhs <= rhs):
                return False
            if op == "<>" and not (lhs != rhs):
                return False
            if op == "=" and not (lhs == rhs):
                return False
            if op == ">" and not (lhs > rhs):
                return False
            if op == "<" and not (lhs < rhs):
                return False
        return True

    def _apply_update(
        self,
        item: dict[str, Any],
        expr: str,
        values: dict[str, Any],
        names: dict[str, str],
    ) -> None:
        if not expr.strip().upper().startswith("SET "):
            raise ValueError(f"Unsupported UpdateExpression: {expr}")
        assignments = [a.strip() for a in re.split(r",\s*(?![^()]*\))", expr.strip()[4:]) if a.strip()]
        for assign in assignments:
            lhs_raw, rhs_raw = [s.strip() for s in assign.split("=", 1)]
            target = self._resolve_attr(lhs_raw, names)
            if_not_exists_arith = re.match(
                r"^if_not_exists\(([^,]+),\s*(:\w+)\)\s*([+-])\s*(:\w+)$",
                rhs_raw,
                flags=re.IGNORECASE,
            )
            arith = re.match(r"^([#\w]+)\s*([+-])\s*(:\w+)$", rhs_raw)
            if if_not_exists_arith:
                src_attr = self._resolve_attr(if_not_exists_arith.group(1), names)
                default_val = values[if_not_exists_arith.group(2)]
                op = if_not_exists_arith.group(3)
                delta = values[if_not_exists_arith.group(4)]
                base = item.get(src_attr, default_val)
                item[target] = base + delta if op == "+" else base - delta
            elif arith:
                src_attr = self._resolve_attr(arith.group(1), names)
                op = arith.group(2)
                delta = values[arith.group(3)]
                base = item.get(src_attr, 0)
                item[target] = base + delta if op == "+" else base - delta
            elif rhs_raw in values:
                item[target] = values[rhs_raw]
            else:
                raise ValueError(f"Unsupported assignment: {assign}")


# ---------------------------------------------------------------------------
# Unified Table Accessors (Real AWS DynamoDB by default)
# ---------------------------------------------------------------------------
def _ddb_resource():
    return boto3.resource("dynamodb")


def _ddb_client():
    return boto3.client("dynamodb")


def put_item(item: dict[str, Any]) -> None:
    if is_local_test_mode():
        LocalTransactionalStore().put_item(item)
        return
    table = _ddb_resource().Table(table_name())
    table.put_item(Item=to_dynamodb_decimals(item))


def get_item(pk: str, sk: str) -> dict[str, Any] | None:
    if is_local_test_mode():
        return LocalTransactionalStore().get_item(pk, sk)
    table = _ddb_resource().Table(table_name())
    resp = table.get_item(Key={"PK": pk, "SK": sk})
    return resp.get("Item")


def scan_by_prefix(pk_prefix: str) -> list[dict[str, Any]]:
    """Scan items matching a PK prefix (for small/demo discovery; GSI1 used for geohash)."""
    if is_local_test_mode():
        return LocalTransactionalStore().scan_by_prefix(pk_prefix)
    from boto3.dynamodb.conditions import Attr

    table = _ddb_resource().Table(table_name())
    items: list[dict[str, Any]] = []
    kwargs: dict[str, Any] = {"FilterExpression": Attr("PK").begins_with(pk_prefix)}
    while True:
        resp = table.scan(**kwargs)
        items.extend(resp.get("Items", []))
        last_key = resp.get("LastEvaluatedKey")
        if not last_key:
            break
        kwargs["ExclusiveStartKey"] = last_key
    return items


def query_by_geohash(geohash_5: str, entity_prefix: str | None = None) -> list[dict[str, Any]]:
    """Query GSI1 across center + 8 neighbor geohash cells."""
    cells = geohash_neighbors(geohash_5)
    results: list[dict[str, Any]] = []
    if is_local_test_mode():
        store = LocalTransactionalStore()
        for cell in cells:
            results.extend(store.query_gsi1(f"GEO#{cell}", entity_prefix))
        return results

    from boto3.dynamodb.conditions import Key

    table = _ddb_resource().Table(table_name())
    for cell in cells:
        gsi1pk = f"GEO#{cell}"
        cond = Key("GSI1PK").eq(gsi1pk)
        if entity_prefix:
            cond = cond & Key("GSI1SK").begins_with(entity_prefix)
        resp = table.query(IndexName="GSI1", KeyConditionExpression=cond)
        results.extend(resp.get("Items", []))
    return results


def update_item_fields(pk: str, sk: str, updates: dict[str, Any]) -> dict[str, Any] | None:
    """Update specific attributes on an item by PK/SK."""
    if is_local_test_mode():
        return LocalTransactionalStore().update_fields(pk, sk, updates)
    table = _ddb_resource().Table(table_name())
    expr_parts: list[str] = []
    names: dict[str, str] = {}
    values: dict[str, Any] = {}
    for idx, (key, val) in enumerate(updates.items()):
        name_token = f"#k{idx}"
        val_token = f":v{idx}"
        names[name_token] = key
        values[val_token] = to_dynamodb_decimals(val)
        expr_parts.append(f"{name_token} = {val_token}")
    resp = table.update_item(
        Key={"PK": pk, "SK": sk},
        UpdateExpression="SET " + ", ".join(expr_parts),
        ExpressionAttributeNames=names,
        ExpressionAttributeValues=values,
        ReturnValues="ALL_NEW",
    )
    return resp.get("Attributes")


def transact_write_items(transact_items: list[dict[str, Any]]) -> None:
    """Execute DynamoDB TransactWriteItems (or local SQLite atomic txn in --local-test)."""
    if is_local_test_mode():
        LocalTransactionalStore().transact_write_items(transact_items)
        return
    _ddb_client().transact_write_items(TransactItems=transact_items)


def build_av(val: Any) -> dict[str, Any]:
    """Public helper to convert Python value to DynamoDB AttributeValue."""
    return _serialize_av(val)
