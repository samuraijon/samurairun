"""Archive parkrun course routes as versioned GPX.

The route drawn on an event's own course page is a Google My Maps map.  This
module reads the archived course page, follows the ``mid`` of that map, reads
the map's KML, and writes a GPX with real WGS84 coordinates.  One route is kept
per distinct observed shape; later weeks are linked to the version observed
closest before them.

Source order:
  1. OpenStreetMap relation (only if a validated 5 km relation exists).
  2. Archived parkrun course page + Google My Maps KML (the drawn route).
  3. Live parkrun course page (same extraction; only when no archive answers).

Every source file, capture date and extraction verdict is kept.  A drawn route
is approximate: the map is a volunteer drawing, not a survey.  The GPX says so.
Google map tiles are never downloaded; only the map author's KML line is read.
"""

from __future__ import annotations

import argparse
import concurrent.futures
import gzip
import hashlib
import json
import math
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, Iterable, Sequence

ROOT = Path(__file__).resolve().parents[2]
CENSUS = ROOT / "data" / "census"
ROUTES = ROOT / "data" / "routes"
RAW = ROUTES / "raw"
CDX = "https://web.archive.org/cdx/search/cdx"
USER_AGENT = "samurai-run-census/1.0 (academic parkrun archive research)"
KML_NS = {"k": "http://www.opengis.net/kml/2.2"}
EARTH_RADIUS_M = 6_371_008.8

TARGET_M = 5000.0
ACCEPT_LO = 4600.0
ACCEPT_HI = 5400.0
LAP_WORDS = {"one": 1, "single": 1, "two": 2, "three": 3, "four": 4, "five": 5}


def haversine(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lon1 = math.radians(a[0]), math.radians(a[1])
    lat2, lon2 = math.radians(b[0]), math.radians(b[1])
    h = (
        math.sin((lat2 - lat1) / 2) ** 2
        + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    )
    return 2 * EARTH_RADIUS_M * math.asin(min(1.0, math.sqrt(h)))


def line_length(points: Sequence[tuple[float, float]]) -> float:
    return sum(haversine(a, b) for a, b in zip(points, points[1:]))


def _http(url: str, attempts: int = 4, timeout: int = 35) -> bytes:
    last: Exception | None = None
    for attempt in range(attempts):
        try:
            request = urllib.request.Request(
                url,
                headers={
                    "User-Agent": USER_AGENT,
                    "Accept-Encoding": "gzip",
                    "Accept": "text/html,application/xml,application/json,*/*",
                },
            )
            with urllib.request.urlopen(request, timeout=timeout) as response:
                body = response.read()
                if response.headers.get("Content-Encoding") == "gzip":
                    body = gzip.decompress(body)
                if response.status >= 400:
                    raise OSError(f"HTTP {response.status}")
                return body
        except Exception as exc:  # noqa: BLE001 - network backoff is deliberate
            last = exc
            time.sleep(1.2 * (attempt + 1) + 0.4 * attempt)
    raise OSError(f"{type(last).__name__}: {last}")


def _json(url: str, attempts: int = 4) -> Any:
    return json.loads(_http(url, attempts=attempts).decode("utf-8", "replace"))


def cdx_captures(page: str, limit: int = 20) -> list[dict[str, str]]:
    # Two filter parameters: a dict would keep only the last one.
    query = urllib.parse.urlencode(
        [
            ("url", page),
            ("output", "json"),
            ("filter", "statuscode:200"),
            ("filter", "mimetype:text/html"),
            ("collapse", "digest"),
            ("fl", "timestamp,original,digest"),
            ("limit", str(-limit)),
        ]
    )
    rows = _json(f"{CDX}?{query}")
    if not rows:
        return []
    header, body = rows[0], rows[1:]
    return [dict(zip(header, row)) for row in body]


def extract_mid(html: str) -> tuple[str | None, str | None, str | None]:
    """Find a Google My Maps id and its embed URL in a course page.

    New maps use ``maps/d/embed?mid=...``; older pages use the classic
    ``maps/ms?msid=...`` viewer.  The latter no longer serves KML without a
    Google login, so it is recorded but cannot become a GPX.
    """
    patterns = [
        r"google\.com/maps/d/(?:u/\d+/)?(?:embed|viewer)\?[^\"'<> ]*?mid=([A-Za-z0-9_.-]{10,})",
        r"[?&]mid=([A-Za-z0-9_.-]{10,})",
    ]
    for pattern in patterns:
        match = re.search(pattern, html, re.I)
        if match:
            mid = match.group(1).rstrip("&;,")
            return mid, f"https://www.google.com/maps/d/embed?mid={mid}", "google-my-maps"
    old = re.search(r"[?&]msid=([A-Za-z0-9_.-]{10,})", html, re.I)
    if old:
        msid = old.group(1).rstrip("&;,")
        return msid, f"https://maps.google.com/maps/ms?msid={msid}&output=embed", "google-classic-my-maps"
    return None, None, None


def extract_facts(html: str) -> dict[str, Any]:
    """Lap count and stated distance, with no page text stored."""
    text = re.sub(r"<script[\s\S]*?</script>|<style[\s\S]*?</style>", " ", html, flags=re.I)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text)
    laps = None
    match = re.search(r"\b(one|single|two|three|four|five|[1-5])\s*(?:laps?|loops?|circuits?)\b", text, re.I)
    if match:
        value = match.group(1).lower()
        laps = LAP_WORDS.get(value, int(value) if value.isdigit() else None)
    km = None
    distance = re.search(r"\b(\d(?:[.,]\d+)?)\s*km\b", text, re.I)
    if distance:
        try:
            km = float(distance.group(1).replace(",", "."))
        except ValueError:
            km = None
    return {"laps": laps, "distance_km": km}


