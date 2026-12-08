"""Ingest, validate and normalise an approved parkrun export.

The pipeline deliberately contains **no scraper**.  Input must be either an
anonymised export supplied by the parkrun Research Board under a signed
data-use agreement, or a file the researcher is otherwise licensed to hold.
Outputs are written to the git-ignored ``data/`` directory and are never
committed.
"""

from __future__ import annotations

import csv
import json
import random
import sys
from dataclasses import dataclass, field
from datetime import date, datetime, time, timedelta
from pathlib import Path
from typing import Any, Iterable, Mapping, Sequence

from .settings import Config

# --------------------------------------------------------------------------- #
# Schema
# --------------------------------------------------------------------------- #


@dataclass(frozen=True)
class Column:
    name: str
    kind: str  # str | date | int | float | bool | time
    required: bool
    description: str
    minimum: float | None = None
    maximum: float | None = None


EVENT_WEEK_SPEC: tuple[Column, ...] = (
    Column("event_id", "str", True, "Stable pseudonymous event identifier"),
    Column("event_date", "date", True, "Date of the event (ISO 8601, usually a Saturday)"),
    Column("event_name", "str", False, "Event label; may be generalised before release"),
    Column("country", "str", False, "ISO 3166-1 alpha-2 country code"),
    Column("latitude", "float", False, "Event coordinate, WGS84", -90, 90),
    Column("longitude", "float", False, "Event coordinate, WGS84", -180, 180),
    Column("surface", "str", False, "Dominant surface, e.g. gravel/mixed/tarmac"),
    Column("course_id", "str", False, "Join key to course geometry"),
    Column("finishers", "int", True, "Recorded finishers (walkers and runners)", 0, 5000),
    Column("volunteers", "int", False, "Volunteer roles filled", 0, 1000),
    Column("first_timers", "int", False, "First-time participants at this event", 0, 5000),
    Column("mean_time_s", "float", False, "Mean finish time, seconds", 600, 7200),
    Column("median_time_s", "float", False, "Median finish time, seconds", 600, 7200),
    Column("male_share", "float", False, "Share of finishers recorded male", 0, 1),
    Column("junior_share", "float", False, "Share of finishers aged under 18", 0, 1),
    Column("cancelled", "bool", False, "Event cancelled (weather, ground, other)"),
    Column("start_local_time", "time", False, "Local start time, HH:MM"),
    Column("population_3km", "int", False, "Catchment population, supplied lookup", 0),
    Column("imd_decile", "int", False, "Area deprivation decile, 1 = most deprived", 1, 10),
)

APPEARANCE_SPEC: tuple[Column, ...] = (
    Column("runner_key", "str", True, "Pseudonymous runner key; never a barcode"),
    Column("event_id", "str", True, "Event identifier"),
    Column("event_date", "date", True, "Date of the appearance (ISO 8601)"),
    Column("finish_time_s", "float", False, "Finish time, seconds", 600, 7200),
    Column("age_band", "str", False, "Age band at appearance, e.g. 35-39"),
    Column("sex", "str", False, "Recorded sex category: F, M, X or U"),
    Column("is_first_timer", "bool", False, "First parkrun appearance for this runner"),
)

EVENT_WEEK_KEY = ("event_id", "event_date")
APPEARANCE_KEY = ("runner_key", "event_id", "event_date")


class SchemaError(ValueError):
    """Raised when an export does not satisfy the documented schema."""


@dataclass
class ValidationReport:
    """Machine-readable record of what validation changed."""

    table: str
    rows_read: int = 0
    rows_kept: int = 0
    rows_dropped: int = 0
    duplicates_removed: int = 0
    errors: list[str] = field(default_factory=list)
    warnings: list[str] = field(default_factory=list)
    missingness: dict[str, float] = field(default_factory=dict)

    @property
    def ok(self) -> bool:
        return not self.errors

    def raise_if_invalid(self) -> None:
        if self.errors:
            head = "\n  - ".join(self.errors[:20])
            raise SchemaError(
                f"{self.table}: {len(self.errors)} validation error(s):\n  - {head}"
            )

    def to_dict(self) -> dict[str, Any]:
        return {
            "table": self.table,
            "rows_read": self.rows_read,
            "rows_kept": self.rows_kept,
            "rows_dropped": self.rows_dropped,
            "duplicates_removed": self.duplicates_removed,
            "errors": self.errors,
            "warnings": self.warnings,
            "missingness": self.missingness,
        }


