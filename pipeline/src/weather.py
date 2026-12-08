"""Historical weather for each event-week, from Open-Meteo's ERA5 archive.

Design notes
------------
* One HTTP request per event covering the whole study window (plus an 8-day
  lead-in for the 168 h antecedent window), then local slicing per week.  This
  is far politer than one request per event-week.
* Requests are sequential with a fixed delay, bounded retries with exponential
  backoff, and an on-disk cache keyed by request parameters.
* ``offline=True`` never touches the network: it generates a deterministic
  synthetic series so the pipeline can be smoke-tested without credentials,
  connectivity or the real data.

Licensing: Open-Meteo's free tier is CC-BY 4.0 and non-commercial, with limits
of 10,000 calls/day, 5,000/hour and 600/minute.  Cite Open-Meteo and ECMWF ERA5
in any output.
"""

from __future__ import annotations

import hashlib
import json
import math
import random
import sys
import time as _time
import zlib
from dataclasses import dataclass
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any, Iterable, Mapping, Sequence

from .settings import Config

HOURLY_VARIABLES = (
    "temperature_2m",
    "apparent_temperature",
    "relative_humidity_2m",
    "precipitation",
    "wind_speed_10m",
    "cloud_cover",
    "snow_depth",
    "weather_code",
)


class WeatherError(RuntimeError):
    """Raised when weather data cannot be retrieved or parsed."""


@dataclass(frozen=True)
class HourlyPoint:
    ts: datetime  # local time, as returned with timezone=auto
    temperature_c: float
    apparent_c: float
    humidity_pct: float
    precipitation_mm: float
    wind_kmh: float
    cloud_pct: float
    snow_depth_m: float
    weather_code: int


@dataclass(frozen=True)
class EventWeather:
    """Weather features for a single event-week."""

    event_id: str
    event_date: date
    temperature_c: float
    apparent_temperature_c: float
    humidity_pct: float
    wind_kmh: float
    cloud_pct: float
    precipitation_mm: float
    snow_depth_m: float
    precipitation_24h_mm: float
    precipitation_72h_mm: float
    precipitation_168h_mm: float
    temperature_anomaly_28d_c: float
    wet: bool
    snow: bool

    def as_record(self) -> dict[str, Any]:
        return {
            "event_id": self.event_id,
            "event_date": self.event_date,
            "temperature_c": round(self.temperature_c, 2),
            "apparent_temperature_c": round(self.apparent_temperature_c, 2),
            "humidity_pct": round(self.humidity_pct, 1),
            "wind_kmh": round(self.wind_kmh, 1),
            "cloud_pct": round(self.cloud_pct, 1),
            "precipitation_mm": round(self.precipitation_mm, 2),
            "snow_depth_m": round(self.snow_depth_m, 3),
            "precipitation_24h_mm": round(self.precipitation_24h_mm, 2),
            "precipitation_72h_mm": round(self.precipitation_72h_mm, 2),
            "precipitation_168h_mm": round(self.precipitation_168h_mm, 2),
            "temperature_anomaly_28d_c": round(self.temperature_anomaly_28d_c, 2),
            "wet": self.wet,
            "snow": self.snow,
        }


# --------------------------------------------------------------------------- #
# Cache + HTTP
# --------------------------------------------------------------------------- #
class JsonCache:
    """Tiny content-addressed JSON cache with a TTL."""

    def __init__(self, directory: Path, ttl_days: int) -> None:
        self.directory = directory
        self.ttl_seconds = ttl_days * 86_400

    def key(self, payload: Mapping[str, Any]) -> str:
        blob = json.dumps(payload, sort_keys=True, default=str).encode()
        return hashlib.sha1(blob).hexdigest()

    def get(self, key: str) -> Any | None:
        path = self.directory / f"{key}.json"
        if not path.exists():
            return None
        if _time.time() - path.stat().st_mtime > self.ttl_seconds:
            return None
        try:
            return json.loads(path.read_text(encoding="utf-8"))
        except (OSError, json.JSONDecodeError):
            return None

    def put(self, key: str, value: Any) -> None:
        self.directory.mkdir(parents=True, exist_ok=True)
        path = self.directory / f"{key}.json"
        tmp = path.with_suffix(".tmp")
        tmp.write_text(json.dumps(value), encoding="utf-8")
        tmp.replace(path)


def _get_json(
    url: str,
    params: Mapping[str, Any],
    cache: JsonCache,
    *,
    max_retries: int,
    backoff_base_s: float,
    timeout_s: float,
    polite_delay_s: float,
) -> Any:
    """GET JSON with caching, polite delay and bounded exponential backoff."""
    key = cache.key({"url": url, "params": dict(params)})
    cached = cache.get(key)
    if cached is not None:
        return cached

    try:
        import requests  # type: ignore[import-not-found]
    except ImportError as exc:
        raise WeatherError(
            "requests is required for live weather retrieval; run with "
            "--offline-demo or install requirements.txt"
        ) from exc

    last_error: Exception | None = None
    for attempt in range(max_retries):
        try:
            response = requests.get(url, params=dict(params), timeout=timeout_s)
            if response.status_code == 429:
                retry_after = float(response.headers.get("Retry-After", 5))
                _time.sleep(retry_after)
                last_error = WeatherError("rate limited by Open-Meteo (HTTP 429)")
                continue
            response.raise_for_status()
            payload = response.json()
            cache.put(key, payload)
            return payload
        except Exception as exc:  # noqa: BLE001 - retried below
            last_error = exc
            _time.sleep(backoff_base_s * (2**attempt) + random.uniform(0, 0.75))
        finally:
            _time.sleep(polite_delay_s)
    raise WeatherError(
        f"Open-Meteo request failed after {max_retries} attempts: {last_error}"
    )


