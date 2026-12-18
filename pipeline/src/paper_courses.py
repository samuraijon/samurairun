"""Course terrain metrics for the route lines in `data/routes/` (Phase 1c, RQ4).

Input: the derived GPX lines already stored under `data/routes/<slug>/v*.gpx`
(93 events with an accepted line, drawn by the event on Google My Maps and
read from its KML; see `docs/course-validation.md`).

For each accepted line the script:

1. projects the points to local metres and measures the drawn length;
2. resamples the line to points every 10 m;
3. counts corners: a heading change above 45 degrees within 30 m, measured
   after a 3-point moving average; sensitivity at 30 and 60 degrees;
4. reads elevation at every 10 m point from the OpenTopoData public SRTM
   30 m service (NASA/USGS SRTM; cached in `data/course_geo/elev/<slug>.json`),
   one request a second with up to 100 points per request;
5. smooths the elevation over 50 m, applies a 2 m hysteresis filter and sums
   the climbs to total climb and climb per km;
6. writes `data/course_geo/courses.parquet` and `courses.json`.

Usage:
    PYTHONPATH=pipeline python3 -m src.paper_courses            # build (cached)
    PYTHONPATH=pipeline python3 -m src.paper_courses --report   # summary only
"""

from __future__ import annotations

import argparse
import json
import math
import re
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timezone
from pathlib import Path

import numpy as np

ROOT = Path(__file__).resolve().parents[2]
ROUTES = ROOT / "data" / "routes"
OUT = ROOT / "data" / "course_geo"
ELEV = OUT / "elev"
INDEX = ROUTES / "index.json"
ELEV_API = "https://api.opentopodata.org/v1/srtm30m"
STEP_M = 10.0
WORKERS = 1
_RATE_LOCK = threading.Lock()
_LAST_CALL = [0.0]


def _wait_turn() -> None:
    """The public OpenTopoData service allows one request a second."""
    with _RATE_LOCK:
        now = time.time()
        wait = 1.15 - (now - _LAST_CALL[0])
        if wait > 0:
            time.sleep(wait)
        _LAST_CALL[0] = time.time()


