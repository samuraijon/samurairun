"""Real 5 km course geometry from OpenStreetMap, with strict QA.

Why this exists
---------------
The site drew synthetic course outlines because no real geometry had been
validated.  This module is rung 1 and 2 of the source ladder in
``docs/plan.md`` §15.5: take an OSM ``network=parkrun`` route relation near the
event's published coordinate, assemble its member ways into one ordered
polyline, measure it, and publish a GPX **only** if it passes the acceptance
rules.  A relation that measures 2.66 km for a 5 km course is a rejected
candidate, not a course.

Acceptance
----------
* ``4900 <= length <= 5100`` metres → accept as a single lap.
* otherwise, if the path closes (``< 50 m`` gap) and ``k * length`` is within
  the same band for ``k in 2..4`` → accept as ``k`` laps, writing the loop
  repeated ``k`` times.
* otherwise reject, with a reason that names what failed.

Every accepted file carries ODbL attribution, the relation id, the derivation
rung and the measured length in its ``<metadata>``.  Nothing is inferred from a
map image and nothing is drawn by hand.

Licensing: data © OpenStreetMap contributors, ODbL 1.0.  Publishing a derived
GPX obliges us to license it ODbL; the caller records the review status.

Usage::

    PYTHONPATH=pipeline python3 -m src.geometry
    PYTHONPATH=pipeline python3 -m src.geometry --events bushy --force

Writes ``data/courses/<slug>.gpx`` and ``data/courses/index.json``.  Existing
entries are skipped unless ``--force`` is given, so an interrupted run resumes.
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
import xml.etree.ElementTree as ET
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any, Iterable, Sequence

USER_AGENT = "samurai-run-research/0.3 (course geometry QA)"
OVERPASS_MIRRORS = (
    "https://overpass-api.de/api/interpreter",
    "https://overpass.kumi.systems/api/interpreter",
    "https://overpass.private.coffee/api/interpreter",
)
OSM_API = "https://api.openstreetmap.org/api/0.6"

EARTH_RADIUS_M = 6_371_008.8
TARGET_LENGTH_M = 5000.0
LENGTH_TOLERANCE_M = 100.0
CLOSURE_TOLERANCE_M = 50.0
MAX_LAPS = 4
SEARCH_RADIUS_M = 2500

Point = tuple[float, float]


# --------------------------------------------------------------------------- #
# Geometry
# --------------------------------------------------------------------------- #
def haversine_m(a: Point, b: Point) -> float:
    lat1, lon1 = math.radians(a[0]), math.radians(a[1])
    lat2, lon2 = math.radians(b[0]), math.radians(b[1])
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 2 * EARTH_RADIUS_M * math.asin(min(1.0, math.sqrt(h)))


def path_length_m(points: Sequence[Point]) -> float:
    return sum(haversine_m(a, b) for a, b in zip(points, points[1:]))


def _dedupe(points: Iterable[Point], min_gap_m: float = 0.5) -> list[Point]:
    out: list[Point] = []
    for point in points:
        if not out or haversine_m(out[-1], point) >= min_gap_m:
            out.append(point)
    return out


def assemble_members(
    relation: ET.Element, ways: dict[str, list[str]], nodes: dict[str, Point], start: Point
) -> tuple[list[Point], float]:
    """Chain member ways end-to-end, starting at the way nearest the event.

    Member order is not route order: parkrun relations are often edited by
    appending ways, which leaves 200-300 m jumps between consecutive members and
    a polyline that zig-zags across the park.  Greedy endpoint chaining is what
    turns the same set of ways into a route.

    Returns the points and the largest gap forced between two ways (0 when the
    chain is continuous), so the caller can reject disjoint geometry.
    """
    chains: list[list[Point]] = []
    for member in relation.findall("member"):
        if member.get("type") != "way":
            continue
        refs = ways.get(member.get("ref") or "", [])
        coords = [nodes[r] for r in refs if r in nodes]
        if len(coords) >= 2:
            chains.append(coords)
    if not chains:
        return [], 0.0

    def endpoint_distance(chain: list[Point]) -> float:
        return min(haversine_m(start, chain[0]), haversine_m(start, chain[-1]))

    chains.sort(key=endpoint_distance)
    points = list(chains.pop(0))
    if haversine_m(start, points[-1]) < haversine_m(start, points[0]):
        points.reverse()

    max_gap = 0.0
    while chains:
        tail = points[-1]
        best_index, best_reversed, best_gap = None, False, None
        for index, chain in enumerate(chains):
            to_start = haversine_m(tail, chain[0])
            to_end = haversine_m(tail, chain[-1])
            gap, reversed_flag = (to_start, False) if to_start <= to_end else (to_end, True)
            if best_gap is None or gap < best_gap:
                best_index, best_reversed, best_gap = index, reversed_flag, gap
        chain = chains.pop(best_index)  # type: ignore[arg-type]
        if best_reversed:
            chain.reverse()
        max_gap = max(max_gap, float(best_gap or 0.0))
        points.extend(chain)

    return _dedupe(points), max_gap


@dataclass(frozen=True)
class Verdict:
    status: str  # accepted | rejected
    reason: str
    laps: int
    length_m: float
    loop_length_m: float
    closure_m: float


def judge(points: Sequence[Point], max_join_gap_m: float = 0.0) -> Verdict:
    if len(points) < 2:
        return Verdict("rejected", "no geometry", 0, 0.0, 0.0, 0.0)
    length = path_length_m(points)
    closure = haversine_m(points[0], points[-1])

    if max_join_gap_m > 150.0:
        return Verdict(
            "rejected",
            f"member ways are disjoint ({max_join_gap_m:.0f} m gap between consecutive ways)",
            0,
            length,
            length,
            closure,
        )

    if TARGET_LENGTH_M - LENGTH_TOLERANCE_M <= length <= TARGET_LENGTH_M + LENGTH_TOLERANCE_M:
        return Verdict("accepted", "single lap within 5 km +/- 2%", 1, length, length, closure)

    if closure <= CLOSURE_TOLERANCE_M:
        for laps in range(2, MAX_LAPS + 1):
            total = length * laps
            if TARGET_LENGTH_M - LENGTH_TOLERANCE_M <= total <= TARGET_LENGTH_M + LENGTH_TOLERANCE_M:
                return Verdict(
                    "accepted",
                    f"{laps} laps of a {length:.0f} m closed loop",
                    laps,
                    total,
                    length,
                    closure,
                )
        best = min(
            (abs(TARGET_LENGTH_M - length * k), k) for k in range(1, MAX_LAPS + 1)
        )
        return Verdict(
            "rejected",
            f"loop of {length:.0f} m; nearest lap count {best[1]} gives "
            f"{length * best[1]:.0f} m, outside 4900-5100 m",
            0,
            length,
            length,
            closure,
        )

    return Verdict(
        "rejected",
        f"open path of {length:.0f} m with {closure:.0f} m end gap; "
        "neither 5 km nor a closable lap",
        0,
        length,
        length,
        closure,
    )


# --------------------------------------------------------------------------- #
# Network
# --------------------------------------------------------------------------- #
class GeometryError(RuntimeError):
    pass


def _post(url: str, data: dict[str, str], timeout: int = 90) -> bytes:
    body = urllib.parse.urlencode(data).encode()
    request = urllib.request.Request(
        url, data=body, headers={"User-Agent": USER_AGENT, "Content-Type": "application/x-www-form-urlencoded"}
    )
    return urllib.request.urlopen(request, timeout=timeout).read()


def _get(url: str, timeout: int = 90) -> bytes:
    return urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": USER_AGENT}), timeout=timeout).read()


def _overpass(
    query: str, attempts_per_mirror: int = 2, mirrors: Sequence[str] | None = None
) -> dict[str, Any] | None:
    for url in mirrors or OVERPASS_MIRRORS:
        for attempt in range(attempts_per_mirror):
            try:
                raw = _post(url, {"data": query})
                text = raw.decode("utf-8", "replace")
                if text.lstrip().startswith("{"):
                    return json.loads(text)
            except Exception:
                pass
            time.sleep(2.0 * (attempt + 1))
        time.sleep(1.0)
    return None


def discover_batch(sites: Sequence["Site"]) -> dict[str, list[dict[str, Any]]]:
    """One Overpass request for every event, then assign candidates by distance.

    Sixteen separate queries cost minutes in retries on a busy mirror; a single
    union query costs one.  Candidates are assigned to the nearest event and
    kept only if they are within the search radius, so one relation cannot be
    claimed by two events.
    """
    clauses: list[str] = []
    for site in sites:
        clauses.append(f'relation(around:{SEARCH_RADIUS_M},{site.lat},{site.lon})["network"="parkrun"];')
        clauses.append(f'relation(around:{SEARCH_RADIUS_M},{site.lat},{site.lon})["name"~"parkrun",i];')
    query = "[out:json][timeout:180];\n(\n" + "\n".join(clauses) + "\n);\nout tags center;"

    assigned: dict[str, list[dict[str, Any]]] = {site.slug: [] for site in sites}
    payload = _overpass(query, attempts_per_mirror=1)
    if not payload:
        return assigned

    for element in payload.get("elements") or []:
        centre = element.get("center") or {}
        if not centre:
            continue
        point = (centre.get("lat"), centre.get("lon"))
        best_site, best_distance = None, None
        for site in sites:
            distance = haversine_m((site.lat, site.lon), point)
            if distance <= SEARCH_RADIUS_M and (best_distance is None or distance < best_distance):
                best_site, best_distance = site, distance
        if best_site is not None:
            assigned[best_site.slug].append(element)
    return assigned


def _bbox_candidates(site: "Site") -> list[dict[str, Any]]:
    """Relations touching a small bbox, from the OSM map API.

    This is the reliable path: one request, a few hundred kB, no mirror lottery.
    The bbox is halved once if the area is too dense for the API's node limit.
    """
    for delta in (0.012, 0.006, 0.003):
        bbox = f"{site.lon - delta},{site.lat - delta},{site.lon + delta},{site.lat + delta}"
        try:
            root = ET.fromstring(_get(f"{OSM_API}/map?bbox={bbox}"))
        except urllib.error.HTTPError as exc:
            if exc.code in (400, 413, 509):
                continue
            return []
        except Exception:
            return []
        found: list[dict[str, Any]] = []
        for relation in root.findall("relation"):
            tags = {t.get("k"): t.get("v") for t in relation.findall("tag")}
            blob = " ".join(str(v) for v in tags.values()).lower()
            if "parkrun" in blob:
                found.append({"type": "relation", "id": int(relation.get("id") or 0), "tags": tags})
        if found:
            return found
    return []


def _relation_candidates(site: "Site") -> list[dict[str, Any]]:
    """Find parkrun route relations near the event's published coordinate."""
    found = _bbox_candidates(site)
    if found:
        return found
    queries = (
        f'[out:json][timeout:60];relation(around:{SEARCH_RADIUS_M},{site.lat},{site.lon})["network"="parkrun"];out tags center;',
        f'[out:json][timeout:60];relation(around:{SEARCH_RADIUS_M},{site.lat},{site.lon})["name"~"parkrun",i];out tags center;',
    )
    # One mirror, one attempt: Overpass is a fallback here, not the workhorse.
    for query in queries:
        payload = _overpass(query, attempts_per_mirror=1, mirrors=OVERPASS_MIRRORS[:1])
        if not payload:
            continue
        elements = payload.get("elements") or []
        if elements:
            return elements
        time.sleep(1.0)

    # Last resort: a small bbox from the OSM API, scanned for parkrun tags.
    return []


