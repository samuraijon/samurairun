"""Real environmental covariates for each event-week (Open-Meteo archive).

This is the *open* half of the v2 acquisition plan: everything here is
retrievable without touching a parkrun host and carries a licence that permits
redistribution with attribution.

It supersedes ``weather.py`` for feature construction while staying
field-compatible with it: the overlapping record names are identical
(``temperature_c``, ``apparent_temperature_c``, ``humidity_pct``,
``precipitation_mm``, ``wind_kmh``, ``cloud_pct``, ``snow_depth_m``,
``precipitation_24h_mm``/``72h``/``168h``, ``temperature_anomaly_28d_c``), so a
model written against ``weather.EventWeather.as_record`` can consume these rows.

What is added beyond ``weather.py``:

* **Solar geometry** — sun elevation and azimuth at the event start, computed
  locally from NOAA's solar position algorithm, plus the API's sunrise, sunset,
  daylight and sunshine durations.  Sunrise time is the exposure that decides
  whether a 09:00 start is in cool air or already in the day's warming, and it
  moves by more than four hours across a year at UK latitudes.
* **Radiation and evaporative demand** — shortwave radiation, direct normal
  irradiance, FAO-56 reference evapotranspiration and vapour-pressure deficit,
  which describe how fast a runner's heat load builds rather than just how hot
  the air is.
* **Ground state** — 0–7 cm soil moisture and antecedent precipitation at three
  horizons, the variables that make a course muddy rather than merely wet.
* **Wind vector and gusts** — direction as well as speed, and gusts, because
  an out-and-back course is penalised asymmetrically by a crosswind.

Two requests are made per event, not one per event-week: a core set and an
extended set.  If the extended set is rejected by the archive (availability
differs by model and region), the run continues with the core set and records
exactly which variables were unavailable — a recorded gap, never a silent one.

Licensing: Open-Meteo free tier, CC-BY 4.0, non-commercial; cite Open-Meteo and
ECMWF ERA5.  Rate limits (10k/day, 5k/hour, 600/minute) are respected by the
fixed inter-request delay.

Usage::

    python3 -m src.environment --events bushy,southbank --year 2025
    python3 -m src.environment --all --year 2025

Writes ``data/environment/<slug>-<year>.json`` and updates
``data/environment/index.json``.
"""

from __future__ import annotations

import argparse
import json
import math
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from dataclasses import dataclass
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from typing import Any, Iterable, Mapping, Sequence
from zoneinfo import ZoneInfo

ARCHIVE_URL = "https://archive-api.open-meteo.com/v1/archive"
USER_AGENT = "samurai-run-research/0.2 (environmental covariates; contact via repo)"

#: Hourly variables that every model serves.
CORE_HOURLY = (
    "temperature_2m",
    "apparent_temperature",
    "relative_humidity_2m",
    "dew_point_2m",
    "precipitation",
    "rain",
    "wind_speed_10m",
    "wind_gusts_10m",
    "wind_direction_10m",
    "cloud_cover",
    "snow_depth",
    "weather_code",
    "is_day",
)

#: Hourly variables that exist for ERA5-Land but not every grid/period.
EXTENDED_HOURLY = (
    "shortwave_radiation",
    "direct_normal_irradiance",
    "vapour_pressure_deficit",
    "et0_fao_evapotranspiration",
    "soil_moisture_0_to_7cm",
)

CORE_DAILY = (
    "sunrise",
    "sunset",
    "daylight_duration",
    "sunshine_duration",
    "temperature_2m_max",
    "temperature_2m_min",
    "precipitation_sum",
)

EXTENDED_DAILY = ("uv_index_max",)

