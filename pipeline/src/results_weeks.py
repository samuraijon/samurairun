"""Build the Phase 1b weekly release with two independent parsers.

The sweep in `src.results_coverage` finds and parses archived full-results
pages. This module takes the pages that sweep recorded, replays each one once,
parses it with the regex parser (`src.harvest.parse_page`) and with the DOM
parser (`src.parse_dom.parse_page`), and keeps the week only when both agree on
the finisher count and on the median finish time (v7 DAT-08).

Outputs:

* ``results_weeks.parquet`` — one row per event-week, aggregates only, with the
  six v7 5d provenance fields and both parser versions (v7 DAT-09);
* ``data/results/pages.json`` — one record per replayed page, including the
  pages the two parsers did not agree on, so a disagreement is reported and
  never silently dropped;
* ``docs/results-weeks.md`` — agreement rate, kept weeks and limits.

The row-level file in `data/results/internal_rows.parquet` is de-identified and
stays internal: it is not part of a release (DAT-09).

Pages are replayed one request a second. A 429 or 503 answer is honoured: the
`Retry-After` header sets the wait. The per-page cache makes the pass
resumable; a page already replayed is not fetched again.

Usage::

    PYTHONPATH=pipeline .venv/bin/python -m src.results_weeks
    PYTHONPATH=pipeline python3 -m src.results_weeks --report-only
    PYTHONPATH=pipeline python3 -m src.results_weeks --limit 5 --out /tmp/t.parquet
"""

from __future__ import annotations

import argparse
import collections
import json
import statistics
import time
import urllib.error
import urllib.request
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .harvest import decode_body, parse_page as parse_a
from .parse_dom import PARSER_VERSION as PARSER_B_VERSION
from .parse_dom import parse_page as parse_b
from .results_coverage import FRAME_JSON, SNAPSHOT, UA, Limit, frame

ROOT = Path(__file__).resolve().parents[2]
SWEEP_CACHE = ROOT / "data" / "results" / "cache"
PAGE_CACHE = ROOT / "data" / "results" / "weeks-cache"
OUT_PARQUET = ROOT / "data" / "results" / "results_weeks.parquet"
OUT_ROWS = ROOT / "data" / "results" / "internal_rows.parquet"
OUT_PAGES = ROOT / "data" / "results" / "pages.json"
OUT_MD = ROOT / "docs" / "results-weeks.md"
PARSER_A_VERSION = "results-regex-1.0"  # `harvest.parse_page`, unchanged since the 2025 harvest
RATE = float(__import__("os").environ.get("RESULTS_RATE", "1"))
LIMIT = Limit(RATE)

PROVENANCE = (
    "source_url",
    "capture_timestamp",
    "replay_url",
    "content_hash",
    "fetched_at",
    "parser_version",
)


def get(url: str, tries: int = 4, timeout: int = 90) -> tuple[int, bytes]:
    """Fetch with backoff, and wait as long as a Retry-After header asks."""
    status = 0
    for attempt in range(tries):
        LIMIT.wait()
        request = urllib.request.Request(url, headers={"User-Agent": UA})
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.status, response.read()
        except urllib.error.HTTPError as exc:
            status = exc.code
            if exc.code in (429, 500, 502, 503, 504) and attempt + 1 < tries:
                header = exc.headers.get("Retry-After") if exc.headers else None
                delay = 3.0 * (attempt + 1)
                if header and str(header).strip().isdigit():
                    delay = min(float(header), 300.0)
                time.sleep(delay)
                continue
            return status, b""
        except Exception:  # noqa: BLE001
            status = 0
            time.sleep(4.0 * (attempt + 1))
    return status, b""


def median(rows: list[dict[str, Any]]) -> float | None:
    values = [row["secs"] for row in rows if row.get("secs") is not None]
    return round(float(statistics.median(values)), 1) if values else None


def compare(rows_a: list[dict[str, Any]], rows_b: list[dict[str, Any]]) -> int:
    """Fields that differ between the two parsers, row by row, plus a count gap."""
    mismatches = abs(len(rows_a) - len(rows_b))
    for left, right in zip(rows_a, rows_b):
        mismatches += sum(1 for key in left if left.get(key) != right.get(key))
    return mismatches


def targets() -> list[dict[str, Any]]:
    """Every page the sweep parsed, one record per event and capture."""
    country = {row["slug"]: row.get("country") or "unknown" for row in frame()}
    out: list[dict[str, Any]] = []
    for path in sorted(SWEEP_CACHE.glob("*.json")):
        try:
            record = json.loads(path.read_text())
        except (json.JSONDecodeError, OSError):
            continue
        for page in record.get("pages") or []:
            if page.get("verdict") != "parsed":
                continue
            out.append(
                {
                    "event": record.get("slug"),
                    "country": country.get(record.get("slug")) or record.get("country") or "unknown",
                    "capture": str(page.get("capture")),
                    "url": page.get("url"),
                    "sweep_rows": page.get("rows"),
                    "sweep_date": page.get("date"),
                }
            )
    return out


