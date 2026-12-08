"""Feature construction for event-week models.

Inputs are plain records so this stage runs on the standard library; the
modelling stage converts the result to a DataFrame.  Features are built strictly
from information available before an event starts: lags use earlier weeks only,
and no future values are used anywhere.
"""

from __future__ import annotations

import csv
import math
from collections import defaultdict
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any, Mapping, Sequence

from .settings import Config

WEATHER_FEATURES = (
    "temperature_c",
    "apparent_temperature_c",
    "humidity_pct",
    "wind_kmh",
    "cloud_pct",
    "precipitation_mm",
    "precipitation_24h_mm",
    "precipitation_72h_mm",
    "precipitation_168h_mm",
    "temperature_anomaly_28d_c",
)

COURSE_FEATURES = (
    "straightness",
    "sinuosity",
    "turn_per_km",
    "corners",
    "climb_per_km",
    "max_grade_pct",
    "ascent_m",
    "laps",
    "cds",
    "cds_climb",
    "cds_corner",
    "cds_meander",
    "cds_grade",
)


@dataclass
class FeatureReport:
    rows_in: int = 0
    rows_out: int = 0
    dropped_no_weather: int = 0
    dropped_cancelled: int = 0
    dropped_small_field: int = 0
    dropped_outside_window: int = 0
    coverage: dict[str, float] = None  # type: ignore[assignment]

    def __post_init__(self) -> None:
        if self.coverage is None:
            self.coverage = {}

    def to_dict(self) -> dict[str, Any]:
        return {
            "rows_in": self.rows_in,
            "rows_out": self.rows_out,
            "dropped_no_weather": self.dropped_no_weather,
            "dropped_cancelled": self.dropped_cancelled,
            "dropped_small_field": self.dropped_small_field,
            "dropped_outside_window": self.dropped_outside_window,
            "coverage": self.coverage,
        }


def load_holidays(path: Path) -> set[date]:
    """Read a supplied holiday lookup: a CSV with a ``date`` column.

    Holidays are jurisdiction-specific and are *not* inferred here; the
    researcher supplies the list used in the study protocol.
    """
    if not path.exists():
        return set()
    holidays: set[date] = set()
    with path.open(newline="", encoding="utf-8-sig") as handle:
        for row in csv.DictReader(handle):
            raw = (row.get("date") or row.get("Date") or "").strip()
            if not raw:
                continue
            try:
                holidays.add(date.fromisoformat(raw[:10]))
            except ValueError:
                continue
    return holidays


def load_demographics(path: Path) -> dict[str, dict[str, Any]]:
    """Read a supplied small-area lookup keyed by ``event_id``.

    Expected columns (all optional except the key): ``population_3km``,
    ``imd_decile``, ``median_age``, ``pop_density_per_km2``, ``urbanity``.
    Joining a real census/IMD table to a parkrun catchment is a study-design
    decision (which radius? which year?) and must be documented in the protocol.
    """
    if not path.exists():
        return {}
    lookup: dict[str, dict[str, Any]] = {}
    with path.open(newline="", encoding="utf-8-sig") as handle:
        for row in csv.DictReader(handle):
            event_id = (row.get("event_id") or "").strip()
            if not event_id:
                continue
            record: dict[str, Any] = {}
            for key in ("population_3km", "imd_decile", "median_age", "pop_density_per_km2", "urbanity"):
                raw = (row.get(key) or "").strip()
                if raw:
                    try:
                        record[key] = float(raw)
                    except ValueError:
                        continue
            lookup[event_id] = record
    return lookup


def _annual_terms(day_of_year: int) -> dict[str, float]:
    """Two annual harmonics: enough for a broad seasonal curve, not for holidays."""
    angle = 2 * math.pi * day_of_year / 365.25
    return {
        "season_sin1": math.sin(angle),
        "season_cos1": math.cos(angle),
        "season_sin2": math.sin(2 * angle),
        "season_cos2": math.cos(2 * angle),
    }


