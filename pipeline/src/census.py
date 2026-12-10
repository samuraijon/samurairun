"""The multi-year parkrun archive census (D-008).

Three resumable stages, all archive-only:

``cdx``      one prefix query per frame event, one capture per results URL,
             and a terminal verdict for every frame event;
``replay``   exact-timestamp replay of captured result pages, parsed to
             de-identified rows, merged by event and page date;
``weather``  one Open-Meteo request per event with captures, reduced to the
             captured dates and the race window.

State lives in ``data/census/state.json`` so a throttled run resumes rather than
restarts.  Manifests are JSON per event; rows are git-ignored.

Usage::

    PYTHONPATH=pipeline python3 -m src.census --stage cdx --minutes 4
    PYTHONPATH=pipeline python3 -m src.census --stage replay --minutes 4 --max-per-event 3
    PYTHONPATH=pipeline python3 -m src.census --stage weather --minutes 4
"""

from __future__ import annotations

import argparse
import json
import random
import re
import sys
import threading
import time
import urllib.error
import urllib.parse
import urllib.request
from collections import Counter
from concurrent.futures import FIRST_COMPLETED, ThreadPoolExecutor, as_completed, wait
from datetime import date, timedelta
from pathlib import Path
from typing import Any, Callable, Iterable, Sequence

from .harvest import decode_body, parse_page
from .environment import CORE_DAILY, CORE_HOURLY, START_HOUR_BY_TZ, EventSite, _request, build_rows

ROOT = Path(__file__).resolve().parents[2]
FRAME = ROOT / "data" / "parkrun" / "archive" / "parkrun-events-2026-11-24.json"
CENSUS = ROOT / "data" / "census"
MANIFESTS = CENSUS / "manifests"
HISTORY_MANIFESTS = CENSUS / "manifests-history"
HARVEST = CENSUS / "harvest"
STATE = CENSUS / "state.json"
VERDICTS = CENSUS / "verdicts.json"
WEATHER = CENSUS / "weather.jsonl"

CDX = "https://web.archive.org/cdx/search/cdx"
SNAPSHOT = "https://web.archive.org/web/{stamp}id_/{url}"
RESULT_URL = re.compile(r"/results/\d+/?$")


def is_result_url(url: str) -> bool:
    """A numbered results page, not a league/history/index page."""
    return bool(RESULT_URL.search(urllib.parse.urlsplit(url).path))

USER_AGENT = "samurai-run-research/0.4 (archive census; aggregate research)"
YEAR = 2025
# Parkrun's first event was in 2004.  The archive may expose an early page for
# an event that has a much newer capture, so do not throw those years away.
MIN_YEAR = 2004
MAX_YEAR = 2026


# --------------------------------------------------------------------------
# Frame
# --------------------------------------------------------------------------


def sites() -> list[dict[str, Any]]:
    payload = json.loads(FRAME.read_text())
    countries = payload.get("countries") or {}
    out: list[dict[str, Any]] = []
    for feature in payload["events"]["features"]:
        props = feature.get("properties") or {}
        slug = str(props.get("eventname") or "").strip()
        code = str(props.get("countrycode"))
        domain = (countries.get(code) or {}).get("url")
        if not slug or not domain or "junior" in slug:
            continue
        lon, lat = feature["geometry"]["coordinates"]
        out.append(
            {
                "slug": slug,
                "domain": domain,
                "country": code,
                "lat": float(lat),
                "lon": float(lon),
                "name": props.get("EventShortName") or slug,
            }
        )
    out.sort(key=lambda s: s["slug"])
    return out


def country_names() -> dict[str, str]:
    return {
        "3": "Australia",
        "4": "Austria",
        "14": "Canada",
        "23": "Denmark",
        "30": "Finland",
        "32": "Germany",
        "42": "Ireland",
        "44": "Italy",
        "46": "Japan",
        "54": "Lithuania",
        "57": "Malaysia",
        "64": "Netherlands",
        "65": "New Zealand",
        "67": "Norway",
        "74": "Poland",
        "82": "Singapore",
        "85": "South Africa",
        "88": "Sweden",
        "97": "United Kingdom",
        "98": "United States",
    }


