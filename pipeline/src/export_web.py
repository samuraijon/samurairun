"""Aggregate, anonymise and export a compact bundle for the website.

Rules enforced here:

* No individual-level records leave this module.  Only event-level and weekly
  aggregates plus model coefficients are exported.
* Every aggregate cell is checked against ``k_anon_min``.  Cells built from
  fewer contributing rows are replaced with ``null`` and counted, so a reader
  can see how much was suppressed rather than guessing.
* Values are rounded before release to avoid implying precision the data does
  not have.
"""

from __future__ import annotations

import csv
import json
import re
from dataclasses import dataclass, field
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any, Mapping, Sequence

from .settings import Config

SCHEMA_VERSION = "1.0.0"

# Release is an allowlist, not a blocklist.  The three aggregate tables this
# module authors may carry only the fields enumerated below; anything else fails
# the build instead of being exported by default.  Course metrics are added by
# name from the course table and are admitted by their ``course_`` prefix.
ALLOWED_EVENT_KEYS = frozenset(
    {
        "event_id",
        "event_name",
        "country",
        "latitude",
        "longitude",
        "surface",
        "first_date",
        "last_date",
        "n_weeks",
        "suppressed",
        "median_finishers",
        "mean_finishers",
        "p10_finishers",
        "p90_finishers",
        "median_mean_time_s",
        "mean_temperature_c",
        "mean_precipitation_mm",
        "mean_cancelled_rate",
    }
)
ALLOWED_WEEKLY_KEYS = frozenset(
    {"date", "events", "finishers", "mean_temperature_c", "suppressed"}
)
ALLOWED_COUNTRY_KEYS = frozenset(
    {
        "country",
        "n_events",
        "n_event_weeks",
        "suppressed",
        "total_finishers",
        "median_finishers",
    }
)
ALLOWED_EXPORT_KEYS = ALLOWED_EVENT_KEYS | ALLOWED_WEEKLY_KEYS | ALLOWED_COUNTRY_KEYS
ALLOWED_KEY_PREFIXES = ("course_",)

# Keys naming a person or a personal identifier, wherever they appear in the
# bundle.  ``event_name`` and ``course_name`` are public venue labels, not
# people, and are the only exemptions.
_PERSONAL_KEY_PATTERN = re.compile(
    r"(^|_)(runner|athlete|barcode|email|dob|date_of_birth|club|parkrunner|"
    r"postcode|phone|address|url|surname|forename|first_name|last_name|"
    r"full_name|name)($|_)"
)
_PERSONAL_KEY_EXEMPT = frozenset({"event_name", "course_name"})

CORRELATION_VARIABLES = (
    "finishers",
    "apparent_temperature_c",
    "precipitation_mm",
    "wind_kmh",
    "humidity_pct",
    "cds",
    "climb_per_km",
    "straightness",
    "laps",
    "population",
    "imd_decile",
    "first_timer_share",
    "mean_time_s",
    "event_age_years",
)


@dataclass
class SuppressionReport:
    threshold: int
    cells_suppressed: int = 0
    details: list[str] = field(default_factory=list)

    def suppress(self, label: str) -> None:
        self.cells_suppressed += 1
        if len(self.details) < 50:
            self.details.append(label)

    def to_dict(self) -> dict[str, Any]:
        return {
            "k_anonymity_threshold": self.threshold,
            "cells_suppressed": self.cells_suppressed,
            "examples": self.details,
        }


def _mean(values: Sequence[float]) -> float | None:
    return sum(values) / len(values) if values else None


def _median(values: Sequence[float]) -> float | None:
    if not values:
        return None
    ordered = sorted(values)
    middle = len(ordered) // 2
    if len(ordered) % 2:
        return ordered[middle]
    return (ordered[middle - 1] + ordered[middle]) / 2


def _round(value: float | None, digits: int = 2) -> float | None:
    return None if value is None else round(float(value), digits)


def pearson(xs: Sequence[float], ys: Sequence[float]) -> float | None:
    """Pearson correlation over complete pairs."""
    pairs = [(x, y) for x, y in zip(xs, ys) if x is not None and y is not None]
    if len(pairs) < 3:
        return None
    n = len(pairs)
    mean_x = sum(pair[0] for pair in pairs) / n
    mean_y = sum(pair[1] for pair in pairs) / n
    cov = sum((x - mean_x) * (y - mean_y) for x, y in pairs)
    var_x = sum((x - mean_x) ** 2 for x, _ in pairs)
    var_y = sum((y - mean_y) ** 2 for _, y in pairs)
    if var_x <= 0 or var_y <= 0:
        return None
    return cov / (var_x * var_y) ** 0.5