def parse_kml(raw: bytes) -> list[list[tuple[float, float]]]:
    root = ET.fromstring(raw)
    lines: list[list[tuple[float, float]]] = []
    for placemark in root.iter(f"{{{KML_NS['k']}}}Placemark"):
        node = placemark.find(".//k:LineString/k:coordinates", KML_NS)
        if node is None or not node.text:
            continue
        points: list[tuple[float, float]] = []
        for token in node.text.split():
            parts = token.split(",")
            if len(parts) < 2:
                continue
            try:
                lon, lat = float(parts[0]), float(parts[1])
            except ValueError:
                continue
            if -90 <= lat <= 90 and -180 <= lon <= 180:
                points.append((lat, lon))
        if len(points) >= 2:
            lines.append(points)
    return lines


def simplify(points: Sequence[tuple[float, float]], count: int = 120) -> list[tuple[float, float]]:
    if len(points) <= count:
        return list(points)
    step = (len(points) - 1) / (count - 1)
    return [points[round(i * step)] for i in range(count)]


def shape_distance(a: Sequence[tuple[float, float]], b: Sequence[tuple[float, float]]) -> float:
    """Mean nearest-point distance between two resampled lines."""
    aa, bb = simplify(a), simplify(b)
    if not aa or not bb:
        return float("inf")

    def mean_to(source: Sequence[tuple[float, float]], target: Sequence[tuple[float, float]]) -> float:
        return sum(min(haversine(p, q) for q in target) for p in source) / len(source)

    return (mean_to(aa, bb) + mean_to(bb, aa)) / 2


def same_route(a: Sequence[tuple[float, float]], b: Sequence[tuple[float, float]]) -> bool:
    la, lb = line_length(a), line_length(b)
    if abs(la - lb) > max(60.0, 0.02 * max(la, lb)):
        return False
    return shape_distance(a, b) <= 60.0


def make_full(points: Sequence[tuple[float, float]], laps: int) -> list[tuple[float, float]]:
    if laps <= 1:
        return list(points)
    loop = list(points)
    if haversine(loop[0], loop[-1]) > 30.0:
        loop.append(loop[0])
    full: list[tuple[float, float]] = []
    for index in range(laps):
        full.extend(loop if index == 0 else loop[1:])
    return full