# --------------------------------------------------------------------------
# State and HTTP
# --------------------------------------------------------------------------


def load_state() -> dict[str, Any]:
    if STATE.exists():
        return json.loads(STATE.read_text())
    return {"cdx": [], "replay": [], "weather": [], "updated": None}


def save_state(state: dict[str, Any]) -> None:
    state["updated"] = date.today().isoformat()
    STATE.parent.mkdir(parents=True, exist_ok=True)
    STATE.write_text(json.dumps(state, indent=1) + "\n")


def _fetch(url: str, timeout: int = 45, tries: int = 3) -> tuple[int, bytes]:
    """Fetch with bounded exponential backoff and jitter.

    The archive intermittently answers 429/502/503 or drops the connection when
    several CDX scans overlap.  A fixed sleep synchronises retries across
    workers; jitter and a cap keep a burst from turning into a retry storm.
    """
    status, body = 0, b""
    for attempt in range(tries):
        request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        retry_after: float | None = None
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.status, response.read()
        except urllib.error.HTTPError as exc:
            status, body = exc.code, b""
            value = exc.headers.get("Retry-After") if exc.headers else None
            try:
                retry_after = float(value) if value else None
            except ValueError:
                retry_after = None
        except (urllib.error.URLError, TimeoutError, ConnectionError) as exc:
            status, body = 0, str(exc).encode()
        if status == 404:
            return status, body
        # 403 is also used as an archive-side backpressure signal.  A genuine
        # missing record is a 404 or a well-formed empty CDX response.
        if status not in (0, 403, 429, 500, 502, 503, 504) and attempt == 0:
            return status, body
        wait = retry_after if retry_after is not None else min(30.0, 2.5 * (2**attempt))
        time.sleep(wait + random.uniform(0.0, 1.25))
    return status, body


class Pacer:
    """Global minimum interval between outbound requests."""

    def __init__(self, interval: float):
        self.interval = interval
        self.lock = threading.Lock()
        self.last = 0.0

    def wait(self) -> None:
        with self.lock:
            delta = self.interval - (time.monotonic() - self.last)
            if delta > 0:
                time.sleep(delta)
            self.last = time.monotonic()


def run_pool(
    items: Sequence[dict[str, Any]],
    work: Callable[[dict[str, Any]], dict[str, Any] | None],
    *,
    workers: int,
    interval: float,
    minutes: float,
    on_result: Callable[[dict[str, Any]], None] | None = None,
) -> list[dict[str, Any]]:
    pacer = Pacer(interval)
    deadline = time.monotonic() + minutes * 60
    done: list[dict[str, Any]] = []

    def wrapped(item: dict[str, Any]) -> dict[str, Any] | None:
        if time.monotonic() > deadline:
            return None
        pacer.wait()
        try:
            return work(item)
        except Exception as exc:  # recorded, never swallowed
            return {"slug": item["slug"], "status": "error", "detail": str(exc)[:240]}

    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = {pool.submit(wrapped, item): item for item in items}
        for future in as_completed(futures):
            result = future.result()
            if result is not None:
                done.append(result)
                if on_result is not None:
                    on_result(result)
            if time.monotonic() > deadline:
                for pending in futures:
                    pending.cancel()
                break
    return done


# --------------------------------------------------------------------------
# Stage 1 — CDX
# --------------------------------------------------------------------------


def _parse_cdx(text: str, endpoint: str) -> list[dict[str, str]] | None:
    """Parse either a CDX result body or a timemap/cdx row.

    The timemap endpoint uses ``urlkey timestamp original mimetype statuscode
    digest length`` instead of the ordinary ``timestamp original statuscode``
    columns.  Returning rows in one shape lets the caller keep one validation
    path for both endpoints.
    """
    rows: list[dict[str, str]] = []
    for line in text.splitlines():
        parts = line.split()
        if not parts:
            continue
        if endpoint == "timemap":
            if len(parts) < 5 or not parts[1].isdigit() or not parts[4].isdigit():
                continue
            rows.append({"timestamp": parts[1], "url": parts[2], "status": parts[4]})
        else:
            if len(parts) < 3 or not parts[0].isdigit() or not parts[2].isdigit():
                continue
            rows.append({"timestamp": parts[0], "url": parts[1], "status": parts[2]})
    return rows


