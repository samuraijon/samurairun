"""Build the v2 front-page numbers from the history cache.

Reads every cached event history, counts what is really there, and writes
``data/history/front.json`` plus the public copy.  The page reads only this
file, so the front page cannot show a number that the cache does not hold.

Usage::

    python3 tools/build-front.py
"""

from __future__ import annotations

import json
import shutil
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CACHE = ROOT / "data" / "history" / "cache"
OUT = ROOT / "data" / "history" / "front.json"
PUBLIC = ROOT / "public" / "census" / "front.json"
FRAME = ROOT / "data" / "census" / "events.json"


def main() -> int:
    frame = json.loads(FRAME.read_text())
    country = {row["slug"]: row.get("country") for row in frame}

    events = 0
    rows = 0
    finishers = 0
    volunteers = 0
    countries: set[str] = set()
    first: str | None = None
    last: str | None = None
    winners = 0

    for path in sorted(CACHE.glob("*.json")):
        try:
            record = json.loads(path.read_text())
        except Exception:
            continue
        held = record.get("rows") or []
        if not held:
            continue
        events += 1
        rows += len(held)
        finishers += sum(row.get("finishers") or 0 for row in held)
        volunteers += sum(row.get("volunteers") or 0 for row in held)
        winners += sum(1 for row in held if row.get("male_secs") and row.get("female_secs"))
        c = country.get(record["slug"])
        if c:
            countries.add(str(c))
        dates = [row["date"] for row in held if row.get("date")]
        if dates:
            first = min(first, min(dates)) if first else min(dates)
            last = max(last, max(dates)) if last else max(dates)

    payload = {
        "generated": date.today().isoformat(),
        "frame_events": len(frame),
        "events_with_history": events,
        "saturdays": rows,
        "finishers": finishers,
        "volunteer_roles": volunteers,
        "countries_with_history": len(countries),
        "first_date": first,
        "last_date": last,
        "weeks_with_both_winners": winners,
        "complete": events >= len(frame) * 0.95,
        "note": "Counts come from cached archived event-history pages. An event with no capture is missing, not zero.",
    }
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, indent=1) + "\n")
    PUBLIC.parent.mkdir(parents=True, exist_ok=True)
    shutil.copyfile(OUT, PUBLIC)
    print(json.dumps({k: payload[k] for k in ("frame_events", "events_with_history", "saturdays", "finishers")}, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