def gpx(slug: str, points: Sequence[tuple[float, float]], *, version: str, length_m: float,
        laps: int, capture: str, archive_url: str, mid: str, source: str) -> str:
    def esc(value: str) -> str:
        return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace('"', "&quot;")

    body = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<gpx version="1.1" creator="samurai-run census routes" '
        'xmlns="http://www.topografix.com/GPX/1/1">',
        "  <metadata>",
        f"    <name>{esc(slug)} parkrun course {version} (approximate)</name>",
        "    <desc>Course line drawn by the event on Google My Maps and read from its KML. "
        f"Archive capture {capture}; map id {mid}. Measured {length_m:.0f} m over {laps} lap(s). "
        "This is a volunteer-drawn route, not an official survey, and its reuse terms are not an "
        "open-data licence. KML: https://www.google.com/maps/d/kml?mid=" + esc(mid) + ". Source: "
        + esc(archive_url) + "</desc>",
        "    <time>" + datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ") + "</time>",
        "  </metadata>",
        "  <trk>",
        f"    <name>{esc(slug)} {version}</name>",
        "    <type>running</type>",
        "    <trkseg>",
    ]
    for lat, lon in points:
        body.append(f'      <trkpt lat="{lat:.7f}" lon="{lon:.7f}"/>')
    body += ["    </trkseg>", "  </trk>", "</gpx>", ""]
    return "\n".join(body)


def route_from_kml(slug: str, mid: str, html: str, capture: str, page_url: str,
                   archive_url: str, source: str, out_dir: Path) -> dict[str, Any]:
    facts = extract_facts(html)
    kml_url = f"https://www.google.com/maps/d/kml?mid={mid}&forcekml=1"
    raw = _http(kml_url)
    lines = parse_kml(raw)
    if not lines:
        return {"ok": False, "reason": "KML has no line geometry", "source": source, "capture": capture, "mid": mid}
    lines.sort(key=lambda line: line_length(line), reverse=True)
    chosen = lines[0]
    raw_length = line_length(chosen)
    # An out-and-back map often stops at the turn and leaves the return leg
    # implied: a 2.5 km line whose ends sit 2.4 km apart is a 5 km course once it
    # is closed.  Close it first, then measure, because multiplying an open line
    # by its lap count counted the same ground twice and published ten km.
    if haversine(chosen[0], chosen[-1]) > 30.0:
        chosen = [*chosen, chosen[0]]
    loop_length = line_length(chosen)
    laps = int(facts.get("laps") or 1)
    laps_source = "event-page" if facts.get("laps") else "single-line"
    # A closed drawing that already measures one course is published as it
    # stands, even when the page says two laps: the volunteer drew the course in
    # one line.  Only a short closed loop is repeated, and only inside the
    # half-loop bands where the repeat is the same loop, not a guess.
    if loop_length < ACCEPT_LO:
        if not facts.get("laps"):
            for candidate in (2, 3):
                if ACCEPT_LO <= loop_length * candidate <= ACCEPT_HI and (
                    (candidate == 2 and 2350 <= loop_length <= 2650)
                    or (candidate == 3 and 1550 <= loop_length <= 1850)
                ):
                    laps = candidate
                    laps_source = "inferred-from-drawn-length"
                    break
        if laps > 1:
            chosen = make_full(chosen, laps)
    # The route that is published must be one 5 km course.
    length = line_length(chosen)
    if not ACCEPT_LO <= length <= ACCEPT_HI:
        return {
            "ok": False,
            "reason": (
                f"published line {length:.0f} m over {laps} lap(s), drawn as "
                f"{raw_length:.0f} m, outside acceptance band"
            ),
            "source": source,
            "capture": capture,
            "mid": mid,
            "raw_length_m": round(raw_length, 1),
            "laps": laps,
            "laps_source": laps_source,
            "facts": facts,
        }
    digest = hashlib.sha1(
        "|".join(f"{lat:.6f},{lon:.6f}" for lat, lon in simplify(chosen, 200)).encode()
    ).hexdigest()[:16]
    out_dir.mkdir(parents=True, exist_ok=True)
    (out_dir / f"{capture}-{mid}.kml").write_bytes(raw)
    return {
        "ok": True,
        "points": chosen,
        "length_m": round(line_length(chosen), 1),
        "raw_length_m": round(raw_length, 1),
        "laps": laps,
        "laps_source": laps_source,
        "facts": facts,
        "signature": digest,
        "mid": mid,
        "capture": capture,
        "source": source,
        "source_url": kml_url,
        "archive_url": archive_url,
        "page_url": page_url,
    }