def cdx_query(
    site: dict[str, Any], year_from: int = YEAR, year_to: int = YEAR, limit: int = 500
) -> dict[str, Any]:
    target = f"{site['domain']}/{site['slug']}/results/*"
    params = urllib.parse.urlencode(
        {
            "url": target,
            "from": str(year_from),
            "to": str(year_to),
            "output": "cdx",
            # Fetch the status column and filter locally.  A server-side
            # statuscode filter makes CDX scan the whole window and routinely
            # takes 45-60 s (or times out); the unfiltered query answers in
            # roughly 1-2 s for most events.
            "fl": "timestamp,original,statuscode",
            "limit": str(limit),
        }
    )
    timemap = urllib.parse.urlencode(
        {"url": target, "from": str(year_from), "to": str(year_to), "limit": str(limit)}
    )
    endpoints = [
        # Timemap answers in well under a second for most events and exposes the
        # same status column.  It is the preferred paced endpoint; a dropped
        # connection falls through to the ordinary CDX shapes.
        ("timemap", f"https://web.archive.org/web/timemap/cdx?{timemap}", 1),
        ("https", f"{CDX}?{params}", 2),
        ("http", f"http://web.archive.org/cdx/search/cdx?{params}", 1),
    ]
    attempts: list[dict[str, Any]] = []
    for name, url, tries in endpoints:
        status, body = _fetch(url, timeout=8, tries=tries)
        text = body.decode("utf-8", "replace")
        offline = "Temporarily Offline" in text or text.lstrip().startswith("<")
        attempts.append({"endpoint": name, "http": status, "bytes": len(body), "offline": offline})
        if status != 200 or offline:
            # A 429/403 from the first endpoint is archive backpressure.  Do
            # not fan out into two more requests that deepen the throttle; the
            # event stays retryable and gets another full round later.
            if name == "timemap" and status in (0, 403, 429, 503):
                break
            continue
        parsed = _parse_cdx(text, name)
        if parsed is None:
            continue
        captures: dict[str, dict[str, str]] = {}
        for row in parsed:
            if row["status"] != "200" or not is_result_url(row["url"]):
                continue
            path = urllib.parse.urlsplit(row["url"]).path
            current = captures.get(path)
            if current is None or row["timestamp"] > current["timestamp"]:
                captures[path] = {
                    "timestamp": row["timestamp"],
                    "url": row["url"],
                    "path": path,
                }
        rows = sorted(captures.values(), key=lambda c: c["timestamp"])
        return {
            "slug": site["slug"],
            "status": "captures" if rows else "no captures",
            "http": status,
            "endpoint": name,
            "captures": rows,
            "attempts": attempts,
            "detail": f"{len(rows)} distinct result URLs via {name}",
        }
    return {
        "slug": site["slug"],
        "status": "unavailable",
        "http": attempts[-1]["http"] if attempts else 0,
        "endpoint": attempts[-1]["endpoint"] if attempts else None,
        "captures": [],
        "attempts": attempts,
        "detail": "; ".join(f"{a['endpoint']}={a['http']}" for a in attempts)[:240],
    }


