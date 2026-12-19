"""ERA5 daily weather from Open-Meteo, for the v3 weather validation (S8).

The paper's models use NASA POWER daily MERRA-2 values (see
`src.history_weather`).  The brief names ERA5 through Open-Meteo as the main
weather source.  Open-Meteo answered HTTP 429 on 18 December 2026 when the
join ran, so MERRA-2 was used instead.  The archive endpoint answered again
later the same day, so this module fetches ERA5 daily values for every event
with a parsed history page.  `src.paper_analysis` then compares ERA5 with the
NASA POWER values used in the models and re-estimates the main weather models
on ERA5 as a sensitivity check.

One request per event covers 2004-01-01 to 2019-12-31 at the event's
coordinates (UTC).  Daily variables: mean, maximum and minimum 2 m air
temperature, mean relative humidity, precipitation sum, maximum 10 m wind
speed, and shortwave radiation sum.

The cache is `data/history/weather_era5/<slug>.json`; a complete file is
reused.  `ERA5_WORKERS` sets how many replies may be in flight (default 3);
`ERA5_GAP` is the minimum seconds between request starts (default 0.35 s).

Open-Meteo counts weighted API calls, not HTTP requests: one event (7 daily
variables x 5,844 days) costs max(1, (7/10) * (5844/14)) = 292.2 calls.  The free
tier allows 5,000 calls an hour and 10,000 a day, so about 17 events an hour and
34 a day; a full history panel (583 events, about 170,000 calls) cannot be
fetched on the free tier.  Requests are spaced to `ERA5_HOURLY_BUDGET` weighted
calls an hour (default 4,500, leaving headroom; 0 turns pacing off), and a run
stops cleanly when Open-Meteo asks for a wait longer than 5 minutes, keeping
the files already cached.  On 19 December 2026 a 12-worker burst hit the hourly
limit after 24 files were cached; the fetcher was stopped.  Use it for a small
sample only; no API key support is built in.

Usage:
    PYTHONPATH=pipeline python3 -m src.weather_era5             # fetch what is missing
    PYTHONPATH=pipeline python3 -m src.weather_era5 --report    # count only
"""

from __future__ import annotations

import argparse
import csv
import json
import os
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HISTORY = ROOT / "data" / "history"
CACHE = HISTORY / "weather_era5"
META = HISTORY / "weather_era5-meta.json"
EVENTS = ROOT / "data" / "census" / "events.json"

API = "https://archive-api.open-meteo.com/v1/archive"
START = "2004-01-01"
END = "2019-12-31"
VARS = (
    "temperature_2m_mean",
    "temperature_2m_max",
    "temperature_2m_min",
    "relative_humidity_2m_mean",
    "precipitation_sum",
    "wind_speed_10m_max",
    "shortwave_radiation_sum",
)

TIMEOUT = 120
EXPECTED_DAYS = 5844  # 2004-01-01 to 2019-12-31 inclusive
# Open-Meteo weights API calls: max(1, (V/10) * max(1, D/14)) per location.
CALLS_PER_EVENT = max(1.0, (len(VARS) / 10.0) * max(1.0, EXPECTED_DAYS / 14.0))  # 292.2
WORKERS = int(os.environ.get("ERA5_WORKERS", "3"))
HOURLY_BUDGET = float(os.environ.get("ERA5_HOURLY_BUDGET", "4500"))  # weighted calls/hour; 0 = no pacing
PACING_GAP = 3600.0 * CALLS_PER_EVENT / HOURLY_BUDGET if HOURLY_BUDGET > 0 else 0.0
GAP = max(float(os.environ.get("ERA5_GAP", "0.35")), PACING_GAP)
UA = "samurai-run-paper/1.0 (research; weather validation)"
_lock = threading.Lock()
_next = [0.0]
_stop = threading.Event()


def wait_slot() -> None:
    with _lock:
        now = time.monotonic()
        slot = max(now, _next[0])
        _next[0] = slot + GAP
    while not _stop.is_set():
        pause = slot - time.monotonic()
        if pause <= 0:
            return
        time.sleep(min(pause, 1.0))


def load_events() -> dict[str, dict]:
    return {e["slug"]: e for e in json.loads(EVENTS.read_text())}


def history_slugs() -> list[str]:
    with (HISTORY / "history.csv").open(newline="", encoding="utf-8") as fh:
        return sorted({row["event"] for row in csv.DictReader(fh)})


def valid(path: Path) -> bool:
    if not path.exists():
        return False
    try:
        rec = json.loads(path.read_text())
    except Exception:
        return False
    daily = rec.get("daily") or {}
    return all(len(daily.get(k) or []) == EXPECTED_DAYS for k in ("time",) + VARS)


def url_for(ev: dict) -> str:
    query = urllib.parse.urlencode(
        {
            "latitude": round(float(ev["lat"]), 4),
            "longitude": round(float(ev["lon"]), 4),
            "start_date": START,
            "end_date": END,
            "daily": ",".join(VARS),
            "timezone": "UTC",
        }
    )
    return f"{API}?{query}"