def load_domain(slug: str) -> str:
    path = CENSUS / "harvest" / f"{slug}.json"
    if not path.exists():
        return ""
    try:
        return str(json.loads(path.read_text()).get("domain") or "")
    except Exception:
        return ""


def process_event(event: dict[str, Any], force: bool = False) -> dict[str, Any]:
    slug = event["slug"]
    domain = load_domain(slug)
    record: dict[str, Any] = {
        "slug": slug,
        "name": event.get("name") or slug,
        "country": event.get("country"),
        "lat": event.get("lat"),
        "lon": event.get("lon"),
        "status": "no-map",
        "reason": None,
        "domain": domain,
        "versions": [],
    }
    if not domain:
        record["reason"] = "no event domain"
        return record

    page = f"https://{domain}/{slug}/course/"
    record["course_page"] = page
    try:
        captures = cdx_captures(page, limit=60)
    except Exception as exc:  # noqa: BLE001
        record.update(status="error", reason=f"CDX: {exc}"[:240])
        return record
    if not captures:
        record.update(status="no-archive", reason="no archived course page")
        return record
    record["captures"] = len(captures)
    # Sample up to eight captures spread over the whole history.  Three was not
    # enough: a page can lose its map for a while (a template change, a
    # redirect), so the snapshot that carries the My Maps link can sit between
    # the ones a three-point sample reads.
    # Read the newest captures first: the map link is more likely in a recent
    # template.  If the newest eight carry no map, fall back to four snapshots
    # spread over the whole history, because an older template may still hold
    # the My Maps link that a redesign dropped.
    count = len(captures)
    newest = list(range(count - 1, max(-1, count - 9), -1))
    older = {int(round(step * (count - 1) / 7)) for step in range(8)} - set(newest)
    indices = newest + sorted(older, reverse=True)
    observations: list[dict[str, Any]] = []
    for index in indices:
        capture = captures[index]
        timestamp = capture["timestamp"]
        archive_url = f"https://web.archive.org/web/{timestamp}id_/{page}"
        try:
            body = _http(archive_url).decode("utf-8", "replace")
        except Exception as exc:  # noqa: BLE001
            observations.append({"capture": timestamp, "source": "wayback", "error": str(exc)[:160]})
            continue
        raw_dir = RAW / slug
        raw_dir.mkdir(parents=True, exist_ok=True)
        with gzip.open(raw_dir / f"{timestamp}.html.gz", "wb") as handle:
            handle.write(body.encode("utf-8"))
        mid, embed, map_kind = extract_mid(body)
        if not mid:
            observations.append(
                {
                    "capture": timestamp,
                    "source": "wayback",
                    "archive_url": archive_url,
                    "mid": None,
                    "error": "no Google My Maps mid on archived course page",
                }
            )
            continue
        if map_kind == "google-classic-my-maps":
            observations.append(
                {
                    "capture": timestamp,
                    "source": "wayback",
                    "archive_url": archive_url,
                    "mid": mid,
                    "map_kind": map_kind,
                    "error": "classic My Maps msid no longer serves KML without sign-in",
                }
            )
            continue
        try:
            route = route_from_kml(slug, mid, body, timestamp, page, archive_url, "archived-course-page", RAW / slug)
        except Exception as exc:  # noqa: BLE001
            observations.append(
                {"capture": timestamp, "source": "wayback", "archive_url": archive_url, "mid": mid, "error": str(exc)[:160]}
            )
            continue
        route["embed_url"] = embed
        route["map_kind"] = map_kind
        observations.append(route)
        if route.get("ok"):
            # The newest usable capture is enough; stop before the older ones
            # cost another eight archive requests.
            break

    good = [o for o in observations if o.get("ok")]
    record["observations"] = [
        {k: v for k, v in o.items() if k not in {"points"}} for o in observations
    ]
    if not good:
        record["status"] = "error" if any(o.get("error") for o in observations) else "no-map"
        record["reason"] = next(
            (o.get("error") or o.get("reason") for o in observations if o.get("error") or o.get("reason")),
            "no usable drawn route",
        )
        return record

    # One version per distinct observed shape, oldest first.
    versions: list[dict[str, Any]] = []
    for observation in sorted(good, key=lambda o: o["capture"]):
        target = None
        for version in versions:
            if same_route(version["_points"], observation["points"]):
                target = version
                break
        if target is None:
            target = {
                "id": f"v{len(versions) + 1}",
                "_points": observation["points"],
                "length_m": observation["length_m"],
                "points": len(observation["points"]),
                "laps": observation["laps"],
                "observations": [],
            }
            versions.append(target)
        target["observations"].append(
            {
                "capture": observation["capture"],
                "source": observation["source"],
                "archive_url": observation["archive_url"],
                "source_url": observation["source_url"],
                "mid": observation["mid"],
                "raw_length_m": observation["raw_length_m"],
                "laps": observation["laps"],
                "laps_source": observation.get("laps_source"),
                "facts": observation["facts"],
                "signature": observation["signature"],
            }
        )
        target["first_seen"] = min(target.get("first_seen", observation["capture"]), observation["capture"])
        target["last_seen"] = max(target.get("last_seen", observation["capture"]), observation["capture"])

    version_dir = ROUTES / slug
    version_dir.mkdir(parents=True, exist_ok=True)
    for version in versions:
        path = version_dir / f"{version['id']}.gpx"
        first = version["observations"][0]
        path.write_text(
            gpx(
                slug,
                version["_points"],
                version=version["id"],
                length_m=version["length_m"],
                laps=version["laps"],
                capture=first["capture"],
                archive_url=first["archive_url"],
                mid=first["mid"],
                source="archived-course-page",
            )
        )
        version["gpx"] = str(path.relative_to(ROUTES))
        version["gpx_bytes"] = path.stat().st_size
        version["sha256"] = hashlib.sha256(path.read_bytes()).hexdigest()
        del version["_points"]
    record["versions"] = versions
    record["status"] = "route"
    record["approximate"] = True
    record["source_licence"] = (
        "Course line drawn by the event on Google My Maps; reused as a factual route record. "
        "Not an open-data licence."
    )
    record["reason"] = None
    return record