def spread_order(frame: list[dict[str, Any]]) -> list[dict[str, Any]]:
    """Interleave countries and alternate north/south within each.

    The frame is alphabetical, so an ordinary resume spends its whole budget
    on one country's A-E events.  A spread pass gives every country a turn and
    then samples each country from its southern and northern edges inward.
    """
    groups: dict[str, list[dict[str, Any]]] = {}
    for site in frame:
        groups.setdefault(site["country"], []).append(site)
    for items in groups.values():
        items.sort(key=lambda s: (s["lat"], s["lon"], s["slug"]))
        alternating: list[dict[str, Any]] = []
        low, high = 0, len(items) - 1
        while low <= high:
            alternating.append(items[low])
            low += 1
            if low <= high:
                alternating.append(items[high])
                high -= 1
        items[:] = alternating
    countries = sorted(groups, key=lambda code: (-len(groups[code]), code))
    ordered: list[dict[str, Any]] = []
    for index in range(max((len(items) for items in groups.values()), default=0)):
        for code in countries:
            if index < len(groups[code]):
                ordered.append(groups[code][index])
    return ordered


def stage_cdx(
    minutes: float,
    workers: int,
    interval: float,
    spread: bool = False,
    year_from: int = YEAR,
    year_to: int = YEAR,
    history: bool = False,
    only_captured: bool = False,
    terminal_after: int = 3,
    refresh: bool = False,
) -> None:
    # Four workers is enough to keep the paced queue busy without turning a
    # transient archive throttle into a burst.  The CLI accepts a lower value.
    workers = max(1, min(workers, 4))
    state = load_state()
    state_key = "cdx_history" if history else "cdx"
    manifest_dir = HISTORY_MANIFESTS if history else MANIFESTS
    label = f"history {year_from}-{year_to}" if history else str(year_from)
    # Only a real answer (captures or none) counts as done.  A throttled query is
    # requeued: marking it done would silently turn a rate limit into a verdict.
    prior_state = set(state.get(state_key) or [])
    done: set[str] = set()
    if not refresh:
        for path in manifest_dir.glob("*.json"):
            try:
                manifest = json.loads(path.read_text())
            except json.JSONDecodeError:
                continue
            # Legacy ``unavailable`` manifests were written when the archive
            # connection itself failed.  They are not terminal: a terminal
            # refusal carries ``terminal: true`` and is the only unavailable
            # outcome that should leave the queue.
            if manifest.get("status") in ("captures", "no captures"):
                done.add(manifest["slug"])
            elif manifest.get("status") == "unavailable" and manifest.get("terminal"):
                done.add(manifest["slug"])
    state[state_key] = sorted((prior_state | done) if refresh else done)
    frame = [s for s in sites() if s["slug"] not in done]
    if only_captured:
        captured: set[str] = set()
        for path in MANIFESTS.glob("*.json"):
            payload = json.loads(path.read_text())
            if payload.get("status") == "captures":
                captured.add(payload["slug"])
        frame = [s for s in frame if s["slug"] in captured]
    if spread:
        frame = spread_order(frame)
    print(
        f"cdx[{label}]: {len(frame)} events remaining of {len(state[state_key]) + len(frame)}",
        flush=True,
    )
    if not frame:
        return
    manifest_dir.mkdir(parents=True, exist_ok=True)
    failures_path = CENSUS / ("cdx-history-failures.json" if history else "cdx-failures.json")
    failures: dict[str, dict[str, Any]] = {}
    if failures_path.exists():
        try:
            failures = json.loads(failures_path.read_text())
        except json.JSONDecodeError:
            failures = {}
    lock = threading.Lock()

    def query(site: dict[str, Any]) -> dict[str, Any]:
        return cdx_query(site, year_from=year_from, year_to=year_to)

    def write_manifest(payload: dict[str, Any]) -> None:
        path = manifest_dir / f"{payload['slug']}.json"
        previous: dict[str, Any] = {}
        if path.exists():
            try:
                previous = json.loads(path.read_text())
            except json.JSONDecodeError:
                previous = {}
        captures: dict[tuple[str, str], dict[str, Any]] = {}
        for capture in (previous.get("captures") or []) + (payload.get("captures") or []):
            key = (str(capture.get("timestamp")), str(capture.get("url")))
            captures[key] = capture
        merged_captures = sorted(captures.values(), key=lambda c: c.get("timestamp", ""))
        status = payload.get("status")
        if merged_captures or previous.get("status") == "captures":
            status = "captures"
        # Never replace known weeks/captures with a newer no-captures or a
        # throttled outcome.  This is what makes a refreshed year sweep widen
        # an event instead of shrinking it.
        merged = {
            **previous,
            **payload,
            "captures": merged_captures,
            "status": status,
            "year_from": year_from,
            "year_to": year_to,
        }
        path.write_text(json.dumps(merged, separators=(",", ":")) + "\n")

    def store(result: dict[str, Any]) -> None:
        slug = result["slug"]
        if result.get("status") in ("error", "unavailable"):
            print(f"  {slug}: {result.get('status')} {result.get('detail')}", file=sys.stderr, flush=True)
            with lock:
                previous = failures.get(slug) or {}
                rounds = int(previous.get("rounds") or 0) + 1
                failures[slug] = {
                    "slug": slug,
                    "http": result.get("http"),
                    "detail": result.get("detail"),
                    "attempts": result.get("attempts") or [],
                    "rounds": rounds,
                    "at": date.today().isoformat(),
                }
                # A 429/503 is backpressure, not a missing record.  Retry it on
                # the next pass.  Only after several full rounds of bounded
                # backoff do we record a terminal archive-side refusal.
                if rounds >= max(1, terminal_after):
                    payload = {
                        "slug": slug,
                        "status": "unavailable",
                        "http": result.get("http"),
                        "endpoint": result.get("endpoint"),
                        "captures": [],
                        # Keep the evidence that produced the verdict.
                        "attempts": result.get("attempts") or [],
                        "detail": result.get("detail"),
                        "rounds": rounds,
                        "terminal": True,
                        "terminal_at": date.today().isoformat(),
                    }
                    write_manifest(payload)
                    state[state_key].append(slug)
                    failures.pop(slug, None)
                    if len(state[state_key]) % 10 == 0:
                        save_state(state)
            return
        with lock:
            write_manifest(result)
            state[state_key].append(slug)
            failures.pop(slug, None)
            if len(state[state_key]) % 10 == 0:
                save_state(state)

    results = run_pool(
        frame, query, workers=workers, interval=interval, minutes=minutes, on_result=store
    )
    state[state_key] = sorted(set(state[state_key]))
    save_state(state)
    failures_path.write_text(json.dumps(failures, indent=1) + "\n")
    answered = sum(1 for r in results if r.get("status") in ("captures", "no captures"))
    terminal = sum(1 for r in results if r.get("status") == "unavailable")
    print(
        f"cdx[{label}]: {len(results)} finished this run, {answered} answered, "
        f"{terminal} terminal this run, {len(state[state_key])} total, "
        f"{len(failures)} retryable",
        flush=True,
    )