# --------------------------------------------------------------------------- #
# Coercion
# --------------------------------------------------------------------------- #
_TRUE = {"1", "true", "t", "yes", "y"}
_FALSE = {"0", "false", "f", "no", "n", ""}
_DATE_FORMATS = ("%Y-%m-%d", "%d/%m/%Y", "%Y/%m/%d", "%d-%m-%Y")


def parse_date(value: Any) -> date:
    """Parse an ISO-8601 date, with a small set of unambiguous alternatives."""
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    text = str(value).strip()
    for fmt in _DATE_FORMATS:
        try:
            return datetime.strptime(text[:10], fmt).date()
        except ValueError:
            continue
    raise SchemaError(f"Unparseable date {value!r}; expected ISO 8601 (YYYY-MM-DD)")


def parse_time(value: Any) -> time:
    """Parse ``HH:MM`` or ``HH:MM:SS``."""
    text = str(value).strip()
    for fmt in ("%H:%M", "%H:%M:%S"):
        try:
            return datetime.strptime(text, fmt).time()
        except ValueError:
            continue
    raise SchemaError(f"Unparseable time {value!r}; expected HH:MM")


def coerce(value: Any, kind: str) -> Any:
    """Coerce a raw cell to the declared type; raise :class:`SchemaError`."""
    if value is None or (isinstance(value, str) and value.strip() == ""):
        return None
    if kind == "str":
        return str(value).strip()
    if kind == "date":
        return parse_date(value)
    if kind == "time":
        return parse_time(value)
    if kind == "bool":
        text = str(value).strip().lower()
        if text in _TRUE:
            return True
        if text in _FALSE:
            return False
        raise SchemaError(f"Cannot read {value!r} as boolean")
    if kind == "int":
        try:
            return int(float(str(value).strip()))
        except ValueError as exc:
            raise SchemaError(f"Cannot read {value!r} as integer") from exc
    if kind == "float":
        try:
            return float(str(value).strip())
        except ValueError as exc:
            raise SchemaError(f"Cannot read {value!r} as float") from exc
    raise SchemaError(f"Unknown column kind {kind!r}")


def validate_and_coerce(
    rows: Iterable[dict[str, Any]],
    spec: Sequence[Column],
    key: Sequence[str],
    report: ValidationReport,
) -> list[dict[str, Any]]:
    """Type-check, range-check and de-duplicate ``rows`` against ``spec``."""
    by_name = {column.name: column for column in spec}
    seen: set[tuple[Any, ...]] = set()
    kept: list[dict[str, Any]] = []
    missing_counts = {column.name: 0 for column in spec}
    unknown: set[str] = set()

    for index, raw in enumerate(rows):
        report.rows_read += 1
        unknown.update(set(raw) - set(by_name))
        record: dict[str, Any] = {}
        row_ok = True

        for column in spec:
            value = raw.get(column.name)
            try:
                coerced = coerce(value, column.kind)
            except SchemaError as exc:
                report.errors.append(f"row {index}: {column.name}: {exc}")
                row_ok = False
                continue
            if coerced is None:
                missing_counts[column.name] += 1
                if column.required:
                    report.errors.append(f"row {index}: {column.name} is required")
                    row_ok = False
            else:
                if column.minimum is not None and coerced < column.minimum:
                    report.errors.append(
                        f"row {index}: {column.name}={coerced} below {column.minimum}"
                    )
                    row_ok = False
                if column.maximum is not None and coerced > column.maximum:
                    report.errors.append(
                        f"row {index}: {column.name}={coerced} above {column.maximum}"
                    )
                    row_ok = False
            record[column.name] = coerced

        if not row_ok:
            report.rows_dropped += 1
            continue

        key_value = tuple(record.get(name) for name in key)
        if key_value in seen:
            report.duplicates_removed += 1
            continue
        seen.add(key_value)
        kept.append(record)

    total = max(len(kept), 1)
    report.missingness = {
        name: round(count / total, 4) for name, count in missing_counts.items()
    }
    if unknown:
        report.warnings.append(
            "Ignored columns not in the schema: " + ", ".join(sorted(unknown))
        )
    for name, share in report.missingness.items():
        column = by_name[name]
        if share > 0 and not column.required:
            report.warnings.append(f"{name} missing in {share:.1%} of kept rows")
    report.rows_kept = len(kept)
    return kept


