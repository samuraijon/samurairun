"""Weather validation for paper v3: NASA POWER against Meteostat stations.

The models use NASA POWER daily MERRA-2 values.  The brief asks for a station
check of the weather inputs at 50 events.  This module:

1. selects 50 events that have a Meteostat station within 10 km whose daily
   record covers 2004-2019 (fixed seed, quotas by country, one station per
   event);
2. fetches the station daily files (data.meteostat.net/daily/<year>/<id>.csv.gz)
   and keeps observation sources only, excluding model-filled values;
3. compares NASA POWER with the station record on the held Saturdays of those
   events in 2004-2019: correlation, bias, RMSE and 95% limits of agreement.

An ERA5 comparison is not part of this module.  On 18 December 2026 Open-Meteo
answered HTTP 429 (daily request limit) before any of the 50 validation events
could be fetched; `src.weather_era5` holds the paused ERA5 fetcher for a later
run, and the result file records the reason.

Outputs:
    data/history/meteostat/selection.json          the 50 events and stations
    data/history/meteostat/daily/<id>/<yr>.csv.gz  station cache (git-ignored)
    data/paper/weather_validation.json             station comparison and ERA5 status

Usage:
    PYTHONPATH=pipeline python3 -m src.weather_validate --fetch
    PYTHONPATH=pipeline .venv/bin/python -m src.weather_validate --compute
    PYTHONPATH=pipeline .venv/bin/python -m src.weather_validate          # both
"""

from __future__ import annotations

import argparse
import csv
import gzip
import io
import json
import math
import random
import sys
import time
import urllib.error
import urllib.request
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
HISTORY = ROOT / "data" / "history"
CACHE = HISTORY / "meteostat"
DAILY = CACHE / "daily"
STATIONS = CACHE / "stations-lite.json.gz"
SELECTION = CACHE / "selection.json"
OUT = ROOT / "data" / "paper" / "weather_validation.json"
PANEL = ROOT / "data" / "paper" / "panel.parquet"
EVENTS = ROOT / "data" / "census" / "events.json"

STATIONS_URL = "https://bulk.meteostat.net/v2/stations/lite.json"
DAILY_URL = "https://data.meteostat.net/daily/{year}/{station}.csv.gz"
UA = "samurai-run-paper/1.0 (research; weather validation)"
SEED = 7
MAX_DIST_KM = 10.0
QUOTAS = {
    "United Kingdom": 20,
    "Australia": 14,
    "Ireland": 5,
    "South Africa": 5,
    "Denmark": 2,
    "New Zealand": 2,
    "United States": 1,
    "Germany": 1,
}
YEARS = list(range(2004, 2020))
# Meteostat `*_source` labels that are station or synoptic observations.  A value is
# kept only when every source named for it is in this set, so forecast-model data
# (`dwd_mosmix`, the Meteostat model) never enters the validation.
OBS_SOURCES = {"ghcnd", "isd_lite", "metar", "dwd_poi"}
ERA5_REASON = (
    "not run: Open-Meteo archive API answered HTTP 429 (daily request limit of the "
    "shared address) before the 50 validation events could be fetched"
)


