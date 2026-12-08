"""Configuration and documented analytical assumptions for the Samurai Run pipeline.

Every number that a reader could reasonably question is declared in this module
(default) or in ``config.example.yml`` (override) rather than being buried in
analysis code.  Defaults are the values used by the smoke tests and by the
offline demo, so they are also the values a reader should cite when describing
an offline run.
"""

from __future__ import annotations

from dataclasses import dataclass, field, replace
from pathlib import Path
from typing import Any, Mapping

PIPELINE_ROOT = Path(__file__).resolve().parents[1]


# --------------------------------------------------------------------------- #
# Paths
# --------------------------------------------------------------------------- #
@dataclass(frozen=True)
class Paths:
    """Filesystem layout. ``data/`` is git-ignored and never committed."""

    root: Path = PIPELINE_ROOT
    data_dir: Path = PIPELINE_ROOT / "data"
    out_dir: Path = PIPELINE_ROOT / "data" / "out"
    cache_dir: Path = PIPELINE_ROOT / "data" / "cache"
    events_csv: Path = PIPELINE_ROOT / "data" / "input" / "event_weeks.csv"
    appearances_csv: Path = PIPELINE_ROOT / "data" / "input" / "appearances.csv"
    course_geometry_dir: Path = PIPELINE_ROOT / "data" / "input" / "courses"
    demographics_csv: Path = PIPELINE_ROOT / "data" / "input" / "small_area_lookup.csv"
    holidays_csv: Path = PIPELINE_ROOT / "data" / "input" / "holidays.csv"

    def ensure(self) -> "Paths":
        """Create the writable directories (never the input directory)."""
        for path in (self.data_dir, self.out_dir, self.cache_dir):
            path.mkdir(parents=True, exist_ok=True)
        return self


# --------------------------------------------------------------------------- #
# Weather
# --------------------------------------------------------------------------- #
@dataclass(frozen=True)
class WeatherSettings:
    """Historical weather retrieval (Open-Meteo archive, ERA5 reanalysis).

    ERA5 is chosen rather than the newer ECMWF-IFS series because the archive
    documentation recommends a single reanalysis for multi-decade consistency
    (https://open-meteo.com/en/docs/historical-weather-api).  ERA5 is a
    ~25 km grid product: it does not resolve a park's microclimate, convective
    showers or tree cover.  That is a measurement limitation, not a modelling
    choice, and is reported as such.
    """

    model: str = "era5"
    archive_url: str = "https://archive-api.open-meteo.com/v1/archive"
    elevation_url: str = "https://api.open-meteo.com/v1/elevation"
    start_time_local: str = "08:30"  # modal parkrun start; override per event
    window_minutes: int = 120  # 08:30-10:30 local captures the whole field
    antecedent_hours: tuple[int, ...] = (24, 72, 168)
    anomaly_window_days: int = 28  # temperature anomaly vs trailing 4 weeks
    polite_delay_s: float = 1.5  # sequential requests, one client
    max_retries: int = 4
    backoff_base_s: float = 2.0
    timeout_s: float = 30.0
    cache_ttl_days: int = 3650  # reanalysis for a past date is immutable
    offline_seed: int = 20240101
    rain_threshold_mm: float = 0.5  # "wet" event-week indicator
    snow_depth_threshold_m: float = 0.01


# --------------------------------------------------------------------------- #
# Course geometry
# --------------------------------------------------------------------------- #
@dataclass(frozen=True)
class CourseSettings:
    """Course geometry and the composite Course Demand Score (CDS).

    All tunables are declared here.  The CDS weights are *a priori* and are
    deliberately simple: they encode the expectation that sustained climbing
    dominates 5 km cost, while cornering and meander cost acceleration and
    line-choice, and the steepest 100 m proxies the hardest single effort.
    They are not fitted to data, so the score cannot leak the outcome it is
    later used to explain.  Sensitivity to the weights is a required check in
    ``models.py``.
    """

    resample_m: float = 10.0
    corner_angle_deg: float = 30.0
    bearing_smoothing_window: int = 5
    elevation_smoothing_window: int = 5
    ascent_threshold_m: float = 2.0  # hysteresis threshold for a counted climb
    lap_close_radius_m: float = 150.0
    max_grade_window_m: float = 100.0
    min_path_length_m: float = 1000.0
    max_path_length_m: float = 8000.0
    cds_weights: Mapping[str, float] = field(
        default_factory=lambda: {
            "climb": 0.45,
            "corner": 0.20,
            "meander": 0.20,
            "grade": 0.15,
        }
    )
    cds_reference: Mapping[str, float] = field(
        default_factory=lambda: {
            "climb_per_km": 25.0,  # m/km at which the climb term saturates
            "corners": 40.0,  # corner events at which the corner term saturates
            "turn_per_km": 150.0,  # deg/km of absolute turning at saturation
            "max_grade_pct": 8.0,  # steepest-100 m grade at saturation
        }
    )