# --------------------------------------------------------------------------
# Stage 2 — replay
# --------------------------------------------------------------------------


def stage_replay(
    minutes: float, workers: int, interval: float, max_per_event: int, force: bool = False
) -> None:
    """Replay every listed result page, writing each event as it completes.

    A forced pass widens a shallow event to all of its listed captures.  Work is
    streamed per page rather than per event so a timed-out run keeps every event
    that finished; events whose pages were not all reached are simply retried.
    """
    state = load_state()
    frame = {s["slug"]: s for s in sites()}
    HARVEST.mkdir(parents=True, exist_ok=True)

    def held(slug: str) -> dict[str, Any]:
        path = HARVEST / f"{slug}.json"
        if not path.exists():
            return {"slug": slug, "weeks": [], "rows": [], "attempts": []}
        try:
            return json.loads(path.read_text())
        except json.JSONDecodeError:
            return {"slug": slug, "weeks": [], "rows": [], "attempts": []}

    tasks: list[tuple[dict[str, Any], dict[str, Any]]] = []
    expected: dict[str, int] = {}
    state_slugs: set[str] = set()
    # Merge the 2025 manifests with the optional multi-year history pass.  A
    # capture is selected per calendar year first, so widening an event does not
    # simply fetch three consecutive weeks from its newest year.
    merged: dict[str, list[dict[str, Any]]] = {}
    for directory in (MANIFESTS, HISTORY_MANIFESTS):
        if not directory.exists():
            continue
        for path in sorted(directory.glob("*.json")):
            manifest = json.loads(path.read_text())
            if manifest.get("status") != "captures" or not manifest.get("captures"):
                continue
            merged.setdefault(manifest["slug"], []).extend(manifest["captures"])
    for slug, captures in sorted(merged.items()):
        site = frame.get(slug)
        if not site:
            continue
        unique: dict[tuple[str, str], dict[str, Any]] = {}
        for capture in captures:
            if is_result_url(capture.get("url", "")):
                unique[(capture.get("timestamp", ""), capture.get("url", ""))] = capture
        by_timestamp = sorted(unique.values(), key=lambda c: c["timestamp"], reverse=True)
        if max_per_event > 1:
            per_year: dict[str, dict[str, Any]] = {}
            for capture in by_timestamp:
                year = str(capture["timestamp"])[:4]
                per_year.setdefault(year, capture)
            ordered = sorted(per_year.values(), key=lambda c: c["timestamp"], reverse=True)[:max_per_event]
        else:
            ordered = by_timestamp[:max_per_event]
        current = held(slug)
        # A reached page is a verdict even outside 2025; without force, any such
        # event is done.  With force, the event is done only once every listed
        # capture has been attempted at the current limit.
        reached = any(a.get("http") == 200 for a in current.get("attempts") or [])
        attempted = {a.get("timestamp") for a in current.get("attempts") or []}
        if not force:
            # A widening pass adds captures that were not in the earlier
            # manifest.  Replay only those new timestamps; never refetch a page
            # that already has a terminal attempt.
            ordered = [capture for capture in ordered if capture["timestamp"] not in attempted]
            if not ordered:
                if current.get("status") == "captured" or reached:
                    state_slugs.add(slug)
                continue
        elif ordered and all(c["timestamp"] in attempted for c in ordered):
            state_slugs.add(slug)
            continue
        expected[slug] = len(ordered)
        for capture in ordered:
            tasks.append((site, capture))

    state["replay"] = sorted(state_slugs)
    print(
        f"replay: {len(expected)} events / {len(tasks)} pages remaining "
        f"({len(state_slugs)} held)",
        flush=True,
    )
    if not tasks:
        save_state(state)
        return

    stores: dict[str, dict[str, Any]] = {}
    done_pages: Counter[str] = Counter()
    pacer = Pacer(interval)
    deadline = time.monotonic() + minutes * 60
    lock = threading.Lock()

    def fetch_page(item: tuple[dict[str, Any], dict[str, Any]]) -> dict[str, Any] | None:
        site, capture = item
        if time.monotonic() > deadline:
            return None
        pacer.wait()
        url = SNAPSHOT.format(stamp=capture["timestamp"], url=capture["url"])
        status, body = _fetch(url, timeout=25, tries=2)
        if status != 200:
            return {"slug": site["slug"], "capture": capture["timestamp"], "http": status}
        page_date, number, parsed = parse_page(decode_body(body))
        page_year = int(page_date[:4]) if page_date and page_date[:4].isdigit() else None
        if page_year is not None and MIN_YEAR <= page_year <= MAX_YEAR and len(parsed) >= 10:
            return {
                "slug": site["slug"],
                "capture": capture["timestamp"],
                "http": 200,
                "date": page_date,
                "number": number,
                "rows": parsed,
            }
        return {"slug": site["slug"], "capture": capture["timestamp"], "http": 200, "date": None}

    def finish(slug: str) -> None:
        store = stores[slug]
        site = frame[slug]
        # A history pass selects one page per year.  Merge it into the existing
        # harvest instead of replacing it: the earlier 2025 pass may already hold
        # several weeks for this event, and those weeks are data.
        previous = held(slug)
        weeks = {w["date"]: w for w in previous.get("weeks") or []}
        weeks.update({w["date"]: w for w in store["weeks"]})
        rows = list(previous.get("rows") or [])
        seen_rows = {(str(r.get("date")), r.get("pos")) for r in rows}
        for row in store["rows"]:
            key = (str(row.get("date")), row.get("pos"))
            if key not in seen_rows:
                seen_rows.add(key)
                rows.append(row)
        attempts = {a.get("timestamp"): a for a in previous.get("attempts") or []}
        attempts.update({a.get("timestamp"): a for a in store["attempts"]})
        payload = {
            "slug": slug,
            "domain": site["domain"],
            "country": site["country"],
            "year": YEAR,
            "years": sorted({w["date"][:4] for w in weeks.values()}),
            "weeks": sorted(weeks.values(), key=lambda w: w["date"]),
            "rows": rows,
            "attempts": list(attempts.values()),
            "status": "captured" if weeks else "capture unusable",
        }
        (HARVEST / f"{slug}.json").write_text(
            json.dumps(payload, separators=(",", ":")) + "\n"
        )
        if slug not in state["replay"]:
            state["replay"].append(slug)

    with ThreadPoolExecutor(max_workers=workers) as pool:
        futures = {pool.submit(fetch_page, task): task for task in tasks}
        pending = set(futures)
        while pending:
            remaining = deadline - time.monotonic()
            if remaining <= 0:
                for future in pending:
                    future.cancel()
                break
            finished, pending = wait(pending, timeout=min(30.0, remaining), return_when=FIRST_COMPLETED)
            if not finished:
                continue
            with lock:
                for future in finished:
                    result = future.result()
                    if result is None:
                        continue
                    slug = result["slug"]
                    store = stores.setdefault(slug, {"weeks": [], "rows": [], "attempts": [], "dates": set()})
                    store["attempts"].append({"timestamp": result["capture"], "http": result["http"]})
                    if result.get("date") and result["date"] not in store["dates"]:
                        store["dates"].add(result["date"])
                        store["weeks"].append(
                            {
                                "date": result["date"],
                                "number": result.get("number"),
                                "capture": result["capture"],
                                "finishers": len(result["rows"]),
                            }
                        )
                        for row in result["rows"]:
                            store["rows"].append(
                                {**row, "event": slug, "date": result["date"], "number": result.get("number")}
                            )
                    done_pages[slug] += 1
                    if done_pages[slug] >= expected[slug]:
                        finish(slug)
                        save_state(state)
    # Any event whose pages all returned is already written; the rest stay queued.
    for slug, count in done_pages.items():
        if count >= expected[slug] and slug not in state["replay"]:
            finish(slug)
    save_state(state)
    captured = sum(1 for slug in done_pages if stores[slug]["weeks"])
    print(
        f"replay: {len(done_pages)} events finished, {captured} with weeks, "
        f"{len(state['replay'])} total",
        flush=True,
    )