def correlation_matrix(rows: Sequence[Mapping[str, Any]], variables: Sequence[str]) -> dict[str, Any]:
    """Pairwise Pearson matrix, with pairwise-complete observations."""
    matrix: list[list[float | None]] = []
    counts: list[list[int]] = []
    for left in variables:
        row_values: list[float | None] = []
        count_values: list[int] = []
        for right in variables:
            pairs = [
                (row.get(left), row.get(right))
                for row in rows
                if row.get(left) is not None and row.get(right) is not None
            ]
            xs = [float(pair[0]) for pair in pairs]
            ys = [float(pair[1]) for pair in pairs]
            value = pearson(xs, ys)
            row_values.append(None if value is None else round(value, 3))
            count_values.append(len(pairs))
        matrix.append(row_values)
        counts.append(count_values)
    return {"variables": list(variables), "matrix": matrix, "n_pairs": counts}


def build_event_summary(
    event_weeks: Sequence[Mapping[str, Any]],
    courses: Mapping[str, Mapping[str, Any]],
    config: Config,
) -> tuple[list[dict[str, Any]], SuppressionReport]:
    """One record per event, with k-anonymity suppression."""
    report = SuppressionReport(threshold=config.models.k_anon_min)
    by_event: dict[str, list[Mapping[str, Any]]] = {}
    for row in event_weeks:
        by_event.setdefault(str(row["event_id"]), []).append(row)

    events: list[dict[str, Any]] = []
    for event_id, rows in sorted(by_event.items()):
        first = rows[0]
        finishers = [float(row["finishers"]) for row in rows if row.get("finishers") is not None]
        times = [float(row["mean_time_s"]) for row in rows if row.get("mean_time_s") is not None]
        temperatures = [
            float(row["temperature_c"]) for row in rows if row.get("temperature_c") is not None
        ]
        rain = [
            float(row["precipitation_mm"])
            for row in rows
            if row.get("precipitation_mm") is not None
        ]
        suppressed = len(rows) < config.models.k_anon_min
        if suppressed:
            report.suppress(f"event:{event_id}")

        course = dict(courses.get(str(first.get("course_id") or ""), {}))
        dates = sorted(row["event_date"] for row in rows)
        record: dict[str, Any] = {
            "event_id": str(event_id),
            "event_name": first.get("event_name"),
            "country": first.get("country"),
            "latitude": _round(first.get("latitude"), 4),
            "longitude": _round(first.get("longitude"), 4),
            "surface": first.get("surface"),
            "first_date": dates[0].isoformat() if isinstance(dates[0], date) else str(dates[0]),
            "last_date": dates[-1].isoformat() if isinstance(dates[-1], date) else str(dates[-1]),
            "n_weeks": len(rows),
            "suppressed": suppressed,
            "median_finishers": None if suppressed else _round(_median(finishers), 1),
            "mean_finishers": None if suppressed else _round(_mean(finishers), 1),
            "p10_finishers": None
            if suppressed or not finishers
            else _round(sorted(finishers)[max(0, int(0.1 * len(finishers)))], 1),
            "p90_finishers": None
            if suppressed or not finishers
            else _round(sorted(finishers)[min(len(finishers) - 1, int(0.9 * len(finishers)))], 1),
            "median_mean_time_s": None if suppressed else _round(_median(times), 1),
            "mean_temperature_c": None if suppressed else _round(_mean(temperatures), 2),
            "mean_precipitation_mm": None if suppressed else _round(_mean(rain), 2),
            "mean_cancelled_rate": None
            if suppressed
            else _round(
                sum(1 for row in rows if row.get("cancelled")) / len(rows), 4
            ),
        }
        for name, value in course.items():
            if isinstance(value, (int, float)):
                record[f"course_{name}"] = _round(float(value), 3)
        events.append(record)
    return events, report


