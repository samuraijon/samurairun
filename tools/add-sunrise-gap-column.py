"""Add "minutes from sunrise to the start" to the published event-week panel.

The rank matrix uses one solar variable per fact. Sunrise time and daylight
hours are read from the weather join; the gap between sunrise and the gun is a
third, and it is the one the calendar figure already draws. It is computed here
from the recorded local start and sunrise so the paper, the matrix and the
scatter read the same number.

Run: python3 tools/add-sunrise-gap-column.py
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PANEL = ROOT / "data" / "census" / "event-weeks.json"
PUBLIC_PANEL = ROOT / "public" / "census" / "event-weeks.json"
WEATHER = ROOT / "data" / "census" / "weather.jsonl"

KEY = "sunrise_gap_min"


def minutes(clock: str | None) -> int | None:
    if not clock:
        return None
    stamp = str(clock).split("T")[-1]
    try:
        hour, minute = (int(part) for part in stamp[:5].split(":"))
    except ValueError:
        return None
    return hour * 60 + minute


def main() -> None:
    weather: dict[tuple[str, str], dict] = {}
    for line in WEATHER.read_text().splitlines():
        if not line.strip():
            continue
        row = json.loads(line)
        weather[(str(row["event"]), str(row["event_date"]))] = row

    weeks = json.loads(PANEL.read_text())
    filled = 0
    for week in weeks:
        record = weather.get((str(week["event"]), str(week["date"])))
        start = minutes(record.get("start_local")) if record else None
        sunrise = minutes(record.get("sunrise_local")) if record else None
        if start is None or sunrise is None:
            week[KEY] = None
            continue
        week[KEY] = start - sunrise
        filled += 1

    for path in (PANEL, PUBLIC_PANEL):
        path.write_text(json.dumps(weeks, separators=(",", ":"), ensure_ascii=False) + "\n")

    values = sorted(week[KEY] for week in weeks if week[KEY] is not None)
    print(f"{filled} of {len(weeks)} weeks carry {KEY}")
    print(f"median {values[len(values) // 2]} min, range {values[0]} to {values[-1]} min")


if __name__ == "__main__":
    main()
