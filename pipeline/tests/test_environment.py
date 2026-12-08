"""Offline unit tests for the environmental covariate module.

Why these exist
---------------
Every sunrise, sunset, solar-elevation and daylight number in
``data/environment/`` is produced by ``src/environment.py``.  The gates validate
the *data files*; nothing validated the *code that computes them*.  These tests
do, and they run entirely offline: one synthetic payload is built in memory, and
the consistency checks read the committed data files from the repository.

What is pinned down
-------------------
1. ``solar_position`` against physics anchors that do not depend on the
   algorithm: solstice maximum elevation at both event latitudes, azimuth at
   solar noon, and the sun's -0.833 deg elevation at published sunrise.
2. The UTC/local conversion.  The archive returns UTC timestamps even when it
   labels the series ``Europe/London``; trusting the label samples every summer
   week an hour late.  The DST boundary rows are asserted explicitly.
3. ``mark_unavailable``: an all-null column is recorded as unavailable, a partly
   populated column is not, and nothing is recorded twice.
4. Consistency of the committed data: sunrise < solar noon < sunset, daylight
   duration matching the interval, and the reported start-hour elevation having
   the sign that the sunrise/sunset window implies.
5. Completeness: exactly one row per Saturday for a full year.

Run::

    cd pipeline && python3 -m unittest discover -s tests -p 'test_environment.py' -v
"""

from __future__ import annotations

import json
import math
import sys
import unittest
from datetime import date, datetime, timedelta, timezone
from pathlib import Path
from zoneinfo import ZoneInfo

PIPELINE_ROOT = Path(__file__).resolve().parents[1]
REPO_ROOT = PIPELINE_ROOT.parent
if str(PIPELINE_ROOT) not in sys.path:
    sys.path.insert(0, str(PIPELINE_ROOT))

from src.environment import (  # noqa: E402
    EventSite,
    build_rows,
    mark_unavailable,
    solar_position,
)

LONDON = EventSite("bushy", "Bushy parkrun", 51.410992, -0.335791)
BRISBANE = EventSite("newfarm", "New Farm parkrun", -27.471134, 153.051636)
OBLIQUITY = 23.44  # deg, mean tilt; the solstice declination used as the anchor
SUNRISE_ELEVATION = -0.833  # deg, refraction + solar semi-diameter


def _day_max_elevation(lat: float, lon: float, day: date) -> tuple[datetime, float, float]:
    """Scan a UTC day at one-minute resolution for the sun's highest point."""
    best_t, best_e, best_a = None, -90.0, 0.0
    start = datetime(day.year, day.month, day.day, tzinfo=timezone.utc)
    for minute in range(24 * 60):
        when = start + timedelta(minutes=minute)
        elevation, azimuth = solar_position(when, lat, lon)
        if elevation > best_e:
            best_t, best_e, best_a = when, elevation, azimuth
    return best_t, best_e, best_a


