"""Nearby OpenStreetMap amenities for every usable parkrun event.

One Overpass union query per batch of events.  Each event gets, within 1.5 km
of its published coordinate:

* cafes, restaurants and fast food;
* car parks;
* bus stops and public-transport platforms;
* railway, subway and tram stops;
* toilets, playgrounds, supermarkets and parks.

We keep the nearest distance and counts inside 500 m, 1 km and 1.5 km.  These
are straight-line distances, not walking routes.  OSM data are ODbL 1.0.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path
from typing import Any, Iterable

ROOT = Path(__file__).resolve().parents[2]
CENSUS = ROOT / "data" / "census"
OUT = ROOT / "data" / "places"
RAW = OUT / "raw"
MIRRORS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
]
UA = "samurai-run-census/1.0 (parkrun archive research; OSM ODbL)"
RADIUS = 1500
BATCH = 1

GROUPS = {
    "cafe": ("amenity", {"cafe"}),
    "restaurant": ("amenity", {"restaurant", "fast_food"}),
    "parking": ("amenity", {"parking"}),
    "toilets": ("amenity", {"toilets"}),
    "drinking_water": ("amenity", {"drinking_water"}),
    "pub": ("amenity", {"pub", "bar"}),
    "bus_stop": ("highway", {"bus_stop"}),
    "bus_station": ("amenity", {"bus_station"}),
    "rail": ("railway", {"station", "halt", "subway_entrance", "tram_stop"}),
    "supermarket": ("shop", {"supermarket", "convenience"}),
    "park": ("leisure", {"park", "playground", "sports_centre"}),
}


def haversine(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lon1 = math.radians(a[0]), math.radians(a[1])
    lat2, lon2 = math.radians(b[0]), math.radians(b[1])
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 2 * 6_371_008.8 * math.asin(min(1.0, math.sqrt(h)))


def _post(url: str, query: str, attempts: int = 3) -> dict[str, Any]:
    data = urllib.parse.urlencode({"data": query}).encode()
    last: Exception | None = None
    for attempt in range(attempts):
        try:
            request = urllib.request.Request(
                url, data=data, headers={"User-Agent": UA, "Accept": "application/json"}
            )
            with urllib.request.urlopen(request, timeout=150) as response:
                body = json.loads(response.read())
                if isinstance(body, dict):
                    return body
        except Exception as exc:  # noqa: BLE001
            last = exc
            time.sleep(3 * (attempt + 1))
    raise OSError(f"{type(last).__name__}: {last}")


def query(batch: list[dict[str, Any]]) -> dict[str, Any]:
    clauses: list[str] = []
    for event in batch:
        lat, lon = float(event["lat"]), float(event["lon"])
        # A small bbox is much cheaper for Overpass than dozens of ``around``
        # clauses; the exact 1.5 km radius is applied client-side.
        delta = RADIUS / 111_320.0
        south, north = lat - delta, lat + delta
        west, east = lon - delta / max(0.2, math.cos(math.radians(lat))), lon + delta / max(0.2, math.cos(math.radians(lat)))
        for key, values in (
            ("amenity", "cafe|restaurant|fast_food|parking|toilets|drinking_water|pub|bar|bus_station"),
            ("highway", "bus_stop"),
            ("public_transport", "station|platform"),
            ("railway", "station|halt|subway_entrance|tram_stop"),
            ("shop", "supermarket|convenience"),
            ("leisure", "park|playground|sports_centre"),
        ):
            clauses.append(f'nwr["{key}"~"^({values})$"]({south:.5f},{west:.5f},{north:.5f},{east:.5f});')
    body = "[out:json][timeout:60];\n(\n" + "\n".join(clauses) + "\n);\nout tags center;"
    last: Exception | None = None
    for mirror in MIRRORS:
        try:
            return _post(mirror, body)
        except Exception as exc:  # noqa: BLE001
            last = exc
    raise OSError(str(last))


def classify(tags: dict[str, str]) -> str | None:
    amenity = tags.get("amenity", "")
    if amenity == "cafe":
        return "cafe"
    if amenity in {"restaurant", "fast_food"}:
        return "restaurant"
    if amenity == "parking":
        return "parking"
    if amenity == "toilets":
        return "toilets"
    if amenity == "drinking_water":
        return "drinking_water"
    if amenity in {"pub", "bar"}:
        return "pub"
    if tags.get("highway") == "bus_stop" or (
        tags.get("public_transport") == "platform" and tags.get("bus") == "yes"
    ):
        return "bus_stop"
    if amenity == "bus_station":
        return "bus_station"
    if tags.get("railway") in {"station", "halt", "subway_entrance", "tram_stop"}:
        return "rail"
    if tags.get("shop") in {"supermarket", "convenience"}:
        return "supermarket"
    if tags.get("leisure") in {"park", "playground", "sports_centre"}:
        return "park"
    return None


def point_of(element: dict[str, Any]) -> tuple[float, float] | None:
    if element.get("lat") is not None and element.get("lon") is not None:
        return float(element["lat"]), float(element["lon"])
    centre = element.get("center") or {}
    if centre.get("lat") is not None and centre.get("lon") is not None:
        return float(centre["lat"]), float(centre["lon"])
    return None


def empty(event: dict[str, Any]) -> dict[str, Any]:
    return {
        "event": event["slug"],
        "name": event.get("name"),
        "country": event.get("country"),
        "lat": event.get("lat"),
        "lon": event.get("lon"),
        "radius_m": RADIUS,
        "counts": {key: 0 for key in GROUPS},
        "within_500": {key: 0 for key in GROUPS},
        "within_1000": {key: 0 for key in GROUPS},
        "nearest_m": {key: None for key in GROUPS},
        "nearest_name": {key: None for key in GROUPS},
        "names": {key: [] for key in GROUPS},
        "source": "OpenStreetMap Overpass (ODbL 1.0)",
    }


def assign(event: dict[str, Any], elements: Iterable[dict[str, Any]]) -> dict[str, Any]:
    row = empty(event)
    origin = (float(event["lat"]), float(event["lon"]))
    seen: set[tuple[str, int]] = set()
    for element in elements:
        key = (str(element.get("type")), int(element.get("id") or 0))
        if key in seen:
            continue
        seen.add(key)
        point = point_of(element)
        if point is None:
            continue
        distance = haversine(origin, point)
        if distance > RADIUS:
            continue
        tags = element.get("tags") or {}
        group = classify(tags)
        if group is None:
            continue
        row["counts"][group] += 1
        if distance <= 500:
            row["within_500"][group] += 1
        if distance <= 1000:
            row["within_1000"][group] += 1
        name = tags.get("name")
        if name and len(row["names"][group]) < 8:
            row["names"][group].append(name)
        if row["nearest_m"][group] is None or distance < row["nearest_m"][group]:
            row["nearest_m"][group] = round(distance, 1)
            row["nearest_name"][group] = name
    # Group bus stops, stations and platforms into one public-transport measure.
    row["nearest_m"]["public_transport"] = min(
        (v for k, v in row["nearest_m"].items() if k in {"bus_stop", "bus_station", "rail"} and v is not None),
        default=None,
    )
    row["counts"]["public_transport"] = row["counts"]["bus_stop"] + row["counts"]["bus_station"] + row["counts"]["rail"]
    row["within_500"]["public_transport"] = (
        row["within_500"]["bus_stop"] + row["within_500"]["bus_station"] + row["within_500"]["rail"]
    )
    row["within_1000"]["public_transport"] = (
        row["within_1000"]["bus_stop"] + row["within_1000"]["bus_station"] + row["within_1000"]["rail"]
    )
    row["nearest_m"]["public_transport"] = (
        round(row["nearest_m"]["public_transport"], 1) if row["nearest_m"]["public_transport"] is not None else None
    )
    return row


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Nearby OSM amenities for parkrun events")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args(argv)
    OUT.mkdir(parents=True, exist_ok=True)
    RAW.mkdir(parents=True, exist_ok=True)
    index_path = OUT / "index.json"
    index: dict[str, Any] = {"events": {}, "generated": None, "source": "OpenStreetMap Overpass (ODbL 1.0)"}
    if index_path.exists():
        try:
            index = json.loads(index_path.read_text())
            index.setdefault("events", {})
        except Exception:
            pass
    events = [e for e in json.loads((CENSUS / "events.json").read_text()) if e.get("verdict") == "captures"]
    if args.limit:
        events = events[: args.limit]
    todo = [e for e in events if args.force or e["slug"] not in index["events"]]
    print(f"{len(todo)} events to query ({len(events) - len(todo)} cached)", file=sys.stderr)
    for start in range(0, len(todo), BATCH):
        batch = todo[start : start + BATCH]
        try:
            payload = query(batch)
        except Exception as exc:  # noqa: BLE001
            print(f"batch {start // BATCH + 1} failed: {exc}", file=sys.stderr)
            continue
        elements = payload.get("elements") or []
        (RAW / f"batch-{start // BATCH + 1:02d}.json").write_text(json.dumps(payload))
        by_id: dict[tuple[str, int], dict[str, Any]] = {}
        for element in elements:
            by_id[(str(element.get("type")), int(element.get("id") or 0))] = element
        for event in batch:
            origin = (float(event["lat"]), float(event["lon"]))
            # Keep only elements near this event; the batch query already bounds
            # the result, so this is a cheap guard against cross-batch spill.
            local = [
                element
                for element in by_id.values()
                if (point := point_of(element)) is not None and haversine(origin, point) <= RADIUS
            ]
            index["events"][event["slug"]] = assign(event, local)
            print(
                f"{event['slug']:18s} cafe={index['events'][event['slug']]['nearest_m']['cafe']} "
                f"parking={index['events'][event['slug']]['nearest_m']['parking']} "
                f"transit={index['events'][event['slug']]['nearest_m']['public_transport']}",
                file=sys.stderr,
            )
        index["generated"] = "2026-12-08"
        index_path.write_text(json.dumps(index, indent=1) + "\n")
        time.sleep(0.7)
    print(json.dumps({"events": len(index["events"]), "all": len(events)}, indent=1))
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
