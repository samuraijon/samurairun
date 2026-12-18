"""Daily reanalysis weather for every event with a parsed history page (S8).

Source: NASA POWER point API, MERRA-2 reanalysis (`community=RE`), daily
product, Copernicus-style open data with no key.  The brief names ERA5 through
Open-Meteo as S8.  Open-Meteo's archive API answered HTTP 429 (hourly request
limit of this shared machine's address used up, reset 25 minutes later) when
the join ran on 18 December 2026, so the join uses NASA POWER instead and the
substitution is recorded in `docs/sources-v3.md` and `CHANGES.md`.

One request per event covers 2004-01-01 to 2019-12-31 (the analysis window)
at the event's coordinates.  Variables: mean, maximum and minimum 2 m air
temperature, dew point, wet-bulb temperature, relative humidity, corrected
precipitation, 10 m wind speed and maximum, and all-sky shortwave radiation.
Snow and ice risk is derived in the analysis from precipitation on days with a
minimum temperature at or below 0 C.

The cache is `data/history/weather/<slug>.json`; a complete file is reused.

Usage:
    PYTHONPATH=pipeline python3 -m src.history_weather             # fetch what is missing
    PYTHONPATH=pipeline python3 -m src.history_weather --report    # count only
"""

from __future__ import annotations

import argparse
import csv
import json
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
HISTORY = ROOT / "data" / "history"
CACHE = HISTORY / "weather"
META = HISTORY / "weather-meta.json"
EVENTS = ROOT / "data" / "census" / "events.json"

API = "https://power.larc.nasa.gov/api/temporal/daily/point"
START = "20040101"
END = "20191231"
PARAMS = (
    "T2M",
    "T2M_MAX",
    "T2M_MIN",
    "T2MDEW",
    "T2MWET",
    "RH2M",
    "PRECTOTCORR",
    "WS10M",
    "WS10M_MAX",
    "ALLSKY_SFC_SW_DWN",
)
WORKERS = 4
TIMEOUT = 90
EXPECTED_DAYS = 5844  # 2004-01-01 to 2019-12-31 inclusive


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
    param = rec.get("properties", {}).get("parameter", {})
    return all(len(param.get(k, {})) == EXPECTED_DAYS for k in PARAMS)


def url_for(ev: dict) -> str:
    query = urllib.parse.urlencode(
        {
            "parameters": ",".join(PARAMS),
            "community": "RE",
            "longitude": round(float(ev["lon"]), 4),
            "latitude": round(float(ev["lat"]), 4),
            "start": START,
            "end": END,
            "format": "JSON",
        }
    )
    return f"{API}?{query}"


def fetch(slug: str, ev: dict) -> tuple[str, str]:
    path = CACHE / f"{slug}.json"
    if valid(path):
        return slug, "cached"
    last = ""
    for attempt in range(4):
        try:
            req = urllib.request.Request(url_for(ev), headers={"User-Agent": "samurai-run-paper/1.0 (research; weather join)"})
            with urllib.request.urlopen(req, timeout=TIMEOUT) as response:
                payload = json.loads(response.read().decode("utf-8"))
            param = payload.get("properties", {}).get("parameter", {})
            if not all(len(param.get(k, {})) == EXPECTED_DAYS for k in PARAMS):
                msgs = payload.get("messages") or payload
                raise ValueError(f"short parameter block: {str(msgs)[:160]}")
            payload["_fetched_at"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            payload["_request_url"] = url_for(ev)
            payload["_parameters"] = list(PARAMS)
            tmp = path.with_suffix(".tmp")
            tmp.write_text(json.dumps(payload))
            tmp.replace(path)
            return slug, "fetched"
        except urllib.error.HTTPError as exc:
            last = f"http {exc.code}"
            if exc.code == 429:
                wait = int(exc.headers.get("Retry-After") or 30)
                time.sleep(min(wait, 90))
            else:
                time.sleep(1 + attempt)
        except Exception as exc:  # noqa: BLE001
            last = f"{type(exc).__name__}: {exc}"
            time.sleep(1 + attempt)
    return slug, f"failed ({last})"


def report() -> int:
    slugs = history_slugs()
    have = [s for s in slugs if valid(CACHE / f"{s}.json")]
    print(f"{len(have)} of {len(slugs)} history events have daily weather cached")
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
    missing = [s for s in slugs if s not in events]
    if missing:
        print(f"{len(missing)} history events have no coordinates: {missing[:5]}", flush=True)
    todo = [s for s in slugs if s in events]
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
            else:
                failed += 1
                print(f"FAILED {slug}: {status}", flush=True)
            if i % 25 == 0 or i == len(todo):
                print(f"{i}/{len(todo)} cached={cached} fetched={done} failed={failed} elapsed={time.time()-started:.0f}s", flush=True)
    meta = {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "NASA POWER point API, MERRA-2 reanalysis (community=RE), daily product",
        "licence": "NASA POWER open data (no key, no charge); attribution NASA Langley Research Center POWER Project",
        "period": [START, END],
        "parameters": list(PARAMS),
        "units": "T2M/T2M_MAX/T2M_MIN/T2MDEW/T2MWET degC; RH2M %; PRECTOTCORR mm/day; WS10M/WS10M_MAX m/s; ALLSKY_SFC_SW_DWN kWh/m2/day",
        "note": "ERA5 via Open-Meteo (S8 in the brief) answered HTTP 429 (shared-address hourly limit) on 18 Dec 2026; MERRA-2 daily through NASA POWER is the substitute and the swap is logged in CHANGES.md",
        "events_cached": sum(1 for s in todo if valid(CACHE / f"{s}.json")),
        "events_requested": len(todo),
        "failed": {s: st for s, st in results.items() if st.startswith("failed")},
    }
    META.write_text(json.dumps(meta, indent=1))
    print(f"done: {meta['events_cached']} of {len(todo)} events cached; failed {len(meta['failed'])}", flush=True)
    return 0 if not meta["failed"] else 1


if __name__ == "__main__":
    sys.exit(main())