class SolarPositionTests(unittest.TestCase):
    """Physics anchors, independent of the implementation's internals."""

    def test_solstice_maxima_london(self):
        # 90 - |lat - declination|
        expected_summer = 90.0 - (LONDON.lat - OBLIQUITY)
        expected_winter = 90.0 - (LONDON.lat + OBLIQUITY)

        _, summer, summer_az = _day_max_elevation(LONDON.lat, LONDON.lon, date(2025, 6, 21))
        _, winter, winter_az = _day_max_elevation(LONDON.lat, LONDON.lon, date(2025, 12, 21))

        self.assertAlmostEqual(summer, expected_summer, delta=0.6)
        self.assertAlmostEqual(winter, expected_winter, delta=0.6)
        # Northern hemisphere: the noon sun is due south.
        self.assertAlmostEqual(summer_az, 180.0, delta=3.0)
        self.assertAlmostEqual(winter_az, 180.0, delta=3.0)

    def test_solstice_maxima_brisbane(self):
        # Southern hemisphere: December is summer, June is winter, and the noon
        # sun stands to the north.
        expected_summer = 90.0 - abs(BRISBANE.lat + OBLIQUITY)
        expected_winter = 90.0 - abs(BRISBANE.lat - OBLIQUITY)

        _, summer, summer_az = _day_max_elevation(BRISBANE.lat, BRISBANE.lon, date(2025, 12, 21))
        _, winter, winter_az = _day_max_elevation(BRISBANE.lat, BRISBANE.lon, date(2025, 6, 21))

        self.assertAlmostEqual(summer, expected_summer, delta=0.8)
        self.assertAlmostEqual(winter, expected_winter, delta=0.8)
        # Brisbane is south of the Tropic of Capricorn, so the noon sun stands
        # to the north in every season: azimuth ~0 (not ~180).
        self.assertLess(min(abs(summer_az), abs(360.0 - summer_az)), 3.0)
        self.assertLess(min(abs(winter_az), abs(360.0 - winter_az)), 3.0)

    def test_elevation_at_published_sunrise(self):
        # The archive is an independent ephemeris: at its sunrise the sun should
        # sit at the standard -0.833 deg (refraction + semi-diameter).
        cases = (
            (LONDON, datetime(2025, 6, 21, 3, 43, tzinfo=timezone.utc), "London summer"),
            (LONDON, datetime(2025, 12, 20, 8, 3, tzinfo=timezone.utc), "London winter"),
            (BRISBANE, datetime(2025, 6, 20, 20, 38, tzinfo=timezone.utc), "Brisbane winter"),
            (BRISBANE, datetime(2025, 12, 20, 18, 49, tzinfo=timezone.utc), "Brisbane summer"),
        )
        for site, when, label in cases:
            with self.subTest(label):
                elevation, _ = solar_position(when, site.lat, site.lon)
                self.assertAlmostEqual(elevation, SUNRISE_ELEVATION, delta=0.8)

    def test_sign_flip_across_sunrise(self):
        sunrise = datetime(2025, 6, 21, 3, 43, tzinfo=timezone.utc)
        before, _ = solar_position(sunrise - timedelta(minutes=30), LONDON.lat, LONDON.lon)
        after, _ = solar_position(sunrise + timedelta(minutes=30), LONDON.lat, LONDON.lon)
        self.assertLess(before, -3.0)
        self.assertGreater(after, 2.0)

    def test_azimuth_is_measured_from_north(self):
        # 09:00 BST on the summer solstice: the sun is east-south-east, ~111 deg.
        # An unrotated NOAA azimuth reports ~291 deg here — that is the bug this
        # test exists to prevent.
        _, azimuth = solar_position(
            datetime(2025, 6, 21, 8, 0, tzinfo=timezone.utc), LONDON.lat, LONDON.lon
        )
        self.assertGreater(azimuth, 90.0)
        self.assertLess(azimuth, 140.0)

        # Southern hemisphere morning: the sun is north-east of the observer.
        _, brisbane_azimuth = solar_position(
            datetime(2025, 6, 20, 21, 0, tzinfo=timezone.utc), BRISBANE.lat, BRISBANE.lon
        )
        self.assertGreater(brisbane_azimuth, 0.0)
        self.assertLess(brisbane_azimuth, 90.0)

    def test_rejects_naive_datetime(self):
        with self.assertRaises(ValueError):
            solar_position(datetime(2025, 6, 21, 9, 0), LONDON.lat, LONDON.lon)


class UnavailableDetectionTests(unittest.TestCase):
    """An all-null column is a recorded gap; a partly filled one is not."""

    def test_all_null_is_marked(self):
        rows = [{"uv_index_max": None}, {"uv_index_max": None}]
        unavailable: list[str] = []
        mark_unavailable(rows, ("uv_index_max",), unavailable)
        self.assertEqual(unavailable, ["uv_index_max"])

    def test_complete_series_is_not_marked(self):
        rows = [{"uv_index_max": 1.2}, {"uv_index_max": 3.4}]
        unavailable: list[str] = []
        mark_unavailable(rows, ("uv_index_max",), unavailable)
        self.assertEqual(unavailable, [])

    def test_partially_filled_series_is_not_marked(self):
        rows = [{"uv_index_max": 1.2}, {"uv_index_max": None}]
        unavailable: list[str] = []
        mark_unavailable(rows, ("uv_index_max",), unavailable)
        self.assertEqual(unavailable, [], "partial nulls are missing values, not an unavailable variable")

    def test_no_duplicates_and_empty_rows_safe(self):
        unavailable = ["uv_index_max"]
        mark_unavailable([{"uv_index_max": None}], ("uv_index_max",), unavailable)
        self.assertEqual(unavailable, ["uv_index_max"])
        mark_unavailable([], ("et0_mm",), unavailable)
        self.assertEqual(unavailable, ["uv_index_max"])


