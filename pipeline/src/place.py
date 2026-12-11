"""Nearby OpenStreetMap amenities for every usable parkrun event.

One Overpass query per event, around the event's published coordinate, for
amenities within 1.5 km:

* cafes, restaurants and fast food;
* car parks;
* bus stops and public-transport platforms;
* railway, subway and tram stops;
* toilets, playgrounds, supermarkets and parks.

We keep the nearest distance and counts inside 500 m, 1 km and 1.5 km.  These
are straight-line distances, not walking routes.  OSM data are ODbL 1.0.

The cafe record carries what the plan asks for: the nearest cafe's name and
distance, its ``opening_hours`` string, the parsed opening time and whether it
opens before 09:00.  Where an archived course page is cached, the page is
searched for a cafe name that OSM also maps within 1.5 km, recorded as
``named_cafe``.  No parkrun host is contacted: only the cached page is read.
"""

from __future__ import annotations

import argparse
import glob
import gzip
import json
import math
import os
import re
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
COURSE_RAW = ROOT / "data" / "routes" / "raw"
MIRRORS = [
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
]
OSM_API = "https://api.openstreetmap.org/api/0.6/map"
UA = "samurai-run-census/1.0 (parkrun archive research; OSM ODbL)"
RADIUS = 1500
BATCH = 16
CAFE_KEEP = 12
OVERPASS_DEAD = os.environ.get("OSM_SKIP_OVERPASS") == "1"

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


def _post(url: str, query: str, attempts: int = 2) -> dict[str, Any]:
    data = urllib.parse.urlencode({"data": query}).encode()
    last: Exception | None = None
    for attempt in range(attempts):
        try:
            request = urllib.request.Request(
                url, data=data, headers={"User-Agent": UA, "Accept": "application/json"}
            )
            with urllib.request.urlopen(request, timeout=45) as response:
                body = json.loads(response.read())
                if isinstance(body, dict):
                    return body
        except Exception as exc:  # noqa: BLE001
            last = exc
            time.sleep(2 * (attempt + 1))
    raise OSError(f"{type(last).__name__}: {last}")


def query(batch: list[dict[str, Any]]) -> dict[str, Any]:
    if OVERPASS_DEAD:
        raise OSError("Overpass disabled after a ban or a broken mirror; using the OSM map API")
    clauses: list[str] = []
    for event in batch:
        lat, lon = float(event["lat"]), float(event["lon"])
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


def osm_api(event: dict[str, Any]) -> list[dict[str, Any]]:
    """Read the same 1.5 km box from the official OSM map API.

    The Overpass mirrors ban or break for long crawls; the map call answers a
    small box directly.  Ways get a centroid from their node coordinates.
    """
    import xml.etree.ElementTree as ET

    lat, lon = float(event["lat"]), float(event["lon"])
    delta = RADIUS / 111_320.0
    coslat = max(0.2, math.cos(math.radians(lat)))
    west, east = lon - delta / coslat, lon + delta / coslat
    south, north = lat - delta, lat + delta
    def read(box: tuple[float, float, float, float]):
        url = f"{OSM_API}?bbox={box[0]:.5f},{box[1]:.5f},{box[2]:.5f},{box[3]:.5f}"
        for attempt in range(3):
            try:
                request = urllib.request.Request(url, headers={"User-Agent": UA})
                with urllib.request.urlopen(request, timeout=60) as response:
                    return ET.fromstring(response.read())
            except urllib.error.HTTPError as exc:
                if exc.code != 429 or attempt == 2:
                    raise
                time.sleep(20)
        raise OSError("no answer from the OSM map API")

    try:
        root = read((west, south, east, north))
    except urllib.error.HTTPError as exc:
        # A dense city centre holds more nodes than one map call may return.
        if exc.code != 400:
            raise
        mid_lat, mid_lon = (south + north) / 2, (west + east) / 2
        merged = ET.Element("osm")
        for box in (
            (west, south, mid_lon, mid_lat),
            (mid_lon, south, east, mid_lat),
            (west, mid_lat, mid_lon, north),
            (mid_lon, mid_lat, east, north),
        ):
            try:
                part = read(box)
            except urllib.error.HTTPError:
                continue
            merged.extend(part)
        root = merged
    nodes: dict[str, tuple[float, float]] = {}
    elements: list[dict[str, Any]] = []
    for node in root.iter("node"):
        ident = node.get("id")
        position = (float(node.get("lat")), float(node.get("lon")))
        nodes[ident] = position
        tags = {tag.get("k"): tag.get("v") for tag in node.findall("tag")}
        if tags:
            elements.append(
                {"type": "node", "id": int(ident), "lat": position[0], "lon": position[1], "tags": tags}
            )
    for way in root.iter("way"):
        tags = {tag.get("k"): tag.get("v") for tag in way.findall("tag")}
        if not tags:
            continue
        points = [nodes[ref] for ref in (nd.get("ref") for nd in way.findall("nd")) if ref in nodes]
        if not points:
            continue
        centre = {
            "lat": sum(point[0] for point in points) / len(points),
            "lon": sum(point[1] for point in points) / len(points),
        }
        elements.append({"type": "way", "id": int(way.get("id")), "center": centre, "tags": tags})
    return elements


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