#: Local start hour by timezone.  parkrun starts at 09:00 in the UK/Europe and
#: 07:00-08:00 in Australia; the archive returns local time with timezone=auto.
START_HOUR_BY_TZ = {
    "Europe/London": 9,
    "Europe/Amsterdam": 9,
    "Europe/Berlin": 9,
    "Europe/Dublin": 9,
    "Australia/Brisbane": 7,
    "Australia/Sydney": 8,
    "Australia/Melbourne": 8,
    "Australia/Perth": 8,
    "Pacific/Auckland": 8,
    "Africa/Johannesburg": 8,
    "America/New_York": 9,
}

WINDOW_MINUTES = 90  # a parkrun field takes ~20-60 min; 90 min covers the tail


# --------------------------------------------------------------------------- #
# Solar geometry (NOAA solar position algorithm, ~0.01 deg at these latitudes)
# --------------------------------------------------------------------------- #
def _fractional_year(day_of_year: int, hour: float) -> float:
    return 2.0 * math.pi / 365.0 * (day_of_year - 1 + (hour - 12.0) / 24.0)


def solar_position(when_utc: datetime, lat: float, lon: float) -> tuple[float, float]:
    """Return (elevation_deg, azimuth_deg) for a timezone-aware UTC instant.

    Azimuth is degrees clockwise from **north** (0 = north, 90 = east,
    180 = south, 270 = west).  The bare NOAA equation is measured westward
    from south, so the +180 rotation is part of the contract, not a detail: an
    unrotated value reports 291 deg for a 09:00 summer start that is really at
    111 deg.

    Elevation is negative before sunrise and after sunset, which is what makes
    "was the start in daylight" a numeric feature rather than a flag.

    The caller must pass UTC.  The archive returns UTC timestamps even when it
    labels the series with a timezone, so converting to UTC is the caller's job
    (see ``build_rows``); feeding local clock time here silently shifts every
    solar value by the UTC offset.
    """
    if when_utc.tzinfo is None:
        raise ValueError("solar_position requires a timezone-aware UTC datetime")
    when_utc = when_utc.astimezone(timezone.utc)
    day_of_year = when_utc.timetuple().tm_yday
    hour = when_utc.hour + when_utc.minute / 60.0
    gamma = _fractional_year(day_of_year, hour)

    eqtime = 229.18 * (
        0.000075
        + 0.001868 * math.cos(gamma)
        - 0.032077 * math.sin(gamma)
        - 0.014615 * math.cos(2 * gamma)
        - 0.040849 * math.sin(2 * gamma)
    )
    decl = (
        0.006918
        - 0.399912 * math.cos(gamma)
        + 0.070257 * math.sin(gamma)
        - 0.006758 * math.cos(2 * gamma)
        + 0.000907 * math.sin(2 * gamma)
        - 0.002697 * math.cos(3 * gamma)
        + 0.00148 * math.sin(3 * gamma)
    )

    tz_hours = 0.0  # when_utc is UTC, so there is no timezone term
    time_offset = eqtime + 4.0 * lon - 60.0 * tz_hours
    true_solar_time = when_utc.hour * 60.0 + when_utc.minute + time_offset
    hour_angle = math.radians(true_solar_time / 4.0 - 180.0)

    lat_r = math.radians(lat)
    cos_zenith = math.sin(lat_r) * math.sin(decl) + math.cos(lat_r) * math.cos(decl) * math.cos(
        hour_angle
    )
    cos_zenith = max(-1.0, min(1.0, cos_zenith))
    zenith = math.acos(cos_zenith)
    elevation = 90.0 - math.degrees(zenith)

    azimuth = (
        math.degrees(
            math.atan2(
                math.sin(hour_angle),
                math.cos(hour_angle) * math.sin(lat_r) - math.tan(decl) * math.cos(lat_r),
            )
        )
        + 180.0
    ) % 360.0
    return elevation, azimuth


def _parse_local(value: str) -> datetime:
    return datetime.fromisoformat(value)