def _synthetic_year(
    year: int,
    tz_name: str = "Europe/London",
    utc_offset_seconds: int = 0,
    sunrise_clock: str = "05:00",
    sunset_clock: str = "19:00",
) -> dict:
    """A structurally valid archive payload with no network and no real values.

    The hourly axis is generated in the archive's announced fixed-offset clock
    (naive strings), which is what the real API does: UTC for London, +10 for
    Brisbane.
    """
    start = datetime(year, 1, 1)
    days = 366 if (year % 4 == 0 and (year % 100 != 0 or year % 400 == 0)) else 365
    hourly_times, temps, hums, precip, winds, gusts, directions, clouds, snow, codes, is_day = (
        [] for _ in range(11)
    )
    for hour in range(days * 24):
        when = start + timedelta(hours=hour)
        hourly_times.append(when.strftime("%Y-%m-%dT%H:00"))
        doy = when.timetuple().tm_yday
        temp = 12.0 + 8.0 * math.sin(2.0 * math.pi * (doy - 100) / 365.0)
        temps.append(round(temp, 1))
        hums.append(75.0)
        precip.append(0.0)
        winds.append(10.0)
        gusts.append(20.0)
        directions.append(200.0)
        clouds.append(50.0)
        snow.append(0.0)
        codes.append(1)
        is_day.append(1 if 7 <= when.hour <= 18 else 0)

    daily_times, sunrise, sunset, daylight, sunshine, t_max, t_min, precip_sum = (
        [] for _ in range(8)
    )
    for offset in range(days):
        day = (start + timedelta(days=offset)).date()
        daily_times.append(day.isoformat())
        # Fixed, plausible UTC sun times: the payload's structure is what this
        # fixture exercises, not its astronomy.
        sunrise.append(f"{day.isoformat()}T{sunrise_clock}")
        sunset.append(f"{day.isoformat()}T{sunset_clock}")
        daylight.append(50400.0)
        sunshine.append(18000.0)
        t_max.append(18.0)
        t_min.append(6.0)
        precip_sum.append(0.0)

    return {
        "latitude": LONDON.lat,
        "longitude": LONDON.lon,
        "timezone": tz_name,
        "utc_offset_seconds": utc_offset_seconds,
        "hourly": {
            "time": hourly_times,
            "temperature_2m": temps,
            "apparent_temperature": temps,
            "relative_humidity_2m": hums,
            "dew_point_2m": [t - 5 for t in temps],
            "precipitation": precip,
            "rain": precip,
            "wind_speed_10m": winds,
            "wind_gusts_10m": gusts,
            "wind_direction_10m": directions,
            "cloud_cover": clouds,
            "snow_depth": snow,
            "weather_code": codes,
            "is_day": is_day,
        },
        "daily": {
            "time": daily_times,
            "sunrise": sunrise,
            "sunset": sunset,
            "daylight_duration": daylight,
            "sunshine_duration": sunshine,
            "temperature_2m_max": t_max,
            "temperature_2m_min": t_min,
            "precipitation_sum": precip_sum,
        },
    }


