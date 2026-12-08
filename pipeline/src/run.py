"""Command-line entry point for the Samurai Run data pipeline.

Examples
--------
Offline demo (standard library only, no data required)::

    python3 -m src.run --offline-demo

Full run against an approved export::

    python3 -m src.run --config config.example.yml

Stages can be run individually::

    python3 -m src.run --stages weather,features
"""

from __future__ import annotations

import argparse
import json
import sys
import time
import traceback
from dataclasses import dataclass, field
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable, Mapping, Sequence

from . import course as course_module
from . import export_web, features, ingest, weather as weather_module
from .settings import Config, ConfigError, load_config

STAGES = ("ingest", "weather", "course", "features", "models", "export")
DEFAULT_DEMO_EVENTS = 16
DEFAULT_DEMO_WEEKS = 78


@dataclass
class StageResult:
    name: str
    status: str  # ok | skipped | failed
    seconds: float = 0.0
    detail: str = ""

    def to_dict(self) -> dict[str, Any]:
        return {
            "stage": self.name,
            "status": self.status,
            "seconds": round(self.seconds, 2),
            "detail": self.detail,
        }


@dataclass
class RunState:
    config: Config
    offline: bool
    events: list[dict[str, Any]] = field(default_factory=list)
    event_weeks: list[dict[str, Any]] = field(default_factory=list)
    appearances: list[dict[str, Any]] = field(default_factory=list)
    weather: list[dict[str, Any]] = field(default_factory=list)
    courses: dict[str, dict[str, Any]] = field(default_factory=dict)
    feature_rows: list[dict[str, Any]] = field(default_factory=list)
    model_results: list[Any] = field(default_factory=list)
    ingest_reports: list[Any] = field(default_factory=list)
    feature_report: Any = None
    bundle_summary: dict[str, Any] = field(default_factory=dict)


# --------------------------------------------------------------------------- #
# Stages
# --------------------------------------------------------------------------- #
def stage_ingest(state: RunState, demo_events: int, demo_weeks: int) -> str:
    config = state.config
    if state.offline:
        state.events = ingest.demo_event_catalogue(config.models.seed)[:demo_events]
        _synthesise_demo_courses(state)
        state.event_weeks, state.appearances = ingest.demo_panel(
            state.events,
            course_scores={key: value["cds"] for key, value in state.courses.items()},
            weeks=demo_weeks,
            seed=config.models.seed,
        )
        interim = config.paths.data_dir / "interim"
        ingest.write_csv(state.event_weeks, interim / "event_weeks_demo.csv")
        ingest.write_csv(state.appearances, interim / "appearances_demo.csv")
        return (
            f"demo panel: {len(state.events)} synthetic events, "
            f"{len(state.event_weeks)} event-weeks, {len(state.appearances)} appearances"
        )

    loaded = ingest.load_inputs(config)
    state.events = _event_catalogue(loaded.event_weeks)
    state.event_weeks = loaded.event_weeks
    state.appearances = loaded.appearances
    state.ingest_reports = loaded.reports
    interim = config.paths.data_dir / "interim"
    ingest.write_table(state.event_weeks, interim / "event_weeks.parquet")
    if state.appearances:
        ingest.write_table(state.appearances, interim / "appearances.parquet")
    ingest.write_reports(loaded.reports, config.paths.out_dir)
    return (
        f"{len(state.events)} events, {len(state.event_weeks)} event-weeks, "
        f"{len(state.appearances)} appearances"
    )


def _event_catalogue(event_weeks: Sequence[Mapping[str, Any]]) -> list[dict[str, Any]]:
    """Collapse the event-week table to one metadata record per event."""
    catalogue: dict[str, dict[str, Any]] = {}
    for row in sorted(event_weeks, key=lambda item: item["event_date"]):
        event_id = str(row["event_id"])
        if event_id not in catalogue:
            catalogue[event_id] = {
                "event_id": event_id,
                "event_name": row.get("event_name"),
                "country": row.get("country"),
                "latitude": row.get("latitude"),
                "longitude": row.get("longitude"),
                "surface": row.get("surface"),
                "course_id": row.get("course_id"),
                "population_3km": row.get("population_3km"),
                "imd_decile": row.get("imd_decile"),
                "start_local_time": row.get("start_local_time"),
            }
    return list(catalogue.values())


def stage_course(state: RunState) -> str:
    config = state.config
    geometry_dir = config.paths.course_geometry_dir
    if geometry_dir.exists() and any(geometry_dir.iterdir()):
        state.courses = course_module.metrics_for_geometry_files(
            geometry_dir, config.course, offline=state.offline
        )
        return f"{len(state.courses)} course geometries measured"

    if not state.offline:
        return "skipped: no course geometry supplied (set paths.course_geometry_dir)"

    _synthesise_demo_courses(state)
    return f"{len(state.courses)} synthetic courses measured"


