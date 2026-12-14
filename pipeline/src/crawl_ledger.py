"""Build the crawl ledger, the per-run crawl logs and the finisher-count flags.

Everything here comes from the crawl cache already on disk
(``data/history/cache/*.json`` and ``data/results/cache/*.json``).  No request
is made to the Internet Archive, so this module can run while a crawl runs.

What it writes:

- ``data/crawl_ledger/ledger.csv``: one row per event and address pattern, with
  the newest capture seen, the last run, and the counts of captures found, new,
  parsed and failed (v7 5d, DAT-35).
- ``data/crawl_ledger/conflicts.csv``: every event-date where two finisher
  counts disagree, listed rather than dropped (v7 5d, DAT-34).  Each row says
  which evidence supports the flag.
- ``data/crawl_ledger/summary.json``: totals for the ledger and the flags.
- ``logs/crawl_YYYY-MM-DD.md``: one log per crawl day, from the record times in
  the cache (v7 5d, REP-11).
- ``docs/crawl-ledger.md``: how to read the files, and the limits.

A flag has one of two kinds of evidence:

- ``rows equal markers``: the full-results page parsed every table row, so the
  two sources really do give different finisher counts.
- ``rows short of markers``: the page holds more table rows than the parser
  kept, because `src.harvest.parse_page` skips a row with no time or no
  position.  The difference is a parser shortfall, not yet a disagreement
  between two sources.  It is still flagged, because the week's finisher count
  is short.

The history cache merges captures by date and keeps the newest row, so two
history captures that gave different counts cannot be compared after the fact.
That gap is reported, not hidden.

Usage::

    PYTHONPATH=pipeline python3 -m src.crawl_ledger
"""

from __future__ import annotations

import collections
import csv
import glob
import json
import os
import re
from datetime import datetime, timezone
from pathlib import Path
from typing import Any
from urllib.parse import urlsplit

ROOT = Path(__file__).resolve().parents[2]
HISTORY_CACHE = ROOT / "data" / "history" / "cache"
RESULTS_CACHE = ROOT / "data" / "results" / "cache"
FRAME_JSON = ROOT / "data" / "census" / "events.json"
OUT_DIR = ROOT / "data" / "crawl_ledger"
LOG_DIR = ROOT / "logs"
DOC = ROOT / "docs" / "crawl-ledger.md"

LEDGER = OUT_DIR / "ledger.csv"
CONFLICTS = OUT_DIR / "conflicts.csv"
SUMMARY = OUT_DIR / "summary.json"

HISTORY_PATTERN = "/results/eventhistory/"
WEEKDAYS = ("Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday")
# The rate each crawler is set to, from its module.  The cache does not record
# request times, so this is the configured rate, not a measurement.
RATES = {
    "history": "1 request a second (the module default is 4; the runs used 1)",
    "results": "1 request a second (`RESULTS_RATE`)",
}
ARCHIVE_NOTE = (
    "One archive crawler at a time. Above about two requests a second the "
    "archive refuses connections (tested 12 December, STATUS.md)."
)


def load_frame() -> dict[str, str]:
    frame = json.loads(FRAME_JSON.read_text())
    return {row["slug"]: row.get("country") or "unknown" for row in frame}


def records(folder: Path) -> list[tuple[Path, dict[str, Any]]]:
    out: list[tuple[Path, dict[str, Any]]] = []
    for path in sorted(glob.glob(str(folder / "*.json"))):
        try:
            out.append((Path(path), json.loads(Path(path).read_text())))
        except (OSError, json.JSONDecodeError):
            continue
    return out


def last_run(path: Path, record: dict[str, Any]) -> tuple[str, str]:
    """The date the record was last written, and where that date came from."""
    stamp = record.get("updated")
    if isinstance(stamp, str) and len(stamp) >= 10:
        return stamp[:10], "updated"
    return datetime.fromtimestamp(os.path.getmtime(path), timezone.utc).date().isoformat(), "mtime"


def stamps(entries: list[dict[str, Any]]) -> list[str]:
    return [str(entry.get("capture")) for entry in entries if entry.get("capture")]


DATE_PAGE = re.compile(r"^\d{4}-\d{2}-\d{2}$")
OTHER_PATTERN = "/results/<other page>/"


