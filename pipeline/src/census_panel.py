"""Build the census event-week table from the replayed harvest.

Inputs are the per-event replay files (git-ignored) and the weather rows; the
outputs are the only census data the site reads:

* ``data/census/events.json``      — every frame event, with its verdict and coverage;
* ``data/census/event-weeks.json`` — one row per usable event-week, k >= 10;
* ``data/census/coverage.json``    — census totals and concentration.

Usage::

    PYTHONPATH=pipeline python3 -m src.census_panel
"""

from __future__ import annotations

import json
import math
import re
from collections import Counter
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

from .census import CENSUS, HARVEST, HISTORY_MANIFESTS, MANIFESTS, WEATHER, country_names, sites

MIN_CELL = 10
TOLERANCE = 0.02
SATURDAYS = 52
VOLUNTEERS = CENSUS / "volunteers.json"


def _round(value: Any, digits: int = 3) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return round(number, digits) if math.isfinite(number) else None


def _quantile(values: np.ndarray, q: float) -> float | None:
    return round(float(np.quantile(values, q)), 1) if values.size else None


def _clock_gap(start: str | None, sunrise: str | None) -> int | None:
    """Minutes between sunrise and the start, from two ISO local timestamps."""
    if not start or not sunrise:
        return None
    return round((_clock(start) or 0) * 60 - (_clock(sunrise) or 0) * 60)


def _clock(value: Any) -> float | None:
    """Local clock time as decimal hours, e.g. '2025-11-22T07:39' -> 7.65."""
    match = re.search(r"T(\d{2}):(\d{2})", str(value or ""))
    if not match:
        return None
    return round(int(match.group(1)) + int(match.group(2)) / 60, 2)


def _sunset_utc(day: pd.Timestamp, lat: float, lon: float) -> float | None:
    """Sunset as UTC decimal hours, from the NOAA sunrise equation (~1 min)."""
    n = day.timetuple().tm_yday
    lng_hour = lon / 15.0
    t = n + ((18.0 - lng_hour) / 24.0)
    m = (0.9856 * t) - 3.289
    l = (
        m
        + (1.916 * math.sin(math.radians(m)))
        + (0.020 * math.sin(math.radians(2 * m)))
        + 282.634
    ) % 360.0
    ra = math.degrees(math.atan(0.91764 * math.tan(math.radians(l)))) % 360.0
    ra = (ra + (math.floor(l / 90.0) * 90.0 - math.floor(ra / 90.0) * 90.0)) / 15.0
    sin_dec = 0.39782 * math.sin(math.radians(l))
    cos_dec = math.cos(math.asin(sin_dec))
    cos_h = (math.cos(math.radians(90.833)) - (sin_dec * math.sin(math.radians(lat)))) / (
        cos_dec * math.cos(math.radians(lat))
    )
    if cos_h > 1 or cos_h < -1:
        return None
    h = math.degrees(math.acos(cos_h)) / 15.0
    return (h + ra - (0.06571 * t) - 6.622 - lng_hour) % 24.0


def _sunset_previous(day: pd.Timestamp, lat: float, lon: float, local_sunset: Any) -> float | None:
    """Sunset on the calendar day before the run, as local clock hours.

    The archive gives the sun times of the race day only.  We compute the
    previous evening with the same NOAA equation and shift it into local time
    with the offset implied by the race day's own sunset, so no offset table or
    extra request is needed.
    """
    local = _clock(local_sunset)
    today_utc = _sunset_utc(day, lat, lon)
    before_utc = _sunset_utc(day - pd.Timedelta(days=1), lat, lon)
    if local is None or today_utc is None or before_utc is None:
        return None
    offset = round((local - today_utc) * 4) / 4
    return round((before_utc + offset) % 24.0, 2)


def age_band(age: str) -> str | None:
    match = re.fullmatch(r"[JVS][MF](\d{1,2})(?:-(\d{2}))?", str(age))
    if not match:
        return None
    low = int(match.group(1))
    if low < 20:
        return "<20"
    if low < 35:
        return "20-34"
    if low < 50:
        return "35-49"
    if low < 65:
        return "50-64"
    return "65+"