class RowShapeTests(unittest.TestCase):
    """Completeness and the UTC -> local conversion."""

    @classmethod
    def setUpClass(cls):
        cls.rows = build_rows(LONDON, _synthetic_year(2025), None, 9, 2025)

    def test_one_row_per_saturday_for_the_year(self):
        self.assertEqual(len(self.rows), 52)
        for row in self.rows:
            self.assertEqual(
                date.fromisoformat(row["event_date"]).weekday(), 5, f"{row['event_date']} is not a Saturday"
            )

    def test_dates_are_the_year_all_saturdays(self):
        dates = [row["event_date"] for row in self.rows]
        self.assertEqual(dates[0], "2025-01-04")
        self.assertEqual(dates[-1], "2025-12-27")
        self.assertEqual(len(set(dates)), len(dates), "duplicate Saturday rows")

    def test_dst_conversion_summer_and_winter(self):
        by_date = {row["event_date"]: row for row in self.rows}
        # 21 June: 09:00 BST == 08:00 UTC.
        self.assertEqual(by_date["2025-06-21"]["start_local"], "2025-06-21T09:00")
        self.assertEqual(by_date["2025-06-21"]["start_utc"], "2025-06-21T08:00")
        # 20 December: 09:00 GMT == 09:00 UTC.
        self.assertEqual(by_date["2025-12-20"]["start_utc"], "2025-12-20T09:00")
        # DST boundaries: clocks go forward on Sunday 30 March, back on Sunday
        # 26 October.  The Saturday rows either side straddle the switch.
        self.assertEqual(by_date["2025-03-29"]["start_utc"], "2025-03-29T09:00")
        self.assertEqual(by_date["2025-04-05"]["start_utc"], "2025-04-05T08:00")
        self.assertEqual(by_date["2025-10-25"]["start_utc"], "2025-10-25T08:00")
        self.assertEqual(by_date["2025-11-01"]["start_utc"], "2025-11-01T09:00")

    def test_sunrise_and_sunset_are_reported_in_local_time(self):
        # The payload's 05:00/19:00 UTC times become 06:00/20:00 BST in summer.
        summer = next(row for row in self.rows if row["event_date"] == "2025-06-21")
        self.assertEqual(summer["sunrise_local"], "2025-06-21T06:00")
        self.assertEqual(summer["sunset_local"], "2025-06-21T20:00")
        self.assertEqual(summer["solar_noon_local"], "13:00")


class FixedOffsetArchiveTests(unittest.TestCase):
    """Brisbane-style responses: the archive hands back local wall-clock time.

    With ``utc_offset_seconds = 36000`` the naive axis is UTC+10.  Treating it
    as UTC shifts every Brisbane start and sun time by ten hours, which is the
    regression this fixture pins.
    """

    @classmethod
    def setUpClass(cls):
        payload = _synthetic_year(
            2025,
            tz_name="Australia/Brisbane",
            utc_offset_seconds=36000,
            sunrise_clock="06:37",
            sunset_clock="17:01",
        )
        cls.rows = build_rows(BRISBANE, payload, None, 7, 2025)

    def test_local_start_and_utc_instant(self):
        row = next(r for r in self.rows if r["event_date"] == "2025-06-21")
        self.assertEqual(row["start_local"], "2025-06-21T07:00")
        # 07:00 AEST is 21:00 UTC on the previous day.
        self.assertEqual(row["start_utc"], "2025-06-20T21:00")

    def test_sun_times_are_not_shifted_by_the_offset(self):
        row = next(r for r in self.rows if r["event_date"] == "2025-06-21")
        self.assertEqual(row["sunrise_local"], "2025-06-21T06:37")
        self.assertEqual(row["sunset_local"], "2025-06-21T17:01")
        self.assertEqual(row["daylight_hours"], 14.0)

    def test_start_elevation_is_daylight_at_seven_am(self):
        row = next(r for r in self.rows if r["event_date"] == "2025-06-21")
        self.assertGreater(row["sun_elevation_deg"], 0.0)


