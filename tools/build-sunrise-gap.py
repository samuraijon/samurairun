"""Minutes from sunrise to the start of the run, by month and hemisphere.

Reads the published event-week panel for the event coordinates, joins the
race-window weather record for the recorded local start time and sunrise, and
writes the monthly medians into figures.json so the paper and the site read the
same artefact.

Run: python3 tools/build-sunrise-gap.py
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PANEL = ROOT / "data" / "census" / "event-weeks.json"
WEATHER = ROOT / "data" / "census" / "weather.jsonl"
TARGETS = [ROOT / "data" / "census" / "figures.json", ROOT / "public" / "census" / "figures.json"]

FLOOR = 5  # weeks per month and hemisphere before a point is drawn


def minutes(clock: str) -> float | None:
    """Clock time, either ISO date-time or HH:MM, as minutes after midnight."""
    stamp = clock.split("T")[-1]
    try:
        hour, minute = (int(part) for part in stamp[:5].split(":"))
    except ValueError:
        return None
    return hour * 60 + minute


def quantile(values: list[float], q: float) -> float:
    ordered = sorted(values)
    if not ordered:
        raise ValueError("empty")
    pos = (len(ordered) - 1) * q
    low = int(pos)
    high = min(low + 1, len(ordered) - 1)
    frac = pos - low
    return ordered[low] * (1 - frac) + ordered[high] * frac


def main() -> None:
    panel = json.loads(PANEL.read_text())
    weather: dict[tuple[str, str], dict] = {}
    for line in WEATHER.read_text().splitlines():
        if not line.strip():
            continue
        row = json.loads(line)
        weather[(str(row["event"]), str(row["event_date"]))] = row

    rows = []
    for week in panel:
        record = weather.get((str(week["event"]), str(week["date"])))
        if not record:
            continue
        start = minutes(str(record.get("start_local") or ""))
        sunrise = minutes(str(record.get("sunrise_local") or ""))
        if start is None or sunrise is None:
            continue
        # A start after midnight but before sunrise gives a negative gap, which
        # is the interesting case in a British winter.
        gap = start - sunrise
        rows.append(
            {
                "month": int(week["month"]),
                "north": float(week["lat"]) >= 0,
                "gap": gap,
                "start_hour": int(record.get("start_hour") or 0),
            }
        )

    months = []
    for month in range(1, 13):
        entry: dict[str, object] = {"month": month}
        for side in ("north", "south"):
            cell = [row["gap"] for row in rows if row["month"] == month and row["north"] == (side == "north")]
            if len(cell) < FLOOR:
                entry[f"{side}_minutes"] = None
                entry[f"{side}_weeks"] = len(cell)
                continue
            entry[f"{side}_minutes"] = round(quantile(cell, 0.5), 1)
            entry[f"{side}_weeks"] = len(cell)
            entry[f"{side}_p25"] = round(quantile(cell, 0.25), 1)
            entry[f"{side}_p75"] = round(quantile(cell, 0.75), 1)
        months.append(entry)

    gaps = [row["gap"] for row in rows]
    payload = {
        "weeks": len(rows),
        "months": months,
        "floor": FLOOR,
        "median_minutes": round(quantile(gaps, 0.5), 1),
        "before_sunrise_share": round(sum(1 for gap in gaps if gap < 0) / len(gaps), 4),
        "start_hours": {
            str(hour): sum(1 for row in rows if row["start_hour"] == hour)
            for hour in sorted({row["start_hour"] for row in rows})
        },
        "method": (
            "For each captured event-week, the recorded local start time minus sunrise at the "
            "event coordinate, in minutes. Negative values mean the run started before sunrise. "
            "The monthly median is drawn for each hemisphere, split by the sign of the event "
            "latitude; a month with fewer than five weeks in that hemisphere is not drawn."
        ),
    }

    for target in TARGETS:
        figures = json.loads(target.read_text())
        figures["sunrise_gap"] = payload
        target.write_text(json.dumps(figures, indent=2, ensure_ascii=False) + "\n")
        print("wrote", target)

    print("weeks", payload["weeks"], "median", payload["median_minutes"], "before sunrise", payload["before_sunrise_share"])
    for month in months:
        print(month["month"], month.get("north_minutes"), month.get("north_weeks"), month.get("south_minutes"), month.get("south_weeks"))


if __name__ == "__main__":
    main()