def _parse_api_time(value: str, archive_tz: timezone) -> datetime:
    """Parse an archive timestamp into an aware instant.

    The archive returns naive strings in a **fixed-offset** zone announced by
    ``utc_offset_seconds``, and which zone that is depends on the location:

    * a zone without DST (Brisbane, +36000) comes back as local wall-clock;
    * a zone with DST (London) cannot be expressed as one offset for a year, so
      the API falls back to UTC (+0) and its summer times look like 03:44.

    Attaching the announced offset is therefore the only conversion that works
    for both.  Assuming UTC breaks Brisbane by ten hours; assuming local wall
    clock breaks London by one hour for half the year.
    """
    parsed = datetime.fromisoformat(value)
    if parsed.tzinfo is None:
        return parsed.replace(tzinfo=archive_tz)
    return parsed.astimezone(timezone.utc)


def _to_local_iso(when_utc: datetime, zone: ZoneInfo) -> str:
    return when_utc.astimezone(zone).strftime("%Y-%m-%dT%H:%M")


def mark_unavailable(
    rows: Sequence[Mapping[str, Any]], fields: Sequence[str], unavailable: list[str]
) -> list[str]:
    """Record fields that are entirely null as unavailable, in place.

    A variable can be accepted by the API and still come back null for every
    row of a grid: ``uv_index_max`` does exactly that on the ERA5 archive.  An
    all-null column is a gap that must be *recorded*; a partly populated column
    is a gap that must be *reported as missing values* and is therefore not
    added here.
    """
    for field in fields:
        if field in unavailable:
            continue
        values = [row.get(field) for row in rows]
        if values and all(v is None for v in values):
            unavailable.append(field)
    return unavailable


# --------------------------------------------------------------------------- #
# Retrieval
# --------------------------------------------------------------------------- #
class EnvironmentError(RuntimeError):
    """Raised when the archive cannot be reached or returns unusable payloads."""


def _get(params: Mapping[str, Any], retries: int = 4, pause: float = 2.0) -> dict[str, Any]:
    url = f"{ARCHIVE_URL}?{urllib.parse.urlencode(params)}"
    last: Exception | None = None
    for attempt in range(retries):
        try:
            request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
            with urllib.request.urlopen(request, timeout=90) as response:
                return json.loads(response.read().decode())
        except urllib.error.HTTPError as exc:  # 400 = bad variable for this grid
            body = exc.read().decode(errors="replace")[:300]
            raise EnvironmentError(f"HTTP {exc.code}: {body}") from exc
        except (urllib.error.URLError, TimeoutError) as exc:
            last = exc
            time.sleep(pause * (2**attempt))
    raise EnvironmentError(f"archive unreachable after {retries} attempts: {last}")


def _request(
    lat: float,
    lon: float,
    start: str,
    end: str,
    hourly: Sequence[str],
    daily: Sequence[str],
) -> dict[str, Any]:
    return _get(
        {
            "latitude": lat,
            "longitude": lon,
            "start_date": start,
            "end_date": end,
            "hourly": ",".join(hourly),
            "daily": ",".join(daily),
            "timezone": "auto",
            "wind_speed_unit": "kmh",
        }
    )


# --------------------------------------------------------------------------- #
# Row construction
# --------------------------------------------------------------------------- #
@dataclass(frozen=True)
class EventSite:
    slug: str
    name: str
    lat: float
    lon: float


def _hour_index(times: Sequence[str], target_utc: datetime, archive_tz: timezone) -> int:
    """Index of the hour containing ``target_utc`` in an archive-local axis."""
    best, best_gap = 0, None
    for i, t in enumerate(times):
        gap = abs((_parse_api_time(t, archive_tz) - target_utc).total_seconds())
        if gap == 0:
            return i
        if best_gap is None or gap < best_gap:
            best, best_gap = i, gap
    return best


def _window(values: Sequence[float | None], index: int, hours: int) -> list[float]:
    out: list[float] = []
    for v in values[index : index + hours]:
        if v is not None:
            out.append(float(v))
    return out