# --------------------------------------------------------------------------- #
# Analysis window and modelling
# --------------------------------------------------------------------------- #
@dataclass(frozen=True)
class AnalysisSettings:
    study_start: str | None = None  # ISO date; None = earliest available
    study_end: str | None = None
    min_finishers: int = 10  # below this an event-week is not modelled
    include_cancelled: bool = False
    temperature_variable: str = "apparent_temperature_c"


@dataclass(frozen=True)
class ModelSettings:
    """Model knobs.  ``spline_knot_quantiles`` has three knots, which yields a
    4-degree-of-freedom natural cubic spline once boundary knots are added."""

    seed: int = 20240101
    spline_knot_quantiles: tuple[float, ...] = (0.1, 0.5, 0.9)
    cluster: str = "event_id"
    return_window_weeks: int = 8
    dropout_consecutive_misses: int = 8
    cv_outer_splits: int = 4
    fdr_alpha: float = 0.05
    k_anon_min: int = 10  # cells with fewer contributing units are suppressed
    sensitivity_cds_jitter: float = 0.10  # +/-10% weight perturbation


@dataclass(frozen=True)
class Config:
    paths: Paths = field(default_factory=Paths)
    weather: WeatherSettings = field(default_factory=WeatherSettings)
    course: CourseSettings = field(default_factory=CourseSettings)
    analysis: AnalysisSettings = field(default_factory=AnalysisSettings)
    models: ModelSettings = field(default_factory=ModelSettings)

    def with_overrides(
        self,
        *,
        data_dir: str | Path | None = None,
        out_dir: str | Path | None = None,
        seed: int | None = None,
    ) -> "Config":
        """Return a copy with CLI path/seed overrides applied."""
        paths = self.paths
        if data_dir is not None:
            data_dir = Path(data_dir)
            inputs = data_dir / "input"
            paths = replace(
                paths,
                data_dir=data_dir,
                out_dir=Path(out_dir) if out_dir else data_dir / "out",
                cache_dir=data_dir / "cache",
                events_csv=inputs / "event_weeks.csv",
                appearances_csv=inputs / "appearances.csv",
                course_geometry_dir=inputs / "courses",
                demographics_csv=inputs / "small_area_lookup.csv",
                holidays_csv=inputs / "holidays.csv",
            )
        elif out_dir is not None:
            paths = replace(paths, out_dir=Path(out_dir))
        models = self.models if seed is None else replace(self.models, seed=seed)
        return replace(self, paths=paths, models=models)


# --------------------------------------------------------------------------- #
# Config loading
# --------------------------------------------------------------------------- #
class ConfigError(RuntimeError):
    """Raised when a supplied configuration file cannot be used."""


def _lookup(mapping: Mapping[str, Any], dotted: str, default: Any) -> Any:
    node: Any = mapping
    for part in dotted.split("."):
        if not isinstance(node, Mapping) or part not in node:
            return default
        node = node[part]
    return default


