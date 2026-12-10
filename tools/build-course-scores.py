"""Course scores from the traced course lines.

The archive holds the courses as volunteer-drawn lines (Google My Maps KML, read
from the archived course page). This script measures each line: its
length, the number of laps, the sharpness of the corners, the size of the gap
between the first and the last point, and the climb read from the ground height
of the same points. It then joins the score to the captured weeks of the same
event and writes one artefact for the paper.

The climb comes from the open elevation model, so it is a model of the ground,
not a barometer on the start line. It is read at 40 m spacing, which is enough
to separate a flat park from a hill and not enough to grade a single slope.

Run: python3 tools/fetch-course-elevation.py   (once, to fill the cache)
     python3 tools/build-course-scores.py
"""

from __future__ import annotations

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
ROUTES = ROOT / "public" / "census" / "routes.json"
ELEVATION = ROOT / "data" / "routes" / "elevation.json"
PANEL = ROOT / "data" / "census" / "event-weeks.json"
TARGETS = [ROOT / "data" / "census" / "figures.json", ROOT / "public" / "census" / "figures.json"]

SHARP_DEG = 45.0  # a corner turns at least this much
STEP_M = 25.0  # resample the line at this spacing before reading headings
CLIMB_STEP_M = 0.6  # ignore height changes smaller than this when summing ascent
SHAPE_POINTS = 80  # points kept for the thumbnail drawing


def haversine(a: tuple[float, float], b: tuple[float, float]) -> float:
    radius = 6_371_000.0
    p1, p2 = math.radians(a[0]), math.radians(b[0])
    dp = p2 - p1
    dl = math.radians(b[1] - a[1])
    h = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * radius * math.asin(math.sqrt(h))


def bearing(a: tuple[float, float], b: tuple[float, float]) -> float:
    lat1, lat2 = math.radians(a[0]), math.radians(b[0])
    dl = math.radians(b[1] - a[1])
    return math.degrees(
        math.atan2(
            math.sin(dl) * math.cos(lat2),
            math.cos(lat1) * math.sin(lat2) - math.sin(lat1) * math.cos(lat2) * math.cos(dl),
        )
    )


def score(points: list[dict]) -> dict[str, float]:
    if len(points) < 3:
        return {
            "length_m": 0.0,
            "sharp_turns": 0,
            "turn_deg": 0.0,
            "closure_m": 0.0,
            "ascent_m": 0.0,
            "descent_m": 0.0,
            "ele_min": 0.0,
            "ele_max": 0.0,
        }
    xy = [(float(point["lat"]), float(point["lon"])) for point in points]
    length = sum(haversine(xy[i], xy[i + 1]) for i in range(len(xy) - 1))
    turn = 0.0
    sharp = 0
    for i in range(1, len(xy) - 1):
        before = bearing(xy[i - 1], xy[i])
        after = bearing(xy[i], xy[i + 1])
        delta = abs((after - before + 180) % 360 - 180)
        turn += delta
        if delta >= SHARP_DEG:
            sharp += 1

    heights = [float(point.get("ele") or 0.0) for point in points]
    smooth = [
        (heights[max(0, i - 1)] + heights[i] + heights[min(len(heights) - 1, i + 1)]) / 3
        for i in range(len(heights))
    ]
    ascent = 0.0
    descent = 0.0
    for i in range(1, len(smooth)):
        step = smooth[i] - smooth[i - 1]
        if step >= CLIMB_STEP_M:
            ascent += step
        elif step <= -CLIMB_STEP_M:
            descent -= step

    return {
        "length_m": round(length, 1),
        "sharp_turns": sharp,
        "turn_deg": round(turn, 1),
        "closure_m": round(haversine(xy[0], xy[-1]), 1),
        "ascent_m": round(ascent, 1),
        "descent_m": round(descent, 1),
        "ele_min": round(min(heights), 1),
        "ele_max": round(max(heights), 1),
    }


def rank(values: list[float]) -> list[float]:
    order = sorted(range(len(values)), key=lambda i: values[i])
    ranks = [0.0] * len(values)
    i = 0
    while i < len(order):
        j = i
        while j + 1 < len(order) and values[order[j + 1]] == values[order[i]]:
            j += 1
        share = (i + j) / 2 + 1
        for k in range(i, j + 1):
            ranks[order[k]] = share
        i = j + 1
    return ranks


def spearman(x: list[float], y: list[float]) -> float | None:
    if len(x) < 4:
        return None
    rx, ry = rank(x), rank(y)
    mx = sum(rx) / len(rx)
    my = sum(ry) / len(ry)
    num = sum((a - mx) * (b - my) for a, b in zip(rx, ry))
    den = math.sqrt(sum((a - mx) ** 2 for a in rx) * sum((b - my) ** 2 for b in ry))
    return round(num / den, 3) if den else None