# --------------------------------------------------------------------------
# Stage 3 — weather
# --------------------------------------------------------------------------


def stage_weather(minutes: float, workers: int, interval: float) -> None:
    state = load_state()
    have: set[tuple[str, str]] = set()
    if WEATHER.exists():
        with WEATHER.open() as handle:
            for line in handle:
                try:
                    row = json.loads(line)
                except json.JSONDecodeError:
                    continue
                if row.get("event") and row.get("event_date"):
                    have.add((row["event"], row["event_date"]))
    frame = {s["slug"]: s for s in sites()}
    pending: list[dict[str, Any]] = []
    for path in sorted(HARVEST.glob("*.json")):
        payload = json.loads(path.read_text())
        dates = [w["date"] for w in payload.get("weeks") or []]
        if not dates:
            continue
        slug = payload["slug"]
        if all((slug, day) in have for day in dates):
            continue
        site = frame.get(slug)
        if site:
            pending.append({**site, "dates": dates})
    print(f"weather: {len(pending)} events remaining", flush=True)
    if not pending:
        return

    def work(item: dict[str, Any]) -> dict[str, Any]:
        site = EventSite(slug=item["slug"], name=item["name"], lat=item["lat"], lon=item["lon"])
        rows: list[dict[str, Any]] = []
        for year in sorted({int(day[:4]) for day in item["dates"]}):
            # Ask only for the weeks this event needs, plus eight days of lead-in
            # so the 168-hour antecedent rain windows still have data.  A whole
            # year per event is what made the earlier pass slow and partial.
            year_dates = sorted(day for day in item["dates"] if int(day[:4]) == year)
            first = date.fromisoformat(year_dates[0]) - timedelta(days=8)
            last = date.fromisoformat(year_dates[-1])
            core = _request(
                item["lat"],
                item["lon"],
                first.isoformat(),
                last.isoformat(),
                CORE_HOURLY,
                CORE_DAILY,
            )
            tz = core.get("timezone") or "UTC"
            start_hour = START_HOUR_BY_TZ.get(tz, 9)
            rows.extend(build_rows(site, core, None, start_hour, year, days=set(year_dates)))
        wanted = set(item["dates"])
        return {"slug": item["slug"], "rows": [r for r in rows if r.get("event_date") in wanted]}

    results = run_pool(pending, work, workers=workers, interval=interval, minutes=minutes)
    with WEATHER.open("a") as handle:
        for result in results:
            if result.get("status") == "error":
                continue
            rows = result.get("rows") or []
            if not rows:
                # A request that returns no matching race-window row is not a
                # completed join.  Leave it queued so a later pass retries it
                # rather than silently turning a partial response into a
                # weather_missing week.
                print(f"  {result['slug']}: no matching weather rows, left queued", file=sys.stderr, flush=True)
                continue
            for row in rows:
                handle.write(json.dumps({"event": result["slug"], **row}, separators=(",", ":")) + "\n")
            if result["slug"] not in state["weather"]:
                state["weather"].append(result["slug"])
    save_state(state)
    print(f"weather: {len(results)} events this run, {len(state['weather'])} total", flush=True)