def _choose(candidates: Sequence[dict[str, Any]], site: "Site") -> dict[str, Any] | None:
    # A name match is decisive.  Without this, a 2.5 km search radius hands
    # Bushy Park's relation to Kingston because it is the nearest candidate.
    needle = site.slug.replace("-", "").replace("_", "")
    named = [
        c
        for c in candidates
        if needle
        and needle
        in str((c.get("tags") or {}).get("name", ""))
        .lower()
        .replace(" ", "")
        .replace("-", "")
    ]
    if named:
        candidates = named

    def score(candidate: dict[str, Any]) -> tuple[int, float]:
        tags = candidate.get("tags") or {}
        rank = 0
        if tags.get("network") == "parkrun":
            rank -= 4
        if tags.get("route") == "running":
            rank -= 2
        if "parkrun" in str(tags.get("name", "")).lower():
            rank -= 2
        centre = candidate.get("center") or {}
        if centre:
            distance = haversine_m((site.lat, site.lon), (centre.get("lat", site.lat), centre.get("lon", site.lon)))
        else:
            distance = SEARCH_RADIUS_M
        return (rank, distance)

    if not candidates:
        return None
    return sorted(candidates, key=score)[0]


def _fetch_relation_parts(relation_id: int) -> tuple[ET.Element, dict[str, list[str]], dict[str, Point]]:
    root = ET.fromstring(_get(f"{OSM_API}/relation/{relation_id}/full"))
    nodes = {n.get("id"): (float(n.get("lat")), float(n.get("lon"))) for n in root.findall("node")}
    ways = {w.get("id"): [nd.get("ref") for nd in w.findall("nd")] for w in root.findall("way")}
    relation = root.find("relation")
    if relation is None:
        raise GeometryError(f"relation {relation_id} not returned by the API")
    return relation, ways, nodes


