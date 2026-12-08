"""Course geometry metrics and the Course Demand Score.

Supported inputs are GPX (``<trkpt>``, with or without elevation) and GeoJSON
``LineString``/``MultiLineString``.  Elevation can come from the track itself or
from a cached elevation lookup (Open-Meteo's Copernicus GLO-90 endpoint by
default, OpenTopoData as an alternative).

Nothing here contacts the network unless elevation is missing and
``offline=False``.
"""

from __future__ import annotations

import json
import math
import urllib.parse
import urllib.request
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Mapping, Sequence

from .weather import JsonCache

EARTH_RADIUS_M = 6_371_008.8

Point = tuple[float, float, float | None]  # (latitude, longitude, elevation_m)


# --------------------------------------------------------------------------- #
# Geometry primitives
# --------------------------------------------------------------------------- #
def haversine_m(a: Point, b: Point) -> float:
    """Great-circle distance in metres between two WGS84 points."""
    lat1, lon1 = math.radians(a[0]), math.radians(a[1])
    lat2, lon2 = math.radians(b[0]), math.radians(b[1])
    dlat, dlon = lat2 - lat1, lon2 - lon1
    h = math.sin(dlat / 2) ** 2 + math.cos(lat1) * math.cos(lat2) * math.sin(dlon / 2) ** 2
    return 2 * EARTH_RADIUS_M * math.asin(min(1.0, math.sqrt(h)))


def bearing_deg(a: Point, b: Point) -> float:
    """Initial bearing from ``a`` to ``b``, degrees clockwise from north."""
    lat1, lat2 = math.radians(a[0]), math.radians(b[0])
    dlon = math.radians(b[1] - a[1])
    x = math.sin(dlon) * math.cos(lat2)
    y = math.cos(lat1) * math.sin(lat2) - math.sin(lat1) * math.cos(lat2) * math.cos(dlon)
    return (math.degrees(math.atan2(x, y)) + 360.0) % 360.0


def wrap_delta_deg(delta: float) -> float:
    """Wrap an angle difference to (-180, 180]."""
    return (delta + 180.0) % 360.0 - 180.0


def cumulative_distances(points: Sequence[Point]) -> list[float]:
    distances = [0.0]
    for previous, current in zip(points, points[1:]):
        distances.append(distances[-1] + haversine_m(previous, current))
    return distances


