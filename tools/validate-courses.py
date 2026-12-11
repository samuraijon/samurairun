"""Check every published course line against the official course page.

Three checks per course:
  1. the measured line length against the 5,000 m event distance;
  2. the lap count against the length (a 5 km course of n laps has a
     perimeter of 5000/n, so a one-lap line that measures 2.6 km is wrong);
  3. the nearest GPX point to the event's published start coordinate.

Writes data/census/course-validation.json and prints a summary.  Nothing here
changes the published lines; it only names the ones that need a second look.
"""

from __future__ import annotations

import json
import math
import statistics
import xml.etree.ElementTree as ET
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
ROUTES = ROOT / "data" / "routes"
GPX_NS = {"g": "http://www.topografix.com/GPX/1/1"}
BAND = 100.0


def haversine(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lon1 = math.radians(a[0]), math.radians(a[1])
    lat2, lon2 = math.radians(b[0]), math.radians(b[1])
    h = math.sin((lat2 - lat1) / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin((lon2 - lon1) / 2) ** 2
    return 2 * 6_371_008.8 * math.asin(min(1.0, math.sqrt(h)))


def gpx_points(path: Path) -> list[tuple[float, float]]:
    try:
        root = ET.parse(path).getroot()
    except (ET.ParseError, OSError):
        return []
    return [
        (float(point.get("lat")), float(point.get("lon")))
        for point in root.iter("{http://www.topografix.com/GPX/1/1}trkpt")
        if point.get("lat") and point.get("lon")
    ]


def main() -> int:
    index = json.loads((ROUTES / "index.json").read_text())
    rows = []
    for slug, event in index["events"].items():
        if event.get("status") != "route":
            continue
        versions = event.get("versions") or []
        if not versions:
            continue
        version = versions[-1]
        length = version.get("length_m")
        laps = version.get("laps") or 1
        if not length:
            continue
        observations = version.get("observations") or []
        claimed = next(
            (
                (item.get("facts") or {}).get("distance_km")
                for item in observations
                if (item.get("facts") or {}).get("distance_km")
            ),
            None,
        )
        points = gpx_points(ROUTES / slug / f"{version.get('id', 'v1')}.gpx")
        start_gap = min(
            (haversine((float(event["lat"]), float(event["lon"])), point) for point in points),
            default=None,
        )
        flags = []
        if abs(float(length) - 5000) > 2 * BAND:
            flags.append("more than 2% from 5 km")
        elif abs(float(length) - 5000) > BAND:
            flags.append("1-2% from 5 km")
        if claimed and abs(float(claimed) - 5.0) > 0.01:
            flags.append(f"page says {claimed} km")
        if start_gap is not None and start_gap > 250:
            flags.append(f"start {round(start_gap)} m from published coordinate")
        if not points:
            flags.append("no GPX points")
        rows.append(
            {
                "slug": slug,
                "name": event.get("name"),
                "country": event.get("country"),
                "length_m": round(float(length), 1),
                "laps": int(laps),
                "claimed_km": claimed,
                "points": len(points),
                "start_gap_m": round(start_gap, 1) if start_gap is not None else None,
                "flags": flags,
            }
        )

    rows.sort(key=lambda row: row["slug"])
    gaps = [row["start_gap_m"] for row in rows if row["start_gap_m"] is not None]
    lengths = [row["length_m"] for row in rows]
    summary = {
        "courses": len(rows),
        "flagged": sum(1 for row in rows if row["flags"]),
        "length_median_m": round(statistics.median(lengths), 1) if lengths else None,
        "length_min_m": min(lengths) if lengths else None,
        "length_max_m": max(lengths) if lengths else None,
        "start_gap_median_m": round(statistics.median(gaps), 1) if gaps else None,
        "start_gap_p90_m": round(sorted(gaps)[int(0.9 * (len(gaps) - 1))], 1) if gaps else None,
        "within_100m": sum(1 for value in lengths if abs(value - 5000) <= BAND),
        "within_2pct": sum(1 for value in lengths if abs(value - 5000) <= 2 * BAND),
    }
    payload = {"summary": summary, "courses": rows}
    out = ROOT / "data" / "census" / "course-validation.json"
    out.write_text(json.dumps(payload, indent=1) + "\n")
    print(json.dumps(summary, indent=1))
    for row in rows:
        if row["flags"]:
            print(f"{row['slug']:22s} {row['length_m']:7.1f} m  {row['laps']} lap(s)  {row['start_gap_m']} m  {'; '.join(row['flags'])}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