# --------------------------------------------------------------------------- #
# Series construction
# --------------------------------------------------------------------------- #
def _series_from_payload(payload: Mapping[str, Any]) -> list[HourlyPoint]:
    hourly = payload.get("hourly") or {}
    times: Sequence[str] = hourly.get("time") or []
    if not times:
        raise WeatherError("Weather payload contains no hourly series")

    def column(name: str) -> Sequence[Any]:
        values = hourly.get(name) or []
        return list(values) + [None] * (len(times) - len(values))

    columns = {name: column(name) for name in HOURLY_VARIABLES}
    points: list[HourlyPoint] = []
    for index, stamp in enumerate(times):
        try:
            ts = datetime.fromisoformat(stamp)
        except ValueError:
            continue
        points.append(
            HourlyPoint(
                ts=ts,
                temperature_c=float(columns["temperature_2m"][index] or 0.0),
                apparent_c=float(columns["apparent_temperature"][index] or 0.0),
                humidity_pct=float(columns["relative_humidity_2m"][index] or 0.0),
                precipitation_mm=float(columns["precipitation"][index] or 0.0),
                wind_kmh=float(columns["wind_speed_10m"][index] or 0.0),
                cloud_pct=float(columns["cloud_cover"][index] or 0.0),
                snow_depth_m=float(columns["snow_depth"][index] or 0.0),
                weather_code=int(columns["weather_code"][index] or 0),
            )
        )
    points.sort(key=lambda point: point.ts)
    return points


def _window(points: Sequence[HourlyPoint], event_date: date, start_hhmm: str, minutes: int) -> list[HourlyPoint]:
    start_hour, start_minute = (int(part) for part in start_hhmm.split(":"))
    begin = datetime.combine(event_date, datetime.min.time()).replace(
        hour=start_hour, minute=start_minute
    )
    end = begin + timedelta(minutes=minutes)
    return [point for point in points if begin <= point.ts < end]


def summarise_week(
    points: Sequence[HourlyPoint],
    event_id: str,
    event_date: date,
    config: Config,
) -> EventWeather | None:
    """Reduce an hourly series to the event-week weather features."""
    window = _window(points, event_date, config.weather.start_time_local, config.weather.window_minutes)
    if not window:
        return None

    def mean(values: Iterable[float]) -> float:
        values = list(values)
        return sum(values) / len(values) if values else float("nan")

    begin = window[0].ts
    antecedent = {}
    for hours in config.weather.antecedent_hours:
        cutoff = begin - timedelta(hours=hours)
        antecedent[hours] = sum(
            point.precipitation_mm for point in points if cutoff <= point.ts < begin
        )

    baseline_start = begin - timedelta(days=config.weather.anomaly_window_days)
    baseline_temps = [
        point.temperature_c
        for point in points
        if baseline_start <= point.ts < begin
        and point.ts.hour == begin.hour
    ]
    temperature = mean(point.temperature_c for point in window)
    anomaly = temperature - (mean(baseline_temps) if baseline_temps else temperature)

    precipitation = sum(point.precipitation_mm for point in window)
    snow_depth = max(point.snow_depth_m for point in window)

    return EventWeather(
        event_id=event_id,
        event_date=event_date,
        temperature_c=temperature,
        apparent_temperature_c=mean(point.apparent_c for point in window),
        humidity_pct=mean(point.humidity_pct for point in window),
        wind_kmh=mean(point.wind_kmh for point in window),
        cloud_pct=mean(point.cloud_pct for point in window),
        precipitation_mm=precipitation,
        snow_depth_m=snow_depth,
        precipitation_24h_mm=antecedent.get(24, float("nan")),
        precipitation_72h_mm=antecedent.get(72, float("nan")),
        precipitation_168h_mm=antecedent.get(168, float("nan")),
        temperature_anomaly_28d_c=anomaly,
        wet=precipitation >= config.weather.rain_threshold_mm,
        snow=snow_depth >= config.weather.snow_depth_threshold_m,
    )