def build_weekly_series(
    event_weeks: Sequence[Mapping[str, Any]], config: Config
) -> tuple[list[dict[str, Any]], SuppressionReport]:
    """Weekly panel-wide aggregates for trend charts, one row per event date.

    Cells are suppressed when fewer than ``k_anon_min`` events contribute, so a
    single event can never be isolated from the panel-wide series.
    """
    report = SuppressionReport(threshold=config.models.k_anon_min)
    by_date: dict[date, list[Mapping[str, Any]]] = {}
    for row in event_weeks:
        by_date.setdefault(row["event_date"], []).append(row)

    series: list[dict[str, Any]] = []
    for event_date, rows in sorted(by_date.items()):
        suppressed = len(rows) < config.models.k_anon_min
        if suppressed:
            report.suppress(f"week:{event_date}")
        series.append(
            {
                "date": event_date.isoformat() if isinstance(event_date, date) else str(event_date),
                "events": len(rows),
                "finishers": None
                if suppressed
                else int(sum(float(row.get("finishers") or 0) for row in rows)),
                "mean_temperature_c": None
                if suppressed
                else _round(
                    _mean(
                        [
                            float(row["temperature_c"])
                            for row in rows
                            if row.get("temperature_c") is not None
                        ]
                    ),
                    2,
                ),
                "suppressed": suppressed,
            }
        )
    return series, report


def build_country_summary(
    event_weeks: Sequence[Mapping[str, Any]], config: Config
) -> tuple[list[dict[str, Any]], SuppressionReport]:
    """Country totals, suppressed when the country contributes < k events."""
    report = SuppressionReport(threshold=config.models.k_anon_min)
    by_country: dict[str, list[Mapping[str, Any]]] = {}
    for row in event_weeks:
        by_country.setdefault(str(row.get("country") or "NA"), []).append(row)

    summary: list[dict[str, Any]] = []
    for country, rows in sorted(by_country.items()):
        events = {str(row["event_id"]) for row in rows}
        suppressed = len(events) < config.models.k_anon_min
        if suppressed:
            report.suppress(f"country:{country}")
        finishers = [float(row["finishers"]) for row in rows if row.get("finishers") is not None]
        summary.append(
            {
                "country": country,
                "n_events": len(events),
                "n_event_weeks": len(rows),
                "suppressed": suppressed,
                "total_finishers": None if suppressed else int(sum(finishers)),
                "median_finishers": None if suppressed else _round(_median(finishers), 1),
            }
        )
    return summary, report


def load_coefficient_tables(out_dir: Path, max_rows: int = 200) -> dict[str, list[dict[str, Any]]]:
    """Read the tidy coefficient CSVs produced by ``models.py``, if present."""
    tables: dict[str, list[dict[str, Any]]] = {}
    for path in sorted(out_dir.glob("coef_*.csv")):
        with path.open(newline="", encoding="utf-8") as handle:
            rows = list(csv.DictReader(handle))
        trimmed = []
        for row in rows[:max_rows]:
            trimmed.append(
                {
                    key: (float(value) if _is_float(value) else value)
                    for key, value in row.items()
                }
            )
        tables[path.stem] = trimmed
    return tables


def _is_float(value: Any) -> bool:
    try:
        float(value)
        return True
    except (TypeError, ValueError):
        return False


def _assert_aggregate_keys(
    record: Mapping[str, Any], allowed: frozenset[str], path: str
) -> None:
    """Fail if an aggregate record carries a field outside its allowlist."""
    for key in record:
        name = str(key)
        if name in allowed or name.startswith(ALLOWED_KEY_PREFIXES):
            continue
        raise ValueError(
            f"Refusing to export field {path}.{name}: not on the aggregate allowlist"
        )


def _assert_no_individual_records(payload: Any, path: str = "$") -> None:
    """Fail loudly if a personal identifier or unlisted field reaches the export.

    Two controls, because they catch different mistakes:

    1. Every mapping key, at every depth, is tested against a personal-identifier
       pattern.  The earlier version inspected only ``payload[:5]`` of each list,
       so an identifier carried on the sixth finisher record would have passed.
    2. Records in the aggregate tables are separately checked against an
       explicit allowlist, so a new column cannot reach ``bundle.json`` merely
       because an upstream stage started emitting it.

    This is a disclosure control, not a proof of anonymity: it cannot see a name
    smuggled inside a free-text value, which is why ingest is an allowlist too.
    """
    if isinstance(payload, Mapping):
        for key, value in payload.items():
            name = str(key)
            lowered = name.lower()
            if (
                lowered not in _PERSONAL_KEY_EXEMPT
                and _PERSONAL_KEY_PATTERN.search(lowered)
            ):
                raise ValueError(
                    f"Refusing to export personal-identifier field {path}.{name}"
                )
            _assert_no_individual_records(value, f"{path}.{name}")
    elif isinstance(payload, (list, tuple)):
        for index, item in enumerate(payload):
            _assert_no_individual_records(item, f"{path}[{index}]")