def _synthesise_demo_courses(state: RunState) -> None:
    """Build 5 km demo geometries once, and record their metrics."""
    if state.courses:
        return
    kinds = ("loop", "hilly-loop", "out-and-back", "three-lap", "point-to-point")
    climbs = (0.0, 18.0, 45.0, 85.0, 120.0)
    for index, event in enumerate(state.events):
        kind = kinds[index % len(kinds)]
        climb = climbs[index % len(climbs)]
        geometry = course_module.synthesise_course(
            kind,
            length_m=5000.0,
            climb_m=climb,
            seed=state.config.models.seed + index,
            origin=(float(event["latitude"]), float(event["longitude"])),
        )
        metrics = course_module.course_metrics(geometry, state.config.course)
        state.courses[str(event["course_id"])] = metrics.as_record()
    ingest.write_csv(
        [{"course_id": key, **value} for key, value in state.courses.items()],
        state.config.paths.data_dir / "interim" / "course_metrics_demo.csv",
    )


def stage_weather(state: RunState) -> str:
    if not state.event_weeks:
        return "skipped: no event-week rows"
    state.weather = weather_module.build_weather_panel(
        state.event_weeks, state.config, offline=state.offline
    )
    ingest.write_csv(
        state.weather, state.config.paths.data_dir / "interim" / "weather.csv"
    )
    mode = "synthetic" if state.offline else "ERA5"
    return f"{len(state.weather)} event-weeks with {mode} weather"


def stage_features(state: RunState) -> str:
    if not state.event_weeks or not state.weather:
        return "skipped: needs event-weeks and weather"
    config = state.config
    demographics = features.load_demographics(config.paths.demographics_csv)
    holidays = features.load_holidays(config.paths.holidays_csv)
    state.feature_rows, state.feature_report = features.build_features(
        state.event_weeks,
        state.weather,
        state.courses,
        config,
        demographics=demographics,
        holidays=holidays,
    )
    features.write_features(
        state.feature_rows, config.paths.data_dir / "interim" / "features.csv"
    )
    (config.paths.out_dir / "feature_report.json").write_text(
        json.dumps(state.feature_report.to_dict(), indent=2), encoding="utf-8"
    )
    return f"{len(state.feature_rows)} feature rows"


def stage_models(state: RunState) -> str:
    if not state.feature_rows:
        return "skipped: no feature rows"
    from .models import ModelResult, run_all

    try:
        import pandas as pd  # type: ignore[import-not-found]
    except ImportError:
        state.model_results = [
            ModelResult(
                "all_models",
                "skipped",
                "pandas/statsmodels/scikit-learn not installed; see requirements.txt",
            )
        ]
        _write_model_summary(state)
        return "skipped: scientific stack not installed"

    frame = pd.DataFrame(state.feature_rows)
    if "event_date" in frame.columns:
        frame["event_date"] = pd.to_datetime(frame["event_date"])
    appearances = pd.DataFrame(state.appearances) if state.appearances else None
    if appearances is not None and "event_date" in appearances.columns:
        appearances["event_date"] = pd.to_datetime(appearances["event_date"])

    state.model_results = run_all(frame, appearances, state.config, state.config.paths.out_dir)
    _write_model_summary(state)
    ok = sum(1 for result in state.model_results if result.status == "ok")
    skipped = sum(1 for result in state.model_results if result.status == "skipped")
    failed = sum(1 for result in state.model_results if result.status == "failed")
    return f"{ok} fitted, {skipped} skipped, {failed} failed"


def _write_model_summary(state: RunState) -> None:
    path = state.config.paths.out_dir / "model_summary.json"
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(
        json.dumps([result.to_dict() for result in state.model_results], indent=2),
        encoding="utf-8",
    )


def stage_export(state: RunState) -> str:
    if not state.feature_rows:
        return "skipped: no feature rows"
    config = state.config
    bundle = export_web.build_bundle(
        state.feature_rows,
        state.courses,
        config,
        data_mode="offline-demo" if state.offline else "approved-export",
        model_results=[result.to_dict() for result in state.model_results],
        out_dir=config.paths.out_dir,
    )
    paths = export_web.write_bundle(bundle, config.paths.out_dir)
    state.bundle_summary = export_web.summarise_bundle(bundle)
    return f"{len(paths)} files, {state.bundle_summary['n_events']} events"


