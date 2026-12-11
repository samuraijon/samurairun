"""Bounded Internet Archive harvest of parkrun results pages.

This is the executable half of posture B (``docs/plan.md`` §15.2, decision
D-005).  It never contacts a parkrun host: it asks the Wayback CDX index what
2025 result pages exist for a named set of events, replays those captures, and
parses the rows.

Every target ends with a verdict, written to
``data/parkrun/archive/harvest-2025-verdicts.json``:

* ``captured``            — page replayed and parsed into rows;
* ``no captures``         — CDX holds no 2025 result page for the event;
* ``capture unusable``    — replayed, but no results table or no parsable rows;
* ``fetch failed``        — archive did not return the page (with the status).

Rows are de-identified on the way in: name and club are dropped, and a salted
hash of the name is kept only so a row can be de-duplicated.

Usage::

    PYTHONPATH=pipeline python3 -m src.harvest --events bushy,reading \
        --year 2025 --max-per-event 40
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import html as htmlmod
import json
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path
from typing import Any, Iterable, Sequence

USER_AGENT = "samurai-run-research/0.3 (archive harvest; aggregate research)"
SALT = "samurai-run-2025"
CDX = "http://web.archive.org/cdx/search/cdx"
SNAPSHOT = "https://web.archive.org/web/{stamp}id_/{url}"

ROW_RE = re.compile(r'<tr class="Results-table-row"(.*?)</tr>', re.S)
ATTR_RE = re.compile(r'data-([a-z]+)="([^"]*)"')
TIME_RE = re.compile(r'Results-table-td--time.*?<div class="compact">\s*([^<]+?)\s*</div>', re.S)
DATE_RE = re.compile(r'format-date">(\d{2})/(\d{2})/(\d{4})<')
NUMBER_RE = re.compile(r'<span>#(\d+)</span>')


def _get(url: str, timeout: int = 120, tries: int = 4) -> tuple[int, bytes]:
    """Fetch with backoff. The archive throttles bursts, which surfaces as 0/429/5xx."""
    status, body = 0, b""
    for attempt in range(tries):
        req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
        try:
            with urllib.request.urlopen(req, timeout=timeout) as response:
                return response.status, response.read()
        except urllib.error.HTTPError as exc:
            status, body = exc.code, b""
        except (urllib.error.URLError, TimeoutError) as exc:
            status, body = 0, str(exc).encode()
        if status == 404:
            return status, body
        if status not in (0, 429, 500, 502, 503, 504) and attempt == 0:
            return status, body
        time.sleep(5 * (attempt + 1))
    return status, body


def parse_time(raw: str) -> int | None:
    text = htmlmod.unescape(re.sub(r"<[^>]+>", "", raw)).strip()
    match = re.fullmatch(r"(\d{1,2}):(\d{2}):(\d{2})", text)
    if match:
        h, m, s = (int(g) for g in match.groups())
        return h * 3600 + m * 60 + s
    match = re.fullmatch(r"(\d{1,3}):(\d{2})", text)
    if match:
        m, s = (int(g) for g in match.groups())
        return m * 60 + s
    return None


def decode_body(body: bytes) -> str:
    """The archive replays some captures with Content-Encoding: gzip left on."""
    if body[:2] == b"\x1f\x8b":
        try:
            body = gzip.decompress(body)
        except OSError:
            pass
    return body.decode("utf-8", "replace")


#: The achievement column is localised.  A Dutch page says "Nieuwe loper!"
#: and "Nieuw PR!", a Danish page "Første gang!", a Japanese page "初参加!" and
#: "自己ベスト!".  Reading only the English words left 25 event-weeks with no
#: personal best and no first timer at all, which is impossible.
FIRST_TIMER_MARKERS = (
    "first timer",
    "first time",
    "nieuwe loper",
    "nieuw lid",
    "første gang",
    "första gång",
    "初参加",
    "erste mal",
    "neuling",
    "debiut",
    "ensimmäinen",
    "première",
    "primer",
)
PB_MARKERS = (
    "pb",
    " pr",
    "personal best",
    "record",
    "rekord",
    "bestzeit",
    "best",
    "ベスト",
)


def _is_first_timer(achievement: str) -> bool:
    return any(marker in achievement for marker in FIRST_TIMER_MARKERS)


def _is_pb(achievement: str) -> bool:
    return any(marker in achievement for marker in PB_MARKERS)


def parse_page(body: str) -> tuple[str | None, int | None, list[dict[str, Any]]]:
    """Return (event_date, event_number, rows) for one results page."""
    date_match = DATE_RE.search(body)
    event_date = None
    if date_match:
        day, month, year = (int(g) for g in date_match.groups())
        event_date = date(day=day, month=month, year=year).isoformat()
    number_match = NUMBER_RE.search(body)
    number = int(number_match.group(1)) if number_match else None

    rows: list[dict[str, Any]] = []
    for match in ROW_RE.finditer(body):
        chunk = match.group(1)
        attrs = dict(ATTR_RE.findall(chunk))
        time_match = TIME_RE.search(chunk)
        secs = parse_time(time_match.group(1)) if time_match else None
        name = attrs.get("name", "").strip()
        achievement = attrs.get("achievement", "").lower()
        try:
            position = int(attrs.get("position", ""))
        except ValueError:
            position = None
        if secs is None or position is None:
            continue
        rows.append(
            {
                "k": hashlib.sha256(f"{SALT}:{name}".encode()).hexdigest()[:16],
                "pos": position,
                "sex": (attrs.get("gender") or "")[:1].upper(),
                "age": attrs.get("agegroup") or "",
                "grade": float(attrs["agegrade"]) if attrs.get("agegrade") else None,
                "runs": int(attrs["runs"]) if attrs.get("runs", "").isdigit() else None,
                "secs": secs,
                "first_timer": 1 if _is_first_timer(achievement) else 0,
                "pb": 0 if _is_first_timer(achievement) else int(_is_pb(achievement)),
            }
        )
    return event_date, number, rows


def cdx_weeks(domain: str, slug: str, year: int, limit: int) -> list[tuple[str, str]]:
    """Return (timestamp, original_url) for 2025 result pages, newest capture each."""
    query = urllib.parse.urlencode(
        {
            "url": f"{domain}/{slug}/results/*",
            "output": "json",
            "from": str(year),
            "to": str(year),
            "filter": "statuscode:200",
            "collapse": "urlkey",
            "limit": str(limit),
            "fl": "timestamp,original",
        }
    )
    status, body = _get(f"{CDX}?{query}")
    if status != 200 or not body:
        return []
    try:
        table = json.loads(body)
    except json.JSONDecodeError:
        return []
    out: list[tuple[str, str]] = []
    for row in table[1:]:
        stamp, original = row[0], row[1]
        if re.search(r"/results/\d+/?$", original):
            out.append((stamp, original))
    out.sort(key=lambda r: int(re.search(r"/results/(\d+)/?$", r[1]).group(1)))
    return out


def harvest_event(
    slug: str,
    domain: str,
    year: int,
    max_per_event: int,
    spacing: float,
    existing: dict[str, Any] | None,
) -> tuple[dict[str, Any], dict[str, Any]]:
    held_weeks = list((existing or {}).get("weeks") or [])
    # Drop anything outside the target year that an earlier pass let through.
    kept_dates = {w["date"] for w in held_weeks if str(w.get("date", "")).startswith(str(year))}
    weeks = [w for w in held_weeks if w.get("date") in kept_dates]
    held_numbers = {w.get("number") for w in weeks}
    rows = [
        r for r in ((existing or {}).get("rows") or [])
        if r.get("date") in kept_dates and r.get("number") in held_numbers
    ]
    seen_dates = {w.get("date") for w in weeks}
    seen_numbers = {w.get("number") for w in weeks}
    verdict = {"slug": slug, "domain": domain, "attempts": [], "status": "no captures"}

    candidates = cdx_weeks(domain, slug, year, max_per_event * 4)
    if not candidates:
        verdict["status"] = "no captures"
        verdict["detail"] = f"CDX holds no {year} /results/ capture for {domain}/{slug}"
        return {"slug": slug, "domain": domain, "year": year, "weeks": weeks, "rows": rows}, verdict

    taken = 0
    for stamp, original in candidates:
        if taken >= max_per_event:
            break
        attempt: dict[str, Any] = {"capture": stamp, "url": original}
        status, body = _get(SNAPSHOT.format(stamp=stamp, url=original))
        if status != 200 or not body:
            attempt.update(verdict="fetch failed", status=status)
            verdict["attempts"].append(attempt)
            continue
        event_date, number, parsed = parse_page(decode_body(body))
        attempt["date"] = event_date
        attempt["number"] = number
        attempt["rows"] = len(parsed)
        if not event_date or not parsed:
            attempt["verdict"] = "capture unusable"
            verdict["attempts"].append(attempt)
            time.sleep(spacing)
            continue
        if not event_date.startswith(str(year)):
            attempt["verdict"] = "capture out of year"
            verdict["attempts"].append(attempt)
            time.sleep(spacing)
            continue
        if event_date in seen_dates or (number is not None and number in seen_numbers):
            attempt["verdict"] = "duplicate of held week"
            verdict["attempts"].append(attempt)
            time.sleep(spacing)
            continue

        for row in parsed:
            row.update({"event": slug, "number": number, "date": event_date})
        weeks.append(
            {
                "number": number,
                "date": event_date,
                "capture": stamp,
                "finishers": len(parsed),
                "via": "cdx-sweep",
            }
        )
        rows.extend(parsed)
        seen_dates.add(event_date)
        seen_numbers.add(number)
        attempt["verdict"] = "captured"
        verdict["attempts"].append(attempt)
        taken += 1
        time.sleep(spacing)

    verdict["weeks_held"] = len(weeks)
    if taken:
        verdict["status"] = "captured"
        verdict["detail"] = f"{taken} new week(s) added; {len(weeks)} held"
    elif weeks:
        verdict["status"] = "captured"
        verdict["detail"] = f"{len(weeks)} week(s) already held; no new capture this pass"
    elif verdict["attempts"]:
        verdict["status"] = "no new weeks"
        verdict["detail"] = "every candidate was a duplicate, unusable, or failed"
    weeks.sort(key=lambda w: str(w["date"]))
    return {"slug": slug, "domain": domain, "year": year, "weeks": weeks, "rows": rows}, verdict


def finalise_verdicts(harvest_dir: Path, verdict_path: Path) -> int:
    """Recompute ``weeks_held`` and status from the harvest files, no network."""
    payload = json.loads(verdict_path.read_text())
    for verdict in payload["events"]:
        path = harvest_dir / f"{verdict['slug']}.json"
        weeks = 0
        if path.exists():
            weeks = len(json.loads(path.read_text()).get("weeks") or [])
        verdict["weeks_held"] = weeks
        if weeks and verdict["status"] in ("no new weeks", "captured"):
            verdict["status"] = "captured"
            if "held" not in verdict.get("detail", ""):
                verdict["detail"] = f"{weeks} week(s) held; no new capture in the final pass"
        elif weeks and verdict["status"] == "no captures":
            # CDX holds no numbered 2025 page, but an earlier availability
            # capture is still a captured week: the verdict must not deny it.
            verdict["status"] = "captured"
            verdict["detail"] = (
                f"{weeks} week(s) held from an earlier availability capture; "
                "CDX holds no numbered 2025 results page"
            )
    verdict_path.write_text(json.dumps(payload, indent=1) + "\n")
    return 0


def main(argv: Sequence[str] | None = None) -> int:
    parser0 = argparse.ArgumentParser(add_help=False)
    parser0.add_argument("--finalise-only", action="store_true")
    parser0.add_argument("--harvest", default="data/parkrun/archive/harvest")
    parser0.add_argument("--verdicts", default="data/parkrun/archive/harvest-2025-verdicts.json")
    pre, _ = parser0.parse_known_args(argv)
    if pre.finalise_only:
        return finalise_verdicts(Path(pre.harvest), Path(pre.verdicts))

    parser = argparse.ArgumentParser(description="Bounded Wayback harvest of parkrun results")
    parser.add_argument("--events", required=True, help="comma-separated slugs")
    parser.add_argument("--year", type=int, default=2025)
    parser.add_argument("--max-per-event", type=int, default=40)
    parser.add_argument("--spacing", type=float, default=0.8)
    parser.add_argument("--harvest", default="data/parkrun/archive/harvest")
    parser.add_argument("--verdicts", default="data/parkrun/archive/harvest-2025-verdicts.json")
    args = parser.parse_args(argv)

    harvest_dir = Path(args.harvest)
    harvest_dir.mkdir(parents=True, exist_ok=True)

    domains: dict[str, str] = {}
    for path in harvest_dir.glob("*.json"):
        try:
            payload = json.loads(path.read_text())
        except json.JSONDecodeError:
            continue
        if payload.get("slug") and payload.get("domain"):
            domains[payload["slug"]] = payload["domain"]

    verdicts: list[dict[str, Any]] = []
    for slug in [s.strip() for s in args.events.split(",") if s.strip()]:
        domain = domains.get(slug)
        if not domain:
            verdicts.append({"slug": slug, "status": "no domain", "detail": "event not in the held harvest", "attempts": []})
            print(f"{slug}: no domain on file", file=sys.stderr)
            continue
        path = harvest_dir / f"{slug}.json"
        existing = json.loads(path.read_text()) if path.exists() else None
        payload, verdict = harvest_event(slug, domain, args.year, args.max_per_event, args.spacing, existing)
        path.write_text(json.dumps(payload, separators=(",", ":")) + "\n")
        verdicts.append(verdict)
        print(f"{slug:<16} {verdict['status']:<14} weeks={len(payload['weeks']):>2} {verdict.get('detail','')}")

    # Merge with any earlier pass so a targeted re-run cannot erase the record
    # for targets it did not touch.
    previous: list[dict[str, Any]] = []
    verdict_path = Path(args.verdicts)
    if verdict_path.exists():
        try:
            previous = json.loads(verdict_path.read_text()).get("events", [])
        except json.JSONDecodeError:
            previous = []
    fresh = {v["slug"] for v in verdicts}
    merged = [v for v in previous if v.get("slug") not in fresh] + verdicts
    merged.sort(key=lambda v: v["slug"])

    verdict_path.write_text(
        json.dumps(
            {
                "generated": date.today().isoformat(),
                "year": args.year,
                "method": "CDX enumeration of /results/ captures, exact-timestamp replay (id_), table parse; names hashed and discarded",
                "bounds": {"maxPerEvent": args.max_per_event, "spacingSeconds": args.spacing},
                "events": merged,
            },
            indent=1,
        )
        + "\n"
    )
    captured = sum(1 for v in verdicts if v["status"] == "captured")
    print(f"\n{len(verdicts)} targets, {captured} with new captures, verdicts -> {args.verdicts}")
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
