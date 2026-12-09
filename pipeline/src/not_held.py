"""Find Saturdays with no held event in archived event histories.

A row in the event-history table is a held event. A Saturday inside the event's
archived history with no row is **not held**: a cancellation, a holiday, or
another local decision. The page does not give the reason. This module records
the state as ``not-held`` and never calls it a cancellation without a notice.

Daily NASA POWER weather (merra2) is joined for the same event-years. Held and
not-held Saturdays are compared in the same events. The comparison is
descriptive: it can show that not-held weeks are wetter or windier, not that
weather caused a decision.

Usage::

    PYTHONPATH=pipeline python3 -m src.not_held
"""

from __future__ import annotations

import json
import time
import urllib.parse
import urllib.request
from collections import defaultdict
from datetime import date, timedelta
from pathlib import Path
from typing import Any

from .census import CENSUS, sites

HISTORY = CENSUS / "eventhistory"
CACHE = CENSUS / "notheld-nasa"
OUT = CENSUS / "not-held.json"
SUSPENSION_START = date(2020, 3, 21)
SUSPENSION_END = date(2021, 7, 24)
POWER = "https://power.larc.nasa.gov/api/temporal/daily/point"
USER_AGENT = "samurai-run-research/0.4 (cancellation context; aggregate research)"
CONDITIONS = {
    "rain_1mm": lambda row: (row.get("precipitation_mm") or 0) >= 1,
    "rain_5mm": lambda row: (row.get("precipitation_mm") or 0) >= 5,
    "wind_30kmh": lambda row: (row.get("wind_kmh") or 0) >= 30,
    "freezing": lambda row: (row.get("temperature_c") if row.get("temperature_c") is not None else 99) <= 0,
    "hot_25c": lambda row: (row.get("temperature_c") or -99) >= 25,
}


def event_history() -> dict[str, dict[str, Any]]:
    out: dict[str, dict[str, Any]] = {}
    for path in sorted(HISTORY.glob("*.json")):
        try:
            payload = json.loads(path.read_text())
        except Exception:
            continue
        if payload.get("rows"):
            out[str(payload["slug"])] = payload
    return out


def saturdays(start: date, end: date):
    day = start
    while day <= end:
        if day.weekday() == 5:
            yield day
        day += timedelta(days=1)


def event_dates(payload: dict[str, Any]) -> tuple[set[date], date, date, list[date]]:
    held = {date.fromisoformat(row["date"]) for row in payload["rows"] if row.get("date")}
    first, last = min(held), max(held)
    not_held = [
        day
        for day in saturdays(first, last)
        if day not in held and not (SUSPENSION_START <= day <= SUSPENSION_END)
    ]
    return held, first, last, not_held


def nasa_weather(site: dict[str, Any], first: date, last: date) -> dict[str, dict[str, Any]]:
    CACHE.mkdir(parents=True, exist_ok=True)
    path = CACHE / f"{site['slug']}.json"
    if path.exists():
        try:
            return {row["date"]: row for row in json.loads(path.read_text()).get("weeks") or []}
        except Exception:
            pass
    params = {
        "parameters": "PRECTOTCORR,T2M,WS10M",
        "community": "AG",
        "longitude": site["lon"],
        "latitude": site["lat"],
        "start": first.strftime("%Y%m%d"),
        "end": last.strftime("%Y%m%d"),
        "format": "JSON",
    }
    url = f"{POWER}?{urllib.parse.urlencode(params)}"
    last_error: Exception | None = None
    payload = None
    for attempt in range(4):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(request, timeout=90) as response:
                payload = json.loads(response.read().decode())
            break
        except Exception as exc:  # noqa: BLE001
            last_error = exc
            time.sleep(2 * (attempt + 1))
    if payload is None:
        raise RuntimeError(str(last_error)[:160])
    parameters = (payload.get("properties") or {}).get("parameter") or {}
    precip = parameters.get("PRECTOTCORR") or {}
    temp = parameters.get("T2M") or {}
    wind = parameters.get("WS10M") or {}
    rows = []
    for day in sorted(set(precip) | set(temp) | set(wind)):
        iso = f"{day[:4]}-{day[4:6]}-{day[6:8]}" if len(day) == 8 and day.isdigit() else day
        rows.append(
            {
                "date": iso,
                "temperature_c": temp.get(day),
                "precipitation_mm": precip.get(day),
                "wind_kmh": round(float(wind[day]) * 3.6, 1) if wind.get(day) is not None else None,
            }
        )
    path.write_text(json.dumps({"slug": site["slug"], "weeks": rows}) + "\n")
    return {row["date"]: row for row in rows}


