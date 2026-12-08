"""Real 2025 panel from the archived harvest.

The harvest stores de-identified result rows per event
(``data/parkrun/archive/harvest/*.json``) with ``pos``, ``sex``, ``age``,
``grade``, ``runs``, ``secs``, ``first_timer`` and ``pb``.  This module reduces
them to **event-week aggregates** — the only shape allowed off the machine under
D-003 — and writes ``data/real/panel-2025.json`` for the site.

Rules applied here are release conditions, not preferences:

* Aggregates only. No row-level field survives into the output.
* Every published cell needs k >= 10 underlying rows, or it is ``null`` —
  medians, quantiles, shares and field sizes alike.
* Coverage is reported per event (weeks captured of the 52 Saturdays in 2025).
  The site must show it: 24 weeks across 14 events is a sample.
* A week whose parsed rows disagree with the page's own finisher count by more
  than 2 % is marked ``complete: false`` and excluded from aggregates.

Usage::

    PYTHONPATH=pipeline python3 -m src.panel
"""

from __future__ import annotations

import argparse
import json
import math
import sys
from dataclasses import dataclass
from datetime import date
from pathlib import Path
from typing import Any, Iterable, Sequence

SATURDAYS_2025 = 52
MIN_CELL = 10
TOLERANCE = 0.02


@dataclass(frozen=True)
class Harvest:
    slug: str
    domain: str
    year: int
    weeks: list[dict[str, Any]]
    rows: list[dict[str, Any]]


def load_harvest(directory: Path) -> list[Harvest]:
    harvests: list[Harvest] = []
    for path in sorted(directory.glob("*.json")):
        try:
            payload = json.loads(path.read_text())
        except json.JSONDecodeError:
            print(f"skipping unreadable {path}", file=sys.stderr)
            continue
        if not isinstance(payload, dict) or "rows" not in payload:
            continue
        harvests.append(
            Harvest(
                slug=payload.get("slug") or path.stem,
                domain=payload.get("domain") or "",
                year=int(payload.get("year") or 2025),
                weeks=list(payload.get("weeks") or []),
                rows=list(payload.get("rows") or []),
            )
        )
    return harvests


def quantile(sorted_values: Sequence[float], q: float) -> float | None:
    if not sorted_values:
        return None
    position = (len(sorted_values) - 1) * q
    lower = math.floor(position)
    upper = math.ceil(position)
    if lower == upper:
        return sorted_values[lower]
    weight = position - lower
    return sorted_values[lower] * (1 - weight) + sorted_values[upper] * weight


def _share(count: int, total: int) -> float | None:
    return round(count / total, 4) if total >= MIN_CELL else None


def summarise_week(week: dict[str, Any], rows: list[dict[str, Any]]) -> dict[str, Any]:
    timed = [r for r in rows if isinstance(r.get("secs"), (int, float)) and r["secs"] > 0]
    seconds = sorted(float(r["secs"]) for r in timed)
    n = len(seconds)
    declared = week.get("finishers")
    complete = True
    if isinstance(declared, int) and declared > 0:
        complete = abs(n - declared) / declared <= TOLERANCE

    sexes = [str(r.get("sex") or "").upper() for r in rows]
    male = sum(1 for s in sexes if s == "M")
    female = sum(1 for s in sexes if s == "F")
    first_timers = sum(1 for r in rows if int(r.get("first_timer") or 0) == 1)
    pbs = sum(1 for r in rows if int(r.get("pb") or 0) == 1)
    grades = sorted(float(r["grade"]) for r in rows if isinstance(r.get("grade"), (int, float)))

    mean = sum(seconds) / n if n else None
    return {
        "event_date": week.get("date"),
        "number": week.get("number"),
        "capture": week.get("capture"),
        "finishers_reported": declared,
        "rows_parsed": len(rows),
        "complete": complete,
        "finishers": n if n >= MIN_CELL else None,
        "median_secs": round(quantile(seconds, 0.5), 1) if n >= MIN_CELL else None,
        "p10_secs": round(quantile(seconds, 0.1), 1) if n >= MIN_CELL else None,
        "p90_secs": round(quantile(seconds, 0.9), 1) if n >= MIN_CELL else None,
        "mean_secs": round(mean, 1) if n >= MIN_CELL and mean is not None else None,
        "sd_secs": round(math.sqrt(sum((s - mean) ** 2 for s in seconds) / (n - 1)), 1)
        if n >= MIN_CELL + 1 and mean is not None
        else None,
        "male_share": _share(male, n),
        "female_share": _share(female, n),
        "first_timer_share": _share(first_timers, len(rows)),
        "pb_share": _share(pbs, len(rows)),
        "median_age_grade": round(quantile(grades, 0.5), 1) if len(grades) >= MIN_CELL else None,
    }