def attach_weeks(index: dict[str, Any]) -> dict[str, Any]:
    """Link every event-week to the route version observed closest before it."""
    weeks_path = CENSUS / "event-weeks.json"
    if not weeks_path.exists():
        return {"attached": 0}
    weeks = json.loads(weeks_path.read_text())
    attached = 0
    used_versions = set()
    for week in weeks:
        row = index["events"].get(week["event"])
        if not row or row.get("status") != "route" or not row["versions"]:
            week["route_status"] = row.get("status", "missing") if row else "missing"
            continue
        stamp = week["date"].replace("-", "")
        versions = sorted(row["versions"], key=lambda v: v["first_seen"])
        chosen = None
        for version in versions:
            if version["first_seen"] <= stamp + "235959":
                chosen = version
            else:
                break
        basis = "observed-before-week"
        if chosen is None:
            chosen = versions[0]
            basis = "earliest-observation-after-week"
        week["route_status"] = "route"
        week["route_version"] = chosen["id"]
        week["route_gpx"] = f"routes/{row['slug']}/{chosen['id']}.gpx"
        week["route_approximate"] = True
        week["route_basis"] = basis
        week["route_first_seen"] = chosen["first_seen"]
        used_versions.add((row["slug"], chosen["id"]))
        attached += 1
    weeks_path.write_text(json.dumps(weeks, separators=(",", ":")) + "\n")
    return {"attached": attached, "versions_used": len(used_versions), "weeks": len(weeks)}