def resample(points: Sequence[Point], spacing_m: float) -> list[Point]:
    """Resample a polyline at (approximately) constant arc-length spacing.

    Linear interpolation in lat/lon is adequate at the 5 km scale of a parkrun
    course; it is not suitable for continental-scale tracks.
    """
    if len(points) < 2 or spacing_m <= 0:
        return list(points)
    distances = cumulative_distances(points)
    total = distances[-1]
    if total <= 0:
        return list(points)

    targets = [i * spacing_m for i in range(int(total // spacing_m) + 1)]
    if targets[-1] < total:
        targets.append(total)

    resampled: list[Point] = []
    cursor = 0
    for target in targets:
        while cursor < len(distances) - 2 and distances[cursor + 1] < target:
            cursor += 1
        start, end = points[cursor], points[cursor + 1]
        span = max(distances[cursor + 1] - distances[cursor], 1e-9)
        fraction = min(1.0, max(0.0, (target - distances[cursor]) / span))
        elevation: float | None
        if start[2] is None or end[2] is None:
            elevation = start[2] if start[2] is not None else end[2]
        else:
            elevation = start[2] + fraction * (end[2] - start[2])
        resampled.append(
            (
                start[0] + fraction * (end[0] - start[0]),
                start[1] + fraction * (end[1] - start[1]),
                elevation,
            )
        )
    return resampled


def moved_average(values: Sequence[float], window: int) -> list[float]:
    """Centred moving average with edge truncation."""
    if window <= 1 or len(values) < 3:
        return list(values)
    half = window // 2
    smoothed = []
    for index in range(len(values)):
        low = max(0, index - half)
        high = min(len(values), index + half + 1)
        window_values = values[low:high]
        smoothed.append(sum(window_values) / len(window_values))
    return smoothed


# --------------------------------------------------------------------------- #
# File parsing
# --------------------------------------------------------------------------- #
def parse_gpx(path: str | Path) -> list[Point]:
    """Parse the first track (or route) in a GPX file.

    ``gpxpy`` is used when installed (it handles extensions and odd namespaces);
    otherwise a minimal ``ElementTree`` fallback reads ``trkpt``/``rtept``.
    """
    path = Path(path)
    try:
        import gpxpy  # type: ignore[import-not-found]

        with path.open(encoding="utf-8") as handle:
            document = gpxpy.parse(handle)
        for track in document.tracks:
            points = [
                (point.latitude, point.longitude, point.elevation)
                for segment in track.segments
                for point in segment.points
            ]
            if len(points) >= 2:
                return points
        for route in document.routes:
            points = [(point.latitude, point.longitude, point.elevation) for point in route.points]
            if len(points) >= 2:
                return points
        raise ValueError(f"{path.name} contains no usable track")
    except ImportError:
        pass

    tree = ET.parse(path)
    points = []
    for element in tree.iter():
        tag = element.tag.rsplit("}", 1)[-1]
        if tag in {"trkpt", "rtept"}:
            latitude = float(element.attrib["lat"])
            longitude = float(element.attrib["lon"])
            elevation = None
            for child in element:
                if child.tag.rsplit("}", 1)[-1] in {"ele", "elevation"} and child.text:
                    elevation = float(child.text)
            points.append((latitude, longitude, elevation))
    if len(points) < 2:
        raise ValueError(f"{path.name} contains no usable track points")
    return points


def _geojson_points_shapely(geometry: Mapping[str, Any]) -> list[Point] | None:
    """Normalise any GeoJSON geometry with shapely when it is installed."""
    try:
        from shapely.geometry import shape  # type: ignore[import-not-found]
    except ImportError:
        return None
    try:
        parsed = shape(geometry)
    except Exception:  # noqa: BLE001 - fall back to the manual parser
        return None
    if parsed.geom_type == "MultiLineString" and len(parsed.geoms):
        parsed = max(parsed.geoms, key=lambda item: item.length)
    elif parsed.geom_type == "Polygon":
        parsed = parsed.exterior
    if parsed.geom_type not in {"LineString", "LinearRing"}:
        return None
    points: list[Point] = []
    for coordinate in parsed.coords:
        elevation = float(coordinate[2]) if len(coordinate) > 2 else None
        points.append((float(coordinate[1]), float(coordinate[0]), elevation))
    return points


def _geojson_points_manual(geometry: Mapping[str, Any]) -> list[Point]:
    coordinates = geometry.get("coordinates")
    if not coordinates:
        raise ValueError("GeoJSON geometry has no coordinates")
    kind = geometry.get("type")
    if kind == "Polygon":
        coordinates = coordinates[0]
    elif kind == "MultiLineString":
        coordinates = max(coordinates, key=len)
    elif kind not in {"LineString", "LinearRing"}:
        raise ValueError(f"Unsupported GeoJSON geometry type: {kind}")
    points: list[Point] = []
    for entry in coordinates:
        elevation = float(entry[2]) if len(entry) > 2 else None
        points.append((float(entry[1]), float(entry[0]), elevation))
    return points


def parse_geojson(path: str | Path) -> list[Point]:
    """Parse a LineString (or the longest part of a MultiLineString)."""
    document = json.loads(Path(path).read_text(encoding="utf-8"))
    geometry = document.get("geometry", document) if document.get("type") == "Feature" else document
    points = _geojson_points_shapely(geometry) or _geojson_points_manual(geometry)
    if len(points) < 2:
        raise ValueError(f"{path} has fewer than two points")
    return points


def load_course(path: str | Path) -> list[Point]:
    suffix = Path(path).suffix.lower()
    if suffix == ".gpx":
        return parse_gpx(path)
    if suffix in {".geojson", ".json"}:
        return parse_geojson(path)
    raise ValueError(f"Unsupported course geometry format: {suffix}")


# --------------------------------------------------------------------------- #
# Elevation lookup
# --------------------------------------------------------------------------- #
def attach_elevation(
    points: Sequence[Point],
    cache: JsonCache,
    *,
    endpoint: str = "https://api.open-meteo.com/v1/elevation",
    offline: bool = False,
    max_points: int = 100,
) -> list[Point]:
    """Fill missing elevations from a cached DEM lookup.

    The default dataset is Copernicus DEM GLO-90 (90 m), which is coarser than a
    park's real terrain; a 90 m cell can smooth a short sharp climb.  This is
    documented as a limitation, and GPX survey data is always preferred.
    """
    if all(point[2] is not None for point in points):
        return list(points)
    stride = max(1, math.ceil(len(points) / max_points))
    sample = list(points)[::stride]
    if offline:
        return [(lat, lon, elevation if elevation is not None else 0.0) for lat, lon, elevation in points]

    key = cache.key(
        {"endpoint": endpoint, "points": [[round(p[0], 5), round(p[1], 5)] for p in sample]}
    )
    payload = cache.get(key)
    if payload is None:
        query = urllib.parse.urlencode(
            {
                "latitude": ",".join(f"{p[0]:.5f}" for p in sample),
                "longitude": ",".join(f"{p[1]:.5f}" for p in sample),
            }
        )
        with urllib.request.urlopen(f"{endpoint}?{query}", timeout=30) as response:  # noqa: S310
            payload = json.loads(response.read().decode("utf-8"))
        cache.put(key, payload)
    elevations = payload.get("elevation") or []
    lookup = {index: float(value) for index, value in enumerate(elevations) if value is not None}
    filled: list[Point] = []
    for index, (lat, lon, elevation) in enumerate(points):
        if elevation is not None:
            filled.append((lat, lon, elevation))
            continue
        source = (index // stride) * stride
        filled.append((lat, lon, lookup.get(source, 0.0)))
    return filled


# --------------------------------------------------------------------------- #
# Metrics
# --------------------------------------------------------------------------- #
@dataclass(frozen=True)
class CourseMetrics:
    path_length_m: float
    net_displacement_m: float
    straightness: float  # 1 / (1 + turn_per_km / 180), 0..1, 1 = dead straight
    sinuosity: float | None  # path / net displacement; None for closed loops
    turn_per_km: float
    corners: int
    total_abs_turn_deg: float
    ascent_m: float
    descent_m: float
    climb_per_km: float
    max_grade_pct: float
    start_end_gap_m: float
    laps: int
    elevation_min_m: float
    elevation_max_m: float
    cds: float
    cds_components: Mapping[str, float] = field(default_factory=dict)

    def as_record(self) -> dict[str, Any]:
        record = {
            "path_length_m": round(self.path_length_m, 1),
            "net_displacement_m": round(self.net_displacement_m, 1),
            "straightness": round(self.straightness, 4),
            "sinuosity": (round(self.sinuosity, 4) if self.sinuosity is not None else None),
            "turn_per_km": round(self.turn_per_km, 2),
            "corners": self.corners,
            "total_abs_turn_deg": round(self.total_abs_turn_deg, 1),
            "ascent_m": round(self.ascent_m, 1),
            "descent_m": round(self.descent_m, 1),
            "climb_per_km": round(self.climb_per_km, 2),
            "max_grade_pct": round(self.max_grade_pct, 2),
            "start_end_gap_m": round(self.start_end_gap_m, 1),
            "laps": self.laps,
            "elevation_min_m": round(self.elevation_min_m, 1),
            "elevation_max_m": round(self.elevation_max_m, 1),
            "cds": round(self.cds, 2),
        }
        for name, value in self.cds_components.items():
            record[f"cds_{name}"] = round(value, 4)
        return record


def count_corners(bearings: Sequence[float], threshold_deg: float, lag: int = 3) -> tuple[int, float]:
    """Count direction changes over a 3-segment (~30 m) baseline.

    Comparing headings ``lag`` segments apart suppresses GPS jitter, which would
    otherwise register as dozens of spurious corners.  Contiguous flagged
    segments are merged into one corner event.
    """
    if len(bearings) <= lag:
        return 0, 0.0
    flags: list[bool] = []
    for index in range(len(bearings) - lag):
        delta = wrap_delta_deg(bearings[index + lag] - bearings[index])
        flags.append(abs(delta) > threshold_deg)

    corners = 0
    previous = False
    for flag in flags:
        if flag and not previous:
            corners += 1
        previous = flag

    total = sum(
        abs(wrap_delta_deg(bearings[index + 1] - bearings[index]))
        for index in range(len(bearings) - 1)
    )
    return corners, total


def ascent_with_hysteresis(elevations: Sequence[float], threshold_m: float) -> tuple[float, float]:
    """Total ascent/descent, ignoring undulations smaller than ``threshold_m``.

    A climb is only credited once it accumulates ``threshold_m`` metres, which
    removes DEM/barometer noise without erasing real short hills.
    """
    if len(elevations) < 2:
        return 0.0, 0.0
    ascent = descent = 0.0
    reference = elevations[0]
    direction = 0  # +1 climbing, -1 descending
    for elevation in elevations[1:]:
        delta = elevation - reference
        if direction >= 0 and delta > 0:
            if delta >= threshold_m:
                ascent += delta
                reference = elevation
                direction = 1
            continue
        if direction <= 0 and delta < 0:
            if -delta >= threshold_m:
                descent += -delta
                reference = elevation
                direction = -1
            continue
        # Reversal smaller than the threshold: reset the reference so that the
        # noise is discarded rather than accumulated in the wrong direction.
        if abs(delta) < threshold_m:
            continue
        reference = elevation
        direction = 1 if delta > 0 else -1
    return ascent, descent


def max_window_grade(elevations: Sequence[float], distances: Sequence[float], window_m: float) -> float:
    """Steepest positive grade (%) over any ``window_m`` window."""
    if len(elevations) < 2:
        return 0.0
    best = 0.0
    start = 0
    for end in range(1, len(distances)):
        while distances[end] - distances[start] > window_m and start < end - 1:
            start += 1
        run = distances[end] - distances[start]
        if run >= window_m * 0.8:
            grade = (elevations[end] - elevations[start]) / run * 100.0
            best = max(best, grade)
    return max(0.0, best)


def detect_laps(resampled: Sequence[Point], close_radius_m: float) -> tuple[int, float]:
    """Estimate lap count from repeat passes near the start point.

    A course that returns within ``close_radius_m`` of its start mid-way is
    treated as multi-lap.  Out-and-back courses pass the start only at the end
    and are therefore one lap.
    """
    if len(resampled) < 4:
        return 1, 0.0
    start = resampled[0]
    gap = haversine_m(start, resampled[-1])
    guard = max(250.0, close_radius_m * 2)
    distances = cumulative_distances(resampled)
    total = distances[-1]
    passes = 0
    inside = False
    for point, travelled in zip(resampled, distances):
        if travelled < guard or travelled > total - guard:
            continue
        close = haversine_m(start, point) <= close_radius_m
        if close and not inside:
            passes += 1
        inside = close
    return max(1, passes + 1), gap


def course_demand_score(
    climb_per_km: float,
    corners: int,
    turn_per_km: float,
    max_grade_pct: float,
    weights: Mapping[str, float],
    reference: Mapping[str, float],
) -> tuple[float, dict[str, float]]:
    """Composite 0-100 Course Demand Score.

    Formula (each component normalised to [0, 1] against a stated reference):

        climb_n   = clip(climb_per_km / 25, 0, 1)
        corner_n  = clip(corners / 40, 0, 1)
        meander_n = clip(turn_per_km / 150, 0, 1)
        grade_n   = clip(max_grade_pct / 8, 0, 1)
        CDS       = 100 * (0.45*climb_n + 0.20*corner_n + 0.20*meander_n
                           + 0.15*grade_n)

    Justification: gradient is the dominant energetic cost of a 5 km course
    (roughly 8-12 s/km per 1% of sustained grade in the running literature), so
    it carries the largest weight.  Sharp corners force braking and
    re-acceleration; turn density captures the gentler, continuous meander that
    costs distance and line quality; the steepest 100 m captures the single
    hardest effort.  Weights are a priori, never fitted to finish times, and are
    perturbed in the sensitivity analysis.
    """
    climb_n = min(1.0, max(0.0, climb_per_km / max(reference["climb_per_km"], 1e-9)))
    corner_n = min(1.0, max(0.0, corners / max(reference["corners"], 1e-9)))
    meander_n = min(1.0, max(0.0, turn_per_km / max(reference["turn_per_km"], 1e-9)))
    grade_n = min(1.0, max(0.0, max_grade_pct / max(reference["max_grade_pct"], 1e-9)))

    total_weight = sum(weights.values()) or 1.0
    score = (
        100.0
        * (
            weights.get("climb", 0.0) * climb_n
            + weights.get("corner", 0.0) * corner_n
            + weights.get("meander", 0.0) * meander_n
            + weights.get("grade", 0.0) * grade_n
        )
        / total_weight
    )
    components = {
        "climb": climb_n,
        "corner": corner_n,
        "meander": meander_n,
        "grade": grade_n,
    }
    return min(100.0, max(0.0, score)), components


def course_metrics(points: Sequence[Point], settings: Any) -> CourseMetrics:
    """Compute every course metric from a raw track.

    ``settings`` is a :class:`~src.settings.CourseSettings` instance (typed
    loosely to avoid a circular import).
    """
    if len(points) < 2:
        raise ValueError("A course needs at least two points")

    path = [points[0]] + list(points[1:])
    length = cumulative_distances(path)[-1]
    if length < settings.min_path_length_m:
        raise ValueError(f"Track is only {length:.0f} m long; check the geometry")
    if length > settings.max_path_length_m:
        raise ValueError(
            f"Track is {length / 1000:.1f} km; a parkrun course is 5 km (max "
            f"{settings.max_path_length_m / 1000:.0f} km accepted)"
        )

    resampled = resample(path, settings.resample_m)
    distances = cumulative_distances(resampled)
    length = distances[-1]

    starts, ends = resampled[0], resampled[-1]
    net = haversine_m(starts, ends)
    sinuosity = (length / net) if net >= 100.0 else None

    bearings = [bearing_deg(resampled[i], resampled[i + 1]) for i in range(len(resampled) - 1)]
    corners, total_turn = count_corners(bearings, settings.corner_angle_deg)
    turn_per_km = total_turn / (length / 1000.0) if length else 0.0
    straightness = 1.0 / (1.0 + turn_per_km / 180.0)

    elevations = [point[2] for point in resampled]
    if any(value is None for value in elevations):
        elevations = [0.0] * len(resampled)
    else:
        elevations = [float(value) for value in elevations]
    smoothed = moved_average(elevations, settings.elevation_smoothing_window)
    ascent, descent = ascent_with_hysteresis(smoothed, settings.ascent_threshold_m)
    climb_per_km = ascent / (length / 1000.0) if length else 0.0
    grade = max_window_grade(smoothed, distances, settings.max_grade_window_m)
    laps, gap = detect_laps(resampled, settings.lap_close_radius_m)

    score, components = course_demand_score(
        climb_per_km,
        corners,
        turn_per_km,
        grade,
        settings.cds_weights,
        settings.cds_reference,
    )

    return CourseMetrics(
        path_length_m=length,
        net_displacement_m=net,
        straightness=straightness,
        sinuosity=sinuosity,
        turn_per_km=turn_per_km,
        corners=corners,
        total_abs_turn_deg=total_turn,
        ascent_m=ascent,
        descent_m=descent,
        climb_per_km=climb_per_km,
        max_grade_pct=grade,
        start_end_gap_m=gap,
        laps=laps,
        elevation_min_m=min(elevations) if elevations else 0.0,
        elevation_max_m=max(elevations) if elevations else 0.0,
        cds=score,
        cds_components=components,
    )


# --------------------------------------------------------------------------- #
# Synthetic geometry (demo + tests only)
# --------------------------------------------------------------------------- #
def synthesise_course(
    kind: str,
    length_m: float = 5000.0,
    climb_m: float = 0.0,
    seed: int = 20240101,
    origin: tuple[float, float] = (51.4, -0.3),
) -> list[Point]:
    """Generate an explicitly synthetic track for tests and the offline demo.

    ``kind`` is one of ``loop``, ``hilly-loop``, ``out-and-back``,
    ``point-to-point`` or ``three-lap``.  This is geometry for code validation;
    it is never a real parkrun course.
    """
    import random

    rng = random.Random(seed)
    lat0, lon0 = origin
    metres_per_deg_lat = 111_320.0
    metres_per_deg_lon = 111_320.0 * math.cos(math.radians(lat0))

    def to_point(x_m: float, y_m: float, elevation: float) -> Point:
        return (lat0 + y_m / metres_per_deg_lat, lon0 + x_m / metres_per_deg_lon, elevation)

    points: list[Point] = []
    if kind in {"out-and-back", "point-to-point"}:
        half = length_m / 2 if kind == "out-and-back" else length_m
        steps = 200
        for index in range(steps + 1):
            fraction = index / steps
            x = half * fraction
            y = 220.0 * math.sin(fraction * math.pi * 2.0) + rng.uniform(-4, 4)
            points.append(to_point(x, y, climb_m * fraction))
        if kind == "out-and-back":
            for index in range(steps - 1, -1, -1):
                fraction = index / steps
                x = half * fraction
                y = 220.0 * math.sin(fraction * math.pi * 2.0)
                points.append(to_point(x, y, climb_m * fraction))
    else:
        laps = 3 if kind == "three-lap" else 1
        radius = length_m / (2 * math.pi * laps)
        wobble = 0.25 if kind in {"hilly-loop", "loop"} else 0.1
        steps = 360 * laps
        for index in range(steps + 1):
            angle = 2 * math.pi * (index / (360 * laps)) * laps
            jitter = 1.0 + wobble * math.sin(3 * angle) + rng.uniform(-0.004, 0.004)
            x = radius * jitter * math.cos(angle)
            y = radius * jitter * math.sin(angle)
            elevation = climb_m * (0.5 - 0.5 * math.cos(angle)) if climb_m else 0.0
            points.append(to_point(x, y, elevation))
    return points


def metrics_for_geometry_files(
    directory: Path, settings: Any, offline: bool = True
) -> dict[str, dict[str, Any]]:
    """Compute metrics for every ``.gpx``/``.geojson`` file in ``directory``.

    File stem is used as the course key.
    """
    results: dict[str, dict[str, Any]] = {}
    if not directory.exists():
        return results
    cache = JsonCache(directory.parent.parent / "cache" / "elevation", 3650)
    for path in sorted(directory.iterdir()):
        if path.suffix.lower() not in {".gpx", ".geojson", ".json"}:
            continue
        points = load_course(path)
        points = attach_elevation(points, cache, offline=offline)
        results[path.stem] = course_metrics(points, settings).as_record()
    return results
