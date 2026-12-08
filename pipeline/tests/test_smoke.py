"""Smoke tests for the Samurai Run pipeline.

These run with ``pytest`` or with the standard library::

    cd pipeline
    python3 -m unittest discover -s tests -v

They do not require network access, parkrun data, or the scientific stack.
"""

from __future__ import annotations

import json
import math
import subprocess
import sys
import tempfile
import unittest
from pathlib import Path

PIPELINE_ROOT = Path(__file__).resolve().parents[1]
if str(PIPELINE_ROOT) not in sys.path:
    sys.path.insert(0, str(PIPELINE_ROOT))

from src.course import (  # noqa: E402
    course_metrics,
    haversine_m,
    parse_gpx,
    resample,
    synthesise_course,
)
from src.export_web import build_event_summary  # noqa: E402
from src.settings import Config  # noqa: E402

CONFIG = Config()

LAT0, LON0 = 51.4, -0.3
M_PER_DEG_LAT = 111_320.0
M_PER_DEG_LON = 111_320.0 * math.cos(math.radians(LAT0))


def circle_points(radius_m: float, elevation: float = 0.0, steps: int = 720):
    points = []
    for index in range(steps + 1):
        angle = 2 * math.pi * index / steps
        points.append(
            (
                LAT0 + radius_m * math.sin(angle) / M_PER_DEG_LAT,
                LON0 + radius_m * math.cos(angle) / M_PER_DEG_LON,
                elevation,
            )
        )
    return points


def line_points(x_m: float, y_m: float, steps: int = 240, climb_m: float = 0.0):
    return [
        (
            LAT0 + (y_m * index / steps) / M_PER_DEG_LAT,
            LON0 + (x_m * index / steps) / M_PER_DEG_LON,
            climb_m * index / steps,
        )
        for index in range(steps + 1)
    ]


class CourseMetricTests(unittest.TestCase):
    def test_flat_circular_loop(self) -> None:
        """A 5 km circle: correct length, no corners, no climb, high turn density."""
        radius = 800.0
        points = circle_points(radius)
        metrics = course_metrics(points, CONFIG.course)

        self.assertAlmostEqual(metrics.path_length_m, 2 * math.pi * radius, delta=60)
        self.assertEqual(metrics.corners, 0)
        self.assertAlmostEqual(metrics.ascent_m, 0.0, delta=0.5)
        self.assertAlmostEqual(metrics.descent_m, 0.0, delta=0.5)
        self.assertIsNone(metrics.sinuosity)  # closed loop: start == end
        self.assertGreater(metrics.turn_per_km, 60)
        self.assertLess(metrics.straightness, 0.8)
        self.assertAlmostEqual(metrics.total_abs_turn_deg, 360.0, delta=3.0)
        self.assertEqual(metrics.laps, 1)
        self.assertLess(metrics.cds, 25)

    def test_right_angle_corner_counted_once(self) -> None:
        """An L-shaped course has exactly one sharp corner."""
        points = [
            (LAT0, LON0, 0.0),
            (LAT0, LON0 + 1200 / M_PER_DEG_LON, 0.0),
            (LAT0 + 1200 / M_PER_DEG_LAT, LON0 + 1200 / M_PER_DEG_LON, 0.0),
        ]
        metrics = course_metrics(points, CONFIG.course)
        self.assertEqual(metrics.corners, 1)
        self.assertAlmostEqual(metrics.path_length_m, 2400.0, delta=15)
        self.assertGreater(metrics.sinuosity or 0.0, 1.3)
        self.assertAlmostEqual(metrics.net_displacement_m, math.sqrt(2) * 1200, delta=20)

    def test_ascent_ignores_noise_and_recovers_ramp(self) -> None:
        """A 20 m ramp over 1.2 km is measured; sub-threshold noise is not."""
        ramp = line_points(1200.0, 0.0, climb_m=20.0)
        metrics = course_metrics(ramp, CONFIG.course)
        self.assertAlmostEqual(metrics.ascent_m, 20.0, delta=2.0)
        self.assertLess(metrics.descent_m, 2.5)
        self.assertAlmostEqual(metrics.max_grade_pct, 20 / 1200 * 100, delta=0.25)

    def test_hilly_course_scores_higher(self) -> None:
        flat = course_metrics(synthesise_course("loop", climb_m=0.0), CONFIG.course)
        hilly = course_metrics(synthesise_course("hilly-loop", climb_m=120.0), CONFIG.course)
        self.assertGreater(hilly.ascent_m, flat.ascent_m + 50)
        self.assertGreater(hilly.cds, flat.cds + 5)

    def test_resample_preserves_length(self) -> None:
        points = line_points(1000.0, 0.0, steps=50)
        resampled = resample(points, 10.0)
        length = sum(
            haversine_m(a, b) for a, b in zip(resampled, resampled[1:])
        )
        self.assertAlmostEqual(length, 1000.0, delta=12)


