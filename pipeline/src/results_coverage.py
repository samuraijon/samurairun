"""Count archived full-results pages found and parsed, by country and year.

Phase 1b asks for the full results pages, not only the history summary. This
module sweeps the frame from 2020 onwards:

1. one CDX query per event for `/results/*` captures (2020 to now);
2. every distinct full-results address is classified: `latestresults` or a
   fixed run page (`/results/N/` or `?runSeqNumber=N`);
3. the newest capture of each address is replayed and parsed with the same
   table parser as the frozen release (`src.harvest.parse_page`);
4. two independent counts are kept for every page: rows from the table parser
   and the number of `Results-table-row` markers in the HTML. A page counts as
   parsed only when the parser returns rows and the marker count is at least as
   large, so a half-rendered capture cannot pass as a full results page.

Every count in `docs/results-coverage.md` comes from the cache. An event with
no capture is missing, not zero. The cache is resumable and one request a
second: the archive refuses a faster crawl. Workers overlap slow and dead
responses while a shared limiter keeps the request start rate at one a second.

A finished walk of an event is stored with status `done`, `no capture` or
`found, none parsed`. `--resume` reuses all three, so a restart after a pause
costs seconds for the events already walked. `cdx failed` and `replay failed`
(a page timed out or answered 429/5xx and nothing parsed) are always tried
again, because a failure is not a result. A `found, none parsed` record with
such a page is also tried again.

Usage::

    PYTHONPATH=pipeline python3 -m src.results_coverage --sample 300 --seed 7
    PYTHONPATH=pipeline python3 -m src.results_coverage          # whole frame
    PYTHONPATH=pipeline python3 -m src.results_coverage --resume --timeout 30
"""

from __future__ import annotations

import argparse
import collections
import json
import random
import re
import statistics
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

from .census import sites
from .harvest import decode_body, parse_page

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "data" / "results" / "cache"
OUT_JSON = ROOT / "data" / "results" / "coverage.json"
OUT_MD = ROOT / "docs" / "results-coverage.md"
FRAME_JSON = ROOT / "data" / "census" / "events.json"

CDX = "https://web.archive.org/cdx/search/cdx"
SNAPSHOT = "https://web.archive.org/web/{stamp}id_/{url}"
UA = "samurai-run-research/0.6 (archive research; aggregate)"
RATE = float(__import__("os").environ.get("RESULTS_RATE", "1"))
FROM = "2020"
MARKER = re.compile(r'class="Results-table-row"')
RUN_PAGE = re.compile(r"/results/(\d+)/?$")
LATEST = re.compile(r"/results/latestresults/?$")


class Limit:
    def __init__(self, per_second: float) -> None:
        self.gap = 1.0 / max(0.1, per_second)
        self.next = 0.0
        self.lock = threading.Lock()

    def wait(self) -> None:
        with self.lock:
            now = time.monotonic()
            slot = max(now, self.next)
            self.next = slot + self.gap
        pause = slot - time.monotonic()
        if pause > 0:
            time.sleep(pause)


LIMIT = Limit(RATE)


def get(url: str, tries: int = 3, timeout: int = 60) -> tuple[int, bytes]:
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
                # v7 5d: an explicit Retry-After sets the wait, not our guess.
                header = exc.headers.get("Retry-After") if exc.headers else None
                delay = 3.0 * (attempt + 1)
                if header and str(header).strip().isdigit():
                    delay = min(float(header), 300.0)
                time.sleep(delay)
                continue
            return status, b""
        except Exception:
            status = 0
            time.sleep(4.0 * (attempt + 1))
    return status, b""


def kind_of(url: str) -> str:
    if LATEST.search(url):
        return "latestresults"
    if RUN_PAGE.search(url) or "runSeqNumber=" in url:
        return "fixed run page"
    return "other"


REUSE = ("done", "no capture", "found, none parsed")
RETRYABLE_HTTP = (0, 429, 500, 502, 503, 504)
MAX_ATTEMPTS = 3  # walks of one event before a transient failure is final


def retryable_page(page: dict[str, Any]) -> bool:
    """A page that failed for a transient reason: timeout, 429 or 5xx."""
    if page.get("verdict") == "http 0":
        return True
    try:
        return int(page.get("http") or 0) in RETRYABLE_HTTP
    except (TypeError, ValueError):
        return False


def _attempts(record: dict[str, Any]) -> int:
    try:
        return max(1, int(record.get("attempts") or 1))
    except (TypeError, ValueError):
        return 1