def haversine_km(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    r = 6371.0088
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(math.sqrt(h))


def download(url: str, dest: Path, tries: int = 4, timeout: int = 60) -> bool:
    """Fetch url to dest once; return True when a non-empty file is in place."""
    if dest.exists() and dest.stat().st_size > 0:
        return True
    absent = dest.with_suffix(dest.suffix + ".absent")
    if absent.exists():
        return False
    dest.parent.mkdir(parents=True, exist_ok=True)
    last = ""
    for attempt in range(tries):
        try:
            req = urllib.request.Request(url, headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=timeout) as response:
                raw = response.read()
            if not raw:
                raise ValueError("empty response")
            tmp = dest.with_suffix(dest.suffix + ".tmp")
            tmp.write_bytes(raw)
            tmp.replace(dest)
            return True
        except urllib.error.HTTPError as exc:
            last = f"http {exc.code}"
            if exc.code == 404:
                absent.write_text(f"http 404 at {datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')}\n")
                return False
            time.sleep(1.5 * (attempt + 1))
        except Exception as exc:  # noqa: BLE001
            last = f"{type(exc).__name__}: {exc}"
            time.sleep(1.5 * (attempt + 1))
    print(f"  download failed {url}: {last}", flush=True)
    return False


def load_stations() -> list[dict[str, Any]]:
    CACHE.mkdir(parents=True, exist_ok=True)
    if not STATIONS.exists():
        if not download(STATIONS_URL, STATIONS):
            raise SystemExit("could not download the Meteostat station list")
    raw = gzip.decompress(STATIONS.read_bytes())
    return json.loads(raw.decode("utf-8"))


def scope_events() -> dict[str, int]:
    """History events with rows in 2004-2019, with their scope Saturday count."""
    counts: dict[str, int] = {}
    with (HISTORY / "history.csv").open(newline="", encoding="utf-8") as fh:
        for row in csv.DictReader(fh):
            y = int(row["date"][:4])
            if 2004 <= y <= 2019:
                counts[row["event"]] = counts.get(row["event"], 0) + 1
    return counts


def build_selection() -> dict[str, Any]:
    events = {e["slug"]: e for e in json.loads(EVENTS.read_text())}
    stations = load_stations()
    usable = []
    for st in stations:
        inv = (st.get("inventory") or {}).get("daily") or {}
        loc = st.get("location") or {}
        if not (inv.get("start") and inv.get("end")):
            continue
        if inv["start"] <= "2004-01-01" and inv["end"] >= "2019-12-31" and loc.get("latitude") is not None:
            usable.append(st)
    counts = scope_events()
    candidates: dict[str, list[dict[str, Any]]] = {}
    for slug in sorted(counts):
        ev = events[slug]
        best = None
        for st in usable:
            loc = st["location"]
            d = haversine_km(float(ev["lat"]), float(ev["lon"]), float(loc["latitude"]), float(loc["longitude"]))
            if d <= MAX_DIST_KM and (best is None or d < best[0]):
                best = (d, st)
        if best is None:
            continue
        candidates.setdefault(ev["country"], []).append(
            {
                "slug": slug,
                "country": ev["country"],
                "saturdays": counts[slug],
                "station": best[1]["id"],
                "station_name": (best[1].get("name") or {}).get("en"),
                "station_lat": best[1]["location"]["latitude"],
                "station_lon": best[1]["location"]["longitude"],
                "station_elevation": best[1]["location"].get("elevation"),
                "distance_km": round(best[0], 2),
            }
        )
    chosen: list[dict[str, Any]] = []
    for country, quota in QUOTAS.items():
        pool = sorted(candidates.get(country, []), key=lambda r: r["slug"])
        take = min(quota, len(pool))
        if take < len(pool):
            pick = random.Random(SEED).sample(pool, take)
            pick.sort(key=lambda r: r["slug"])
        else:
            pick = pool
        chosen.extend(pick)
    payload = {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "seed": SEED,
        "quota_by_country": QUOTAS,
        "events": len(chosen),
        "selection": chosen,
        "note": "nearest Meteostat station with daily inventory covering 2004-01-01 to 2019-12-31 within 10 km; random sample within country quota (seed 7)",
    }
    SELECTION.parent.mkdir(parents=True, exist_ok=True)
    SELECTION.write_text(json.dumps(payload, indent=1) + "\n")
    return payload


def load_selection() -> dict[str, Any]:
    if not SELECTION.exists():
        return build_selection()
    return json.loads(SELECTION.read_text())


def fetch_station_daily(selection: dict[str, Any]) -> tuple[int, int, int]:
    """Download the daily files for every selected station and year (2004-2019)."""
    stations = sorted({row["station"] for row in selection["selection"]})
    ok = absent = failed = 0
    for i, station in enumerate(stations, 1):
        for year in YEARS:
            path = DAILY / station / f"{year}.csv.gz"
            url = DAILY_URL.format(year=year, station=station)
            if download(url, path, tries=2):
                ok += 1
            elif path.with_suffix(path.suffix + ".absent").exists():
                # 404: this station-year has no daily file; missing, not zero
                absent += 1
            else:
                failed += 1
        if i % 10 == 0 or i == len(stations):
            print(
                f"  stations {i}/{len(stations)}: files present {ok}, absent {absent}, failed {failed}",
                flush=True,
            )
    return ok, absent, failed


def read_station(station: str) -> tuple[dict[str, dict[str, float | None]], int]:
    """Daily station observations, 2004-2019.  Non-observation sources are excluded.

    Returns (values by date, number of numeric values dropped because their source was
    not an observation source).
    """
    out: dict[str, dict[str, float | None]] = {}
    dropped = 0
    for year in YEARS:
        path = DAILY / station / f"{year}.csv.gz"
        if not path.exists():
            continue
        try:
            text = gzip.decompress(path.read_bytes()).decode("utf-8", "replace")
        except OSError:
            continue
        for row in csv.DictReader(io.StringIO(text)):
            try:
                d = date(int(row["year"]), int(row["month"]), int(row["day"])).isoformat()
            except Exception:  # noqa: BLE001
                continue
            rec: dict[str, float | None] = {}
            for key, src_key in (("temp", "temp_source"), ("tmin", "tmin_source"), ("tmax", "tmax_source"), ("prcp", "prcp_source"), ("wspd", "wspd_source")):
                val = (row.get(key) or "").strip()
                if not val:
                    rec[key] = None
                    continue
                tokens = set((row.get(src_key) or "").strip().lower().split())
                if not tokens or not tokens <= OBS_SOURCES:
                    dropped += 1
                    rec[key] = None
                    continue
                try:
                    rec[key] = float(val)
                except ValueError:
                    rec[key] = None
            out[d] = rec
    return out, dropped


def rnd(x: float, nd: int = 3) -> float:
    return float(round(x, nd))


def pair_stats(ref: list[float], other: list[float]) -> dict[str, Any]:
    """Compare other with ref: bias is other - ref."""
    x = np.asarray(ref, dtype=float)
    y = np.asarray(other, dtype=float)
    ok = np.isfinite(x) & np.isfinite(y)
    x, y = x[ok], y[ok]
    n = int(len(x))
    if n < 3:
        return {"n": n}
    d = y - x
    return {
        "n": n,
        "r": rnd(float(np.corrcoef(x, y)[0, 1]), 3),
        "bias": rnd(float(d.mean()), 3),
        "sd_diff": rnd(float(d.std(ddof=1)), 3),
        "rmse": rnd(float(np.sqrt(np.mean(d ** 2))), 3),
        "mae": rnd(float(np.mean(np.abs(d))), 3),
        "loa_low": rnd(float(d.mean() - 1.96 * d.std(ddof=1)), 3),
        "loa_high": rnd(float(d.mean() + 1.96 * d.std(ddof=1)), 3),
        "ref_mean": rnd(float(x.mean()), 3),
        "other_mean": rnd(float(y.mean()), 3),
    }


def compute(selection: dict[str, Any]) -> dict[str, Any]:
    panel = pd.read_parquet(PANEL)
    panel["date"] = pd.to_datetime(panel["date"]).dt.date
    slugs = {row["slug"]: row for row in selection["selection"]}
    sub = panel[panel["slug"].isin(slugs) & panel["year"].between(2004, 2019)].copy()

    rows = []
    dropped_total = 0
    for slug, meta in slugs.items():
        station, dropped = read_station(meta["station"])
        dropped_total += dropped
        part = sub[sub["slug"] == slug]
        if part.empty:
            continue
        for r in part.itertuples(index=False):
            st = station.get(r.date.isoformat()) or {}
            rows.append(
                {
                    "slug": slug,
                    "date": r.date.isoformat(),
                    "year": r.year,
                    "woy": r.woy,
                    "station_temp": st.get("temp"),
                    "station_tmin": st.get("tmin"),
                    "station_tmax": st.get("tmax"),
                    "station_prcp": st.get("prcp"),
                    "station_wspd": st.get("wspd"),
                }
            )
    df = pd.DataFrame(rows)
    nasa = sub[["slug", "date", "temp_mean", "temp_min", "temp_max", "precip", "wind_mean"]].copy()
    nasa["date"] = nasa["date"].map(lambda d: d.isoformat())
    merged = nasa.merge(df, on=["slug", "date"], how="left")

    specs = [
        ("temp_mean", "degC", "temp_mean", "station_temp"),
        ("temp_min", "degC", "temp_min", "station_tmin"),
        ("temp_max", "degC", "temp_max", "station_tmax"),
        ("precip", "mm/day", "precip", "station_prcp"),
        ("wind_mean", "km/h", "wind_mean", "station_wspd"),
    ]
    nasa_station: dict[str, Any] = {}
    for name, unit, col, st_col in specs:
        # ref = station; bias = NASA POWER - station
        nasa_station[name] = {"unit": unit, "label": LABELS[name], **pair_stats(merged[st_col].tolist(), merged[col].tolist())}

    countries = pd.Series([r["country"] for r in selection["selection"]]).value_counts().to_dict()
    ns = [v["n"] for v in nasa_station.values() if v.get("n")]
    result = {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "sample": {
            "events": int(df["slug"].nunique()),
            "saturdays": int(len(merged)),
            "n_min": min(ns) if ns else None,
            "n_max": max(ns) if ns else None,
            "countries": dict(sorted(countries.items())),
            "countries_n": len(countries),
            "max_station_distance_km": MAX_DIST_KM,
            "median_station_distance_km": rnd(float(np.median([r["distance_km"] for r in selection["selection"]])), 2),
            "excluded_non_observation_values": dropped_total,
            "station_source": "Meteostat daily station observations (data.meteostat.net): GHCND, ISD-lite, METAR and DWD POI only; MOSMIX forecast values and the Meteostat model excluded",
            "station_selection": "nearest station within 10 km whose daily inventory dates span 2004-01-01 to 2019-12-31; actual daily coverage is lower and varies by variable",
            "nasa_source": "NASA POWER daily MERRA-2 (the weather used in the models)",
        },
        "era5_comparison": ERA5_REASON,
        "nasa_vs_station": nasa_station,
        "note": "bias is NASA POWER minus the station value, in the variable's unit; r is Pearson correlation over Saturdays with both values present; n is the number of such Saturdays and differs by variable",
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(result, indent=1) + "\n")
    return result


LABELS = {
    "temp_mean": "Mean temperature",
    "temp_min": "Minimum temperature",
    "temp_max": "Maximum temperature",
    "precip": "Rain",
    "wind_mean": "Mean wind",
}


def main() -> int:
    ap = argparse.ArgumentParser(description=__doc__)
    ap.add_argument("--fetch", action="store_true")
    ap.add_argument("--compute", action="store_true")
    args = ap.parse_args()
    do_fetch = args.fetch or not args.compute
    do_compute = args.compute or not args.fetch
    if do_fetch:
        selection = load_selection()
        print(f"selection: {selection['events']} events", flush=True)
        ok, absent, failed = fetch_station_daily(selection)
        print(f"station files: {ok} present, {absent} absent, {failed} failed", flush=True)
    if do_compute:
        selection = load_selection()
        res = compute(selection)
        print(json.dumps(res, indent=1))
    return 0


if __name__ == "__main__":
    sys.exit(main())