def _mean(values: Sequence[float]) -> float | None:
    return sum(values) / len(values) if values else None


def _sat_vapour_pressure_kpa(temp_c: float) -> float:
    """Tetens: saturation vapour pressure over water, kPa."""
    return 0.6108 * math.exp(17.27 * temp_c / (temp_c + 237.3))


def _stull_wetbulb(temp_c: float, rh_pct: float) -> float:
    rh = max(1.0, min(100.0, rh_pct))
    return (
        temp_c * math.atan(0.151977 * math.sqrt(rh + 8.313659))
        + math.atan(temp_c + rh)
        - math.atan(rh - 1.676331)
        + 0.00391838 * (rh**1.5) * math.atan(0.023101 * rh)
        - 4.686035
    )


def build_rows(
    site: EventSite,
    payload: dict[str, Any],
    extended: dict[str, Any] | None,
    start_hour: int,
    year: int,
    days: set[str] | None = None,
) -> list[dict[str, Any]]:
    """One row per Saturday in ``year``, or per date in ``days`` if given.

    parkrun also runs on Christmas Day and New Year's Day, so the census passes
    the captured dates explicitly; the model keeps the Saturday default.
    """
    hourly = payload.get("hourly") or {}
    daily = payload.get("daily") or {}
    times: list[str] = hourly.get("time") or []
    if not times:
        raise EnvironmentError(f"{site.slug}: archive returned no hourly series")

    # The offset the archive actually applied to its naive timestamps.
    archive_tz = timezone(timedelta(seconds=int(payload.get("utc_offset_seconds") or 0)))
    tz_name = payload.get("timezone") or "UTC"
    try:
        local_zone = ZoneInfo(tz_name)
    except Exception:  # unknown zone name: fall back but never silently guess an offset
        local_zone = ZoneInfo("UTC")
        tz_name = "UTC"
    hourly_ext = (extended or {}).get("hourly") or {}
    daily_ext = (extended or {}).get("daily") or {}
    daily_times: list[str] = daily.get("time") or []

    def series(name: str, source: Mapping[str, Any] = hourly) -> list[Any]:
        return list(source.get(name) or [])

    # Daily entries are indexed by *UTC* date.  A 07:00 Saturday start in
    # Brisbane is 21:00 UTC on Friday, so the sun times that belong to the local
    # event date can sit in the previous UTC day's entry.  Key the daily block
    # by the local date of sunrise and look up by that, never by the raw index.
    daily_by_local_date: dict[str, tuple[int, datetime, datetime]] = {}
    raw_sunrises = daily.get("sunrise") or []
    raw_sunsets = daily.get("sunset") or []
    for index, raw_sunrise in enumerate(raw_sunrises):
        raw_sunset = raw_sunsets[index] if index < len(raw_sunsets) else None
        if not raw_sunrise or not raw_sunset:
            continue
        sunrise_utc = _parse_api_time(raw_sunrise, archive_tz)
        sunset_utc = _parse_api_time(raw_sunset, archive_tz)
        local_date = sunrise_utc.astimezone(local_zone).date().isoformat()
        daily_by_local_date[local_date] = (index, sunrise_utc, sunset_utc)

    rows: list[dict[str, Any]] = []
    day = date(year, 1, 1)
    while day.year == year:
        if days is None:
            if day.weekday() != 5:  # Saturday
                day += timedelta(days=1)
                continue
        elif day.isoformat() not in days:
            day += timedelta(days=1)
            continue

        # The archive's hourly axis is UTC; the start hour is a local clock time.
        # Convert rather than assume, or every summer week is sampled an hour late.
        start_local = datetime(day.year, day.month, day.day, start_hour, tzinfo=local_zone)
        start_utc = start_local.astimezone(timezone.utc)
        idx = _hour_index(times, start_utc, archive_tz)
        hours = WINDOW_MINUTES // 60 + 1

        temp = _window(series("temperature_2m"), idx, hours)
        apparent = _window(series("apparent_temperature"), idx, hours)
        humidity = _window(series("relative_humidity_2m"), idx, hours)
        dewpoint = _window(series("dew_point_2m"), idx, hours)
        precip = _window(series("precipitation"), idx, hours)
        rain = _window(series("rain"), idx, hours)
        wind = _window(series("wind_speed_10m"), idx, hours)
        gusts = _window(series("wind_gusts_10m"), idx, hours)
        wind_dir = _window(series("wind_direction_10m"), idx, hours)
        cloud = _window(series("cloud_cover"), idx, hours)
        snow = _window(series("snow_depth"), idx, hours)
        codes = _window(series("weather_code"), idx, hours)
        is_day = _window(series("is_day"), idx, hours)

        sw = _window(series("shortwave_radiation", hourly_ext), idx, hours)
        dni = _window(series("direct_normal_irradiance", hourly_ext), idx, hours)
        vpd = _window(series("vapour_pressure_deficit", hourly_ext), idx, hours)
        et0 = _window(series("et0_fao_evapotranspiration", hourly_ext), idx, hours)
        soil = _window(series("soil_moisture_0_to_7cm", hourly_ext), idx, hours)

        # Antecedent windows end at the start hour, never include it.
        def antecedent(field: str, back_hours: int) -> float | None:
            values = [
                v
                for v in series(field)[max(0, idx - back_hours) : idx]
                if v is not None
            ]
            return round(sum(float(v) for v in values), 2) if values else None

        entry = daily_by_local_date.get(day.isoformat())
        di = entry[0] if entry else None
        solar_noon = None
        sunrise = sunset = None
        daylight_s = sunshine_s = None
        uv_max = None
        t_max = t_min = None
        if entry is not None:
            _, sunrise_utc, sunset_utc = entry
            daylight_s = series("daylight_duration", daily)[di]
            sunshine_s = series("sunshine_duration", daily)[di]
            t_max = series("temperature_2m_max", daily)[di]
            t_min = series("temperature_2m_min", daily)[di]
            uv_series = series("uv_index_max", daily_ext)
            if di < len(uv_series):
                uv_max = uv_series[di]
            sunrise = _to_local_iso(sunrise_utc, local_zone)
            sunset = _to_local_iso(sunset_utc, local_zone)
            solar_noon = _to_local_iso(
                sunrise_utc + (sunset_utc - sunrise_utc) / 2, local_zone
            ).split("T")[1]

        elevation, azimuth = solar_position(start_utc, site.lat, site.lon)

        t_mean = _mean(temp)
        rh_mean = _mean(humidity)
        row: dict[str, Any] = {
            "event_id": site.slug,
            "event_date": day.isoformat(),
            "start_local": start_local.strftime("%Y-%m-%dT%H:%M"),
            "start_utc": start_utc.strftime("%Y-%m-%dT%H:%M"),
            "start_hour": start_hour,
            # --- heat and humidity (weather.py-compatible names) ---
            "temperature_c": round(t_mean, 2) if t_mean is not None else None,
            "apparent_temperature_c": round(_mean(apparent), 2) if apparent else None,
            "humidity_pct": round(rh_mean, 1) if rh_mean is not None else None,
            "dew_point_c": round(_mean(dewpoint), 2) if dewpoint else None,
            "vapour_pressure_deficit_kpa": round(_mean(vpd), 3) if vpd else None,
            "wet_bulb_c": round(_stull_wetbulb(t_mean, rh_mean), 2)
            if t_mean is not None and rh_mean is not None
            else None,
            "saturation_vapour_pressure_kpa": round(_sat_vapour_pressure_kpa(t_mean), 3)
            if t_mean is not None
            else None,
            # --- water falling and water standing ---
            "precipitation_mm": round(sum(precip), 2) if precip else 0.0,
            "rain_mm": round(sum(rain), 2) if rain else 0.0,
            "precipitation_24h_mm": antecedent("precipitation", 24),
            "precipitation_72h_mm": antecedent("precipitation", 72),
            "precipitation_168h_mm": antecedent("precipitation", 168),
            "soil_moisture_0_7cm": round(_mean(soil), 4) if soil else None,
            "snow_depth_m": round(max(snow), 3) if snow else 0.0,
            # --- wind ---
            "wind_kmh": round(_mean(wind), 1) if wind else None,
            "gust_kmh": round(max(gusts), 1) if gusts else None,
            "wind_direction_deg": round(_mean(wind_dir), 0) if wind_dir else None,
            # --- sky and radiation ---
            "cloud_pct": round(_mean(cloud), 0) if cloud else None,
            "shortwave_wm2": round(_mean(sw), 1) if sw else None,
            "direct_normal_irradiance_wm2": round(_mean(dni), 1) if dni else None,
            "et0_mm": round(sum(et0), 3) if et0 else None,
            "weather_code": int(max(codes)) if codes else None,
            "is_day": int(max(is_day)) if is_day else None,
            # --- solar geometry ---
            "sunrise_local": sunrise,
            "sunset_local": sunset,
            "solar_noon_local": solar_noon,
            "daylight_hours": round(daylight_s / 3600.0, 2) if daylight_s else None,
            "sunshine_hours": round(sunshine_s / 3600.0, 2) if sunshine_s else None,
            "uv_index_max": uv_max,
            "sun_elevation_deg": round(elevation, 2),
            "sun_azimuth_deg": round(azimuth, 1),
            # --- day envelope ---
            "temperature_max_c": t_max,
            "temperature_min_c": t_min,
        }
        rows.append(row)
        day += timedelta(days=1)

    return rows