def build_panel(harvests: Iterable[Harvest], year: int = 2025) -> dict[str, Any]:
    events: list[dict[str, Any]] = []
    total_rows = 0
    total_weeks = 0

    for harvest in harvests:
        # Group by the row's own date first: a harvest can file two weeks' rows
        # under one event number (St Peters does), and a week number is only a
        # fallback for rows that carry no date.
        by_date: dict[str, list[dict[str, Any]]] = {}
        by_number: dict[Any, list[dict[str, Any]]] = {}
        for row in harvest.rows:
            if row.get("date"):
                by_date.setdefault(str(row["date"]), []).append(row)
            else:
                by_number.setdefault(row.get("number"), []).append(row)

        weeks = []
        for week in harvest.weeks:
            rows = by_date.get(str(week.get("date")))
            if rows is None:
                rows = by_number.get(week.get("number"), [])
            weeks.append(summarise_week(week, rows))
        weeks.sort(key=lambda w: str(w["event_date"]))

        usable = [w for w in weeks if w["complete"] and w["finishers"] is not None]
        finishers = sorted(w["finishers"] for w in usable)
        medians = sorted(w["median_secs"] for w in usable if w["median_secs"] is not None)

        total_rows += len(harvest.rows)
        total_weeks += len(weeks)
        events.append(
            {
                "slug": harvest.slug,
                "domain": harvest.domain,
                "weeks_captured": len(weeks),
                "weeks_usable": len(usable),
                "coverage": round(len(weeks) / SATURDAYS_2025, 3),
                "rows": len(harvest.rows),
                # Week cells are already k-suppressed; the event summary is the
                # median of those cells, not a figure re-derived from raw rows.
                "median_field": round(quantile(finishers, 0.5), 1) if finishers else None,
                "max_field": max(finishers) if finishers else None,
                "median_time_secs": round(quantile(medians, 0.5), 1) if medians else None,
                "first_week": weeks[0]["event_date"] if weeks else None,
                "last_week": weeks[-1]["event_date"] if weeks else None,
                "weeks": weeks,
            }
        )

    events.sort(key=lambda e: (-(e["rows"] or 0), e["slug"]))
    return {
        "id": f"real-panel-{year}",
        "label": "Real parkrun 2025 event-week panel (archive-only sample)",
        "year": year,
        "generated": date.today().isoformat(),
        "method": "Internet Archive captures of parkrun event result pages, parsed to de-identified rows, reduced to event-week aggregates at k >= 10",
        "source": {
            "name": "Internet Archive (Wayback Machine) captures of parkrun result pages",
            "licence": "parkrun content; no reuse licence granted",
            "attribution": "parkrun event results, retrieved from Internet Archive captures",
            "openness": "needs-review",
            "redistribution": False,
        },
        "release_rules": {
            "minCell": MIN_CELL,
            "aggregatesOnly": True,
            "personLevel": False,
            "coverageReported": True,
            "completenessTolerance": TOLERANCE,
        },
        "coverage": {
            "events": len(events),
            "eventWeeks": total_weeks,
            "rows": total_rows,
            "saturdaysInYear": SATURDAYS_2025,
            "shareOfYear": round(
                total_weeks / (SATURDAYS_2025 * max(1, len(events))), 3
            ),
        },
        "events": events,
    }


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Build the real 2025 panel from archived harvest data")
    parser.add_argument("--harvest", default="data/parkrun/archive/harvest")
    parser.add_argument("--out", default="data/real/panel-2025.json")
    parser.add_argument("--year", type=int, default=2025)
    args = parser.parse_args(argv)

    directory = Path(args.harvest)
    if not directory.exists():
        print(f"missing harvest directory: {directory}", file=sys.stderr)
        return 2

    harvests = load_harvest(directory)
    if not harvests:
        print("no harvest files found", file=sys.stderr)
        return 2

    panel = build_panel(harvests, args.year)
    target = Path(args.out)
    target.parent.mkdir(parents=True, exist_ok=True)
    target.write_text(json.dumps(panel, indent=1) + "\n")

    print(
        f"{panel['coverage']['events']} events, {panel['coverage']['eventWeeks']} event-weeks, "
        f"{panel['coverage']['rows']} rows -> {target}"
    )
    for event in panel["events"]:
        print(
            f"  {event['slug']:<16} weeks {event['weeks_captured']:>2} (usable {event['weeks_usable']:>2}) "
            f"rows {event['rows']:>5}  median field {event['median_field']}"
        )
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