# --------------------------------------------------------------------------- #
# Output
# --------------------------------------------------------------------------- #
def _escape(value: str) -> str:
    return value.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")


def write_gpx(target: Path, site: "Site", points: Sequence[Point], laps: int, length_m: float, relation_id: int) -> None:
    body = [
        '<?xml version="1.0" encoding="UTF-8"?>',
        '<gpx version="1.1" creator="samurai-run geometry" xmlns="http://www.topografix.com/GPX/1/1">',
        "  <metadata>",
        f"    <name>{_escape(site.slug)} parkrun (approximate)</name>",
        "    <desc>Course geometry derived from OpenStreetMap route relation "
        f"{relation_id}; {laps} lap(s); measured {length_m:.0f} m. Data (c) OpenStreetMap contributors,"
        " ODbL 1.0. Not an official parkrun route.</desc>",
        '    <copyright author="OpenStreetMap contributors">',
        "      <license>https://opendatacommons.org/licenses/odbl/1-0/</license>",
        "    </copyright>",
        "  </metadata>",
        "  <trk>",
        f"    <name>{_escape(site.slug)} parkrun</name>",
        "    <type>running</type>",
        "    <trkseg>",
    ]
    for lat, lon in points:
        body.append(f'      <trkpt lat="{lat:.7f}" lon="{lon:.7f}"/>')
    body += ["    </trkseg>", "  </trk>", "</gpx>", ""]
    target.write_text("\n".join(body))