class CommittedDataConsistencyTests(unittest.TestCase):
    """The published data must agree with itself and with its own ephemeris."""

    FILES = {
        "bushy": (REPO_ROOT / "data/environment/bushy-2025.json", "Europe/London", 9),
        "chermside": (REPO_ROOT / "data/environment/chermside-2025.json", "Australia/Brisbane", 7),
    }

    def test_rows_are_saturdays_and_complete(self):
        for slug, (path, _, _) in self.FILES.items():
            with self.subTest(slug):
                if not path.exists():
                    self.skipTest(f"{path} not generated")
                record = json.loads(path.read_text())
                rows = record["weeks"]
                self.assertEqual(len(rows), 52, f"{slug}: expected 52 Saturdays")
                for row in rows:
                    self.assertEqual(date.fromisoformat(row["event_date"]).weekday(), 5)

    def test_sunrise_noon_sunset_ordering_and_daylight(self):
        for slug, (path, _, _) in self.FILES.items():
            if not path.exists():
                self.skipTest(f"{path} not generated")
            with self.subTest(slug):
                for row in json.loads(path.read_text())["weeks"]:
                    sunrise = row["sunrise_local"]
                    sunset = row["sunset_local"]
                    noon = row["solar_noon_local"]
                    self.assertLess(sunrise, sunset, f"{slug} {row['event_date']}: sunrise after sunset")
                    self.assertTrue(sunrise[:10] == sunset[:10] == row["event_date"])
                    clock = lambda value: value.split("T")[1] if "T" in value else value
                    self.assertLess(clock(sunrise), noon)
                    self.assertLess(noon, clock(sunset))
                    span_hours = (
                        datetime.fromisoformat(sunset) - datetime.fromisoformat(sunrise)
                    ).total_seconds() / 3600.0
                    self.assertAlmostEqual(
                        row["daylight_hours"], span_hours, delta=0.02,
                        msg=f"{slug} {row['event_date']}: daylight {row['daylight_hours']} vs span {span_hours:.2f}",
                    )
                    # sunshine_duration is occasionally null in the reanalysis;
                    # a null is a missing value, not a contradiction.
                    if row["sunshine_hours"] is not None:
                        self.assertLessEqual(row["sunshine_hours"], row["daylight_hours"] + 0.01)
                        self.assertGreaterEqual(row["sunshine_hours"], 0.0)

    def test_start_hour_elevation_matches_the_daylight_window(self):
        for slug, (path, tz_name, start_hour) in self.FILES.items():
            if not path.exists():
                self.skipTest(f"{path} not generated")
            zone = ZoneInfo(tz_name)
            with self.subTest(slug):
                for row in json.loads(path.read_text())["weeks"]:
                    start = datetime.fromisoformat(f"{row['event_date']}T{start_hour:02d}:00").replace(
                        tzinfo=zone
                    )
                    sunrise = datetime.fromisoformat(row["sunrise_local"]).replace(tzinfo=zone)
                    sunset = datetime.fromisoformat(row["sunset_local"]).replace(tzinfo=zone)
                    inside = sunrise <= start <= sunset
                    if inside:
                        self.assertGreater(
                            row["sun_elevation_deg"], 0.0,
                            f"{slug} {row['event_date']}: elevation must be positive inside daylight",
                        )
                    else:
                        self.assertLess(row["sun_elevation_deg"], 0.0)
                    # The start is always after sunrise at these start hours; if
                    # that ever stops being true the fixture, not the code, changed.
                    self.assertTrue(
                        inside,
                        f"{slug} {row['event_date']}: {start_hour:02d}:00 is before sunrise ({row['sunrise_local']})",
                    )

    def test_all_null_columns_are_declared_unavailable(self):
        for slug, (path, _, _) in self.FILES.items():
            if not path.exists():
                self.skipTest(f"{path} not generated")
            record = json.loads(path.read_text())
            rows = record["weeks"]
            unavailable = record["variables"]["unavailable"]
            for field in ("uv_index_max",):
                if all(row[field] is None for row in rows):
                    self.assertIn(field, unavailable, f"{slug}: all-null {field} must be recorded")
            for field in ("temperature_c", "sun_elevation_deg", "daylight_hours"):
                self.assertFalse(
                    all(row[field] is None for row in rows), f"{slug}: {field} must never be all-null"
                )
                self.assertNotIn(field, unavailable)

    def test_elevation_agrees_with_the_archives_own_sunrise(self):
        """Independent cross-check: at the archive's sunrise, the sun is at -0.833 deg."""
        worst = 0.0
        for slug, (path, tz_name, _) in self.FILES.items():
            if not path.exists():
                self.skipTest(f"{path} not generated")
            zone = ZoneInfo(tz_name)
            site = LONDON if slug == "bushy" else BRISBANE
            for row in json.loads(path.read_text())["weeks"]:
                sunrise_utc = datetime.fromisoformat(row["sunrise_local"]).replace(tzinfo=zone).astimezone(
                    timezone.utc
                )
                elevation, _ = solar_position(sunrise_utc, site.lat, site.lon)
                worst = max(worst, abs(elevation - SUNRISE_ELEVATION))
                self.assertAlmostEqual(
                    elevation, SUNRISE_ELEVATION, delta=1.0,
                    msg=f"{slug} {row['event_date']}: {elevation:.2f} deg at sunrise",
                )
        self.assertLess(worst, 1.0)


if __name__ == "__main__":
    unittest.main()
