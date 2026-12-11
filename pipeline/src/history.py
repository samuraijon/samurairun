"""Build the event-history backbone from archived parkrun history pages.

One capture of an event's history page lists every Saturday that event has
held: run number, date, finishers, volunteers and the first male and female
finisher with their times.  This module fetches that page for every event in
the frame, parses every row, and writes one table of event x date.

Names are read only to check the page parsed, then hashed with a local salt.
The salt file is git-ignored and never published; only keys leave this module.

Usage::

    PYTHONPATH=pipeline python3 -m src.history --limit 50
    PYTHONPATH=pipeline python3 -m src.history --report
"""

from __future__ import annotations

import argparse
import concurrent.futures
import hashlib
import html
import json
import re
import secrets
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date, datetime, timedelta
from pathlib import Path
from typing import Any

from .census import sites

ROOT = Path(__file__).resolve().parents[2]
OUT_DIR = ROOT / "data" / "history"
CACHE = OUT_DIR / "cache"
SALT_FILE = OUT_DIR / ".salt"
CSV = OUT_DIR / "history.csv"
SUMMARY = OUT_DIR / "summary.json"
FRAME_JSON = ROOT / "data" / "census" / "events.json"

CDX = "https://web.archive.org/cdx/search/cdx"
UA = "samurai-run-research/0.5 (census of parkrun; archive-only; aggregate research)"
RATE = float(__import__("os").environ.get("HISTORY_RATE", "4"))  # requests a second, all workers


class Limiter:
    """One shared clock, so parallel workers still respect the host rate."""

    def __init__(self, per_second: float) -> None:
        self.gap = 1.0 / max(0.1, per_second)
        self.lock = threading.Lock()
        self.next = 0.0

    def wait(self) -> None:
        with self.lock:
            now = time.monotonic()
            slot = max(now, self.next)
            self.next = slot + self.gap
        pause = slot - time.monotonic()
        if pause > 0:
            time.sleep(pause)


LIMITER = Limiter(RATE)
SUSPENSION = (date(2020, 3, 21), date(2021, 7, 24))
CAPTURES = int(__import__("os").environ.get("HISTORY_CAPTURES", "2"))

TR_RE = re.compile(r"<tr[^>]*Results-table-row(.*?)</tr>", re.S)
ATTR_RE = re.compile(r'data-([a-z]+)="([^"]*)"')
TD_RE = re.compile(r"<td[^>]*>(.*?)</td>", re.S)
TAG_RE = re.compile(r"<[^>]+>")
DATE_DMY = re.compile(r"(\d{1,2})/(\d{1,2})/(\d{4})")
TIME_RE = re.compile(r"\b(\d{1,2}):(\d{2})(?::(\d{2}))?\b")


def text(raw: str) -> str:
    return html.unescape(TAG_RE.sub("", raw)).strip()


def day(raw: str) -> str | None:
    match = DATE_DMY.fullmatch(text(raw))
    if not match:
        return None
    d, m, y = (int(g) for g in match.groups())
    try:
        return date(y, m, d).isoformat()
    except ValueError:
        return None


def seconds(raw: str) -> int | None:
    match = TIME_RE.search(text(raw))
    if not match:
        return None
    a, b, c = match.groups()
    return int(a) * 60 + int(b) if c is None else int(a) * 3600 + int(b) * 60 + int(c)


def number(raw: str | None, low: int = 1, high: int = 100_000) -> int | None:
    if raw is None:
        return None
    raw = text(raw).replace(",", "")
    if not raw.isdigit():
        return None
    value = int(raw)
    return value if low <= value <= high else None


def parse_history(body: str, salt: str) -> list[dict[str, Any]]:
    """Parse history rows from either page generation."""
    rows: list[dict[str, Any]] = []

    for match in TR_RE.finditer(body):
        attrs = dict(ATTR_RE.findall(match.group(1)))
        when = day(attrs.get("date", ""))
        if not when:
            continue
        rows.append(
            {
                "date": when,
                "number": number(attrs.get("parkrun")),
                "finishers": number(attrs.get("finishers")),
                "volunteers": number(attrs.get("volunteers"), 1, 1000),
                "male": key(attrs.get("male"), salt),
                "male_secs": int(attrs["maletime"]) if str(attrs.get("maletime", "")).isdigit() else None,
                "female": key(attrs.get("female"), salt),
                "female_secs": int(attrs["femaletime"]) if str(attrs.get("femaletime", "")).isdigit() else None,
            }
        )
    if rows:
        return rows

    for table in re.finditer(r"<table[^>]*id=[\"']results[\"'][^>]*>(.*?)</table>", body, re.S):
        for row in re.finditer(r"<tr[^>]*>(.*?)</tr>", table.group(1), re.S):
            cells = TD_RE.findall(row.group(1))
            if len(cells) < 7:
                continue
            when = day(cells[1])
            if not when:
                continue
            cells_text = [text(cell) for cell in cells]
            male_at = next((i for i, value in enumerate(cells_text) if TIME_RE.fullmatch(value)), None)
            rows.append(
                {
                    "date": when,
                    "number": number(cells_text[0]),
                    "finishers": number(cells_text[2]),
                    "volunteers": number(cells_text[3], 1, 1000),
                    "male": key(cells_text[male_at - 1], salt) if male_at else None,
                    "male_secs": seconds(cells_text[male_at]) if male_at else None,
                    "female": key(cells_text[male_at + 2], salt) if male_at is not None and len(cells_text) > male_at + 2 else None,
                    "female_secs": seconds(cells_text[male_at + 3]) if male_at is not None and len(cells_text) > male_at + 3 else None,
                }
            )
        if rows:
            break
    return rows