def build_bundle(
    event_weeks: Sequence[Mapping[str, Any]],
    courses: Mapping[str, Mapping[str, Any]],
    config: Config,
    *,
    data_mode: str,
    model_results: Sequence[Mapping[str, Any]] | None = None,
    out_dir: Path | None = None,
) -> dict[str, Any]:
    """Assemble the complete website bundle."""
    events, event_suppression = build_event_summary(event_weeks, courses, config)
    weekly, weekly_suppression = build_weekly_series(event_weeks, config)
    countries, country_suppression = build_country_summary(event_weeks, config)
    coefficients = load_coefficient_tables(out_dir or config.paths.out_dir)

    for index, record in enumerate(events):
        _assert_aggregate_keys(record, ALLOWED_EVENT_KEYS, f"$.events[{index}]")
    for index, record in enumerate(weekly):
        _assert_aggregate_keys(record, ALLOWED_WEEKLY_KEYS, f"$.weekly[{index}]")
    for index, record in enumerate(countries):
        _assert_aggregate_keys(record, ALLOWED_COUNTRY_KEYS, f"$.countries[{index}]")

    model_rows = list(model_results or [])
    for row in model_rows:
        metrics = row.get("metrics") or {}
        row["metrics"] = {
            key: (round(float(value), 6) if isinstance(value, (int, float)) and not isinstance(value, bool) else value)
            for key, value in metrics.items()
        }

    bundle = {
        "meta": {
            "schema_version": SCHEMA_VERSION,
            "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
            "data_mode": data_mode,  # "approved-export" or "offline-demo"
            "n_events": len(events),
            "n_event_weeks": len(event_weeks),
            "k_anonymity_min": config.models.k_anon_min,
            "notes": (
                "Aggregated event-level data only. No individual records are "
                "included or derivable from this bundle."
            ),
        },
        "events": events,
        "weekly": weekly,
        "countries": countries,
        "correlations": correlation_matrix(
            [row for row in event_weeks if row.get("finishers") is not None],
            [name for name in CORRELATION_VARIABLES if any(row.get(name) is not None for row in event_weeks)],
        ),
        "models": model_rows,
        "coefficients": coefficients,
        "suppression": {
            "events": event_suppression.to_dict(),
            "weekly": weekly_suppression.to_dict(),
            "countries": country_suppression.to_dict(),
        },
    }
    _assert_no_individual_records(bundle)
    return bundle


def write_bundle(bundle: Mapping[str, Any], out_dir: Path) -> list[Path]:
    """Write ``bundle.json`` and an accompanying ``events.csv``."""
    out_dir.mkdir(parents=True, exist_ok=True)
    json_path = out_dir / "bundle.json"
    json_path.write_text(json.dumps(bundle, indent=2, default=str), encoding="utf-8")

    events = bundle.get("events") or []
    csv_path = out_dir / "events.csv"
    if events:
        fieldnames = sorted({key for event in events for key in event})
        with csv_path.open("w", newline="", encoding="utf-8") as handle:
            writer = csv.DictWriter(handle, fieldnames=fieldnames)
            writer.writeheader()
            writer.writerows(events)
    return [json_path, csv_path]


def summarise_bundle(bundle: Mapping[str, Any]) -> dict[str, Any]:
    """Small dict for the run manifest."""
    return {
        "n_events": bundle["meta"]["n_events"],
        "n_event_weeks": bundle["meta"]["n_event_weeks"],
        "suppressed_event_cells": bundle["suppression"]["events"]["cells_suppressed"],
        "suppressed_week_cells": bundle["suppression"]["weekly"]["cells_suppressed"],
        "suppressed_country_cells": bundle["suppression"]["countries"]["cells_suppressed"],
        "coefficient_tables": sorted(bundle.get("coefficients", {}).keys()),
    }