def replay(item: dict[str, Any]) -> dict[str, Any]:
    key = f"{item['event']}__{item['capture']}.json"
    path = PAGE_CACHE / key
    if path.exists():
        try:
            held = json.loads(path.read_text())
            if held.get("parser_version") == f"{PARSER_A_VERSION}+{PARSER_B_VERSION}":
                return held
        except (json.JSONDecodeError, OSError):
            pass

    replay_url = SNAPSHOT.format(stamp=item["capture"], url=item["url"])
    status, raw = get(replay_url)
    now = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    record: dict[str, Any] = {
        "event": item["event"],
        "country": item["country"],
        "capture": item["capture"],
        "source_url": item["url"],
        "replay_url": replay_url,
        "parser_version": f"{PARSER_A_VERSION}+{PARSER_B_VERSION}",
        "http": status,
        "fetched_at": now,
    }
    if status != 200 or not raw:
        record["verdict"] = f"http {status}"
        path.parent.mkdir(parents=True, exist_ok=True)
        path.write_text(json.dumps(record, separators=(",", ":")))
        return record

    record["content_hash"] = __import__("hashlib").sha256(raw).hexdigest()
    body = decode_body(raw)
    date_a, number_a, rows_a = parse_a(body)
    date_b, number_b, rows_b = parse_b(body)
    record.update(
        {
            "date_a": date_a,
            "date_b": date_b,
            "number_a": number_a,
            "number_b": number_b,
            "rows_a": len(rows_a),
            "rows_b": len(rows_b),
            "median_a": median(rows_a),
            "median_b": median(rows_b),
            "mismatches": compare(rows_a, rows_b),
            "sweep_rows": item.get("sweep_rows"),
        }
    )
    same_count = len(rows_a) == len(rows_b) and len(rows_a) > 0
    same_median = record["median_a"] is not None and record["median_a"] == record["median_b"]
    record["agree"] = bool(same_count and same_median and date_a == date_b and number_a == number_b)
    if not same_count:
        record["verdict"] = "count differs" if len(rows_a) != len(rows_b) else "no rows"
    elif not same_median:
        record["verdict"] = "median differs"
    elif date_a != date_b or number_a != number_b:
        record["verdict"] = "date or number differs"
    else:
        record["verdict"] = "agree"

    if record["agree"]:
        rows = rows_a
        for row in rows:
            row["date"] = date_a
            row["number"] = number_a
            row.update(
                source_url=item["url"],
                capture_timestamp=item["capture"],
                replay_url=replay_url,
                content_hash=record["content_hash"],
                fetched_at=now,
                parser_version=record["parser_version"],
            )
        record["rows"] = rows
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(record, separators=(",", ":")))
    return record