@dataclass(frozen=True)
class Site:
    slug: str
    lat: float
    lon: float


def _sites(frame_path: Path, harvest_dir: Path, only: Iterable[str] | None) -> list[Site]:
    frame = json.loads(frame_path.read_text())
    coords = {e["slug"]: (float(e["lat"]), float(e["lon"])) for e in frame.get("events", [])}
    slugs = sorted(p.stem for p in harvest_dir.glob("*.json"))
    wanted = set(only) if only else set(slugs)
    return [Site(slug=s, lat=coords[s][0], lon=coords[s][1]) for s in sorted(wanted) if s in coords]


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build validated 5 km course geometry from OSM")
    parser.add_argument("--events", help="comma-separated slugs (default: every harvested event)")
    parser.add_argument("--frame", default="data/parkrun/archive/frame.json")
    parser.add_argument("--harvest-dir", default="data/parkrun/archive/harvest")
    parser.add_argument("--out", default="data/courses")
    parser.add_argument("--force", action="store_true", help="re-test events already in the index")
    args = parser.parse_args(argv)

    sites = _sites(Path(args.frame), Path(args.harvest_dir), args.events.split(",") if args.events else None)
    if not sites:
        print("no events to process", file=sys.stderr)
        return 2

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    index_path = out_dir / "index.json"
    index: dict[str, Any] = json.loads(index_path.read_text()) if index_path.exists() else {"events": []}
    done = {row["slug"] for row in index["events"]}

    for site in sites:
        if site.slug in done and not args.force:
            print(f"skip {site.slug} (already in index)", file=sys.stderr)
            continue

        row: dict[str, Any] = {
            "slug": site.slug,
            "status": "rejected",
            "reason": "no parkrun relation found within 2.5 km",
            "relation_id": None,
            "length_m": None,
            "loop_length_m": None,
            "closure_m": None,
            "laps": None,
            "points": 0,
            "method": "osm-relation",
            "retrieved": date.today().isoformat(),
            "licence": "ODbL 1.0 (OpenStreetMap contributors)",
            "review": "needs-review",
        }

        try:
            candidates = _relation_candidates(site)
            chosen = _choose(candidates, site)
            if chosen:
                relation_id = int(chosen["id"])
                row["relation_id"] = relation_id
                relation, ways, nodes = _fetch_relation_parts(relation_id)
                time.sleep(1.0)
                tags = {t.get("k"): t.get("v") for t in relation.findall("tag")}
                relation_name = str(tags.get("name", ""))
                needle = site.slug.replace("-", "").replace("_", "")
                if relation_name and needle not in relation_name.lower().replace(" ", "").replace("-", ""):
                    row.update(
                        status="rejected",
                        reason=f"nearest relation is \"{relation_name}\", not this event",
                        relation_id=relation_id,
                    )
                    index["events"] = [r for r in index["events"] if r["slug"] != site.slug] + [row]
                    index_path.write_text(json.dumps(index, indent=1) + "\n")
                    print(f"{site.slug:16s} {row['status']:8s} :: {row['reason']}", file=sys.stderr)
                    continue
                points, max_join_gap = assemble_members(relation, ways, nodes, (site.lat, site.lon))
                # Geometry must stand at the event, not merely be the nearest
                # relation to it.
                offset = min((haversine_m((site.lat, site.lon), p) for p in points), default=float("inf"))
                verdict = judge(points, max_join_gap)
                row["join_gap_m"] = round(max_join_gap, 1)
                if offset > 1200.0:
                    verdict = Verdict(
                        "rejected",
                        f"geometry is {offset:.0f} m from the event coordinate (max 1200 m)",
                        0,
                        verdict.length_m,
                        verdict.loop_length_m,
                        verdict.closure_m,
                    )
                row.update(
                    status=verdict.status,
                    reason=verdict.reason,
                    length_m=round(verdict.length_m, 1),
                    loop_length_m=round(verdict.loop_length_m, 1),
                    closure_m=round(verdict.closure_m, 1),
                    laps=verdict.laps or None,
                    points=len(points),
                )
                if verdict.status == "accepted":
                    loop = points if verdict.closure_m > CLOSURE_TOLERANCE_M else points[:-1]
                    repeated: list[Point] = []
                    for lap in range(verdict.laps):
                        repeated.extend(loop if lap == verdict.laps - 1 else loop + [loop[0]])
                    write_gpx(out_dir / f"{site.slug}.gpx", site, _dedupe(repeated), verdict.laps, verdict.length_m, relation_id)
        except Exception as exc:  # one event must never abort the run
            row["reason"] = f"error: {type(exc).__name__}: {exc}"[:200]

        index["events"] = [r for r in index["events"] if r["slug"] != site.slug] + [row]
        index["generated"] = date.today().isoformat()
        index["source"] = "OpenStreetMap route relations (ODbL 1.0)"
        index["acceptance"] = "length 4900-5100 m, or k laps of a closed loop (k<=4) within the same band"
        index_path.write_text(json.dumps(index, indent=1) + "\n")
        print(
            f"{site.slug:16s} {row['status']:8s} rel={row['relation_id']} "
            f"len={row['length_m']} laps={row['laps']} :: {row['reason']}",
            file=sys.stderr,
        )
        time.sleep(1.0)

    accepted = [r for r in index["events"] if r["status"] == "accepted"]
    print(
        json.dumps(
            {
                "events": len(index["events"]),
                "accepted": len(accepted),
                "rejected": len(index["events"]) - len(accepted),
                "accepted_slugs": [r["slug"] for r in accepted],
            },
            indent=1,
        )
    )
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