def fetch(slug: str, ev: dict) -> tuple[str, str]:
    path = CACHE / f"{slug}.json"
    if valid(path):
        return slug, "cached"
    last = ""
    for attempt in range(4):
        if _stop.is_set():
            return slug, "skipped (quota stop)"
        wait_slot()
        if _stop.is_set():
            return slug, "skipped (quota stop)"
        try:
            req = urllib.request.Request(url_for(ev), headers={"User-Agent": UA})
            with urllib.request.urlopen(req, timeout=TIMEOUT) as response:
                payload = json.loads(response.read().decode("utf-8"))
            daily = payload.get("daily") or {}
            if not all(len(daily.get(k) or []) == EXPECTED_DAYS for k in ("time",) + VARS):
                raise ValueError("short daily block")
            rec = {
                "slug": slug,
                "lat": round(float(ev["lat"]), 4),
                "lon": round(float(ev["lon"]), 4),
                "elevation": payload.get("elevation"),
                "timezone": payload.get("timezone"),
                "daily_units": payload.get("daily_units"),
                "daily": daily,
                "fetched_at": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
                "request_url": url_for(ev),
            }
            tmp = path.with_name(path.name + ".tmp")
            tmp.write_text(json.dumps(rec, separators=(",", ":")))
            tmp.replace(path)
            return slug, "fetched"
        except urllib.error.HTTPError as exc:
            last = f"http {exc.code}"
            if exc.code == 429:
                raw = exc.headers.get("Retry-After") if exc.headers else None
                wait = int(raw) if raw and str(raw).strip().isdigit() else 30
                if wait > 300:
                    _stop.set()
                    return slug, f"failed (http 429, retry after {wait}s)"
                time.sleep(wait)
            else:
                time.sleep(2 * (attempt + 1))
        except Exception as exc:  # noqa: BLE001
            last = f"{type(exc).__name__}: {exc}"
            time.sleep(2 * (attempt + 1))
    return slug, f"failed ({last})"


def report() -> int:
    slugs = history_slugs()
    have = [s for s in slugs if valid(CACHE / f"{s}.json")]
    print(f"{len(have)} of {len(slugs)} history events have ERA5 daily weather cached")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--report", action="store_true")
    args = parser.parse_args()
    if args.report:
        return report()
    CACHE.mkdir(parents=True, exist_ok=True)
    events = load_events()
    slugs = history_slugs()
    todo = [s for s in slugs if s in events]
    missing = [s for s in slugs if s not in events]
    if missing:
        print(f"{len(missing)} history events have no coordinates: {missing[:5]}", flush=True)
    started = time.time()
    done = failed = cached = 0
    results: dict[str, str] = {}
    with ThreadPoolExecutor(max_workers=WORKERS) as pool:
        futures = {pool.submit(fetch, s, events[s]): s for s in todo}
        for i, fut in enumerate(as_completed(futures), 1):
            slug, status = fut.result()
            results[slug] = status
            if status == "cached":
                cached += 1
            elif status == "fetched":
                done += 1
            elif status.startswith("skipped"):
                pass
            else:
                failed += 1
                print(f"FAILED {slug}: {status}", flush=True)
            if i % 25 == 0 or i == len(todo):
                print(
                    f"{i}/{len(todo)} cached={cached} fetched={done} failed={failed} "
                    f"elapsed={time.time()-started:.0f}s",
                    flush=True,
                )
            if _stop.is_set():
                print(
                    f"stopped on Open-Meteo rate limit after {i}/{len(todo)}; "
                    f"cached={cached} fetched={done} failed={failed}",
                    flush=True,
                )
                pool.shutdown(wait=False, cancel_futures=True)
                break
    note = "fetched for the weather validation; the paper models use NASA POWER MERRA-2 daily values"
    if _stop.is_set():
        note += (
            f"; stopped on Open-Meteo rate limit (weighted {CALLS_PER_EVENT:.1f} calls per event, "
            f"hourly budget {HOURLY_BUDGET:g}; free tier 5,000/hour and 10,000/day)"
        )
    meta = {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "Open-Meteo archive API, ERA5 reanalysis, daily aggregates",
        "licence": "Open-Meteo open data (CC BY 4.0; no key, no charge for non-commercial use); ERA5 (Copernicus Climate Change Service)",
        "period": [START, END],
        "parameters": list(VARS),
        "events_cached": sum(1 for s in todo if valid(CACHE / f"{s}.json")),
        "events_requested": len(todo),
        "calls_per_event": round(CALLS_PER_EVENT, 1),
        "hourly_budget_calls": HOURLY_BUDGET,
        "stopped_on_rate_limit": _stop.is_set(),
        "failed": {s: st for s, st in results.items() if st.startswith("failed")},
        "note": note,
    }
    META.write_text(json.dumps(meta, indent=1))
    print(f"done: {meta['events_cached']} of {len(todo)} events cached; failed {len(meta['failed'])}", flush=True)
    return 0 if not meta["failed"] else 1


if __name__ == "__main__":
    sys.exit(main())