def keep_weeks(records: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """One row per event-date: the newest capture both parsers agree on."""
    best: dict[tuple[str, str], dict[str, Any]] = {}
    for record in records:
        if not record.get("agree"):
            continue
        key = (record["event"], record["date_a"])
        held = best.get(key)
        if not held or record["capture"] > held["capture"]:
            best[key] = record
    weeks = []
    for (event, date), record in sorted(best.items()):
        weeks.append(
            {
                "event": event,
                "country": record["country"],
                "date": date,
                "number": record["number_a"],
                "finishers": record["rows_a"],
                "median_secs": record["median_a"],
                "finishers_a": record["rows_a"],
                "finishers_b": record["rows_b"],
                "median_secs_a": record["median_a"],
                "median_secs_b": record["median_b"],
                "row_mismatches": record["mismatches"],
                **{field: record.get(field) for field in PROVENANCE},
                "parser_version_b": PARSER_B_VERSION,
            }
        )
    return weeks


def main(argv: list[str] | None = None) -> int:
    global PAGE_CACHE  # noqa: PLW0603 - a test pass writes to its own cache
    parser = argparse.ArgumentParser(description="Two-parser Phase 1b release")
    parser.add_argument("--limit", type=int, default=0, help="replay at most N pages")
    parser.add_argument("--report-only", action="store_true")
    parser.add_argument("--cache", default=str(PAGE_CACHE))
    parser.add_argument("--out", default=str(OUT_PARQUET))
    parser.add_argument("--rows", default=str(OUT_ROWS))
    parser.add_argument("--pages", default=str(OUT_PAGES))
    parser.add_argument("--doc", default=str(OUT_MD))
    args = parser.parse_args(argv)

    PAGE_CACHE = Path(args.cache)

    if args.report_only:
        records = []
        for path in sorted(PAGE_CACHE.glob("*.json")):
            try:
                records.append(json.loads(path.read_text()))
            except (json.JSONDecodeError, OSError):
                continue
        if not records:
            print("no replayed pages in the cache; nothing to report")
            return 1
        return write(records, args)

    items = targets()
    if args.limit:
        items = items[: args.limit]
    if not items:
        print("the sweep cache holds no parsed page yet")
        return 1
    records = []
    for done, item in enumerate(items, 1):
        record = replay(item)
        records.append(record)
        print(
            f"{done}/{len(items)} {record['event']:24s} {record['capture']} "
            f"{record.get('verdict', 'failed'):20s} rows {record.get('rows_a')}/{record.get('rows_b')}",
            flush=True,
        )
    return write(records, args)


def write(records: list[dict[str, Any]], args: argparse.Namespace) -> int:
    weeks = keep_weeks(records)
    rows = [
        row
        for record in records
        if record.get("agree")
        for row in (record.get("rows") or [])
    ]
    pages = [
        {key: value for key, value in record.items() if key != "rows"}
        for record in records
    ]
    Path(args.pages).parent.mkdir(parents=True, exist_ok=True)
    Path(args.pages).write_text(json.dumps(pages, indent=1) + "\n")

    if args.out:
        import pandas as pd

        pd.DataFrame(weeks).to_parquet(args.out, index=False)
        if args.rows and rows:
            pd.DataFrame(rows).to_parquet(args.rows, index=False)

    verdicts = collections.Counter(record.get("verdict", "failed") for record in records)
    by_year: dict[str, list[int]] = collections.defaultdict(list)
    for week in weeks:
        by_year[week["date"][:4]].append(week["finishers"])
    country = collections.Counter(week["country"] for week in weeks)
    disagreements = [page for page in pages if page.get("verdict") != "agree"]

    md = [
        "# Phase 1b: the two-parser weekly release",
        "",
        f"Generated {datetime.now(timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')} by `pipeline/src/results_weeks.py`.",
        "",
        "Each page that the sweep parsed is replayed once and read by two independent parsers:",
        f"a regex parser (`{PARSER_A_VERSION}`) and a DOM parser (`{PARSER_B_VERSION}`).",
        "A week is kept only when both agree on the finisher count, the median finish time,",
        "the date and the event number (v7 DAT-08).",
        "",
        "## Headline",
        "",
        f"- {len(records):,} pages replayed.",
        f"- {len(weeks):,} event-weeks kept, across {len({w['event'] for w in weeks}):,} events.",
        f"- Verdicts: " + ", ".join(f"{key} {value:,}" for key, value in sorted(verdicts.items())) + ".",
    ]
    agree = sum(1 for record in records if record.get("agree"))
    if records:
        md.append(f"- Agreement rate: {agree / len(records):.1%} of replayed pages.")
    md += [
        "",
        "## Kept weeks by year of the week",
        "",
        "| Year | Weeks | Median finishers |",
        "|---|---:|---:|",
    ]
    for year in sorted(by_year):
        md.append(
            f"| {year} | {len(by_year[year]):,} | "
            f"{statistics.median(by_year[year]):.0f} |"
        )
    md += ["", "## Kept weeks by country", "", "| Country | Weeks |", "|---|---:|"]
    for name, count in country.most_common():
        md.append(f"| {name} | {count:,} |")
    if disagreements:
        md += [
            "",
            "## Pages the parsers did not agree on",
            "",
            "These pages are excluded from the release, and the reason is recorded.",
            "They are not missing data; they are pages one parser read differently.",
            "",
            "| Event | Capture | Verdict | Rows A | Rows B | Median A | Median B |",
            "|---|---|---|---:|---:|---:|---:|",
        ]
        for page in disagreements[:50]:
            md.append(
                f"| {page['event']} | {page['capture']} | {page.get('verdict')} | "
                f"{page.get('rows_a')} | {page.get('rows_b')} | "
                f"{page.get('median_a')} | {page.get('median_b')} |"
            )
        if len(disagreements) > 50:
            md.append(f"| ... | {len(disagreements) - 50} more | | | | | |")
    md += [
        "",
        "## Limits",
        "",
        "- Only pages the sweep parsed are replayed; pages it found unusable stay out.",
        "- One row per event and date; the newest agreeing capture wins.",
        "- The row-level file `data/results/internal_rows.parquet` is de-identified and stays internal.",
        "- Weeks before 2020 appear only when a 2020-or-later capture showed an older week.",
        "",
    ]
    Path(args.doc).parent.mkdir(parents=True, exist_ok=True)
    Path(args.doc).write_text("\n".join(md))
    print(
        json.dumps(
            {
                "pages": len(records),
                "kept_weeks": len(weeks),
                "events": len({week["event"] for week in weeks}),
                "agreement": agree / len(records) if records else None,
            },
            indent=1,
        )
    )
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
