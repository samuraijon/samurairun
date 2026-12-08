"""Extract weekly volunteer counts from archived parkrun event-history pages.

The result page does not list volunteers. The event-history page does: one row
per week with the number of finishers and the number of volunteer roles filled.
This module asks the Internet Archive for the latest event-history capture of
each event that contributes a published week, parses the table, and joins the
counts to the census by event and date.

Only aggregates leave this module. Runner and volunteer names are never read
from the table: the parser takes the numeric data attributes (new pages) or the
first four cells (old pages).

Usage::

    PYTHONPATH=pipeline python3 -m src.volunteers --workers 4
    PYTHONPATH=pipeline python3 -m src.volunteers --offset 90 --limit 90
"""

from __future__ import annotations

import argparse
import concurrent.futures
import html
import json
import re
import urllib.parse
from datetime import date
from pathlib import Path
from typing import Any

from .census import CENSUS, sites
from .harvest import _get, decode_body

HISTORY_CACHE = CENSUS / "eventhistory"
WEEKS = CENSUS / "event-weeks.json"
OUT = CENSUS / "volunteers.json"
SUMMARY = CENSUS / "volunteers-summary.json"

TR_RE = re.compile(r"<tr[^>]*Results-table-row(.*?)</tr>", re.S)
ATTR_RE = re.compile(r'data-([a-z]+)="([^"]*)"')
TD_RE = re.compile(r"<td[^>]*>(.*?)</td>", re.S)
DATE_DMY = re.compile(r"(\d{1,2})/(\d{1,2})/(\d{4})")
DATE_ISO = re.compile(r"(\d{4})-(\d{2})-(\d{2})")
TAG_RE = re.compile(r"<[^>]+>")
VOLUNTEER_MAX = 1000


def _date(raw: str) -> str | None:
    text = html.unescape(TAG_RE.sub("", raw)).strip()
    match = DATE_DMY.fullmatch(text)
    if match:
        day, month, year = (int(g) for g in match.groups())
        try:
            return date(year, month, day).isoformat()
        except ValueError:
            return None
    match = DATE_ISO.fullmatch(text)
    if match:
        return text
    return None


def _int(raw: str, low: int = 0, high: int = 100_000) -> int | None:
    text = html.unescape(TAG_RE.sub("", raw)).strip().replace(",", "")
    if not text.isdigit():
        return None
    value = int(text)
    return value if low <= value <= high else None


def parse_history(body: str) -> list[dict[str, Any]]:
    """Parse numeric event-history rows from either page generation."""
    rows: list[dict[str, Any]] = []

    for match in TR_RE.finditer(body):
        attrs = dict(ATTR_RE.findall(match.group(1)))
        day = _date(attrs.get("date", ""))
        number = _int(attrs.get("parkrun", ""), 1, 10_000)
        finishers = _int(attrs.get("finishers", ""), 1, 10_000)
        volunteers = _int(attrs.get("volunteers", ""), 1, VOLUNTEER_MAX)
        if day and number and finishers and volunteers:
            rows.append({"date": day, "number": number, "finishers": finishers, "volunteers": volunteers})

    if rows:
        return rows

    # Older pages (pre-2018) use a plain sortable table. The first four cells
    # are run, date, runners, volunteers; the next cells hold named first
    # finishers and are deliberately ignored.
    for table in re.finditer(r"<table[^>]*id=[\"']results[\"'][^>]*>(.*?)</table>", body, re.S):
        for row in re.finditer(r"<tr[^>]*>(.*?)</tr>", table.group(1), re.S):
            cells = TD_RE.findall(row.group(1))
            if len(cells) < 4:
                continue
            day = _date(cells[1])
            number = _int(cells[0], 1, 10_000)
            finishers = _int(cells[2], 1, 10_000)
            volunteers = _int(cells[3], 1, VOLUNTEER_MAX)
            if day and number and finishers and volunteers:
                rows.append({"date": day, "number": number, "finishers": finishers, "volunteers": volunteers})
        if rows:
            break
    return rows


def captured_events() -> list[dict[str, Any]]:
    published = {row["event"] for row in json.loads(WEEKS.read_text())}
    return [site for site in sites() if site["slug"] in published]


def latest_history(domain: str, slug: str) -> tuple[str, str] | None:
    target = f"https://{domain}/{slug}/results/eventhistory/"
    query = urllib.parse.urlencode(
        {
            "url": target,
            "output": "json",
            "filter": "statuscode:200",
            "limit": "1",
            "sort": "reverse",
            "fl": "timestamp,original",
        }
    )
    status, body = _get(f"https://web.archive.org/cdx/search/cdx?{query}")
    if status != 200 or not body.strip() or body.strip() == b"[]":
        return None
    try:
        table = json.loads(body)
    except json.JSONDecodeError:
        return None
    if len(table) < 2:
        return None
    return str(table[1][0]), str(table[1][1])