def fetch_event_series(
    event: Mapping[str, Any],
    start: date,
    end: date,
    config: Config,
    cache: JsonCache,
) -> list[HourlyPoint]:
    """Fetch (or read from cache) one hourly series covering ``start``..``end``."""
    payload = _get_json(
        config.weather.archive_url,
        {
            "latitude": round(float(event["latitude"]), 3),
            "longitude": round(float(event["longitude"]), 3),
            "start_date": (start - timedelta(days=8)).isoformat(),
            "end_date": end.isoformat(),
            "hourly": ",".join(HOURLY_VARIABLES),
            "models": config.weather.model,
            "timezone": "auto",
            "temperature_unit": "celsius",
            "wind_speed_unit": "kmh",
            "precipitation_unit": "mm",
        },
        cache,
        max_retries=config.weather.max_retries,
        backoff_base_s=config.weather.backoff_base_s,
        timeout_s=config.weather.timeout_s,
        polite_delay_s=config.weather.polite_delay_s,
    )
    return _series_from_payload(payload)


# --------------------------------------------------------------------------- #
# Offline synthesis
# --------------------------------------------------------------------------- #
def _synthetic_series(
    event: Mapping[str, Any], start: date, end: date, seed: int
) -> list[HourlyPoint]:
    """Deterministic synthetic hourly weather for the offline demo.

    Values are climatologically plausible but *not* observations.  Climate
    differs by hemisphere using the sign of the latitude.
    """
    latitude = float(event.get("latitude") or 51.0)
    hemisphere = 1.0 if latitude >= 0 else -1.0
    points: list[HourlyPoint] = []
    cursor = datetime.combine(start, datetime.min.time())
    stop = datetime.combine(end, datetime.min.time()) + timedelta(days=1)
    phase_rng = random.Random(zlib.crc32(str(event["event_id"]).encode()) ^ seed)
    daily_shock = 0.0
    wet_spell = 0.0
    index = 0
    while cursor < stop:
        day = cursor.timetuple().tm_yday
        seasonal = hemisphere * math.sin(2 * math.pi * (day - 105) / 365.25)
        base = 10.0 + 7.8 * seasonal
        if index % 24 == 0:
            daily_shock = 0.82 * daily_shock + phase_rng.gauss(0, 2.4)
            wet_spell = 0.7 * wet_spell + (phase_rng.random() - 0.62)
        diurnal = 3.4 * math.sin(2 * math.pi * (cursor.hour - 9) / 24)
        temperature = base + daily_shock + diurnal
        humidity = min(98.0, max(35.0, 74 + 0.9 * wet_spell * 6 + phase_rng.gauss(0, 4)))
        rain = max(0.0, wet_spell) * (0.9 + 0.6 * math.sin(index / 7.0))
        wind = max(1.0, 13.0 + 3.5 * math.sin(index / 31.0) + phase_rng.gauss(0, 2.2))
        cloud = min(100.0, max(0.0, 58 + 30 * min(1.0, rain) + phase_rng.gauss(0, 9)))
        points.append(
            HourlyPoint(
                ts=cursor,
                temperature_c=temperature,
                apparent_c=temperature - 0.9 - 0.06 * max(0.0, wind - 12) + 0.02 * (humidity - 70),
                humidity_pct=humidity,
                precipitation_mm=rain,
                wind_kmh=wind,
                cloud_pct=cloud,
                snow_depth_m=0.02 if temperature < -1.0 and rain > 0.4 else 0.0,
                weather_code=61 if rain > 0.6 else 3,
            )
        )
        cursor += timedelta(hours=1)
        index += 1
    return points


# --------------------------------------------------------------------------- #
# Panel builder
# --------------------------------------------------------------------------- #
def build_weather_panel(
    event_weeks: Sequence[Mapping[str, Any]],
    config: Config,
    *,
    offline: bool = False,
) -> list[dict[str, Any]]:
    """Return one weather record per event-week.

    ``event_weeks`` must contain ``event_id``, ``event_date``, ``latitude`` and
    ``longitude``.  Rows missing coordinates are reported and skipped.
    """
    cache = JsonCache(config.paths.cache_dir / "weather", config.weather.cache_ttl_days)
    by_event: dict[str, list[Mapping[str, Any]]] = {}
    for row in event_weeks:
        if row.get("latitude") is None or row.get("longitude") is None:
            continue
        by_event.setdefault(str(row["event_id"]), []).append(row)

    records: list[dict[str, Any]] = []
    skipped = 0
    for event_id, rows in sorted(by_event.items()):
        first = rows[0]
        dates = sorted(row["event_date"] for row in rows)
        event = {
            "event_id": event_id,
            "latitude": first["latitude"],
            "longitude": first["longitude"],
        }
        if offline:
            series = _synthetic_series(event, dates[0], dates[-1], config.weather.offline_seed)
        else:
            try:
                series = fetch_event_series(event, dates[0], dates[-1], config, cache)
            except WeatherError as exc:
                print(f"  ! weather unavailable for {event_id}: {exc}", file=sys.stderr)
                skipped += len(rows)
                continue
        for event_date in dates:
            summary = summarise_week(series, event_id, event_date, config)
            if summary is None:
                skipped += 1
                continue
            records.append(summary.as_record())

    if skipped:
        print(
            f"  ! {skipped} event-week(s) without weather; see diagnostics",
            file=sys.stderr,
        )
    return records