def build_features(
    event_weeks: Sequence[Mapping[str, Any]],
    weather: Sequence[Mapping[str, Any]],
    courses: Mapping[str, Mapping[str, Any]],
    config: Config,
    demographics: Mapping[str, Mapping[str, Any]] | None = None,
    holidays: set[date] | None = None,
) -> tuple[list[dict[str, Any]], FeatureReport]:
    """Join weather, course metrics and calendar terms into model-ready rows."""
    report = FeatureReport(rows_in=len(event_weeks))
    weather_by_key = {
        (str(row["event_id"]), row["event_date"]): row for row in weather
    }
    demographics = demographics or {}
    holidays = holidays or set()

    window_start = date.fromisoformat(config.analysis.study_start) if config.analysis.study_start else None
    window_end = date.fromisoformat(config.analysis.study_end) if config.analysis.study_end else None

    by_event: dict[str, list[Mapping[str, Any]]] = defaultdict(list)
    for row in event_weeks:
        by_event[str(row["event_id"])].append(row)

    output: list[dict[str, Any]] = []
    for event_id, rows in by_event.items():
        rows = sorted(rows, key=lambda row: row["event_date"])
        first_date = rows[0]["event_date"]
        history: list[int] = []
        for row in rows:
            event_date = row["event_date"]
            if window_start and event_date < window_start:
                report.dropped_outside_window += 1
                continue
            if window_end and event_date > window_end:
                report.dropped_outside_window += 1
                continue
            if row.get("cancelled") and not config.analysis.include_cancelled:
                report.dropped_cancelled += 1
                continue
            finishers = row.get("finishers")
            if finishers is None or finishers < config.analysis.min_finishers:
                report.dropped_small_field += 1
                continue
            weather_row = weather_by_key.get((event_id, event_date))
            if weather_row is None:
                report.dropped_no_weather += 1
                continue

            course = courses.get(str(row.get("course_id") or ""), {})
            demo = demographics.get(event_id, {})
            population = row.get("population_3km") or demo.get("population_3km")
            imd = row.get("imd_decile") if row.get("imd_decile") is not None else demo.get("imd_decile")

            day_of_year = event_date.timetuple().tm_yday
            features: dict[str, Any] = {
                "event_id": event_id,
                "event_date": event_date,
                "year": event_date.year,
                "month": event_date.month,
                "week_of_year": event_date.isocalendar().week,
                "year_month": f"{event_date.year}-{event_date.month:02d}",
                "country": row.get("country"),
                "surface": row.get("surface"),
                "course_id": row.get("course_id"),
                "event_name": row.get("event_name"),
                "latitude": row.get("latitude"),
                "longitude": row.get("longitude"),
                "finishers": float(finishers),
                "log_finishers": math.log(float(finishers)),
                "volunteers": row.get("volunteers"),
                "volunteer_ratio": (
                    (row.get("volunteers") or 0) / finishers if finishers else None
                ),
                "first_timers": row.get("first_timers"),
                "first_timer_share": (
                    (row.get("first_timers") or 0) / finishers if finishers else None
                ),
                "mean_time_s": row.get("mean_time_s"),
                "median_time_s": row.get("median_time_s"),
                "male_share": row.get("male_share"),
                "junior_share": row.get("junior_share"),
                "event_age_years": (event_date - first_date).days / 365.25,
                "is_holiday": event_date in holidays,
                "day_of_year": day_of_year,
                "population": float(population) if population else None,
                "log_population": math.log(float(population)) if population else None,
                "attendance_per_1000": (
                    finishers / float(population) * 1000.0 if population else None
                ),
                "imd_decile": float(imd) if imd is not None else None,
                "median_age_area": demo.get("median_age"),
                "pop_density": demo.get("pop_density_per_km2"),
                "urbanity": demo.get("urbanity"),
                "prev_finishers": history[-1] if history else None,
                "roll4_finishers": (
                    sum(history[-4:]) / len(history[-4:]) if history else None
                ),
                "weeks_since_start": len(history),
            }
            features.update(_annual_terms(day_of_year))
            for name in WEATHER_FEATURES:
                features[name] = weather_row.get(name)
            features["wet"] = weather_row.get("wet")
            features["snow"] = weather_row.get("snow")
            for name in COURSE_FEATURES:
                features[name] = course.get(name)
            output.append(features)
            history.append(int(finishers))

    report.rows_out = len(output)
    if output:
        report.coverage = {
            name: round(
                sum(1 for row in output if row.get(name) is not None) / len(output), 4
            )
            for name in (
                *WEATHER_FEATURES,
                *COURSE_FEATURES,
                "population",
                "imd_decile",
                "prev_finishers",
            )
        }
    return output, report


def write_features(rows: Sequence[Mapping[str, Any]], path: Path) -> Path:
    """Write the feature table to CSV (Parquet handled by the caller)."""
    from .ingest import write_csv

    return write_csv([dict(row) for row in rows], path)