class GpxParsingTests(unittest.TestCase):
    def test_gpx_roundtrip(self) -> None:
        points = circle_points(800.0)
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "loop.gpx"
            body = "\n".join(
                f'<trkpt lat="{lat:.7f}" lon="{lon:.7f}"><ele>{ele:.1f}</ele></trkpt>'
                for lat, lon, ele in points[::4]
            )
            path.write_text(
                '<?xml version="1.0"?><gpx version="1.1" creator="test">'
                f"<trk><trkseg>{body}</trkseg></trk></gpx>",
                encoding="utf-8",
            )
            parsed = parse_gpx(path)
        self.assertEqual(len(parsed), len(points[::4]))
        self.assertAlmostEqual(parsed[0][0], points[0][0], places=6)
        metrics = course_metrics(parsed, CONFIG.course)
        self.assertAlmostEqual(metrics.path_length_m, 2 * math.pi * 800, delta=90)


class AnonymityTests(unittest.TestCase):
    def test_small_cells_are_suppressed(self) -> None:
        rows = [
            {
                "event_id": "E1",
                "event_date": __import__("datetime").date(2024, 1, 6),
                "finishers": 100 + index,
                "mean_time_s": 1700.0,
                "temperature_c": 8.0,
                "precipitation_mm": 0.0,
                "country": "GB",
                "course_id": "C1",
                "cancelled": False,
            }
            for index in range(4)
        ]
        events, report = build_event_summary(rows, {}, CONFIG)
        self.assertEqual(report.cells_suppressed, 1)
        self.assertTrue(events[0]["suppressed"])
        self.assertIsNone(events[0]["median_finishers"])
        self.assertEqual(events[0]["n_weeks"], 4)


class OfflineDemoTests(unittest.TestCase):
    """End-to-end run of the standard-library demo path."""

    def test_offline_demo_produces_bundle(self) -> None:
        with tempfile.TemporaryDirectory() as directory:
            root = Path(directory)
            command = [
                sys.executable,
                "-m",
                "src.run",
                "--offline-demo",
                "--demo-events",
                "6",
                "--demo-weeks",
                "24",
                "--data-dir",
                str(root / "data"),
                "--out-dir",
                str(root / "out"),
            ]
            result = subprocess.run(
                command,
                cwd=PIPELINE_ROOT,
                capture_output=True,
                text=True,
                timeout=240,
            )
            self.assertEqual(
                result.returncode,
                0,
                msg=f"stdout:\n{result.stdout}\nstderr:\n{result.stderr}",
            )
            bundle_path = root / "out" / "bundle.json"
            self.assertTrue(bundle_path.exists(), "bundle.json was not written")
            bundle = json.loads(bundle_path.read_text(encoding="utf-8"))

            self.assertEqual(bundle["meta"]["data_mode"], "offline-demo")
            self.assertGreater(bundle["meta"]["n_events"], 0)
            self.assertGreater(len(bundle["events"]), 0)
            self.assertGreater(len(bundle["weekly"]), 0)
            self.assertIn("suppression", bundle)
            self.assertNotIn("runner_key", bundle_path.read_text(encoding="utf-8"))
            for event in bundle["events"]:
                self.assertIn("suppressed", event)
                self.assertIn("course_cds", event)

            manifest = json.loads((root / "out" / "run_manifest.json").read_text(encoding="utf-8"))
            self.assertEqual(manifest["mode"], "offline-demo")
            stages = {stage["stage"]: stage["status"] for stage in manifest["stages"]}
            self.assertEqual(stages["ingest"], "ok")
            self.assertEqual(stages["export"], "ok")


if __name__ == "__main__":
    unittest.main(verbosity=2)