def one(site: dict[str, Any], refresh: bool) -> dict[str, Any]:
    slug = site["slug"]
    cache = HISTORY_CACHE / f"{slug}.json"
    if cache.exists() and not refresh:
        try:
            return json.loads(cache.read_text())
        except Exception:
            pass

    found = latest_history(site["domain"], slug)
    record: dict[str, Any] = {
        "slug": slug,
        "status": "no captures",
        "capture": None,
        "url": None,
        "rows": [],
        "error": None,
    }
    if not found:
        cache.write_text(json.dumps(record, separators=(",", ":")) + "\n")
        return record

    stamp, original = found
    record["capture"] = stamp
    record["url"] = original
    status, body = _get(f"https://web.archive.org/web/{stamp}id_/{original}")
    if status != 200 or not body:
        record["status"] = "fetch failed"
        record["error"] = f"HTTP {status}"
        cache.write_text(json.dumps(record, separators=(",", ":")) + "\n")
        return record

    try:
        parsed = parse_history(decode_body(body))
    except Exception as exc:  # noqa: BLE001
        record["status"] = "parse failed"
        record["error"] = str(exc)[:200]
        cache.write_text(json.dumps(record, separators=(",", ":")) + "\n")
        return record

    record["rows"] = parsed
    record["status"] = "parsed" if parsed else "no rows"
    cache.write_text(json.dumps(record, separators=(",", ":")) + "\n")
    return record


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Extract archived weekly volunteer counts")
    parser.add_argument("--offset", type=int, default=0)
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--workers", type=int, default=3)
    parser.add_argument("--refresh", action="store_true")
    args = parser.parse_args(argv)

    HISTORY_CACHE.mkdir(parents=True, exist_ok=True)
    events = captured_events()
    subset = events[args.offset : args.offset + args.limit if args.limit else None]

    def run(site: dict[str, Any]) -> tuple[str, dict[str, Any]]:
        return site["slug"], one(site, args.refresh)

    results: dict[str, dict[str, Any]] = {}
    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        for slug, record in pool.map(run, subset):
            results[slug] = record
            print(f"{slug:24s} {record['status']:12s} rows={len(record.get('rows') or [])}", flush=True)

    # Merge every cached event, not only this batch.
    records = []
    for path in sorted(HISTORY_CACHE.glob("*.json")):
        try:
            records.append(json.loads(path.read_text()))
        except Exception:
            continue
    by_event = {row["slug"]: row for row in records}

    weeks = json.loads(WEEKS.read_text())
    matched: dict[str, dict[str, Any]] = {}
    event_summary: dict[str, dict[str, Any]] = {}
    for slug, record in by_event.items():
        lookup = {row["date"]: row for row in record.get("rows") or []}
        hits = 0
        for week in weeks:
            if week["event"] != slug:
                continue
            row = lookup.get(week["date"])
            if not row:
                continue
            # The same event-week must agree on finishers. A mismatch means the
            # page was read wrongly or the date is wrong; do not join it.
            if abs(row["finishers"] - week["finishers"]) / max(1, week["finishers"]) > 0.02:
                continue
            key = f"{slug}|{week['date']}"
            matched[key] = {
                "event": slug,
                "date": week["date"],
                "volunteers": row["volunteers"],
                "finishers": week["finishers"],
                "number": row["number"],
                "capture": record.get("capture"),
                "source": f"https://web.archive.org/web/{record.get('capture')}id_/{record.get('url')}",
                "original": record.get("url"),
            }
            hits += 1
        history = record.get("rows") or []
        event_summary[slug] = {
            "status": record.get("status"),
            "capture": record.get("capture"),
            "url": record.get("url"),
            "history_rows": len(history),
            "history_first_date": min((row["date"] for row in history), default=None),
            "history_last_date": max((row["date"] for row in history), default=None),
            "history_volunteer_roles": sum(row["volunteers"] for row in history),
            "weeks_matched": hits,
        }

    role_total = sum(row["volunteers"] for row in matched.values())
    summary = {
        "generated": date.today().isoformat(),
        "source": "Internet Archive captures of parkrun event-history pages",
        "events_with_published_weeks": len(events),
        "events_with_history_capture": sum(1 for e in event_summary.values() if e["history_rows"]),
        "published_weeks": len(weeks),
        "weeks_with_volunteers": len(matched),
        "coverage": round(len(matched) / len(weeks), 4) if weeks else 0,
        "volunteer_roles_in_matched_weeks": role_total,
        "history_volunteer_roles_all_events": sum(
            event.get("history_volunteer_roles", 0) for event in event_summary.values()
        ),
        "median_volunteers": sorted(row["volunteers"] for row in matched.values())[len(matched) // 2] if matched else None,
        "note": "Weekly volunteer counts come from the archived event-history table. Weeks without an archived history page stay missing; they are not estimated.",
    }
    OUT.write_text(
        json.dumps(
            {"summary": summary, "events": event_summary, "weeks": matched},
            indent=1,
        )
        + "\n"
    )
    SUMMARY.write_text(json.dumps(summary, indent=1) + "\n")
    print(json.dumps(summary, indent=1))
    print(f"wrote {OUT} and {SUMMARY}")
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