def salt() -> str:
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    if SALT_FILE.exists():
        return SALT_FILE.read_text().strip()
    value = secrets.token_hex(32)
    SALT_FILE.write_text(value + "\n")
    return value


def key(name: str | None, pepper: str) -> str | None:
    if not name:
        return None
    clean = " ".join(text(name).upper().split())
    return hashlib.sha256(f"{pepper}:{clean}".encode()).hexdigest()[:16] if clean else None


def get(url: str, tries: int = 3) -> tuple[int, bytes]:
    last = 0
    for attempt in range(tries):
        LIMITER.wait()
        request = urllib.request.Request(url, headers={"User-Agent": UA})
        try:
            with urllib.request.urlopen(request, timeout=60) as response:
                return 200, response.read()
        except urllib.error.HTTPError as exc:
            last = exc.code
            if exc.code in (429, 503, 502, 504):
                time.sleep(2.0 * (attempt + 1))
                continue
            return exc.code, b""
        except Exception:
            # A refused or reset connection usually means the archive is
            # throttling this address. Back off harder than for a 5xx.
            last = 0
            time.sleep(5.0 * (attempt + 1))
    return last, b""


def captures(domain: str, slug: str) -> tuple[list[tuple[str, str]], str]:
    target = f"https://{domain}/{slug}/results/eventhistory/"
    query = urllib.parse.urlencode(
        [
            ("url", target),
            ("output", "json"),
            ("filter", "statuscode:200"),
            ("fl", "timestamp,original"),
            ("limit", str(CAPTURES)),
            ("sort", "reverse"),
        ]
    )
    status, body = get(f"{CDX}?{query}")
    if status != 200:
        return [], "http"
    if not body.strip() or body.strip() == b"[]":
        return [], "empty"
    try:
        table = json.loads(body)
    except json.JSONDecodeError:
        return [], "http"
    return [(str(row[0]), str(row[1])) for row in table[1:]], "ok"


