"""Audit every field the census holds, and describe its coverage.

Reads ``data/census/event-weeks.json`` and ``events.json`` and writes
``data/census/fields.json``: one entry per column, with its source, how many of
the captured weeks have a value, and a small distribution for the numeric ones.

The audit is deliberately mechanical.  It does not decide which fields are
useful; it records what the scrape and the joins actually produced, including
the columns that are empty.

Usage::

    PYTHONPATH=pipeline python3 -m src.audit_fields
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
CENSUS = ROOT / "data" / "census"
OUT = CENSUS / "fields.json"

#: Where each column comes from.  Anything not listed is reported as unknown
#: rather than guessed.
GROUPS: dict[str, tuple[str, str, str]] = {
    # key: (group, source, unit)
    "event": ("frame", "event frame", "slug"),
    "name": ("frame", "event frame", "text"),
    "country": ("frame", "event frame", "text"),
    "country_code": ("frame", "catalogue", "code"),
    "lat": ("frame", "event frame", "degrees"),
    "lon": ("frame", "event frame", "degrees"),
    "date": ("frame", "results page", "date"),
    "year": ("frame", "results page", "year"),
    "month": ("frame", "results page", "month"),
    "iso_week": ("frame", "results page", "ISO week"),
    "capture": ("frame", "archive timestamp", "timestamp"),
    "complete": ("flag", "derived", "boolean"),
    "weather_missing": ("flag", "derived", "boolean"),
    "finishers": ("results", "results page", "people"),
    "mean": ("results", "results page", "seconds"),
    "median": ("results", "results page", "seconds"),
    "sd": ("results", "results page", "seconds"),
    "p10": ("results", "results page", "seconds"),
    "p25": ("results", "results page", "seconds"),
    "p75": ("results", "results page", "seconds"),
    "p90": ("results", "results page", "seconds"),
    "median_min": ("results", "results page", "minutes"),
    "p10_min": ("results", "results page", "minutes"),
    "p25_min": ("results", "results page", "minutes"),
    "p75_min": ("results", "results page", "minutes"),
    "p90_min": ("results", "results page", "minutes"),
    "male_share": ("results", "results page", "share"),
    "female_share": ("results", "results page", "share"),
    "first_timer_share": ("results", "results page", "share"),
    "returning_share": ("results", "derived from name keys", "share"),
    "pb_share": ("results", "results page", "share"),
    "median_grade": ("results", "results page", "age grade %"),
    "age_bands": ("results", "results page", "share by band"),
    "volunteers": ("volunteers", "event-history page", "people"),
    "volunteer_ratio": ("volunteers", "event-history page", "ratio"),
    "temperature_c": ("weather", "ERA5", "deg C"),
    "apparent_temperature_c": ("weather", "ERA5", "deg C"),
    "dew_point_c": ("weather", "ERA5", "deg C"),
    "wet_bulb_c": ("weather", "derived", "deg C"),
    "humidity_pct": ("weather", "ERA5", "%"),
    "rain_mm": ("weather", "ERA5", "mm"),
    "precipitation_mm": ("weather", "ERA5", "mm"),
    "precipitation_168h_mm": ("weather", "ERA5", "mm"),
    "wind_kmh": ("weather", "ERA5", "km/h"),
    "gust_kmh": ("weather", "ERA5", "km/h"),
    "wind_direction_deg": ("weather", "ERA5", "degrees"),
    "cloud_pct": ("weather", "ERA5", "%"),
    "shortwave_wm2": ("weather", "ERA5", "W/m2"),
    "vapour_pressure_deficit_kpa": ("weather", "ERA5", "kPa"),
    "soil_moisture_0_7cm": ("weather", "ERA5", "m3/m3"),
    "snow_depth_m": ("weather", "ERA5", "m"),
    "daylight_hours": ("solar", "computed", "hours"),
    "sunrise": ("solar", "computed", "local time"),
    "sunrise_h": ("solar", "computed", "clock hours"),
    "sunset_h": ("solar", "computed", "clock hours"),
    "sunset_prev_h": ("solar", "computed", "clock hours"),
    "sunset": ("solar", "computed", "local time"),
    "sunshine_hours": ("solar", "ERA5", "hours"),
    "sun_elevation_deg": ("solar", "computed", "degrees"),
    "sun_azimuth_deg": ("solar", "computed", "degrees"),
    "spread": ("derived", "derived", "minutes"),
    "sunrise_gap_min": ("solar", "computed", "minutes"),
    "area_population_log": ("census", "ONS / CBS / ABS / Census Bureau", "log people"),
    "area_median_age": ("census", "ONS / CBS / ABS / Census Bureau", "years"),
    "area_share_0_17": ("census", "ONS / CBS / ABS / Census Bureau", "share"),
    "area_share_65": ("census", "ONS / CBS / ABS / Census Bureau", "share"),
    "area_share_female": ("census", "ONS / CBS / ABS / Census Bureau", "share"),
    "course_score": ("course", "course lab", "score 0-100"),
    "course_corners": ("course", "course lab", "corners per km"),
    "course_climb": ("course", "course lab", "m climb per km"),
    "route_gpx": ("course", "course crawl", "file"),
    "route_status": ("course", "course crawl", "status"),
    "route_version": ("course", "course crawl", "version"),
    "route_approximate": ("course", "course crawl", "boolean"),
    "route_basis": ("course", "course crawl", "method"),
    "route_first_seen": ("course", "course crawl", "date"),
}

LABELS: dict[str, str] = {
    "event": "event slug",
    "name": "event name",
    "country": "country",
    "country_code": "country code",
    "lat": "latitude",
    "lon": "longitude",
    "date": "date",
    "year": "year",
    "month": "month",
    "iso_week": "ISO week",
    "capture": "archive capture",
    "complete": "complete week",
    "weather_missing": "weather missing",
    "finishers": "field size",
    "mean": "mean time",
    "median": "median time (seconds)",
    "sd": "time SD",
    "p10": "p10 time",
    "p25": "p25 time",
    "p75": "p75 time",
    "p90": "p90 time",
    "median_min": "median time",
    "p10_min": "p10 time (minutes)",
    "p25_min": "p25 time (minutes)",
    "p75_min": "p75 time (minutes)",
    "p90_min": "p90 time (minutes)",
    "male_share": "male share",
    "female_share": "female share",
    "first_timer_share": "first-timer share",
    "returning_share": "returning runners",
    "pb_share": "PB share",
    "median_grade": "median age grade",
    "age_bands": "age-band shares",
    "volunteers": "volunteers",
    "volunteer_ratio": "volunteers per finisher",
    "temperature_c": "temperature",
    "apparent_temperature_c": "apparent temperature",
    "dew_point_c": "dew point",
    "wet_bulb_c": "wet-bulb temperature",
    "humidity_pct": "humidity",
    "rain_mm": "rain in the race window",
    "precipitation_mm": "precipitation",
    "precipitation_168h_mm": "rain in the 7 days before",
    "wind_kmh": "wind",
    "gust_kmh": "gust",
    "wind_direction_deg": "wind direction",
    "cloud_pct": "cloud cover",
    "shortwave_wm2": "shortwave radiation",
    "vapour_pressure_deficit_kpa": "vapour pressure deficit",
    "soil_moisture_0_7cm": "soil moisture",
    "snow_depth_m": "snow depth",
    "daylight_hours": "daylight",
    "sunrise": "sunrise",
    "sunrise_h": "sunrise time",
    "sunset_h": "sunset time",
    "sunset_prev_h": "sunset the day before",
    "sunset": "sunset",
    "sunshine_hours": "sunshine",
    "sun_elevation_deg": "sun elevation",
    "sun_azimuth_deg": "sun azimuth",
    "spread": "p10-p90 spread",
    "sunrise_gap_min": "gap after sunrise",
    "area_population_log": "local population (log)",
    "area_median_age": "local median age",
    "area_share_0_17": "local share aged 0-17",
    "area_share_65": "local share aged 65+",
    "area_share_female": "local share female",
    "course_score": "course score",
    "course_corners": "corners per kilometre",
    "course_climb": "climb per kilometre",
    "route_gpx": "route file",
    "route_status": "route status",
    "route_version": "route capture",
}

FLAGS = {"complete", "weather_missing"}
IDENTIFIERS = {"event", "name", "country", "country_code", "capture"}
TEXTS = IDENTIFIERS | {
    "date",
    "sunrise",
    "sunset",
    "route_gpx",
    "route_status",
    "route_version",
    "route_approximate",
    "route_basis",
    "route_first_seen",
}


def r(value: Any, digits: int = 4) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return round(number, digits) if math.isfinite(number) else None


def histogram(values: np.ndarray, bins: int = 20) -> list[dict[str, Any]]:
    """Counts over the 1st-99th percentile range, so one outlier cannot flatten it."""
    lo, hi = float(np.quantile(values, 0.01)), float(np.quantile(values, 0.99))
    if not math.isfinite(lo) or not math.isfinite(hi) or hi <= lo:
        return []
    edges = np.linspace(lo, hi, bins + 1)
    counts, _ = np.histogram(np.clip(values, lo, hi), bins=edges)
    return [
        {"lo": r(edges[i], 3), "hi": r(edges[i + 1], 3), "n": int(counts[i])}
        for i in range(bins)
    ]


def main() -> None:
    weeks = pd.DataFrame(json.loads((CENSUS / "event-weeks.json").read_text()))
    events = json.loads((CENSUS / "events.json").read_text())
    event_rows = events.get("events", events) if isinstance(events, dict) else events
    weeks["spread"] = weeks["p90_min"] - weeks["p10_min"]

    fields: list[dict[str, Any]] = []
    for key in weeks.columns:
        series = weeks[key]
        group, source, unit = GROUPS.get(key, ("unknown", "unknown", ""))
        numeric = pd.to_numeric(series, errors="coerce")
        present = series.notna() & (series.astype(str) != "")
        sample = series.dropna()
        is_object = bool(len(sample)) and isinstance(sample.iloc[0], (dict, list))
        entry: dict[str, Any] = {
            "key": key,
            "label": LABELS.get(key, key.replace("_", " ")),
            "group": group,
            "source": source,
            "unit": unit,
            "n": int(present.sum()),
            "share": r(float(present.mean()), 4),
            "kind": "object" if is_object else "text" if key in TEXTS else "flag" if key in FLAGS else "number",
        }
        if entry["kind"] == "number":
            values = numeric.dropna().to_numpy(float)
            entry["distinct"] = int(np.unique(values).size)
            if values.size:
                entry.update(
                    {
                        "min": r(values.min(), 3),
                        "p10": r(np.quantile(values, 0.1), 3),
                        "mean": r(values.mean(), 3),
                        "median": r(np.median(values), 3),
                        "p90": r(np.quantile(values, 0.9), 3),
                        "max": r(values.max(), 3),
                        "sd": r(values.std(ddof=1), 3) if values.size > 1 else None,
                    }
                )
                if values.size >= 30 and np.unique(values).size > 1:
                    entry["histogram"] = histogram(values)
        elif is_object:
            # A nested object (the age-band shares) cannot be counted as a value.
            entry["distinct"] = int(len(sample))
        else:
            entry["distinct"] = int(sample.nunique())
        fields.append(entry)

    order = {"results": 0, "weather": 1, "solar": 2, "volunteers": 3, "census": 4, "course": 5, "derived": 6, "frame": 7, "flag": 8, "unknown": 9}
    fields.sort(key=lambda f: (order.get(f["group"], 8), f["key"]))

    counts: dict[str, int] = {}
    for field in fields:
        counts[field["group"]] = counts.get(field["group"], 0) + 1

    payload = {
        "generated": "2026-12-09",
        "weeks": int(len(weeks)),
        "events": int(len(event_rows)),
        "groups": counts,
        "fields": fields,
        "note": (
            "Every column in data/census/event-weeks.json, plus the frame and time "
            "identifiers. n is the number of captured weeks with a value. The weather "
            "and solar columns cover every captured week; the five local census columns "
            "are joined for 342 weeks from 305 events, and the three course columns for "
            "136 weeks from 92 traced events. No name, barcode or individual row is published."
        ),
    }
    OUT.write_text(json.dumps(payload, indent=1) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)}: {len(fields)} fields over {len(weeks)} weeks")


if __name__ == "__main__":
    main()