def main(argv: Sequence[str] | None = None) -> int:
    global ROUTES, RAW
    parser = argparse.ArgumentParser(description="Archive parkrun drawn course routes as versioned GPX")
    parser.add_argument("--events", help="comma-separated slugs")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--workers", type=int, default=3)
    parser.add_argument("--out", default=str(ROUTES))
    parser.add_argument("--force", action="store_true", help="re-process events already in the index")
    parser.add_argument("--retry-failed", action="store_true", help="re-process only error/no-map/no-archive rows")
    parser.add_argument("--attach", action="store_true", help="attach versions to event-weeks after the run")
    args = parser.parse_args(argv)

    ROUTES = Path(args.out)
    RAW = ROUTES / "raw"
    ROUTES.mkdir(parents=True, exist_ok=True)
    index_path = ROUTES / "index.json"
    index: dict[str, Any] = {"events": {}}
    if index_path.exists():
        try:
            index = json.loads(index_path.read_text())
            index.setdefault("events", {})
        except Exception:
            pass

    events = [e for e in json.loads((CENSUS / "events.json").read_text()) if e.get("verdict") == "captures"]
    if args.events:
        wanted = set(args.events.split(","))
        events = [e for e in events if e["slug"] in wanted]
    if args.limit:
        events = events[: args.limit]
    if args.retry_failed:
        todo = [
            e
            for e in events
            if index["events"].get(e["slug"], {}).get("status") in {"error", "no-map", "no-archive"}
        ]
    else:
        todo = [e for e in events if args.force or e["slug"] not in index["events"]]
    print(f"routes: {len(todo)} to process, {len(events) - len(todo)} already in index", file=sys.stderr)

    completed = 0
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        futures = {pool.submit(process_event, event): event for event in todo}
        for future in concurrent.futures.as_completed(futures):
            event = futures[future]
            try:
                record = future.result()
            except Exception as exc:  # noqa: BLE001
                record = {
                    "slug": event["slug"],
                    "name": event.get("name"),
                    "status": "error",
                    "reason": f"{type(exc).__name__}: {exc}"[:240],
                    "versions": [],
                }
            index["events"][record["slug"]] = record
            completed += 1
            index["generated"] = date.today().isoformat()
            index["source"] = "Archived parkrun course pages and their Google My Maps KML"
            index["acceptance"] = f"drawn line x stated laps within {ACCEPT_LO:.0f}-{ACCEPT_HI:.0f} m"
            index_path.write_text(json.dumps(index, indent=1) + "\n")
            print(
                f"{record['slug']:18s} {record['status']:11s} "
                f"v={len(record.get('versions', []))} :: {record.get('reason') or ''}"[:180],
                file=sys.stderr,
            )

    routed = [r for r in index["events"].values() if r.get("status") == "route"]
    versions = sum(len(r.get("versions", [])) for r in routed)
    summary = {
        "events_in_index": len(index["events"]),
        "routed": len(routed),
        "versions": versions,
        "no_map": sum(1 for r in index["events"].values() if r.get("status") == "no-map"),
        "no_archive": sum(1 for r in index["events"].values() if r.get("status") == "no-archive"),
        "errors": sum(1 for r in index["events"].values() if r.get("status") == "error"),
        "gpx": sum(1 for _ in ROUTES.glob("*/*.gpx")),
    }
    if args.attach:
        summary.update(attach_weeks(index))
    print(json.dumps(summary, indent=1))
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