def fetch_event(site: dict[str, Any], pepper: str, refresh: bool) -> dict[str, Any]:
    slug = site["slug"]
    path = CACHE / f"{slug}.json"
    if path.exists() and not refresh:
        try:
            cached = json.loads(path.read_text())
            # A parsed history is final. A failure is retried on the next run.
            if cached.get("status") == "parsed" and cached.get("rows"):
                return cached
        except Exception:
            pass

    record: dict[str, Any] = {"slug": slug, "status": "no capture", "used": [], "rows": []}
    found, why = captures(site["domain"], slug)
    if why == "http":
        record["status"] = "cdx failed"
        path.write_text(json.dumps(record, separators=(",", ":")))
        return record
    if not found:
        path.write_text(json.dumps(record, separators=(",", ":")))
        return record

    merged: dict[str, dict[str, Any]] = {}
    stable = 0
    for stamp, original in found:
        status, body = get(f"https://web.archive.org/web/{stamp}id_/{original}")
        if status != 200 or not body:
            # Some replays serve better without the raw-id modifier.
            status, body = get(f"https://web.archive.org/web/{stamp}/{original}")
        if status != 200 or not body:
            record["used_failed"] = record.get("used_failed", 0) + 1
            continue
        parsed = parse_history(body.decode("utf-8", "replace"), pepper)
        if not parsed:
            continue
        record["used"].append({"capture": stamp, "url": original, "rows": len(parsed)})
        before = len(merged)
        for row in parsed:
            if row["date"] not in merged:
                merged[row["date"]] = row
        # A complete page ends near its own capture date. If it does, older
        # captures cannot add anything newer, so stop after one read.
        try:
            captured = date(int(stamp[0:4]), int(stamp[4:6]), int(stamp[6:8]))
            newest = date.fromisoformat(max(row["date"] for row in parsed))
            if (captured - newest).days <= 60:
                break
        except Exception:
            pass
        if len(merged) == before:
            stable += 1
        if stable >= 2:
            break

    record["rows"] = [merged[d] for d in sorted(merged)]
    record["status"] = "parsed" if record["rows"] else "no rows"
    path.write_text(json.dumps(record, separators=(",", ":")))
    return record


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Event history backbone")
    parser.add_argument("--offset", type=int, default=0)
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--refresh", action="store_true")
    parser.add_argument("--report", action="store_true")
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--retry-failed", action="store_true")
    args = parser.parse_args(argv)

    CACHE.mkdir(parents=True, exist_ok=True)
    pepper = salt()
    frame = sites()
    country = {row["slug"]: row.get("country") for row in json.loads(FRAME_JSON.read_text())}

    if not args.report:
        subset = frame[args.offset : args.offset + args.limit if args.limit else None]
        if args.retry_failed:
            # Only the events that failed or parsed to nothing. A genuine
            # "no capture" is left alone: the archive has no page for it.
            subset = [
                site
                for site in subset
                if (CACHE / f"{site['slug']}.json").exists()
                and json.loads((CACHE / f"{site['slug']}.json").read_text()).get("status")
                in ("cdx failed", "no rows")
            ]
            print(f"retrying {len(subset)} failed events", flush=True)
        done = 0
        with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
            futures = {pool.submit(fetch_event, site, pepper, args.refresh): site for site in subset}
            for future in concurrent.futures.as_completed(futures):
                site = futures[future]
                done += 1
                try:
                    record = future.result()
                except Exception as exc:  # noqa: BLE001
                    print(f"{done}/{len(subset)} {site['slug']:24s} failed {str(exc)[:80]}", flush=True)
                    continue
                print(
                    f"{done}/{len(subset)} {site['slug']:24s} {record['status']:12s} rows={len(record['rows'])}",
                    flush=True,
                )

    rows_out: list[dict[str, Any]] = []
    by_country: dict[str, dict[str, Any]] = {}
    for site in frame:
        path = CACHE / f"{site['slug']}.json"
        if not path.exists():
            continue
        record = json.loads(path.read_text())
        rows = record.get("rows") or []
        c = country.get(site["slug"]) or site.get("country") or "unknown"
        entry = by_country.setdefault(c, {"events": 0, "parsed": 0, "rows": 0, "expected": 0})
        entry["events"] += 1
        if not rows:
            continue
        entry["parsed"] += 1
        entry["rows"] += len(rows)
        held = {row["date"] for row in rows}
        first, last = min(held), max(held)
        expected = sum(
            1
            for k in range((date.fromisoformat(last) - date.fromisoformat(first)).days + 1)
            if (date.fromisoformat(first) + timedelta(days=k)).weekday() == 5
            and not (SUSPENSION[0] <= date.fromisoformat(first) + timedelta(days=k) <= SUSPENSION[1])
        )
        entry["expected"] += expected
        for row in rows:
            if date.fromisoformat(row["date"]).weekday() != 5:
                continue
            rows_out.append(
                {
                    "event": site["slug"],
                    "country": c,
                    "date": row["date"],
                    "number": row.get("number"),
                    "finishers": row.get("finishers"),
                    "volunteers": row.get("volunteers"),
                    "male_key": row.get("male"),
                    "male_secs": row.get("male_secs"),
                    "female_key": row.get("female"),
                    "female_secs": row.get("female_secs"),
                }
            )

    fieldnames = [
        "event", "country", "date", "number", "finishers", "volunteers",
        "male_key", "male_secs", "female_key", "female_secs",
    ]
    OUT_DIR.mkdir(parents=True, exist_ok=True)
    with CSV.open("w", newline="") as handle:
        writer = __import__("csv").DictWriter(handle, fieldnames=fieldnames)
        writer.writeheader()
        writer.writerows(rows_out)

    cached = [p for p in CACHE.glob("*.json")]
    parsed = sum(1 for p in cached if json.loads(p.read_text()).get("rows"))
    summary = {
        "generated": datetime.now().isoformat(timespec="seconds"),
        "frame_events": len(frame),
        "cached_events": len(cached),
        "parsed_events": parsed,
        "rows": len(rows_out),
        "completeness": round(
            sum(v["rows"] for v in by_country.values()) / max(1, sum(v["expected"] for v in by_country.values())), 4
        ),
        "by_country": dict(sorted(by_country.items())),
        "note": "A Saturday between an event's first and last row with no row is not-held; the page gives no reason. The COVID window is excluded from the expected count.",
    }
    SUMMARY.write_text(json.dumps(summary, indent=1) + "\n")
    print(json.dumps({k: summary[k] for k in ("frame_events", "parsed_events", "rows", "completeness")}, indent=1))
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