def haversine_m(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371008.8
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def read_gpx(path: Path) -> list[tuple[float, float]]:
    tree = ET.parse(path)
    pts = []
    for el in tree.iter():
        tag = el.tag.split("}")[-1]
        if tag == "trkpt":
            pts.append((float(el.attrib["lat"]), float(el.attrib["lon"])))
    return pts


def project(points: list[tuple[float, float]]) -> tuple[np.ndarray, float, float]:
    lat0 = float(np.mean([p[0] for p in points]))
    lon0 = float(np.mean([p[1] for p in points]))
    m_lat = 110540.0
    m_lon = 111320.0 * math.cos(math.radians(lat0))
    xy = np.array([[(lon - lon0) * m_lon, (lat - lat0) * m_lat] for lat, lon in points])
    return xy, lat0, lon0


def cumulative(xy: np.ndarray) -> np.ndarray:
    seg = np.sqrt(((xy[1:] - xy[:-1]) ** 2).sum(axis=1))
    return np.concatenate([[0.0], np.cumsum(seg)])


def resample(xy: np.ndarray, dist: np.ndarray, step: float) -> tuple[np.ndarray, np.ndarray]:
    total = float(dist[-1])
    s = np.arange(0.0, total, step)
    x = np.interp(s, dist, xy[:, 0])
    y = np.interp(s, dist, xy[:, 1])
    return np.column_stack([x, y]), s


def resample_latlon(points: list[tuple[float, float]], xy: np.ndarray, dist: np.ndarray, step: float) -> np.ndarray:
    # interpolate lat/lon linearly on the original vertices (accurate at 10 m spacing)
    lats = np.array([p[0] for p in points])
    lons = np.array([p[1] for p in points])
    s = np.arange(0.0, float(dist[-1]), step)
    return np.column_stack([np.interp(s, dist, lats), np.interp(s, dist, lons)])


def heading_changes(xy_r: np.ndarray) -> np.ndarray:
    """Absolute heading change (degrees) between the smoothed heading 30 m
    before and 30 m after each resampled point (step 10 m -> 3 steps each way)."""
    n = len(xy_r)
    if n < 8:
        return np.array([])
    # 3-point moving average
    sm = xy_r.copy()
    sm[1:-1] = (xy_r[:-2] + xy_r[1:-1] + xy_r[2:]) / 3.0
    lag = 3  # 30 m
    v1 = sm[lag:-lag] - sm[:-2 * lag]
    v2 = sm[2 * lag:] - sm[lag:-lag]
    a1 = np.arctan2(v1[:, 1], v1[:, 0])
    a2 = np.arctan2(v2[:, 1], v2[:, 0])
    d = np.abs((a2 - a1 + np.pi) % (2 * np.pi) - np.pi)
    return np.degrees(d)


def count_corners(changes: np.ndarray, threshold: float) -> int:
    """Count clusters of consecutive points whose heading change exceeds the
    threshold.  A 3-point cluster minimum rejects single-point noise."""
    hot = changes > threshold
    count = 0
    run = 0
    for flag in hot:
        if flag:
            run += 1
        else:
            if run >= 3:
                count += 1
            run = 0
    if run >= 3:
        count += 1
    return count


def climb_from_elev(elev: np.ndarray, step: float) -> tuple[float, float]:
    """Total climb with a 50 m moving-average smooth and a 2 m hysteresis."""
    k = max(1, int(round(50.0 / step)))
    kernel = np.ones(k) / k
    smooth = np.convolve(np.pad(elev, (k // 2, k - 1 - k // 2), mode="edge"), kernel, mode="valid")
    total = 0.0
    ref = float(smooth[0])
    direction = 0
    for z in smooth:
        diff = float(z) - ref
        if direction >= 0 and diff >= 2.0:
            total += diff
            ref = float(z)
            direction = 1
        elif direction <= 0 and diff <= -2.0:
            ref = float(z)
            direction = -1
        elif direction == 1 and diff < 0:
            # downward turn: wait until a 2 m drop before counting a descent
            ref = ref
    return total, 0.0


def smooth_and_climb(elev: np.ndarray, step: float, window_m: float = 50.0, hyst: float = 2.0) -> tuple[float, float]:
    """Two-state hysteresis ascent (GPX-style): climb counts positive moves of
    at least `hyst` metres after a 50 m smooth; a descent must fall by at least
    `hyst` before a later rise counts again."""
    k = max(1, int(round(window_m / step)))
    kernel = np.ones(k) / k
    pad_l = k // 2
    pad_r = k - 1 - pad_l
    smooth = np.convolve(np.pad(elev, (pad_l, pad_r), mode="edge"), kernel, mode="valid")
    total = 0.0
    lowest = float(smooth[0])
    highest = float(smooth[0])
    rising = None  # None = undecided, True = counting ascent from `lowest`, False = counting descent from `highest`
    for z in smooth:
        z = float(z)
        if rising is None:
            if z - lowest >= hyst:
                total += z - lowest
                highest = z
                rising = True
            elif highest - z >= hyst:
                lowest = z
                rising = False
            else:
                lowest = min(lowest, z)
                highest = max(highest, z)
        elif rising:
            if z > highest:
                total += z - highest
                highest = z
            elif highest - z >= hyst:
                lowest = z
                rising = False
        else:
            if z < lowest:
                lowest = z
            elif z - lowest >= hyst:
                highest = z
                rising = True
                total += z - lowest
    return total, float(np.max(np.abs(np.diff(smooth))) / step * 100.0)


def fetch_elevation(slug: str, latlon: np.ndarray) -> np.ndarray:
    ELEV.mkdir(parents=True, exist_ok=True)
    path = ELEV / f"{slug}.json"
    if path.exists():
        rec = json.loads(path.read_text())
        if rec.get("dataset") == "srtm30m" and len(rec.get("elevation", [])) == len(latlon):
            return np.array(rec["elevation"], dtype=float)
    chunks: list[float | None] = []
    for i in range(0, len(latlon), 100):
        part = latlon[i:i + 100]
        locations = "|".join(f"{lat:.6f},{lon:.6f}" for lat, lon in part)
        q = urllib.parse.urlencode({"locations": locations})
        for attempt in range(6):
            _wait_turn()
            try:
                with urllib.request.urlopen(f"{ELEV_API}?{q}", timeout=60) as r:
                    payload = json.loads(r.read().decode())
                if payload.get("status") != "OK":
                    raise RuntimeError(str(payload)[:120])
                chunks.extend(item.get("elevation") for item in payload["results"])
                break
            except urllib.error.HTTPError as exc:
                body = exc.read()[:160].decode("utf-8", "replace")
                if exc.code == 429 or attempt == 5:
                    if attempt == 5:
                        raise RuntimeError(f"elevation failed for {slug}: http {exc.code} {body}")
                    time.sleep(20 + attempt * 20)
                else:
                    time.sleep(2 + attempt * 2)
            except Exception as exc:  # noqa: BLE001
                if attempt == 5:
                    raise RuntimeError(f"elevation failed for {slug}: {exc}")
                time.sleep(2 + attempt * 2)
    # a missing SRTM value over water or outside coverage takes the nearest known value
    arr = np.array([np.nan if v is None else float(v) for v in chunks], dtype=float)
    if np.isnan(arr).any():
        good = np.where(~np.isnan(arr))[0]
        if len(good) == 0:
            raise RuntimeError(f"no elevation values for {slug}")
        arr = np.interp(np.arange(len(arr)), good, arr[good])
    path.write_text(json.dumps({"slug": slug, "dataset": "srtm30m", "source": "OpenTopoData public API, SRTM 30 m (NASA/USGS)", "fetched_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"), "elevation": arr.tolist()}))
    return arr


def measure(ev: dict, version: dict) -> dict:
    slug = ev["slug"]
    gpx = ROUTES / version["gpx"]
    points = read_gpx(gpx)
    xy, _, _ = project(points)
    dist = cumulative(xy)
    length = float(dist[-1])
    xy_r, s = resample(xy, dist, STEP_M)
    latlon = resample_latlon(points, xy, dist, STEP_M)
    changes = heading_changes(xy_r)
    corners45 = count_corners(changes, 45.0)
    corners30 = count_corners(changes, 30.0)
    corners60 = count_corners(changes, 60.0)
    elev = fetch_elevation(slug, latlon)
    climb, max_grad = smooth_and_climb(elev, STEP_M)
    km = length / 1000.0
    # nearest point on the line to the event coordinate
    nearest = min(haversine_m(ev["lat"], ev["lon"], lat, lon) for lat, lon in points)
    laps = int(version.get("laps") or 1)
    # the line is the full drawn route (docs/course-validation.md), so the length
    # check is on the drawn line itself; laps is kept as a description only
    ok_length = 4500 <= length <= 5500
    ok_start = nearest <= 300
    return {
        "slug": slug,
        "name": ev.get("name"),
        "country": ev.get("country"),
        "lat": ev["lat"],
        "lon": ev["lon"],
        "version": version.get("id", "v1"),
        "length_m": round(length, 1),
        "laps": laps,
        "total_km": round(length / 1000.0, 3),
        "start_gap_m": round(nearest, 1),
        "points": len(points),
        "resampled_points": int(len(xy_r)),
        "corners_45": corners45,
        "corners_30": corners30,
        "corners_60": corners60,
        "corners_per_km": round(corners45 / km, 2),
        "corners_per_km_30": round(corners30 / km, 2),
        "corners_per_km_60": round(corners60 / km, 2),
        "climb_m": round(climb, 1),
        "climb_per_km": round(climb / km, 2),
        "max_gradient_pct": round(max_grad, 1),
        "elev_min_m": round(float(elev.min()), 1),
        "elev_max_m": round(float(elev.max()), 1),
        "elevation_source": "SRTM 30 m (NASA/USGS) via the OpenTopoData public API",
        "passes_length": ok_length,
        "passes_start": ok_start,
        "valid": bool(ok_length and ok_start),
    }


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--report", action="store_true")
    args = parser.parse_args()
    OUT.mkdir(parents=True, exist_ok=True)
    index = json.loads(INDEX.read_text())
    todo = []
    for slug, ev in index["events"].items():
        versions = ev.get("versions") or []
        if not versions:
            continue
        todo.append((slug, ev, versions[-1]))
    if args.report:
        out = json.loads((OUT / "courses.json").read_text())
        print(len(out["courses"]), "courses;", sum(1 for c in out["courses"] if c["valid"]), "valid")
        return 0
    rows = []
    failed = []
    started = time.time()
    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        futs = {pool.submit(measure, ev, ver): slug for slug, ev, ver in todo}
        for i, (fut, slug) in enumerate(futs.items(), 1):
            try:
                rows.append(fut.result())
            except Exception as exc:  # noqa: BLE001
                failed.append({"slug": slug, "error": f"{type(exc).__name__}: {exc}"})
                print("FAILED", slug, exc, flush=True)
            if i % 10 == 0:
                print(f"{i}/{len(todo)} measured, failed={len(failed)}, elapsed={time.time()-started:.0f}s", flush=True)
    rows.sort(key=lambda r: r["slug"])
    valid = [r for r in rows if r["valid"]]
    summary = {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source_routes": "event-drawn Google My Maps lines in data/routes (see docs/course-validation.md)",
        "elevation_source": "SRTM 30 m (NASA/USGS) via the OpenTopoData public API",
        "step_m": STEP_M,
        "rules": {
            "length": "drawn line (the full route) between 4500 and 5500 m",
            "start": "nearest line point within 300 m of the event coordinate",
            "corner": "heading change > 45 degrees within 30 m after a 3-point smooth; clusters of at least 3 resampled points (30 m)",
            "climb": "10 m resample, 50 m mean smooth, 2 m hysteresis, ascent summed",
        },
        "candidates": len(todo),
        "measured": len(rows),
        "valid": len(valid),
        "failed": failed,
        "courses": rows,
    }
    (OUT / "courses.json").write_text(json.dumps(summary, indent=1))
    try:
        import pandas as pd
        pd.DataFrame(rows).to_parquet(OUT / "courses.parquet", index=False)
        pd.DataFrame(rows).to_csv(OUT / "courses.csv", index=False)
    except Exception as exc:  # noqa: BLE001
        print("parquet/csv write skipped:", exc)
    print(f"done: {len(rows)} measured, {len(valid)} valid, {len(failed)} failed; elapsed={time.time()-started:.0f}s")
    if valid:
        import statistics as st
        for k in ("length_m", "corners_per_km", "climb_per_km", "start_gap_m"):
            vals = [r[k] for r in valid]
            print(f"  {k}: median {st.median(vals):.1f}  p10 {sorted(vals)[int(len(vals)*0.1)]:.1f}  p90 {sorted(vals)[int(len(vals)*0.9)]:.1f}")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