def load_config(path: str | Path | None = None) -> Config:
    """Load ``config.example.yml`` (or a user copy) into a :class:`Config`.

    YAML support requires ``pyyaml`` (see ``requirements.txt``).  The offline
    demo does not need a config file, so it runs with the standard library
    alone.
    """
    if path is None:
        return Config()
    try:
        import yaml  # type: ignore[import-not-found]
    except ImportError as exc:  # pragma: no cover - depends on environment
        raise ConfigError(
            "PyYAML is required to read a config file. Install the pipeline "
            "requirements, or run without --config to use defaults."
        ) from exc

    raw = Path(path).read_text(encoding="utf-8")
    try:
        doc = yaml.safe_load(raw) or {}
    except Exception as exc:  # noqa: BLE001 - surface YAML errors verbatim
        raise ConfigError(f"Could not parse {path}: {exc}") from exc
    if not isinstance(doc, Mapping):
        raise ConfigError(f"{path} must contain a YAML mapping at the top level")

    paths_default = Paths()
    root = Path(_lookup(doc, "paths.root", paths_default.root))
    data_dir = root / str(_lookup(doc, "paths.data_dir", "data"))
    paths = Paths(
        root=root,
        data_dir=data_dir,
        out_dir=root / str(_lookup(doc, "paths.out_dir", "data/out")),
        cache_dir=root / str(_lookup(doc, "paths.cache_dir", "data/cache")),
        events_csv=root
        / str(_lookup(doc, "paths.events_csv", "data/input/event_weeks.csv")),
        appearances_csv=root
        / str(_lookup(doc, "paths.appearances_csv", "data/input/appearances.csv")),
        course_geometry_dir=root
        / str(_lookup(doc, "paths.course_geometry_dir", "data/input/courses")),
        demographics_csv=root
        / str(_lookup(doc, "paths.demographics_csv", "data/input/small_area_lookup.csv")),
        holidays_csv=root
        / str(_lookup(doc, "paths.holidays_csv", "data/input/holidays.csv")),
    )

    weather_default = WeatherSettings()
    weather = WeatherSettings(
        model=str(_lookup(doc, "weather.model", weather_default.model)),
        archive_url=str(_lookup(doc, "weather.archive_url", weather_default.archive_url)),
        elevation_url=str(
            _lookup(doc, "weather.elevation_url", weather_default.elevation_url)
        ),
        start_time_local=str(
            _lookup(doc, "weather.start_time_local", weather_default.start_time_local)
        ),
        window_minutes=int(
            _lookup(doc, "weather.window_minutes", weather_default.window_minutes)
        ),
        antecedent_hours=tuple(
            int(h)
            for h in _lookup(
                doc, "weather.antecedent_hours", list(weather_default.antecedent_hours)
            )
        ),
        anomaly_window_days=int(
            _lookup(doc, "weather.anomaly_window_days", weather_default.anomaly_window_days)
        ),
        polite_delay_s=float(
            _lookup(doc, "weather.polite_delay_s", weather_default.polite_delay_s)
        ),
        max_retries=int(_lookup(doc, "weather.max_retries", weather_default.max_retries)),
        backoff_base_s=float(
            _lookup(doc, "weather.backoff_base_s", weather_default.backoff_base_s)
        ),
        timeout_s=float(_lookup(doc, "weather.timeout_s", weather_default.timeout_s)),
        cache_ttl_days=int(
            _lookup(doc, "weather.cache_ttl_days", weather_default.cache_ttl_days)
        ),
        offline_seed=int(_lookup(doc, "weather.offline_seed", weather_default.offline_seed)),
    )

    course_default = CourseSettings()
    weights = _lookup(doc, "course.cds_weights", dict(course_default.cds_weights))
    reference = _lookup(doc, "course.cds_reference", dict(course_default.cds_reference))
    course = CourseSettings(
        resample_m=float(_lookup(doc, "course.resample_m", course_default.resample_m)),
        corner_angle_deg=float(
            _lookup(doc, "course.corner_angle_deg", course_default.corner_angle_deg)
        ),
        bearing_smoothing_window=int(
            _lookup(
                doc,
                "course.bearing_smoothing_window",
                course_default.bearing_smoothing_window,
            )
        ),
        elevation_smoothing_window=int(
            _lookup(
                doc,
                "course.elevation_smoothing_window",
                course_default.elevation_smoothing_window,
            )
        ),
        ascent_threshold_m=float(
            _lookup(doc, "course.ascent_threshold_m", course_default.ascent_threshold_m)
        ),
        lap_close_radius_m=float(
            _lookup(doc, "course.lap_close_radius_m", course_default.lap_close_radius_m)
        ),
        max_grade_window_m=float(
            _lookup(doc, "course.max_grade_window_m", course_default.max_grade_window_m)
        ),
        cds_weights={str(k): float(v) for k, v in dict(weights).items()},
        cds_reference={str(k): float(v) for k, v in dict(reference).items()},
    )

    analysis = AnalysisSettings(
        study_start=_lookup(doc, "analysis.study_start", None),
        study_end=_lookup(doc, "analysis.study_end", None),
        min_finishers=int(
            _lookup(doc, "analysis.min_finishers", AnalysisSettings.min_finishers)
        ),
        include_cancelled=bool(
            _lookup(doc, "analysis.include_cancelled", AnalysisSettings.include_cancelled)
        ),
        temperature_variable=str(
            _lookup(
                doc,
                "analysis.temperature_variable",
                AnalysisSettings.temperature_variable,
            )
        ),
    )

    models_default = ModelSettings()
    models = ModelSettings(
        seed=int(_lookup(doc, "models.seed", models_default.seed)),
        spline_knot_quantiles=tuple(
            float(q)
            for q in _lookup(
                doc, "models.spline_knot_quantiles", list(models_default.spline_knot_quantiles)
            )
        ),
        cluster=str(_lookup(doc, "models.cluster", models_default.cluster)),
        return_window_weeks=int(
            _lookup(doc, "models.return_window_weeks", models_default.return_window_weeks)
        ),
        dropout_consecutive_misses=int(
            _lookup(
                doc,
                "models.dropout_consecutive_misses",
                models_default.dropout_consecutive_misses,
            )
        ),
        cv_outer_splits=int(
            _lookup(doc, "models.cv_outer_splits", models_default.cv_outer_splits)
        ),
        fdr_alpha=float(_lookup(doc, "models.fdr_alpha", models_default.fdr_alpha)),
        k_anon_min=int(_lookup(doc, "models.k_anon_min", models_default.k_anon_min)),
        sensitivity_cds_jitter=float(
            _lookup(
                doc,
                "models.sensitivity_cds_jitter",
                models_default.sensitivity_cds_jitter,
            )
        ),
    )

    return Config(paths=paths, weather=weather, course=course, analysis=analysis, models=models)