def parse_opening(text: str | None) -> dict[str, Any]:
    """Read the first opening window out of an OSM opening_hours string."""
    if not text:
        return {"open": None, "close": None, "opens_before_0900": None}
    if text.strip().lower().startswith("24/7"):
        return {"open": "00:00", "close": "24:00", "opens_before_0900": True}
    times = re.findall(r"(\d{1,2}):(\d{2})", text)
    if not times:
        return {"open": None, "close": None, "opens_before_0900": None}
    open_time = f"{int(times[0][0]):02d}:{times[0][1]}"
    close_time = f"{int(times[1][0]):02d}:{times[1][1]}" if len(times) > 1 else None
    return {"open": open_time, "close": close_time, "opens_before_0900": open_time <= "09:00"}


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
        "cafes": [],
        "nearest_cafe": {
            "name": None,
            "distance_m": None,
            "opening_hours": None,
            "open": None,
            "close": None,
            "opens_before_0900": None,
        },
        "named_cafe": {"name": None, "distance_m": None, "matched": None, "note": None},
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
        if group == "cafe" and name:
            row["cafes"].append(
                {
                    "name": name,
                    "distance_m": round(distance, 1),
                    "opening_hours": tags.get("opening_hours"),
                }
            )
        if row["nearest_m"][group] is None or distance < row["nearest_m"][group]:
            row["nearest_m"][group] = round(distance, 1)
            row["nearest_name"][group] = name
    row["cafes"].sort(key=lambda cafe: cafe["distance_m"])
    row["cafes"] = row["cafes"][:CAFE_KEEP]
    if row["cafes"]:
        first = row["cafes"][0]
        parsed = parse_opening(first.get("opening_hours"))
        row["nearest_cafe"] = {
            "name": first["name"],
            "distance_m": first["distance_m"],
            "opening_hours": first.get("opening_hours"),
            "open": parsed["open"],
            "close": parsed["close"],
            "opens_before_0900": parsed["opens_before_0900"],
        }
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


def page_text(slug: str) -> str | None:
    """The cached archived course page as plain text, or None if not cached."""
    pages = sorted(glob.glob(str(COURSE_RAW / slug / "*.html.gz")))
    if not pages:
        return None
    chunks: list[str] = []
    for page in pages[-2:]:
        try:
            with gzip.open(page, "rt", encoding="utf-8", errors="ignore") as handle:
                body = handle.read()
        except Exception:  # noqa: BLE001
            continue
        body = re.sub(r"<script.*?</script>|<style.*?</style>", " ", body, flags=re.S | re.I)
        body = re.sub(r"<[^>]+>", " ", body)
        chunks.append(re.sub(r"\s+", " ", body))
    return " ".join(chunks) if chunks else None