def main() -> int:
    frame = {site["slug"]: site for site in sites()}
    histories = event_history()
    weather: dict[str, dict[str, dict[str, Any]]] = {}
    for n, (slug, payload) in enumerate(sorted(histories.items()), 1):
        _, first, last, not_held = event_dates(payload)
        if not not_held:
            weather[slug] = {}
            continue
        try:
            weather[slug] = nasa_weather(frame[slug], first, last)
            print(f"{slug} {first}..{last} days={len(weather[slug])} ({n}/{len(histories)})", flush=True)
        except Exception as exc:  # noqa: BLE001
            print(f"{slug} weather failed: {str(exc)[:160]}", flush=True)
            weather[slug] = {}

    not_held_rows: list[dict[str, Any]] = []
    held_weather: list[dict[str, Any]] = []
    not_held_weather: list[dict[str, Any]] = []
    by_month: dict[int, dict[str, int]] = defaultdict(lambda: {"held": 0, "not_held": 0})
    per_event: dict[str, dict[str, Any]] = {}

    for slug, payload in histories.items():
        held, first, last, not_held = event_dates(payload)
        suspension = [
            day for day in saturdays(first, last)
            if day not in held and SUSPENSION_START <= day <= SUSPENSION_END
        ]
        per_event[slug] = {
            "held": len(held),
            "not_held": len(not_held),
            "suspension": len(suspension),
            "first_history_date": first.isoformat(),
            "last_history_date": last.isoformat(),
            "weather_days": len(weather.get(slug) or {}),
        }
        for day in sorted(held | set(not_held)):
            by_month[day.month]["held" if day in held else "not_held"] += 1
            row = (weather.get(slug) or {}).get(day.isoformat())
            if not row:
                continue
            target = held_weather if day in held else not_held_weather
            target.append(row)
            if day not in held:
                not_held_rows.append(
                    {
                        "event": slug,
                        "name": frame[slug]["name"],
                        "date": day.isoformat(),
                        "state": "not-held",
                        **{k: row.get(k) for k in ("temperature_c", "precipitation_mm", "wind_kmh")},
                    }
                )

    def mean(rows: list[dict[str, Any]], key: str) -> float | None:
        values = [float(row[key]) for row in rows if row.get(key) is not None]
        return round(sum(values) / len(values), 3) if values else None

    conditions = []
    for name, test in CONDITIONS.items():
        held_hit = sum(1 for row in held_weather if test(row))
        not_hit = sum(1 for row in not_held_weather if test(row))
        conditions.append(
            {
                "condition": name,
                "held_n": len(held_weather),
                "held_hit": held_hit,
                "held_rate": round(held_hit / len(held_weather), 4) if held_weather else None,
                "not_held_n": len(not_held_weather),
                "not_held_hit": not_hit,
                "not_held_rate": round(not_hit / len(not_held_weather), 4) if not_held_weather else None,
            }
        )

    summary = {
        "events": len(histories),
        "history_weeks": sum(v["held"] + v["not_held"] + v["suspension"] for v in per_event.values()),
        "held_weeks": sum(v["held"] for v in per_event.values()),
        "not_held_weeks": sum(v["not_held"] for v in per_event.values()),
        "suspension_weeks": sum(v["suspension"] for v in per_event.values()),
        "not_held_share": round(
            sum(v["not_held"] for v in per_event.values())
            / max(1, sum(v["held"] + v["not_held"] for v in per_event.values())),
            4,
        ),
        "weather_joined_held": len(held_weather),
        "weather_joined_not_held": len(not_held_weather),
        "note": "A not-held Saturday is not automatically a cancellation. The archived history page gives no reason. Weather comparisons are descriptive, not causal.",
        "generated": date.today().isoformat(),
    }
    payload = {
        "summary": summary,
        "means": {
            "held": {key: mean(held_weather, key) for key in ("temperature_c", "precipitation_mm", "wind_kmh")},
            "not_held": {key: mean(not_held_weather, key) for key in ("temperature_c", "precipitation_mm", "wind_kmh")},
        },
        "conditions": conditions,
        "by_month": {str(k): v for k, v in sorted(by_month.items())},
        "events": per_event,
        "weeks": sorted(not_held_rows, key=lambda row: (row["date"], row["event"])),
    }
    OUT.write_text(json.dumps(payload, indent=1) + "\n")
    print(json.dumps(summary, indent=1))
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