# --------------------------------------------------------------------------- #
# File IO
# --------------------------------------------------------------------------- #
def read_records(path: str | Path) -> list[dict[str, Any]]:
    """Read CSV/TSV/JSONL, or Parquet when pandas+pyarrow are installed."""
    path = Path(path)
    suffix = path.suffix.lower()
    if suffix in {".csv", ".tsv"}:
        with path.open(newline="", encoding="utf-8-sig") as handle:
            sample = handle.read(8192)
            handle.seek(0)
            try:
                dialect = csv.Sniffer().sniff(sample, delimiters=",\t;")
            except csv.Error:
                dialect = csv.excel_tab if suffix == ".tsv" else csv.excel
            return list(csv.DictReader(handle, dialect=dialect))
    if suffix in {".jsonl", ".ndjson"}:
        records = []
        with path.open(encoding="utf-8") as handle:
            for line in handle:
                line = line.strip()
                if line:
                    records.append(json.loads(line))
        return records
    if suffix in {".parquet", ".pq"}:
        try:
            import pandas as pd  # type: ignore[import-not-found]
        except ImportError as exc:
            raise RuntimeError(
                "Reading Parquet requires pandas and pyarrow; see requirements.txt"
            ) from exc
        frame = pd.read_parquet(path)
        return frame.to_dict(orient="records")
    raise RuntimeError(f"Unsupported input format: {path.suffix}")


def write_csv(records: Sequence[dict[str, Any]], path: str | Path) -> Path:
    """Write records to CSV, preserving column order of the first record."""
    path = Path(path)
    path.parent.mkdir(parents=True, exist_ok=True)
    if not records:
        path.write_text("", encoding="utf-8")
        return path
    fieldnames = list(records[0].keys())
    with path.open("w", newline="", encoding="utf-8") as handle:
        writer = csv.DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        for record in records:
            writer.writerow(
                {
                    key: (value.isoformat() if isinstance(value, (date, time, datetime)) else value)
                    for key, value in record.items()
                }
            )
    return path


def write_table(records: Sequence[dict[str, Any]], path: Path) -> Path:
    """Write Parquet when the scientific stack exists, otherwise CSV.

    Parquet is the contract for downstream stages; the CSV fallback exists so
    the offline demo can run on the standard library alone.
    """
    if path.suffix.lower() in {".parquet", ".pq"}:
        try:
            import pandas as pd  # type: ignore[import-not-found]
            import pyarrow  # type: ignore[import-not-found]  # noqa: F401
        except ImportError:
            fallback = path.with_suffix(".csv")
            print(
                f"  ! pandas/pyarrow unavailable; wrote {fallback.name} instead of "
                f"{path.name}",
                file=sys.stderr,
            )
            return write_csv(records, fallback)
        frame = pd.DataFrame(records)
        path.parent.mkdir(parents=True, exist_ok=True)
        frame.to_parquet(path, index=False)
        return path
    return write_csv(records, path)


# --------------------------------------------------------------------------- #
# Public entry points
# --------------------------------------------------------------------------- #
@dataclass
class Ingested:
    event_weeks: list[dict[str, Any]]
    appearances: list[dict[str, Any]]
    reports: list[ValidationReport]