def match_named_cafe(row: dict[str, Any]) -> None:
    """Find a cafe the event names on its course page that OSM also maps."""
    target = row["named_cafe"]
    if row["named_cafe"]["matched"] is not None:
        return
    cafes = row.get("cafes") or []
    if not cafes:
        target.update({"note": "no cafe within 1.5 km"})
        return
    text = page_text(row["event"])
    if text is None:
        target.update({"note": "no cached course page"})
        return
    lowered = text.casefold()
    for cafe in cafes:
        name = str(cafe.get("name") or "").strip()
        if len(name) < 3:
            continue
        if name.casefold() in lowered:
            target.update(
                {
                    "name": name,
                    "distance_m": cafe["distance_m"],
                    "matched": True,
                    "note": "named on the course page and mapped in OSM",
                }
            )
            return
    target.update({"matched": False, "note": "no OSM cafe name appears on the course page"})


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Nearby OSM amenities for parkrun events")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--force", action="store_true")
    args = parser.parse_args(argv)
    OUT.mkdir(parents=True, exist_ok=True)
    RAW.mkdir(parents=True, exist_ok=True)
    index_path = OUT / "index.json"
    index: dict[str, Any] = {"events": {}, "failed": {}, "generated": None, "source": "OpenStreetMap Overpass (ODbL 1.0)"}
    if index_path.exists():
        try:
            index = json.loads(index_path.read_text())
            index.setdefault("events", {})
            index.setdefault("failed", {})
        except Exception:
            pass
    events_all = [
        e for e in json.loads((CENSUS / "events.json").read_text()) if e.get("verdict") == "captures"
    ]
    # Only events with at least one captured week are usable: an event with no
    # week never enters the panel.
    published = {str(row["event"]) for row in json.loads((CENSUS / "event-weeks.json").read_text())}
    events = [e for e in events_all if str(e["slug"]) in published]
    if args.limit:
        events = events[: args.limit]
    todo = [e for e in events if args.force or e["slug"] not in index["events"]]
    print(f"{len(todo)} events to query ({len(events) - len(todo)} cached)", file=sys.stderr)
    for start in range(0, len(todo), BATCH):
        batch = todo[start : start + BATCH]
        try:
            payload = query(batch)
        except Exception as exc:  # noqa: BLE001
            # One crowded union can be refused while a single box passes.
            global OVERPASS_DEAD
            OVERPASS_DEAD = True
            recovered = 0
            for event in batch:
                try:
                    elements = osm_api(event)
                except Exception:  # noqa: BLE001
                    index["failed"][event["slug"]] = f"{type(exc).__name__}: {exc}"[:200]
                    continue
                origin = (float(event["lat"]), float(event["lon"]))
                local = [
                    element
                    for element in elements
                    if (point := point_of(element)) is not None and haversine(origin, point) <= RADIUS
                ]
                index["events"][event["slug"]] = assign(event, local)
                index["failed"].pop(event["slug"], None)
                recovered += 1
                time.sleep(10.0)
            index["generated"] = "2026-12-10"
            index_path.write_text(json.dumps(index, indent=1) + "\n")
            print(f"batch {start // BATCH + 1} failed ({recovered} recovered via OSM API): {exc}", file=sys.stderr)
            time.sleep(2)
            continue
        elements = payload.get("elements") or []
        (RAW / f"batch-{start:04d}.json").write_text(json.dumps(payload))
        by_id: dict[tuple[str, int], dict[str, Any]] = {}
        for element in elements:
            by_id[(str(element.get("type")), int(element.get("id") or 0))] = element
        for event in batch:
            origin = (float(event["lat"]), float(event["lon"]))
            local = [
                element
                for element in by_id.values()
                if (point := point_of(element)) is not None and haversine(origin, point) <= RADIUS
            ]
            index["events"][event["slug"]] = assign(event, local)
            index["failed"].pop(event["slug"], None)
            row = index["events"][event["slug"]]
            print(
                f"{event['slug']:18s} cafe={row['nearest_m']['cafe']} "
                f"parking={row['nearest_m']['parking']} "
                f"transit={row['nearest_m']['public_transport']}",
                file=sys.stderr,
            )
        index["generated"] = "2026-12-10"
        index_path.write_text(json.dumps(index, indent=1) + "\n")
        time.sleep(0.4)
    # The named-cafe pass reads only cached pages; no request leaves the machine.
    for slug, row in index["events"].items():
        try:
            match_named_cafe(row)
        except Exception as exc:  # noqa: BLE001
            row["named_cafe"] = {"name": None, "distance_m": None, "matched": None, "note": str(exc)[:120]}
    index["generated"] = "2026-12-10"
    index_path.write_text(json.dumps(index, indent=1) + "\n")
    for row in index["events"].values():
        row.setdefault("cafes", [])
        row.setdefault("nearest_cafe", {})
        row.setdefault("named_cafe", {"matched": None})
    matched = sum(1 for row in index["events"].values() if row["named_cafe"].get("matched") is True)
    known_open = sum(
        1 for row in index["events"].values() if row["nearest_cafe"].get("opens_before_0900") is not None
    )
    print(
        json.dumps(
            {
                "events": len(index["events"]),
                "target": len(events),
                "failed": len(index["failed"]),
                "named_cafe_matched": matched,
                "cafe_opening_known": known_open,
            },
            indent=1,
        )
    )
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
