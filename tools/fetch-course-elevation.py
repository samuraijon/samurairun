"""Read the ground height of every traced course point.

The course lines on the archived pages carry no height, so the elevation comes
from the open elevation endpoint of Open-Meteo, the same provider the weather
join uses. One request takes up to 100 coordinates; every course is resampled
to about 40 m first, which is the spacing the model can support.

The answer is cached in data/routes/elevation.json, so a rebuild reads the
cache and does not repeat the request.

Run: python3 tools/fetch-course-elevation.py
"""

from __future__ import annotations

import json
import math
import time
import urllib.error
import urllib.parse
import urllib.request
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ROUTES = ROOT / "public" / "census" / "routes.json"
PUBLIC_ROUTES = ROOT / "public"
CACHE = ROOT / "data" / "routes" / "elevation.json"
ENDPOINT = "https://api.open-meteo.com/v1/elevation"
SPACING_M = 40.0
BATCH = 90


def haversine(a: tuple[float, float], b: tuple[float, float]) -> float:
    radius = 6_371_000.0
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    dp = p2 - p1
    dl = math.radians(b[1] - a[1])
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * radius * math.asin(math.sqrt(h))


def read_points(path: Path) -> list[tuple[float, float]]:
    points: list[tuple[float, float]] = []
    for line in path.read_text().splitlines():
        line = line.strip()
        if not line.startswith("<trkpt"):
            continue
        lat = line.split('lat="', 1)[1].split('"', 1)[0]
        lon = line.split('lon="', 1)[1].split('"', 1)[0]
        points.append((float(lat), float(lon)))
    return points


def resample(points: list[tuple[float, float]]) -> list[tuple[float, float]]:
    if len(points) < 2:
        return points
    kept = [points[0]]
    carry = 0.0
    for point in points[1:]:
        step = haversine(kept[-1], point)
        if step + carry >= SPACING_M:
            kept.append(point)
            carry = 0.0
        else:
            carry += step
    if kept[-1] != points[-1]:
        kept.append(points[-1])
    return kept


def heights(points: list[tuple[float, float]]) -> list[float]:
    values: list[float] = []
    for start in range(0, len(points), BATCH):
        chunk = points[start : start + BATCH]
        query = urllib.parse.urlencode(
            {
                "latitude": ",".join(f"{lat:.6f}" for lat, _ in chunk),
                "longitude": ",".join(f"{lon:.6f}" for _, lon in chunk),
            }
        )
        request = urllib.request.Request(f"{ENDPOINT}?{query}", headers={"User-Agent": "samurai-run census"})
        # The public endpoint answers 429 when it is busy, so back off and try again
        # rather than drop a course.
        for attempt in range(6):
            try:
                with urllib.request.urlopen(request, timeout=60) as response:
                    payload = json.loads(response.read().decode())
                break
            except urllib.error.HTTPError as error:
                if error.code != 429 or attempt == 5:
                    raise
                wait = 10 * (attempt + 1)
                print(f"  429, waiting {wait} s")
                time.sleep(wait)
        values.extend(float(value) for value in payload["elevation"])
        time.sleep(3.0)
    return values


def main() -> None:
    index = json.loads(ROUTES.read_text())
    cache = json.loads(CACHE.read_text()) if CACHE.exists() else {}
    for row in index["events"]:
        versions = row.get("versions") or []
        if not versions:
            continue
        latest = versions[-1]
        key = f"{row['slug']}:{latest['id']}"
        if key in cache and cache[key].get("points"):
            print("cached", key)
            continue
        points = resample(read_points(PUBLIC_ROUTES / latest["gpx"]))
        elevations = heights(points)
        cache[key] = {
            "slug": row["slug"],
            "version": latest["id"],
            "spacing_m": SPACING_M,
            "source": ENDPOINT,
            "points": [
                {"lat": round(lat, 6), "lon": round(lon, 6), "ele": round(ele, 1)}
                for (lat, lon), ele in zip(points, elevations)
            ],
        }
        CACHE.write_text(json.dumps(cache, indent=1) + "\n")
        print(f"{key}: {len(points)} points, {min(elevations):.0f} to {max(elevations):.0f} m")


if __name__ == "__main__":
    main()
