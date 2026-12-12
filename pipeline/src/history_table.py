"""Write the history panel as parquet and check the event-number sequence.

Input is the cache the crawler writes (``data/history/cache/*.json``).  Each
cached row already carries its own provenance, so the table is one row per
event-date with the six v7 5d fields beside it.

The continuity check uses the event number, which parkrun increments by one for
every run held, including Christmas Day and New Year's Day.  A correct history
page therefore has numbers that rise by exactly one from row to row and dates
that rise with them.  A break means a missing row, a duplicated row, or a page
that merged two events; each is reported, never quietly dropped.

Usage::

    PYTHONPATH=pipeline .venv/bin/python -m src.history_table
"""

from __future__ import annotations

import collections
import glob
import json
from datetime import date, datetime
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "data" / "history" / "cache"
FRAME_JSON = ROOT / "data" / "census" / "events.json"
OUT_PARQUET = ROOT / "data" / "history" / "history.parquet"
OUT_CONTINUITY = ROOT / "data" / "history" / "continuity.json"

PROVENANCE = (
    "source_url",
    "capture_timestamp",
    "replay_url",
    "content_hash",
    "fetched_at",
    "parser_version",
)
SPECIAL = {(12, 25), (1, 1)}  # parkrun holds these when the event chooses to
EXAMPLE_LIMIT = 8


def load_rows() -> tuple[list[dict[str, Any]], dict[str, str]]:
    frame = json.loads(FRAME_JSON.read_text())
    country = {row["slug"]: row.get("country") or "unknown" for row in frame}
    rows: list[dict[str, Any]] = []
    for path in sorted(glob.glob(str(CACHE / "*.json"))):
        record = json.loads(Path(path).read_text())
        slug = record.get("slug")
        if not slug:
            continue
        for row in record.get("rows") or []:
            # A row with no date or number cannot be checked, so it is counted
            # as malformed rather than written with a silent gap.
            rows.append(
                {
                    "event": slug,
                    "country": country.get(slug, "unknown"),
                    "date": row.get("date"),
                    "number": row.get("number"),
                    "finishers": row.get("finishers"),
                    "volunteers": row.get("volunteers"),
                    "male_key": row.get("male"),
                    "male_secs": row.get("male_secs"),
                    "female_key": row.get("female"),
                    "female_secs": row.get("female_secs"),
                    **{field: row.get(field) for field in PROVENANCE},
                }
            )
    return rows, country


def continuity(rows: list[dict[str, Any]]) -> dict[str, Any]:
    by_event: dict[str, list[dict[str, Any]]] = collections.defaultdict(list)
    for row in rows:
        by_event[row["event"]].append(row)

    clean = 0
    gap: list[dict[str, Any]] = []
    duplicate: list[dict[str, Any]] = []
    backwards: list[dict[str, Any]] = []
    malformed: list[str] = []
    first_not_one: list[dict[str, Any]] = []
    special_days = collections.Counter()
    other_non_saturday: list[dict[str, Any]] = []

    for slug, event_rows in sorted(by_event.items()):
        numbered = []
        for row in event_rows:
            if not row.get("date") or not isinstance(row.get("number"), int):
                malformed.append(slug)
                continue
            numbered.append(row)
        if not numbered:
            continue
        numbered.sort(key=lambda row: (row["date"], row["number"]))

        if numbered[0]["number"] != 1:
            first_not_one.append({"event": slug, "first": numbered[0]["number"]})

        numbers = [row["number"] for row in numbered]
        dates = [row["date"] for row in numbered]
        dup_numbers = [n for n, c in collections.Counter(numbers).items() if c > 1]
        dup_dates = [d for d, c in collections.Counter(dates).items() if c > 1]
        if dup_numbers or dup_dates:
            duplicate.append(
                {"event": slug, "numbers": dup_numbers[:5], "dates": dup_dates[:5]}
            )
        # Dates must rise with the run number, or the page has two events fused.
        order_breaks = [
            {"number": numbers[i], "date": dates[i], "previous": dates[i - 1]}
            for i in range(1, len(numbers))
            if dates[i] <= dates[i - 1]
        ]
        if order_breaks:
            backwards.append({"event": slug, "breaks": order_breaks[:5]})
        steps = collections.Counter(
            numbers[i] - numbers[i - 1] for i in range(1, len(numbers))
        )
        # A single-row page has no step to check; it is not a gap.
        if set(steps) <= {1}:
            clean += 1
        else:
            missing = sum(n - 1 for n in steps if n > 1)
            gap.append(
                {
                    "event": slug,
                    "missing_numbers": missing,
                    "steps": {str(k): v for k, v in sorted(steps.items())},
                }
            )

        for row in numbered:
            day = date.fromisoformat(row["date"])
            if day.weekday() == 5:
                continue
            if (day.month, day.day) in SPECIAL:
                special_days["christmas" if day.month == 12 else "new_year"] += 1
            else:
                other_non_saturday.append({"event": slug, "date": row["date"]})

    malformed_events = sorted(set(malformed))
    return {
        "events": len(by_event),
        "events_with_rows": len(by_event) - len(malformed_events),
        "clean_sequence": clean,
        "with_gap": len(gap),
        "with_duplicate": len(duplicate),
        "dates_not_rising": len(backwards),
        "first_number_not_one": len(first_not_one),
        "malformed_events": malformed_events[:EXAMPLE_LIMIT],
        "missing_numbers_total": sum(item["missing_numbers"] for item in gap),
        "examples": {
            "gap": sorted(gap, key=lambda item: -item["missing_numbers"])[:EXAMPLE_LIMIT],
            "duplicate": duplicate[:EXAMPLE_LIMIT],
            "dates_not_rising": backwards[:EXAMPLE_LIMIT],
            "first_number_not_one": first_not_one[:EXAMPLE_LIMIT],
            "other_non_saturday": other_non_saturday[:EXAMPLE_LIMIT],
        },
        "special_days": dict(special_days),
        "other_non_saturday_rows": len(other_non_saturday),
    }


def main() -> int:
    rows, country = load_rows()
    if not rows:
        print("no cached rows: run the history crawl first")
        return 1

    import pandas as pd

    frame = pd.DataFrame(rows)
    frame["weekday"] = [
        date.fromisoformat(value).weekday() if value else None for value in frame["date"]
    ]
    frame = frame.sort_values(["event", "date"]).reset_index(drop=True)
    OUT_PARQUET.parent.mkdir(parents=True, exist_ok=True)
    frame.to_parquet(OUT_PARQUET, index=False)

    with_hash = int(frame["content_hash"].notna().sum())
    check = continuity(rows)
    check["generated"] = datetime.now().isoformat(timespec="seconds")
    check["rows"] = len(frame)
    check["parquet"] = str(OUT_PARQUET.relative_to(ROOT))
    check["parquet_bytes"] = OUT_PARQUET.stat().st_size
    check["columns"] = list(frame.columns)
    check["rows_with_provenance"] = with_hash
    check["rows_without_provenance"] = len(frame) - with_hash
    check["countries"] = len({row["country"] for row in rows})
    OUT_CONTINUITY.write_text(json.dumps(check, indent=1) + "\n")

    print(
        json.dumps(
            {
                key: check[key]
                for key in (
                    "rows",
                    "events_with_rows",
                    "clean_sequence",
                    "with_gap",
                    "with_duplicate",
                    "dates_not_rising",
                    "first_number_not_one",
                    "missing_numbers_total",
                    "rows_with_provenance",
                    "rows_without_provenance",
                    "other_non_saturday_rows",
                    "parquet_bytes",
                )
            },
            indent=1,
        )
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