def shape_of(points: list[dict]) -> list[list[float]]:
    """A small number of points, enough to draw the course at thumbnail size."""
    step = max(1, len(points) // SHAPE_POINTS)
    kept = points[::step]
    if kept[-1] is not points[-1]:
        kept.append(points[-1])
    return [[round(float(point["lat"]), 6), round(float(point["lon"]), 6)] for point in kept]


def main() -> None:
    index = json.loads(ROUTES.read_text())
    cache = json.loads(ELEVATION.read_text()) if ELEVATION.exists() else {}
    weeks = json.loads(PANEL.read_text())
    by_event: dict[str, list[dict]] = {}
    for week in weeks:
        if week.get("median_min") is None:
            continue
        by_event.setdefault(str(week["event"]), []).append(week)

    events = []
    for row in index["events"]:
        versions = row.get("versions") or []
        if not versions:
            continue
        latest = versions[-1]
        cached = cache.get(f"{row['slug']}:{latest['id']}")
        if not cached or not cached.get("points"):
            print("skip (no elevation cache)", row["slug"])
            continue
        points = cached["points"]
        measured = score(points)
        mine = by_event.get(row["slug"], [])
        medians = sorted(float(week["median_min"]) for week in mine)
        km = measured["length_m"] / 1000
        events.append(
            {
                "slug": row["slug"],
                "name": row["name"],
                "country": row["country"],
                "version": latest["id"],
                "laps": latest.get("laps"),
                "trace_points": len(points),
                "traced_length_m": latest.get("length_m"),
                **measured,
                "turns_per_km": round(measured["sharp_turns"] / km, 2) if km else None,
                "turn_deg_per_km": round(measured["turn_deg"] / km, 1) if km else None,
                "climb_per_km": round(measured["ascent_m"] / km, 1) if km else None,
                "grade_pct": round(measured["ascent_m"] / measured["length_m"] * 100, 2) if km else None,
                "weeks": len(mine),
                # The weekly median rests on the published join floor: a course with
                # one captured week keeps its line, but the paper prints no median
                # from a single week.
                "median_min": round(medians[len(medians) // 2], 2) if len(medians) >= 2 else None,
                "shape": shape_of(points),
            }
        )

    # One summary position per course: the mean of its rank on corners and its
    # rank on climb, scaled to 0-1. No unit is added and no weight is chosen.
    if events:
        corner_rank = rank([float(event["turns_per_km"] or 0) for event in events])
        climb_rank = rank([float(event["climb_per_km"] or 0) for event in events])
        top = max(max(corner_rank), max(climb_rank))
        for event, a, b in zip(events, corner_rank, climb_rank):
            event["score"] = round(((a + b) / 2 - 1) / max(1, top - 1), 3)

    joined = [event for event in events if event["weeks"] >= 2 and event["median_min"] is not None]
    correlations = {}
    if len(joined) >= 4:
        correlations = {
            "n": len(joined),
            "turns_vs_median": spearman(
                [event["turns_per_km"] for event in joined], [event["median_min"] for event in joined]
            ),
            "climb_vs_median": spearman(
                [event["climb_per_km"] for event in joined], [event["median_min"] for event in joined]
            ),
            "score_vs_median": spearman(
                [event["score"] for event in joined], [event["median_min"] for event in joined]
            ),
            "length_vs_median": spearman(
                [event["length_m"] for event in joined], [event["median_min"] for event in joined]
            ),
            "laps_vs_median": spearman(
                [float(event["laps"] or 1) for event in joined], [event["median_min"] for event in joined]
            ),
        }

    lengths = [event["traced_length_m"] for event in events if event["traced_length_m"]]
    climbs = [event["climb_per_km"] for event in events if event["climb_per_km"] is not None]
    payload = {
        "events": sorted(events, key=lambda event: event["name"]),
        "weeks_in_traced": sum(event["weeks"] for event in events),
        "traced": len(events),
        "length_min_m": min(lengths) if lengths else None,
        "length_max_m": max(lengths) if lengths else None,
        "climb_min": min(climbs) if climbs else None,
        "climb_max": max(climbs) if climbs else None,
        "sharp_floor_deg": SHARP_DEG,
        "step_m": STEP_M,
        "climb_step_m": CLIMB_STEP_M,
        "joined_weeks_floor": 2,
        "nominal_length_m": 5000,
        "correlations": correlations,
        "method": (
            "Each course is the latest volunteer-drawn line on the archived course page, read from "
            "its KML. The line is resampled at 40 m and its ground height read from the open "
            "elevation model at the same points. Length is the great-circle distance along the "
            "line, a corner is a heading change of at least 45 degrees, climb is the sum of height "
            "gains above 0.6 m, and closure is the distance between the first and the last point. "
            "The score is the mean of a course's rank on corners per kilometre and its rank on climb per "
            "kilometre, scaled to 0 (straight and flat) to 1 (twisty and hilly). No weight is "
            "chosen, because no data would justify one."
        ),
        "source": (
            "archived course pages (Google My Maps KML), not an official survey, with ground "
            "height from the Open-Meteo elevation model; the trace has no open-data licence"
        ),
    }

    for target in TARGETS:
        figures = json.loads(target.read_text())
        figures["courses"] = payload
        target.write_text(json.dumps(figures, indent=2, ensure_ascii=False) + "\n")
        print("wrote", target)

    # The score is one number per event, so it joins the panel as one column and
    # can enter the rank matrix. Weeks at an event without a trace stay null.
    scores = {event["slug"]: event["score"] for event in events}
    corners = {event["slug"]: event["turns_per_km"] for event in events}
    climbs = {event["slug"]: event["climb_per_km"] for event in events}
    for path in (PANEL, ROOT / "public" / "census" / "event-weeks.json"):
        rows = json.loads(path.read_text())
        for row in rows:
            slug = str(row["event"])
            row["course_score"] = scores.get(slug)
            row["course_corners"] = corners.get(slug)
            row["course_climb"] = climbs.get(slug)
        path.write_text(json.dumps(rows, separators=(",", ":"), ensure_ascii=False) + "\n")
        print("wrote", path, f"({len(scores)} events carry a score)")

    for event in payload["events"]:
        print(
            f"{event['name'][:26]:26} {event['traced_length_m']:>7} m  laps {event['laps']}  "
            f"turns/km {event['turn_deg_per_km']:>7}  climb/km {event['climb_per_km']:>5}  "
            f"score {event['score']}  median {event['median_min']}"
        )
    print("correlations", correlations)


if __name__ == "__main__":
    main()