def load_weather() -> dict[tuple[str, str], dict[str, Any]]:
    rows: dict[tuple[str, str], dict[str, Any]] = {}
    if not WEATHER.exists():
        return rows
    with WEATHER.open() as handle:
        for line in handle:
            if not line.strip():
                continue
            payload = json.loads(line)
            rows[(payload["event"], payload["event_date"])] = payload
    return rows


def load_volunteers() -> tuple[
    dict[tuple[str, str], dict[str, Any]], dict[str, dict[str, Any]]
]:
    if not VOLUNTEERS.exists():
        return {}, {}
    payload = json.loads(VOLUNTEERS.read_text())
    weeks: dict[tuple[str, str], dict[str, Any]] = {}
    for key, row in (payload.get("weeks") or {}).items():
        event, day = key.split("|", 1)
        weeks[(event, day)] = row
    return weeks, payload.get("events") or {}


def build() -> tuple[list[dict[str, Any]], list[dict[str, Any]], dict[str, Any]]:
    frame = sites()
    names = country_names()
    weather = load_weather()
    volunteers, volunteer_events = load_volunteers()
    manifest_status: dict[str, dict[str, Any]] = {}
    for directory in (MANIFESTS, HISTORY_MANIFESTS):
        if not directory.exists():
            continue
        for path in directory.glob("*.json"):
            payload = json.loads(path.read_text())
            slug = payload["slug"]
            current = manifest_status.setdefault(slug, {"status": "not reached", "captures": []})
            if payload.get("captures"):
                current["captures"] = (current.get("captures") or []) + payload["captures"]
            if payload.get("status") == "captures":
                current["status"] = "captures"
            elif current.get("status") == "not reached":
                current["status"] = payload.get("status", "not reached")

    events: dict[str, dict[str, Any]] = {
        site["slug"]: {
            "slug": site["slug"],
            "name": site["name"],
            "country": names.get(site["country"], site["country"]),
            "country_code": site["country"],
            "lat": site["lat"],
            "lon": site["lon"],
            "weeks": 0,
            "rows": 0,
            "median_secs": None,
            "verdict": (manifest_status.get(site["slug"]) or {}).get("status", "not reached"),
            "captures": len((manifest_status.get(site["slug"]) or {}).get("captures") or []),
            "history_volunteer_roles": (volunteer_events.get(site["slug"]) or {}).get("history_volunteer_roles", 0),
            "history_first_date": (volunteer_events.get(site["slug"]) or {}).get("history_first_date"),
            "history_last_date": (volunteer_events.get(site["slug"]) or {}).get("history_last_date"),
        }
        for site in frame
    }

    week_rows: list[dict[str, Any]] = []
    for path in sorted(HARVEST.glob("*.json")):
        payload = json.loads(path.read_text())
        slug = payload["slug"]
        site = events.get(slug)
        if not site:
            continue
        rows = payload.get("rows") or []
        if not rows:
            continue
        frame_rows = pd.DataFrame(rows)
        frame_rows["secs"] = pd.to_numeric(frame_rows["secs"], errors="coerce")
        frame_rows["grade"] = pd.to_numeric(frame_rows["grade"], errors="coerce")
        frame_rows["pos"] = pd.to_numeric(frame_rows["pos"], errors="coerce")
        frame_rows = frame_rows.dropna(subset=["secs"])
        frame_rows = frame_rows[frame_rows["secs"] > 0]
        frame_rows = frame_rows.drop_duplicates(subset=["date", "pos"])
        declared = {w["date"]: w.get("finishers") for w in payload.get("weeks") or []}
        capture = {w["date"]: w.get("capture") for w in payload.get("weeks") or []}
        # Returning share: a name key that also appears in another captured
        # week of the same event.  Single-week events have no cohort to
        # measure, so their share stays null rather than zero.
        usable_days = {
            str(day)
            for day, group in frame_rows.groupby("date", sort=True)
            if len(group) >= MIN_CELL
        }
        returning_by_day: Counter[str] = Counter()
        if len(usable_days) >= 2:
            key_days: dict[str, set[str]] = {}
            for day, group in frame_rows.groupby("date", sort=True):
                label = str(day)
                if label not in usable_days:
                    continue
                for key in group["k"]:
                    if key:
                        key_days.setdefault(str(key), set()).add(label)
            for days in key_days.values():
                if len(days) >= 2:
                    for label in days:
                        returning_by_day[label] += 1

        for day, group in frame_rows.groupby("date", sort=True):
            n = int(len(group))
            if n < MIN_CELL:
                continue
            expected = declared.get(day)
            complete = True
            if isinstance(expected, int) and expected > 0:
                complete = abs(n - expected) / expected <= TOLERANCE
            seconds = np.sort(group["secs"].to_numpy(dtype=float))
            grades = group["grade"].dropna().to_numpy(dtype=float)
            ages = group["age"].fillna("").map(age_band)
            bands = ages.value_counts()
            bands = {band: round(int(count) / n, 4) for band, count in bands.items() if count >= MIN_CELL}
            env = weather.get((slug, str(day)), {})
            volunteer = volunteers.get((slug, str(day)), {})
            date = pd.Timestamp(str(day))
            week_rows.append(
                {
                    "event": slug,
                    "name": site["name"],
                    "country": site["country"],
                    "country_code": site["country_code"],
                    "lat": site["lat"],
                    "lon": site["lon"],
                    "date": str(day),
                    "year": int(date.year),
                    "iso_week": int(date.isocalendar().week),
                    "month": int(date.month),
                    "finishers": n,
                    "volunteers": volunteer.get("volunteers"),
                    "volunteer_ratio": round(float(volunteer["volunteers"]) / n, 4) if volunteer.get("volunteers") else None,
                    "complete": bool(complete),
                    "capture": capture.get(day),
                    "p10": _quantile(seconds, 0.1),
                    "p25": _quantile(seconds, 0.25),
                    "median": _quantile(seconds, 0.5),
                    "p75": _quantile(seconds, 0.75),
                    "p90": _quantile(seconds, 0.9),
                    "mean": round(float(seconds.mean()), 1),
                    "sd": round(float(seconds.std(ddof=1)), 1) if n > 1 else None,
                    "male_share": round(float((group["sex"] == "M").mean()), 4),
                    "female_share": round(float((group["sex"] == "F").mean()), 4),
                    "first_timer_share": round(float(group["first_timer"].fillna(0).mean()), 4),
                    "returning_share": round(returning_by_day[str(day)] / n, 4)
                    if len(usable_days) >= 2
                    else None,
                    "pb_share": round(float(group["pb"].fillna(0).mean()), 4),
                    "median_grade": round(float(np.median(grades)), 2) if grades.size >= MIN_CELL else None,
                    "age_bands": bands,
                    **{
                        key: _round(env.get(key))
                        for key in (
                            "temperature_c",
                            "apparent_temperature_c",
                            "humidity_pct",
                            "dew_point_c",
                            "wet_bulb_c",
                            "precipitation_mm",
                            "rain_mm",
                            "precipitation_168h_mm",
                            "wind_kmh",
                            "gust_kmh",
                            "wind_direction_deg",
                            "cloud_pct",
                            "shortwave_wm2",
                            "vapour_pressure_deficit_kpa",
                            "soil_moisture_0_7cm",
                            "snow_depth_m",
                            "sun_elevation_deg",
                            "sun_azimuth_deg",
                            "daylight_hours",
                            "sunshine_hours",
                        )
                    },
                    "sunrise": env.get("sunrise_local"),
                    "sunset": env.get("sunset_local"),
                    "sunrise_h": _clock(env.get("sunrise_local")),
                    # Minutes from sunrise to the recorded start. Negative when the run
                    # began before sunrise, which happens in a dark northern winter.
                    "sunrise_gap_min": _clock_gap(env.get("start_local"), env.get("sunrise_local")),
                    "sunset_h": _clock(env.get("sunset_local")),
                    "sunset_prev_h": _sunset_previous(
                        date, float(site["lat"]), float(site["lon"]), env.get("sunset_local")
                    ),
                    "weather_missing": not bool(env),
                }
            )
        site["rows"] = int(sum(1 for row in week_rows if row["event"] == slug for _ in [0]))
        site["weeks"] = int(sum(1 for row in week_rows if row["event"] == slug))

    for week in week_rows:
        week["median_min"] = round(week["median"] / 60, 2) if week["median"] else None
        week["p10_min"] = round(week["p10"] / 60, 2) if week["p10"] else None
        week["p90_min"] = round(week["p90"] / 60, 2) if week["p90"] else None

    for slug, site in events.items():
        rows = [w for w in week_rows if w["event"] == slug]
        site["weeks"] = len(rows)
        site["rows"] = sum(w["finishers"] for w in rows)
        site["median_secs"] = (
            round(float(np.median([w["median"] for w in rows])), 1) if rows else None
        )
        site["volunteer_weeks"] = sum(1 for w in rows if w["volunteers"] is not None)
        site["volunteers_total"] = sum(w["volunteers"] or 0 for w in rows)
        finishers_in_rows = sum(w["finishers"] for w in rows)
        site["volunteer_ratio"] = (
            round(site["volunteers_total"] / finishers_in_rows, 4)
            if site["volunteers_total"] and finishers_in_rows
            else None
        )
        site["coverage"] = round(len(rows) / SATURDAYS, 3)

    event_list = sorted(events.values(), key=lambda e: (-e["weeks"], e["slug"]))
    captured = [e for e in event_list if e["weeks"] > 0]
    verdicts = Counter(event["verdict"] for event in event_list)
    row_counts = np.array([e["rows"] for e in captured], dtype=float)
    shares = row_counts / row_counts.sum() if row_counts.size else np.array([])
    months = Counter(w["month"] for w in week_rows)
    countries = Counter(w["country"] for w in week_rows)
    years = sorted({int(w["year"]) for w in week_rows})
    year_span = len(years) if years else 1
    possible = len(event_list) * SATURDAYS * year_span
    for event in events.values():
        event["coverage"] = round(event["weeks"] / (SATURDAYS * year_span), 3)
    coverage = {
        "events_frame": len(event_list),
        "events_with_captures": len(captured),
        "cdx_captures": verdicts["captures"],
        "cdx_no_captures": verdicts["no captures"],
        "cdx_unavailable": verdicts["unavailable"],
        "cdx_answered": verdicts["captures"] + verdicts["no captures"],
        "cdx_not_reached": verdicts["not reached"],
        "event_weeks": len(week_rows),
        "possible_event_weeks": possible,
        "share_of_possible": round(len(week_rows) / possible, 4) if possible else 0,
        "rows": int(sum(w["finishers"] for w in week_rows)),
        "weeks_by_country": dict(countries.most_common()),
        "weeks_by_month": {str(k): int(v) for k, v in sorted(months.items())},
        "weeks_by_year": {str(y): int(sum(1 for w in week_rows if w["year"] == y)) for y in years},
        "year_min": min(years) if years else None,
        "year_max": max(years) if years else None,
        "row_hhi": round(float((shares**2).sum()), 4) if shares.size else None,
        "top_event_share": round(float(shares.max()), 4) if shares.size else None,
        "top_event": captured[0]["slug"] if captured else None,
        "weather_joined": int(sum(1 for w in week_rows if not w["weather_missing"])),
        "volunteers_joined": int(sum(1 for w in week_rows if w["volunteers"] is not None)),
        "volunteer_roles": int(sum(w["volunteers"] or 0 for w in week_rows)),
        "volunteer_coverage": round(
            sum(1 for w in week_rows if w["volunteers"] is not None) / len(week_rows), 4
        ) if week_rows else 0,
        "median_week_rows": int(np.median([w["finishers"] for w in week_rows])) if week_rows else 0,
        "generated": "2026-12-08",
    }
    return event_list, week_rows, coverage


def main() -> None:
    CENSUS.mkdir(parents=True, exist_ok=True)
    events, weeks, coverage = build()
    (CENSUS / "events.json").write_text(json.dumps(events, separators=(",", ":")) + "\n")
    (CENSUS / "event-weeks.json").write_text(json.dumps(weeks, separators=(",", ":")) + "\n")
    (CENSUS / "coverage.json").write_text(json.dumps(coverage, indent=1) + "\n")
    print(
        f"{coverage['event_weeks']} event-weeks · {coverage['rows']:,} rows · "
        f"{coverage['events_with_captures']}/{coverage['events_frame']} events · "
        f"weather {coverage['weather_joined']}"
    )


if __name__ == "__main__":
    main()
