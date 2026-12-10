"""Attendance by race-window temperature band.

Reads the published event-week panel, bins the weeks by the ERA5 race-window
temperature, and writes the box statistics into figures.json so the paper and
the site read the same artefact.

Run: python3 tools/build-attendance-temperature.py
"""

from __future__ import annotations

import json
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
PANEL = ROOT / "data" / "census" / "event-weeks.json"
TARGETS = [ROOT / "data" / "census" / "figures.json", ROOT / "public" / "census" / "figures.json"]

BANDS = [
    ("below 0", None, 0.0),
    ("0–5", 0.0, 5.0),
    ("5–10", 5.0, 10.0),
    ("10–15", 10.0, 15.0),
    ("15–20", 15.0, 20.0),
    ("20–25", 20.0, 25.0),
    ("25 and above", 25.0, None),
]

FLOOR = 10  # weeks per band, the same k >= 10 rule the release uses
PAIR_SPAN_C = 8.0  # temperature contrast before an event enters the paired block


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
    weeks = json.loads(PANEL.read_text())
    usable = [
        row
        for row in weeks
        if row.get("temperature_c") is not None and row.get("finishers")
    ]

    bands = []
    for label, lo, hi in BANDS:
        rows = [
            row
            for row in usable
            if (lo is None or row["temperature_c"] >= lo)
            and (hi is None or row["temperature_c"] < hi)
        ]
        if len(rows) < FLOOR:
            continue
        field = [float(row["finishers"]) for row in rows]
        medians = [float(row["median_min"]) for row in rows if row.get("median_min") is not None]
        bands.append(
            {
                "label": label,
                "lo": lo,
                "hi": hi,
                "weeks": len(rows),
                "events": len({row["event"] for row in rows}),
                "field": {
                    "p10": round(quantile(field, 0.10), 1),
                    "p25": round(quantile(field, 0.25), 1),
                    "median": round(quantile(field, 0.50), 1),
                    "p75": round(quantile(field, 0.75), 1),
                    "p90": round(quantile(field, 0.90), 1),
                },
                "median_min": round(quantile(medians, 0.5), 2) if medians else None,
            }
        )

    # The bands pool different weeks, so a comparison across them mixes events.
    # The second block holds the event fixed: the same event's cooler weeks and
    # its warmer weeks. An event needs two weeks and a span of 8 C to enter, which
    # is the smallest contrast that is not mostly measurement noise.
    by_event: dict[str, list[dict]] = {}
    for row in usable:
        by_event.setdefault(str(row["event"]), []).append(row)

    paired = []
    for event, rows in by_event.items():
        if len(rows) < 2:
            continue
        rows.sort(key=lambda row: row["temperature_c"])
        span = rows[-1]["temperature_c"] - rows[0]["temperature_c"]
        if span < PAIR_SPAN_C:
            continue
        half = max(1, len(rows) // 2)
        cool, warm = rows[:half], rows[-half:]
        cool_field = quantile([float(row["finishers"]) for row in cool], 0.5)
        warm_field = quantile([float(row["finishers"]) for row in warm], 0.5)
        paired.append(
            {
                "event": event,
                "name": rows[0].get("name") or event,
                "country": rows[0]["country"],
                "weeks": len(rows),
                "span_c": round(span, 1),
                "cool_c": round(quantile([row["temperature_c"] for row in cool], 0.5), 1),
                "warm_c": round(quantile([row["temperature_c"] for row in warm], 0.5), 1),
                "cool_field": round(cool_field, 0),
                "warm_field": round(warm_field, 0),
                "ratio": round(warm_field / cool_field, 3) if cool_field else None,
            }
        )
    paired.sort(key=lambda row: row["ratio"] or 0)
    ratios = [row["ratio"] for row in paired if row["ratio"] is not None]

    payload = {
        "weeks": len(usable),
        "bands": bands,
        "floor": FLOOR,
        "paired": {
            "events": paired,
            "n": len(paired),
            "span_c": PAIR_SPAN_C,
            "median_ratio": round(quantile(ratios, 0.5), 3) if ratios else None,
            "share_bigger": round(sum(1 for value in ratios if value > 1) / len(ratios), 3)
            if ratios
            else None,
            "median_span_c": round(quantile([row["span_c"] for row in paired], 0.5), 1)
            if paired
            else None,
        },
        "method": (
            "Captured event-weeks with an ERA5 race-window temperature, binned by "
            "temperature. The box is the interquartile range of finishers in the week, "
            "the line is the median, the whisker runs from p10 to p90. Bands with fewer "
            "than ten weeks are not drawn. The paired block draws one dot per event: the "
            "median field of its warmer half of weeks divided by the median field of its "
            "cooler half, for events with two or more weeks and a span of at least 8 C."
        ),
    }

    for target in TARGETS:
        figures = json.loads(target.read_text())
        figures["attendance_temperature"] = payload
        target.write_text(json.dumps(figures, indent=2, ensure_ascii=False) + "\n")
        print("wrote", target)

    for band in bands:
        print(band["label"], band["weeks"], band["field"])


if __name__ == "__main__":
    main()