def load_inputs(config: Config) -> Ingested:
    """Load and validate the two approved input tables."""
    reports: list[ValidationReport] = []

    if not config.paths.events_csv.exists():
        raise FileNotFoundError(
            f"No event-week export at {config.paths.events_csv}. This pipeline "
            "ships no parkrun data: obtain an anonymised export through the "
            "parkrun Research Board, place it there, and re-run. Use "
            "--offline-demo to exercise the code with synthetic data."
        )

    event_report = ValidationReport("event_weeks")
    events = validate_and_coerce(
        read_records(config.paths.events_csv),
        EVENT_WEEK_SPEC,
        EVENT_WEEK_KEY,
        event_report,
    )
    reports.append(event_report)

    appearances: list[dict[str, Any]] = []
    if config.paths.appearances_csv.exists():
        appearance_report = ValidationReport("appearances")
        appearances = validate_and_coerce(
            read_records(config.paths.appearances_csv),
            APPEARANCE_SPEC,
            APPEARANCE_KEY,
            appearance_report,
        )
        reports.append(appearance_report)
    else:
        reports.append(
            ValidationReport(
                "appearances",
                warnings=["No appearance-level table supplied; retention models skipped"],
            )
        )

    for report in reports:
        report.raise_if_invalid()
    return Ingested(event_weeks=events, appearances=appearances, reports=reports)


# --------------------------------------------------------------------------- #
# Offline demo panel (synthetic; standard library only)
# --------------------------------------------------------------------------- #
DEMO_PLACES: tuple[tuple[str, str, float, float, str], ...] = (
    ("GB", "Northmeadow Loop", 51.412, -0.284, "mixed"),
    ("GB", "Ashfield Common", 53.481, -2.244, "grass"),
    ("GB", "Harbour Flats", 55.953, -3.188, "tarmac"),
    ("GB", "Kestrel Wood", 52.486, -1.890, "gravel"),
    ("GB", "Old Mill Riverside", 51.752, -1.258, "mixed"),
    ("GB", "Southbank Parkland", 51.503, -0.119, "tarmac"),
    ("IE", "Liffey Bend", 53.349, -6.260, "tarmac"),
    ("IE", "Galtee Foothills", 52.363, -8.142, "trail"),
    ("AU", "Coral Point", -33.868, 151.209, "mixed"),
    ("AU", "Redgum Reserve", -37.813, 144.963, "gravel"),
    ("AU", "Swan Estuary", -31.950, 115.860, "tarmac"),
    ("NZ", "Fern Gully", -36.848, 174.763, "trail"),
    ("ZA", "Protea Ridge", -33.925, 18.424, "mixed"),
    ("ZA", "Dune Path", -29.858, 31.021, "grass"),
    ("US", "Cedar Creek Trail", 40.712, -74.006, "trail"),
    ("US", "Bayfront Esplanade", 37.774, -122.419, "tarmac"),
)

DEMO_SURFACES = ("tarmac", "gravel", "grass", "mixed", "trail")


def demo_event_catalogue(seed: int = 20240101) -> list[dict[str, Any]]:
    """Sixteen explicitly synthetic events used by ``--offline-demo``.

    Names are invented, so no number produced in demo mode can be mistaken for
    a real parkrun statistic.
    """
    rng = random.Random(seed)
    events = []
    for index, (country, name, lat, lon, surface) in enumerate(DEMO_PLACES, start=1):
        events.append(
            {
                "event_id": f"DEMO{index:03d}",
                "event_name": name,
                "country": country,
                "latitude": round(lat + rng.uniform(-0.01, 0.01), 4),
                "longitude": round(lon + rng.uniform(-0.01, 0.01), 4),
                "surface": surface,
                "course_id": f"DEMO-COURSE-{index:03d}",
                "population_3km": int(rng.uniform(18_000, 240_000)),
                "imd_decile": rng.randint(1, 10),
                "start_local_time": time(9, 0) if country in {"AU", "NZ"} else time(8, 30),
            }
        )
    return events