# --------------------------------------------------------------------------- #
# CLI
# --------------------------------------------------------------------------- #
def build_parser() -> argparse.ArgumentParser:
    parser = argparse.ArgumentParser(
        prog="samurai-run-pipeline",
        description=(
            "Build the Samurai Run analysis bundle from an approved parkrun "
            "export. This pipeline ships no parkrun data and contains no scraper."
        ),
    )
    parser.add_argument("--config", type=Path, help="YAML config (default: built-in defaults)")
    parser.add_argument(
        "--offline-demo",
        action="store_true",
        help="Use synthetic data and weather only; no network, no real data required",
    )
    parser.add_argument(
        "--stages",
        default=",".join(STAGES),
        help=f"Comma-separated subset of: {', '.join(STAGES)}",
    )
    parser.add_argument("--data-dir", type=Path, help="Override the data directory")
    parser.add_argument("--out-dir", type=Path, help="Override the output directory")
    parser.add_argument("--seed", type=int, help="Override the RNG seed")
    parser.add_argument(
        "--demo-events", type=int, default=DEFAULT_DEMO_EVENTS, help="Demo events (max 16)"
    )
    parser.add_argument(
        "--demo-weeks", type=int, default=DEFAULT_DEMO_WEEKS, help="Demo weeks per event"
    )
    parser.add_argument("--debug", action="store_true", help="Print full tracebacks on failure")
    return parser


def main(argv: Sequence[str] | None = None) -> int:
    parser = build_parser()
    args = parser.parse_args(argv)

    try:
        config = load_config(args.config)
    except ConfigError as exc:
        print(f"Configuration error: {exc}", file=sys.stderr)
        return 2
    config = config.with_overrides(data_dir=args.data_dir, out_dir=args.out_dir, seed=args.seed)
    config.paths.ensure()

    requested = [name.strip() for name in args.stages.split(",") if name.strip()]
    unknown = set(requested) - set(STAGES)
    if unknown:
        parser.error(f"Unknown stage(s): {', '.join(sorted(unknown))}")
    ordered = [name for name in STAGES if name in requested]

    state = RunState(config=config, offline=bool(args.offline_demo))
    handlers: dict[str, Callable[[], str]] = {
        "ingest": lambda: stage_ingest(
            state, min(args.demo_events, len(ingest.DEMO_PLACES)), args.demo_weeks
        ),
        "weather": lambda: stage_weather(state),
        "course": lambda: stage_course(state),
        "features": lambda: stage_features(state),
        "models": lambda: stage_models(state),
        "export": lambda: stage_export(state),
    }

    print(f"Samurai Run pipeline | mode={'offline-demo' if state.offline else 'approved-export'}")
    results: list[StageResult] = []
    exit_code = 0
    for index, name in enumerate(ordered, start=1):
        started = time.perf_counter()
        try:
            detail = handlers[name]()
            status = "skipped" if detail.startswith("skipped") else "ok"
        except Exception as exc:  # noqa: BLE001 - report, then fail the run
            detail = f"{type(exc).__name__}: {exc}"
            status = "failed"
            exit_code = 1
            if args.debug or not isinstance(exc, (FileNotFoundError, ValueError, RuntimeError)):
                traceback.print_exc()
        elapsed = time.perf_counter() - started
        results.append(StageResult(name, status, elapsed, detail))
        print(f"  [{index}/{len(ordered)}] {name:<9} {status:<8} {elapsed:6.2f}s  {detail}", flush=True)
        if status == "failed":
            break

    manifest = {
        "generated_at": datetime.now(timezone.utc).isoformat(timespec="seconds"),
        "mode": "offline-demo" if state.offline else "approved-export",
        "seed": config.models.seed,
        "stages": [result.to_dict() for result in results],
        "feature_report": state.feature_report.to_dict() if state.feature_report else None,
        "bundle": state.bundle_summary,
        "config": {
            "weather_model": config.weather.model,
            "start_time_local": config.weather.start_time_local,
            "weather_window_minutes": config.weather.window_minutes,
            "cds_weights": dict(config.course.cds_weights),
            "spline_knot_quantiles": list(config.models.spline_knot_quantiles),
            "k_anonymity_min": config.models.k_anon_min,
        },
    }
    config.paths.out_dir.mkdir(parents=True, exist_ok=True)
    (config.paths.out_dir / "run_manifest.json").write_text(
        json.dumps(manifest, indent=2, default=str), encoding="utf-8"
    )
    if state.ingest_reports:
        ingest.write_reports(state.ingest_reports, config.paths.out_dir)

    print("\nOutputs")
    for path in sorted(config.paths.out_dir.glob("*")):
        print(f"  {path}")
    return exit_code


if __name__ == "__main__":
    raise SystemExit(main())