def is_walked(record: dict[str, Any], resume: bool = True) -> bool:
    """True when a cached record needs no more requests in this frame.

    `done` and `no capture` are final.  `found, none parsed` is final when no
    page failed for a transient reason.  `found, none parsed` with such a page,
    `replay failed` and `cdx failed` are tried again on the next run, up to
    MAX_ATTEMPTS walks; after that the last status stands so the sweep can end.
    Records written before attempts were counted count as one walk.
    """
    if record.get("from") != FROM:
        return False
    status = record.get("status")
    if status in ("done", "no capture"):
        return True
    if not resume:
        return False
    if status in ("cdx failed", "replay failed"):
        return _attempts(record) >= MAX_ATTEMPTS
    if status not in REUSE:
        return False
    if any(retryable_page(page) for page in record.get("pages") or []):
        return _attempts(record) >= MAX_ATTEMPTS
    return True


def _write(path: Path, record: dict[str, Any]) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    tmp = path.with_name(path.name + ".tmp")
    tmp.write_text(json.dumps(record, separators=(",", ":")))
    tmp.replace(path)


def sweep(site: dict[str, Any], per_event: int, resume: bool = False, timeout: int = 60) -> dict[str, Any]:
    """One event: CDX, then replay the newest capture of each address."""
    slug = site["slug"]
    domain = site["domain"]
    path = CACHE / f"{slug}.json"
    record: dict[str, Any] = {
        "slug": slug,
        "country": site.get("country"),
        "from": FROM,
        "found": [],
        "pages": [],
        "status": "no capture",
        "attempts": 1,
        "updated": None,
    }
    if path.exists():
        try:
            prior = json.loads(path.read_text())
            if is_walked(prior, resume):
                return prior
            record = prior
            record["pages"] = []
            record["found"] = list(prior.get("found") or [])
            record["attempts"] = _attempts(prior) + 1
        except Exception:
            pass

    # A re-walk of an event with a known address list reuses it, so a failed or
    # empty index query cannot erase addresses found on an earlier walk.
    found: list[dict[str, str]] = list(record.get("found") or [])
    if not found:
        target = f"https://{domain}/{slug}/results/*"
        query = urllib.parse.urlencode(
            [
                ("url", target),
                ("output", "json"),
                ("from", FROM),
                ("filter", "statuscode:200"),
                ("collapse", "urlkey"),
                ("fl", "timestamp,original"),
                ("limit", "500"),
            ]
        )
        status, body = get(f"{CDX}?{query}")
        if status != 200:
            record["status"] = "cdx failed"
            record["updated"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            _write(path, record)
            return record
        table: list[list[str]] = []
        if body.strip():
            try:
                table = json.loads(body)[1:]
            except json.JSONDecodeError:
                table = []
        found = [
            {"capture": str(row[0]), "url": str(row[1]), "kind": kind_of(str(row[1]))}
            for row in table
        ]
        record["found"] = found
        if not found:
            record["status"] = "no capture"
            record["updated"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
            _write(path, record)
            return record

    # Newest capture per address, newest addresses first, capped per event.
    newest: dict[str, dict[str, str]] = {}
    for item in found:
        held = newest.get(item["url"])
        if not held or item["capture"] > held["capture"]:
            newest[item["url"]] = item
    ordered = sorted(newest.values(), key=lambda item: item["capture"], reverse=True)
    latest_pages = [item for item in ordered if item["kind"] == "latestresults"]
    fixed_pages = [item for item in ordered if item["kind"] == "fixed run page"]
    chosen = (latest_pages[:1] + fixed_pages)[:per_event]

    for item in chosen:
        status, raw = get(SNAPSHOT.format(stamp=item["capture"], url=item["url"]), timeout=timeout)
        page: dict[str, Any] = {**item, "http": status}
        if status != 200 or not raw:
            page["verdict"] = f"http {status}"
            record["pages"].append(page)
            continue
        text = decode_body(raw)
        markers = len(MARKER.findall(text))
        event_date, number, rows = parse_page(text)
        page.update(
            {
                "bytes": len(raw),
                "markers": markers,
                "rows": len(rows),
                "date": event_date,
                "number": number,
            }
        )
        if event_date and rows and markers >= len(rows):
            page["verdict"] = "parsed"
        elif not event_date:
            page["verdict"] = "no date"
        else:
            page["verdict"] = "unusable"
        record["pages"].append(page)

    if any(p.get("verdict") == "parsed" for p in record["pages"]):
        record["status"] = "done"
    elif any(retryable_page(p) for p in record["pages"]) and _attempts(record) < MAX_ATTEMPTS:
        record["status"] = "replay failed"
    else:
        record["status"] = "found, none parsed"
    record["updated"] = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")
    _write(path, record)
    return record


def frame() -> list[dict[str, Any]]:
    """Frame events with the country name, not the numeric country code."""
    name = {row["slug"]: row.get("country") for row in json.loads(FRAME_JSON.read_text())}
    out = sites()
    for site in out:
        site["country"] = name.get(site["slug"]) or site.get("country") or "unknown"
    return out


def missing_slugs() -> list[str]:
    """Frame slugs whose cache record still needs a walk under the resume rules."""
    out: list[str] = []
    for site in frame():
        path = CACHE / f"{site['slug']}.json"
        try:
            record = json.loads(path.read_text())
        except Exception:  # noqa: BLE001
            out.append(site["slug"])
            continue
        if not is_walked(record, resume=True):
            out.append(site["slug"])
    return out


def report() -> int:
    frame_rows = frame()
    country = {row["slug"]: row.get("country") or "unknown" for row in frame_rows}
    records = []
    for path in sorted(CACHE.glob("*.json")):
        try:
            records.append(json.loads(path.read_text()))
        except json.JSONDecodeError:
            continue

    found_by = collections.Counter()      # (country, year) -> distinct addresses
    parsed_by = collections.Counter()     # (country, year) -> parsed pages
    events_by = collections.defaultdict(set)
    finishers_by: dict[tuple[str, int], list[int]] = collections.defaultdict(list)
    kinds = collections.Counter()
    verdicts = collections.Counter()
    for record in records:
        country_name = country.get(record["slug"]) or record.get("country") or "unknown"
        per_address: set[tuple[str, int]] = set()
        for item in record.get("found") or []:
            year = int(item["capture"][:4]) if item["capture"][:4].isdigit() else 0
            per_address.add((item["url"] + item["capture"], year))
            kinds[item.get("kind") or "other"] += 1
        for key in per_address:
            found_by[(country_name, key[1])] += 1
        for page in record.get("pages") or []:
            verdicts[page.get("verdict") or "unknown"] += 1
            if page.get("verdict") != "parsed":
                continue
            year = int(page["date"][:4])
            parsed_by[(country_name, year)] += 1
            events_by[(country_name, year)].add(record["slug"])
            finishers_by[(country_name, year)].append(page["rows"])

    years = sorted({year for _, year in list(found_by) + list(parsed_by)})
    countries = sorted({name for name, _ in list(found_by) + list(parsed_by)})
    grid = []
    for name in countries:
        row = {"country": name, "found": 0, "parsed": 0, "by_year": {}}
        for year in years:
            f = found_by.get((name, year), 0)
            p = parsed_by.get((name, year), 0)
            row["found"] += f
            row["parsed"] += p
            if f or p:
                row["by_year"][str(year)] = {
                    "found": f,
                    "parsed": p,
                    "events": len(events_by.get((name, year), set())),
                    "median_finishers": round(statistics.median(finishers_by[(name, year)]), 1)
                    if finishers_by.get((name, year)) else None,
                }
        grid.append(row)
    grid.sort(key=lambda row: (-row["parsed"], -row["found"], row["country"]))

    sweep_info: dict[str, Any] = {}
    info_path = ROOT / "data" / "results" / "sweep.json"
    if info_path.exists():
        try:
            sweep_info = json.loads(info_path.read_text())
        except json.JSONDecodeError:
            sweep_info = {}

    summary = {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "from": FROM,
        "mode": sweep_info.get("mode", "unknown"),
        "sample": sweep_info.get("sample"),
        "seed": sweep_info.get("seed"),
        "events_swept": len(records),
        "frame_events": len(frame_rows),
        "events_with_capture": sum(1 for record in records if record.get("found")),
        "events_with_parsed": sum(1 for record in records if any(p.get("verdict") == "parsed" for p in record.get("pages") or [])),
        "addresses_found": sum(found_by.values()),
        "pages_parsed": sum(parsed_by.values()),
        "years": years,
        "countries": grid,
        "kinds": dict(kinds),
        "verdicts": dict(verdicts),
        "rate_per_second": RATE,
        "note": "A page is parsed when the table parser returns rows and the page has at least as many table-row markers. A capture is not a parsed week.",
    }
    OUT_JSON.parent.mkdir(parents=True, exist_ok=True)
    OUT_JSON.write_text(json.dumps(summary, indent=1) + "\n")

    md = [
        "# Phase 1b: archived full-results pages",
        "",
        f"Generated {summary['generated']} by `pipeline/src/results_coverage.py`.",
        f"Swept {summary['events_swept']:,} of {summary['frame_events']:,} frame events "
        f"({summary['mode']}, seed {summary['seed']}), captures from {FROM} onwards.",
        "A capture is not a parsed week. A page counts as parsed only when the table parser returns rows and the",
        "`Results-table-row` marker count is at least as large.",
        "",
        "## Headline",
        "",
        f"- {summary['addresses_found']:,} distinct full-results addresses found (newest capture of each).",
        f"- {summary['pages_parsed']:,} pages parsed, across {summary['events_with_parsed']:,} events.",
        f"- Replay verdicts: " + ", ".join(f"{key} {value:,}" for key, value in sorted(verdicts.items())) + ".",
        "",
        "## Found and parsed by year",
        "",
        "Found is by the year of the capture; parsed is by the year of the week on the page.",
        "A 2020 capture can show an older week, so a parsed year before 2020 is not an error.",
        "",
        "| Year | Found (capture year) | Parsed (week year) | Share |",
        "|---|---:|---:|---:|",
    ]
    for year in years:
        f = sum(found_by.get((name, year), 0) for name in countries)
        p = sum(parsed_by.get((name, year), 0) for name in countries)
        share = f"{p / f:.1%}" if f else "-"
        md.append(f"| {year} | {f} | {p} | {share} |")
    md += ["", "## By country and year", "",
           "| Country | Year of week | Found (capture year) | Parsed | Events | Median finishers |", "|---|---:|---:|---:|---:|---:|"]
    for row in grid:
        for year, cell in row["by_year"].items():
            md.append(
                f"| {row['country']} | {year} | {cell['found']} | {cell['parsed']} | "
                f"{cell['events']} | {cell['median_finishers'] if cell['median_finishers'] is not None else '-'} |"
            )
    md += ["", "## Country totals", "",
           "| Country | Found | Parsed | Share |", "|---|---:|---:|---:|"]
    for row in grid:
        share = f"{row['parsed'] / row['found']:.1%}" if row["found"] else "-"
        md.append(f"| {row['country']} | {row['found']} | {row['parsed']} | {share} |")
    md += [
        "",
        "## Limits",
        "",
        "- One CDX query per event, so an address the index does not list is missing, not zero.",
        f"- At most four addresses per event were replayed (one `latestresults` plus fixed run pages).",
        "- Year is the year of the parsed week, not the year of the capture.",
        "- This pass counts and parses; it does not yet write the two-parser `results_weeks.parquet` release.",
        "",
    ]
    OUT_MD.write_text("\n".join(md))
    print(json.dumps({k: summary[k] for k in ("events_swept", "addresses_found", "pages_parsed", "events_with_parsed")}, indent=1))
    return 0


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Phase 1b full-results coverage")
    parser.add_argument("--sample", type=int, default=0)
    parser.add_argument("--seed", type=int, default=7)
    parser.add_argument("--per-event", type=int, default=4)
    parser.add_argument("--report-only", action="store_true")
    parser.add_argument("--log", default="data/results/sweep.log")
    parser.add_argument("--resume", action="store_true",
                        help="reuse events already walked in this frame; cdx failed is retried")
    parser.add_argument("--timeout", type=int, default=60,
                        help="seconds to wait for one replay before a retry")
    parser.add_argument("--workers", type=int, default=1,
                        help="parallel events in flight; the shared limiter keeps the rate")
    args = parser.parse_args(argv)
    if args.report_only:
        return report()

    rows = frame()
    if args.sample:
        rows = sorted(random.Random(args.seed).sample(rows, min(args.sample, len(rows))), key=lambda r: r["slug"])
    (ROOT / "data" / "results" / "sweep.json").write_text(
        json.dumps(
            {
                "mode": "seeded random sample" if args.sample else "whole frame",
                "sample": args.sample,
                "seed": args.seed,
                "per_event": args.per_event,
                "started": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
            },
            indent=1,
        )
        + "\n"
    )
    log_path = ROOT / args.log
    log_path.parent.mkdir(parents=True, exist_ok=True)
    lock = threading.Lock()
    with log_path.open("a") as log:
        log.write(f"\n# run {datetime.now(timezone.utc).isoformat()} sample={args.sample} workers={args.workers}\n")

        def record_line(site: dict[str, Any], record: dict[str, Any]) -> None:
            parsed = sum(1 for page in record.get("pages") or [] if page.get("verdict") == "parsed")
            line = f"{site['slug']:24s} {record['status']:18s} found={len(record.get('found') or []):3d} parsed={parsed:2d}"
            with lock:
                print(line, flush=True)
                log.write(line + "\n")
                log.flush()

        def run_one(site: dict[str, Any]) -> dict[str, Any] | None:
            try:
                record = sweep(site, args.per_event, resume=args.resume, timeout=args.timeout)
            except Exception as exc:  # noqa: BLE001
                with lock:
                    line = f"{site['slug']} failed {str(exc)[:120]}"
                    print(line, flush=True)
                    log.write(line + "\n")
                    log.flush()
                return None
            record_line(site, record)
            return record

        total = len(rows)
        done_count = 0
        with ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
            futures = [pool.submit(run_one, site) for site in rows]
            for _ in as_completed(futures):
                done_count += 1
                if done_count % 25 == 0 or done_count == total:
                    print(f"{done_count}/{total} events done", flush=True)
    return report()


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