def path_pattern(url: str, slug: str) -> str:
    """The address pattern, with the event slug and the run number removed."""
    path = urlsplit(url).path or "/"
    prefix = f"/{slug}/"
    if path.startswith(prefix):
        path = path[len(prefix):]
    path = "/" + path.strip("/")
    if path in ("/results", "/results/"):
        return OTHER_PATTERN
    if not path.startswith("/results/"):
        return path
    rest = path[len("/results/"):].strip("/")
    if not rest:
        return OTHER_PATTERN
    first = rest.split("/")[0]
    if first.startswith("latestresults"):
        return "/results/latestresults/"
    if first.isdigit():
        return "/results/<run number>/"
    if first.startswith("weeklyresults"):
        return "/results/weeklyresults/"
    if DATE_PAGE.match(first):
        return "/results/<date>/"
    return OTHER_PATTERN


def history_ledger(
    items: list[tuple[Path, dict[str, Any]]], country: dict[str, str]
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """One ledger row per event: the history page has a single address pattern."""
    ledger: list[dict[str, Any]] = []
    rows_by_event: list[dict[str, Any]] = []
    for path, record in items:
        slug = record.get("slug") or path.stem
        used = record.get("used") or []
        seen = record.get("captures") or []
        found = sorted(set(stamps(used)) | set(stamps(seen)))
        day, basis = last_run(path, record)
        rows = record.get("rows") or []
        ledger.append(
            {
                "source": "history",
                "event": slug,
                "country": country.get(slug, "unknown"),
                "pattern": HISTORY_PATTERN,
                "newest_capture": max(found) if found else "",
                "last_run": day,
                "last_run_basis": basis,
                "found": len(found),
                "new": len(found),
                "parsed": 1 if rows else 0,
                "failed": int(record.get("used_failed") or 0),
                "not_attempted": 0,
                "status": record.get("status") or "unknown",
            }
        )
        for row in rows:
            rows_by_event.append({"event": slug, "record": record, "row": row, "last_run": day})
    return ledger, rows_by_event


def results_ledger(
    items: list[tuple[Path, dict[str, Any]]], country: dict[str, str]
) -> tuple[list[dict[str, Any]], list[dict[str, Any]]]:
    """One ledger row per event and address pattern, from the found and page lists."""
    ledger: list[dict[str, Any]] = []
    pages_by_event: list[dict[str, Any]] = []
    for path, record in items:
        slug = record.get("slug") or path.stem
        day, basis = last_run(path, record)
        pages = [page for page in record.get("pages") or [] if page.get("capture")]
        groups: dict[str, list[dict[str, Any]]] = collections.defaultdict(list)
        for entry in record.get("found") or []:
            groups[path_pattern(entry.get("url") or "", slug)].append(entry)
        # A page can exist for a capture that the found list no longer holds.
        known = {(pattern, entry.get("capture")) for pattern, entries in groups.items() for entry in entries}
        for page in pages:
            pattern = path_pattern(page.get("url") or "", slug)
            if (pattern, page.get("capture")) not in known:
                groups[pattern].append(page)
        for pattern in sorted(groups):
            entries = groups[pattern]
            captures = sorted({str(entry["capture"]) for entry in entries})
            pattern_pages = [
                page for page in pages if path_pattern(page.get("url") or "", slug) == pattern
            ]
            parsed = [page for page in pattern_pages if page.get("verdict") == "parsed"]
            failed = [page for page in pattern_pages if page.get("verdict") != "parsed"]
            ledger.append(
                {
                    "source": "results",
                    "event": slug,
                    "country": country.get(slug, "unknown"),
                    "pattern": pattern,
                    "newest_capture": captures[-1],
                    "last_run": day,
                    "last_run_basis": basis,
                    "found": len(captures),
                    "new": len(captures),
                    "parsed": len(parsed),
                    "failed": len(failed),
                    "not_attempted": len(captures) - len(parsed) - len(failed),
                    "status": record.get("status") or "unknown",
                }
            )
        for page in pages:
            if page.get("verdict") == "parsed" and page.get("date"):
                pages_by_event.append({"event": slug, "page": page, "record": record, "last_run": day})
    return ledger, pages_by_event


def evidence(page: dict[str, Any]) -> str:
    markers = page.get("markers")
    if markers is None:
        return "markers not recorded"
    return "rows equal markers" if int(page.get("rows") or 0) >= int(markers) else "rows short of markers"


def conflict_rows(
    history_rows: list[dict[str, Any]],
    result_pages: list[dict[str, Any]],
    history_items: list[tuple[Path, dict[str, Any]]],
) -> tuple[list[dict[str, Any]], dict[str, int]]:
    """List every event-date where two finisher counts disagree."""
    by_day: dict[tuple[str, str], list[dict[str, Any]]] = collections.defaultdict(list)
    for item in result_pages:
        by_day[(item["event"], item["page"]["date"])].append(item)

    out: list[dict[str, Any]] = []
    merges_agree = 0
    for (slug, when), items in sorted(by_day.items()):
        counts = {int(item["page"]["rows"]) for item in items}
        if len(items) > 1 and len(counts) == 1:
            merges_agree += 1
        if len(counts) > 1:
            items = sorted(items, key=lambda item: int(item["page"]["rows"]))
            low, high = items[0], items[-1]
            out.append(
                {
                    "event": slug,
                    "date": when,
                    "weekday": WEEKDAYS[datetime.fromisoformat(when).weekday()],
                    "kind": "two results pages",
                    "count_a": low["page"]["rows"],
                    "source_a": f"{low['page'].get('url')} @ {low['page']['capture']}",
                    "count_b": high["page"]["rows"],
                    "source_b": f"{high['page'].get('url')} @ {high['page']['capture']}",
                    "evidence": evidence(high["page"]),
                    "last_run": max(low["last_run"], high["last_run"]),
                    "note": "two full-results pages for one Saturday",
                }
            )

    history_by_day: dict[tuple[str, str], dict[str, Any]] = {}
    for item in history_rows:
        if item["row"].get("date"):
            history_by_day[(item["event"], item["row"]["date"])] = item

    for key, item in sorted(history_by_day.items()):
        pages = by_day.get(key)
        if not pages:
            continue
        row = item["row"]
        if row.get("finishers") is None:
            continue
        rows = sorted({int(page["page"]["rows"]) for page in pages})
        if rows == [int(row["finishers"])]:
            continue
        stamp = row.get("capture_timestamp") or "no capture recorded"
        replay = row.get("replay_url") or ""
        other = pages[0]
        kind_evidence = evidence(other["page"])
        out.append(
            {
                "event": key[0],
                "date": key[1],
                "weekday": WEEKDAYS[datetime.fromisoformat(key[1]).weekday()],
                "kind": "history vs full results",
                "count_a": row["finishers"],
                "source_a": f"history page @ {stamp} {replay}".strip(),
                "count_b": "/".join(str(value) for value in rows),
                "source_b": f"{other['page'].get('url')} @ {other['page'].get('capture')}",
                "evidence": kind_evidence,
                "last_run": max(item["last_run"], other["last_run"]),
                "note": "the history page gives the finisher cell; the results page gives parsed rows",
            }
        )
    # Disagreements the history merge itself recorded: a newer capture kept its
    # row, and an older capture gave a different finisher count for that Saturday.
    capture_flags = 0
    for path, record in history_items:
        day, _ = last_run(path, record)
        for entry in record.get("conflicts") or []:
            when = entry.get("date")
            if not when:
                continue
            capture_flags += 1
            out.append(
                {
                    "event": record.get("slug") or path.stem,
                    "date": when,
                    "weekday": WEEKDAYS[datetime.fromisoformat(when).weekday()],
                    "kind": "two history captures",
                    "count_a": entry.get("kept_finishers"),
                    "source_a": f"history page @ {entry.get('kept_capture')}",
                    "count_b": entry.get("other_finishers"),
                    "source_b": f"history page @ {entry.get('other_capture')} {entry.get('other_source_url') or ''}".strip(),
                    "evidence": "both history captures parsed",
                    "last_run": day,
                    "note": "the newer capture kept its row; the older count is listed here, not dropped",
                }
            )
    return out, {
        "duplicates_merged_agreeing": merges_agree,
        "history_flags": sum(1 for row in out if row["kind"] == "history vs full results"),
        "history_capture_flags": capture_flags,
    }


def run_logs(
    ledger: list[dict[str, Any]],
    history_rows: list[dict[str, Any]],
    result_pages: list[dict[str, Any]],
    conflicts: list[dict[str, Any]],
    history_items: list[tuple[Path, dict[str, Any]]],
) -> list[str]:
    """Write one log per crawl day, with the counts the brief asks for."""
    LOG_DIR.mkdir(parents=True, exist_ok=True)
    days = sorted({item["last_run"] for item in ledger})
    written: list[str] = []
    for day in days:
        hist = [item for item in ledger if item["source"] == "history" and item["last_run"] == day]
        res = [item for item in ledger if item["source"] == "results" and item["last_run"] == day]
        hist_rows = [item for item in history_rows if item["last_run"] == day]
        res_pages = [item for item in result_pages if item["last_run"] == day]
        events = {item["event"] for item in hist + res}
        day_conflicts = [row for row in conflicts if row["last_run"] == day]
        new_captures = sum(item["new"] for item in hist + res)
        failed = sum(item["failed"] for item in hist + res)
        not_attempted = sum(item["not_attempted"] for item in res)
        statuses: collections.Counter[str] = collections.Counter()
        for item in hist + res:
            statuses[item["status"]] += 1
        # Duplicates merged on this day: history pages that read more than one
        # capture, and results Saturdays found through more than one page.
        history_multi = sum(
            1
            for path, record in history_items
            if last_run(path, record)[0] == day and len(stamps(record.get("used") or [])) > 1
        )
        per_day: collections.Counter[tuple[str, str]] = collections.Counter()
        for item in res_pages:
            per_day[(item["event"], item["page"]["date"])] += 1
        result_dupes = sum(1 for count in per_day.values() if count > 1)
        paths = []
        if hist:
            paths.append("`data/history/cache/` (one record per event)")
        if res:
            paths.append("`data/results/cache/` (one record per event)")
        short = sum(1 for item in res_pages if evidence(item["page"]) == "rows short of markers")
        lines = [
            f"# Crawl log, {day}",
            "",
            "Built from the cache on disk by `pipeline/src/crawl_ledger.py`. "
            "No request was made to the Internet Archive to write this file.",
            "",
            "## Run",
            "",
            "- Archive hosts: web.archive.org only.",
            f"- Cache written: {', '.join(paths) if paths else 'none'}.",
            f"- Events touched: {len(events)} (history {len(hist)}, full results {len(res)}).",
            "",
            "## New captures and weeks",
            "",
            f"- Captures recorded on this run: {new_captures}.",
            f"- History event-weeks (rows) in records written this day: {len(hist_rows)}.",
            f"- Full-results pages parsed this day: {len(res_pages)}.",
            "",
            "## Merges, conflicts and failures",
            "",
            f"- History pages that read more than one capture (older rows merged by date): {history_multi}.",
            f"- Full-results Saturdays found through more than one page: {result_dupes}.",
            f"- Saturdays with disagreeing finisher counts from this run: {len(day_conflicts)}. "
            "The list is `data/crawl_ledger/conflicts.csv`.",
            f"- Of the pages parsed this day, {short} held more table rows than the parser kept.",
            f"- Failed requests recorded: {failed}.",
            f"- Addresses found but not replayed: {not_attempted}.",
            "",
            "## Status of the records written",
            "",
        ]
        for status, count in sorted(statuses.items()):
            lines.append(f"- `{status}`: {count}")
        if not statuses:
            lines.append("- No record was written on this day.")
        lines += [
            "",
            "## Rate the host allowed",
            "",
            f"- History: {RATES['history']}.",
            f"- Full results: {RATES['results']}.",
            f"- {ARCHIVE_NOTE}",
            "- The cache stores no request times, so this is the configured rate, not a measured one.",
            "",
            "## Not known from the cache",
            "",
            "- Which capture added a row on this run, and which finisher count an older history",
            "  capture gave for the same Saturday. The merge keeps the newest row only.",
            "",
        ]
        target = LOG_DIR / f"crawl_{day}.md"
        target.write_text("\n".join(lines))
        written.append(str(target.relative_to(ROOT)))
    return written


def write_doc(summary: dict[str, Any]) -> None:
    DOC.parent.mkdir(parents=True, exist_ok=True)
    lines = [
        "# Crawl ledger, crawl logs and finisher-count flags",
        "",
        f"Generated {summary['generated']} by `pipeline/src/crawl_ledger.py` from the cache on disk.",
        "No request was made to build it, so it is safe to run while a crawl runs.",
        "",
        "## Files",
        "",
        "| File | One row per | What it holds |",
        "| --- | --- | --- |",
        "| `data/crawl_ledger/ledger.csv` | event and address pattern | newest capture, last run, found, new, parsed, failed, not attempted |",
        "| `data/crawl_ledger/conflicts.csv` | event-date with disagreeing counts | both counts, both sources, the evidence, the run that found it |",
        "| `data/crawl_ledger/summary.json` | run | totals, status counts, limits |",
        "| `logs/crawl_YYYY-MM-DD.md` | crawl day | new captures, new weeks, merges, conflicts, failures, rate |",
        "",
        "## How a record is counted",
        "",
        "- A capture is named by `source_url` plus `capture_timestamp`, as v7 5d asks.",
        "- A Saturday is named by the parsed event number and date.",
        "- `found` counts the distinct captures the CDX index held for that pattern.",
        "- `new` counts the captures recorded on the last run. This is the first ledger,",
        "  so it equals `found`; a later run will count only what is new.",
        "- `parsed` counts pages the parser kept; `failed` counts pages it read but could not",
        "  use; `not_attempted` counts addresses found but not replayed.",
        "",
        "## What the finisher flags show",
        "",
        f"- Flags: {summary['conflict_rows']} event-dates.",
        f"- By evidence: {json.dumps(summary['conflicts_by_evidence'])}.",
        f"- By kind: {json.dumps(summary['conflicts_by_kind'])}.",
        f"- Saturdays found through more than one full-results page that agreed: "
        f"{summary['duplicates_merged_agreeing']}.",
        "",
        "`two history captures` means the history merge found two different finisher counts for one",
        "Saturday. The newer capture kept its row; the older count is listed, not dropped.",
        "",
        "`rows short of markers` means the page held more table rows than the parser kept.",
        "`src.harvest.parse_page` skips a row with no time or no position, so the parsed count",
        "can sit below the finisher cell of the history page. That is a parser shortfall. It is",
        "still flagged, because the week's finisher count is short. Each flag names its evidence",
        "so a reader never confuses the two.",
        "",
        "## Limits",
        "",
    ]
    for item in summary["limits"]:
        lines.append(f"- {item}")
    lines.append("")
    DOC.write_text("\n".join(lines))


def main() -> int:
    country = load_frame()
    history_items = records(HISTORY_CACHE)
    result_items = records(RESULTS_CACHE)
    if not history_items and not result_items:
        print("no cache on disk: run a crawl first")
        return 1

    history_led, history_rows = history_ledger(history_items, country)
    results_led, result_pages = results_ledger(result_items, country)
    ledger = sorted(history_led + results_led, key=lambda row: (row["event"], row["source"], row["pattern"]))
    conflicts, merge_counts = conflict_rows(history_rows, result_pages, history_items)

    OUT_DIR.mkdir(parents=True, exist_ok=True)
    fields = [
        "source", "event", "country", "pattern", "newest_capture", "last_run",
        "last_run_basis", "found", "new", "parsed", "failed", "not_attempted", "status",
    ]
    with LEDGER.open("w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=fields)
        writer.writeheader()
        writer.writerows(ledger)

    conflict_fields = [
        "event", "date", "weekday", "kind", "count_a", "source_a", "count_b", "source_b",
        "evidence", "last_run", "note",
    ]
    with CONFLICTS.open("w", newline="") as handle:
        writer = csv.DictWriter(handle, fieldnames=conflict_fields)
        writer.writeheader()
        writer.writerows(conflicts)

    logs = run_logs(ledger, history_rows, result_pages, conflicts, history_items)

    pages = [page for page in result_pages]
    summary = {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "network": "none: built from data/history/cache and data/results/cache",
        "ledger_rows": len(ledger),
        "ledger_by_source": dict(sorted(collections.Counter(row["source"] for row in ledger).items())),
        "ledger_by_pattern": dict(
            sorted(collections.Counter(f"{row['source']} {row['pattern']}" for row in ledger).items())
        ),
        "ledger_fields": fields,
        "history_records": len(history_items),
        "results_records": len(result_items),
        "history_status": dict(sorted(collections.Counter(r.get("status") for _, r in history_items).items())),
        "results_status": dict(sorted(collections.Counter(r.get("status") for _, r in result_items).items())),
        "captures_found": sum(row["found"] for row in ledger),
        "captures_parsed": sum(row["parsed"] for row in ledger),
        "captures_failed": sum(row["failed"] for row in ledger),
        "conflict_rows": len(conflicts),
        "conflicts_by_kind": dict(sorted(collections.Counter(row["kind"] for row in conflicts).items())),
        "conflicts_by_evidence": dict(sorted(collections.Counter(row["evidence"] for row in conflicts).items())),
        "results_pages_parsed": len(pages),
        "results_pages_short_of_markers": sum(
            1 for page in pages if evidence(page["page"]) == "rows short of markers"
        ),
        **merge_counts,
        "logs": logs,
        "limits": [
            "The history cache keeps only the newest row per date. A disagreement between two history captures is recorded from 14 December 2026 onwards; records written earlier kept no count for the older capture, so their disagreements cannot be recovered.",
            "This is the first ledger, so new equals found; a later run counts only captures added after it.",
            "Most history records have no updated field; their last run comes from the file time.",
            "The cache stores no request times, so the rate is the configured one.",
            "A parsed full-results page can hold fewer rows than the page's own marker count.",
        ],
    }
    SUMMARY.write_text(json.dumps(summary, indent=1) + "\n")
    write_doc(summary)
    print(json.dumps({key: summary[key] for key in (
        "ledger_rows", "ledger_by_source", "ledger_by_pattern", "captures_found",
        "captures_parsed", "captures_failed", "conflict_rows", "conflicts_by_kind",
        "conflicts_by_evidence", "duplicates_merged_agreeing", "results_pages_parsed",
        "results_pages_short_of_markers", "logs",
    )}, indent=1))
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