# --------------------------------------------------------------------------
# CLI
# --------------------------------------------------------------------------


def main(argv: Sequence[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="2025 national archive census")
    parser.add_argument("--stage", choices=("cdx", "replay", "weather"), required=True)
    parser.add_argument("--minutes", type=float, default=4.0)
    parser.add_argument("--workers", type=int, default=2)
    parser.add_argument("--interval", type=float, default=0.5)
    parser.add_argument("--max-per-event", type=int, default=3)
    parser.add_argument(
        "--force",
        action="store_true",
        help="replay finished events again, e.g. to widen a shallow pass",
    )
    parser.add_argument(
        "--spread",
        action="store_true",
        help="for cdx, interleave countries and alternate north/south within each",
    )
    parser.add_argument("--year-from", type=int, default=YEAR)
    parser.add_argument("--year-to", type=int, default=YEAR)
    parser.add_argument(
        "--history",
        action="store_true",
        help="write a multi-year CDX pass to manifests-history and cdx_history",
    )
    parser.add_argument(
        "--only-captured",
        action="store_true",
        help="for a history pass, query only events with a capture manifest",
    )
    parser.add_argument(
        "--terminal-after",
        type=int,
        default=3,
        help="rounds of bounded backoff before recording a terminal unavailable verdict",
    )
    parser.add_argument(
        "--refresh",
        action="store_true",
        help="re-query every selected event and merge captures instead of skipping manifests",
    )
    args = parser.parse_args(argv)

    CENSUS.mkdir(parents=True, exist_ok=True)
    if args.stage == "cdx":
        stage_cdx(
            args.minutes,
            args.workers,
            args.interval,
            spread=args.spread,
            year_from=args.year_from,
            year_to=args.year_to,
            history=args.history,
            only_captured=args.only_captured,
            terminal_after=args.terminal_after,
            refresh=args.refresh,
        )
    elif args.stage == "replay":
        stage_replay(
            args.minutes, args.workers, args.interval, args.max_per_event, force=args.force
        )
    else:
        stage_weather(args.minutes, args.workers, args.interval)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