# --------------------------------------------------------------------------- #
# Orchestration
# --------------------------------------------------------------------------- #
def _event_sites(frame_path: Path, only: Iterable[str] | None = None) -> list[EventSite]:
    frame = json.loads(frame_path.read_text())
    wanted = set(only) if only else None
    sites: list[EventSite] = []
    for event in frame.get("events", []):
        slug = event.get("slug")
        if not slug or (wanted and slug not in wanted):
            continue
        sites.append(
            EventSite(
                slug=slug,
                name=event.get("name") or slug,
                lat=float(event["lat"]),
                lon=float(event["lon"]),
            )
        )
    return sites


def fetch_site(site: EventSite, year: int) -> dict[str, Any]:
    start = f"{year}-01-01"
    end = f"{year}-12-31"

    core = _request(site.lat, site.lon, start, end, CORE_HOURLY, CORE_DAILY)
    tz = core.get("timezone") or "UTC"
    start_hour = START_HOUR_BY_TZ.get(tz, 9)

    unavailable: list[str] = []
    extended: dict[str, Any] | None = None
    try:
        time.sleep(1.0)
        extended = _request(site.lat, site.lon, start, end, EXTENDED_HOURLY, EXTENDED_DAILY)
    except EnvironmentError as exc:
        unavailable = list(EXTENDED_HOURLY) + list(EXTENDED_DAILY)
        print(f"  {site.slug}: extended set unavailable ({exc}); core only", file=sys.stderr)

    rows = build_rows(site, core, extended, start_hour, year)

    # A variable can be accepted by the API and still come back entirely null for
    # this grid (uv_index_max does exactly that on the ERA5 archive).  Treat
    # "all null" as unavailable so the gap is recorded rather than inferred.
    mark_unavailable(
        rows,
        (
            "uv_index_max",
            "shortwave_wm2",
            "direct_normal_irradiance_wm2",
            "vapour_pressure_deficit_kpa",
            "et0_mm",
            "soil_moisture_0_7cm",
        ),
        unavailable,
    )

    return {
        "id": f"environment-{site.slug}-{year}",
        "slug": site.slug,
        "name": site.name,
        "year": year,
        "lat": site.lat,
        "lon": site.lon,
        "timezone": tz,
        "utc_offset_seconds": core.get("utc_offset_seconds"),
        "archive_times": "naive timestamps in the fixed-offset zone announced by utc_offset_seconds (UTC when the location observes DST); local times derived with zoneinfo",
        "elevation_m": core.get("elevation"),
        "start_hour_local": start_hour,
        "window_minutes": WINDOW_MINUTES,
        "source": {
            "name": "Open-Meteo historical weather API (ERA5 / ERA5-Land reanalysis)",
            "url": ARCHIVE_URL,
            "licence": "CC-BY 4.0, non-commercial (Open-Meteo free tier)",
            "attribution": "Open-Meteo.com; ECMWF ERA5",
            "retrieved": date.today().isoformat(),
            "grid": "reanalysis grid (~25 km ERA5, ~9 km ERA5-Land); not a park-level measurement",
        },
        "variables": {
            "core_hourly": list(CORE_HOURLY),
            "extended_hourly": list(EXTENDED_HOURLY),
            "core_daily": list(CORE_DAILY),
            "extended_daily": list(EXTENDED_DAILY),
            "unavailable": sorted(set(unavailable)),
        },
        "weeks": rows,
    }


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Fetch real environmental covariates per event-week")
    parser.add_argument("--events", help="comma-separated event slugs")
    parser.add_argument("--all", action="store_true", help="every event in the archive frame")
    parser.add_argument("--year", type=int, default=2025)
    parser.add_argument("--frame", default="data/parkrun/archive/frame.json")
    parser.add_argument("--out", default="data/environment")
    args = parser.parse_args(argv)

    frame_path = Path(args.frame)
    if not frame_path.exists():
        print(f"missing frame: {frame_path}", file=sys.stderr)
        return 2

    only = [s.strip() for s in args.events.split(",")] if args.events else None
    sites = _event_sites(frame_path, only)
    if not sites:
        print("no matching events", file=sys.stderr)
        return 2

    out_dir = Path(args.out)
    out_dir.mkdir(parents=True, exist_ok=True)
    index_path = out_dir / "index.json"
    index: dict[str, Any] = (
        json.loads(index_path.read_text())
        if index_path.exists()
        else {"generated": date.today().isoformat(), "files": []}
    )

    failures = 0
    for site in sites:
        print(f"fetching {site.slug} {args.year} ({site.lat}, {site.lon}) ...", file=sys.stderr)
        try:
            record = fetch_site(site, args.year)
        except EnvironmentError as exc:
            print(f"  FAILED {site.slug}: {exc}", file=sys.stderr)
            failures += 1
            time.sleep(2.0)
            continue
        target = out_dir / f"{site.slug}-{args.year}.json"
        target.write_text(json.dumps(record, indent=1) + "\n")
        complete = [r for r in record["weeks"] if r["temperature_c"] is not None]
        print(
            f"  wrote {target} : {len(record['weeks'])} Saturdays, {len(complete)} with data, "
            f"tz {record['timezone']}, start {record['start_hour_local']:02d}:00",
            file=sys.stderr,
        )
        index["files"] = [f for f in index["files"] if f.get("path") != str(target)]
        index["files"].append(
            {
                "path": str(target),
                "slug": site.slug,
                "year": args.year,
                "weeks": len(record["weeks"]),
                "timezone": record["timezone"],
                "unavailable": record["variables"]["unavailable"],
                "retrieved": record["source"]["retrieved"],
            }
        )
        time.sleep(1.5)

    index["generated"] = date.today().isoformat()
    index_path.write_text(json.dumps(index, indent=1) + "\n")
    print(f"index: {index_path} ({len(index['files'])} file(s)); failures: {failures}", file=sys.stderr)
    return 1 if failures else 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