def demo_panel(
    events: Sequence[dict[str, Any]],
    course_scores: Mapping[str, float] | None = None,
    weeks: int = 78,
    start: date = date(2022, 1, 1),
    seed: int = 20240101,
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """Generate a synthetic event-week and appearance panel.

    The data-generating process is intentionally simple and fully documented
    here so that a reader can see exactly which effects the estimators are
    expected to recover: a seasonal attendance curve peaking in late spring, a
    hump-shaped temperature response, a rain penalty, an event-level baseline,
    a mild growth trend, and course-dependent mean finish times.
    """
    import math

    rng = random.Random(seed)
    scores = dict(course_scores or {})
    event_weeks: list[dict[str, Any]] = []
    appearances: list[dict[str, Any]] = []

    saturdays = [start + timedelta(days=7 * i) for i in range(weeks)]
    for event in events:
        cds = float(scores.get(event["course_id"], 40.0))
        base = max(45.0, event["population_3km"] / rng.uniform(420, 900))
        growth = rng.uniform(0.85, 1.12)
        for week_index, saturday in enumerate(saturdays):
            day_of_year = saturday.timetuple().tm_yday
            seasonal = 1 + 0.13 * math.sin(2 * math.pi * (day_of_year - 80) / 365.25)
            temp = 10.5 + 7.5 * math.sin(2 * math.pi * (day_of_year - 105) / 365.25)
            temp += rng.gauss(0, 2.6)
            rain = max(0.0, rng.gauss(-1.1, 2.4))
            wind = max(2.0, rng.gauss(14.0, 6.0))
            humidity = min(98.0, max(38.0, rng.gauss(76.0, 11.0)))
            temp_penalty = 1 - 0.0035 * max(0.0, temp - 19.0) ** 1.35
            rain_penalty = 1 - min(0.22, 0.035 * rain)
            course_penalty = 1 - 0.0009 * cds
            trend = 1 + 0.06 * (week_index / max(weeks - 1, 1))
            cancelled = rng.random() < 0.012
            finishers = (
                0
                if cancelled
                else max(
                    0,
                    int(
                        base
                        * seasonal
                        * trend
                        * growth
                        * temp_penalty
                        * rain_penalty
                        * course_penalty
                        * rng.lognormvariate(0, 0.11)
                    ),
                )
            )
            mean_time = 1560 + 9.5 * cds + 6.1 * max(0.0, temp - 18.0) + 1.6 * rain
            event_weeks.append(
                {
                    "event_id": event["event_id"],
                    "event_date": saturday,
                    "event_name": event["event_name"],
                    "country": event["country"],
                    "latitude": event["latitude"],
                    "longitude": event["longitude"],
                    "surface": event["surface"],
                    "course_id": event["course_id"],
                    "finishers": finishers,
                    "volunteers": max(6, int(round(finishers * 0.075))),
                    "first_timers": int(round(finishers * rng.uniform(0.02, 0.09))),
                    "mean_time_s": round(mean_time + rng.gauss(0, 26), 1),
                    "median_time_s": round(mean_time + rng.gauss(0, 26) + 34, 1),
                    "male_share": round(min(0.72, max(0.42, rng.gauss(0.53, 0.04))), 3),
                    "junior_share": round(min(0.2, max(0.0, rng.gauss(0.06, 0.02))), 3),
                    "cancelled": cancelled,
                    "start_local_time": event["start_local_time"],
                    "population_3km": event["population_3km"],
                    "imd_decile": event["imd_decile"],
                }
            )

            # Appearance-level sample for retention models (a 12% sample of the field).
            sample_size = int(finishers * 0.12)
            for _ in range(sample_size):
                first = rng.random() < 0.06
                age_band = rng.choices(
                    ["18-24", "25-29", "30-34", "35-39", "40-44", "45-49", "50-54", "55-59", "60-64", "65+"],
                    weights=[7, 9, 12, 14, 14, 13, 11, 8, 6, 6],
                )[0]
                appearances.append(
                    {
                        "runner_key": f"R{rng.randrange(1, 2_000_000):07d}",
                        "event_id": event["event_id"],
                        "event_date": saturday,
                        "finish_time_s": round(mean_time + rng.gauss(0, 210), 1),
                        "age_band": age_band,
                        "sex": rng.choices(["F", "M", "X"], weights=[52, 46, 2])[0],
                        "is_first_timer": first,
                    }
                )

    return event_weeks, appearances


def write_reports(reports: Sequence[ValidationReport], out_dir: Path) -> Path:
    """Persist validation reports as JSON for reviewers."""
    path = out_dir / "validation_report.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps([report.to_dict() for report in reports], indent=2),
        encoding="utf-8",
    )
    return path
