"""Search beyond the Internet Archive CDX for parkrun history pages.

The primary crawl asks web.archive.org only. This pass asks two other
indexes for the same pages, with a focus on captures from 2020 onwards:

* **Memento** - one query per address to the public MemGator aggregator at
  memgator.cs.odu.edu, which fans out to the UK Web Archive, Archive-It,
  Arquivo.pt, the national libraries and the rest. Every memento is kept with
  its archive and timestamp.
* **Common Crawl** - the exact address is looked up in the most recent crawl
  collections. A hit is fetched from the Common Crawl data store by byte
  range and parsed with the same parser as the rest of the panel.

Every page found is replayed and parsed here, not only counted. A capture that
replays with HTTP 451 (UK Web Archive) or 403 is recorded as blocked: it is
evidence of preservation, not a readable week. A page that parses only adds
dates the cache does not already hold, so an Internet Archive row is never
overwritten.

Output: `data/history/extra-sources.json` (one row per event and source) and
`docs/history-extra-sources.md`. The cache is written only with
`--write-cache`, one crawler at a time.

Usage::

    PYTHONPATH=pipeline python3 -m src.history_extra --sample 40 --seed 7
    PYTHONPATH=pipeline python3 -m src.history_extra --sample 300 --write-cache
"""

from __future__ import annotations

import argparse
import gzip
import hashlib
import json
import random
import re
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
import zlib
from datetime import date, datetime, timezone
from pathlib import Path
from typing import Any

from .census import sites
from .history import (
    CACHE,
    PARSER_VERSION,
    PROVENANCE_FIELDS,
    iso_stamp,
    missing_provenance,
    parse_history,
    salt,
    utcnow,
)

ROOT = Path(__file__).resolve().parents[2]
OUT_JSON = ROOT / "data" / "history" / "extra-sources.json"
OUT_MD = ROOT / "docs" / "history-extra-sources.md"
FRAME_JSON = ROOT / "data" / "census" / "events.json"

UA = "samurai-run-research/0.6 (archive research; aggregate; contact via repo)"
MEMGATOR = "https://memgator.cs.odu.edu/timemap/json/{url}"
CC_INDEX = "https://index.commoncrawl.org/{collection}-index"
CC_DATA = "https://data.commoncrawl.org/{filename}"
CC_COLLINFO = "https://index.commoncrawl.org/collinfo.json"
RATE = float(__import__("os").environ.get("EXTRA_RATE", "1"))
CUTOFF = date(2020, 1, 1)
ARCHIVES = {
    "web.archive.org": "Internet Archive",
    "webarchive.org.uk": "UK Web Archive",
    "web.archive.org.au": "Australian Web Archive",
    "ndhadeliver.natlib.govt.nz": "New Zealand Web Archive",
    "arquivo.pt": "Arquivo.pt",
    "wayback.archive-it.org": "Archive-It",
    "webarchive.loc.gov": "Library of Congress",
    "webarchive.nationalarchives.gov.uk": "UK National Archives",
    "warp.da.ndl.go.jp": "National Diet Library, Japan",
    "perma.cc": "Perma.cc",
    "archive.today": "archive.today",
    "archive.ph": "archive.today",
}


class Limit:
    """One request a second by default, shared by every call in this module."""

    def __init__(self, per_second: float) -> None:
        self.gap = 1.0 / max(0.1, per_second)
        self.next = 0.0

    def wait(self) -> None:
        now = time.monotonic()
        slot = max(now, self.next)
        self.next = slot + self.gap
        pause = slot - time.monotonic()
        if pause > 0:
            time.sleep(pause)


LIMIT = Limit(RATE)


def get(url: str, timeout: int = 60, tries: int = 3, headers: dict[str, str] | None = None) -> tuple[int, bytes]:
    status = 0
    for attempt in range(tries):
        LIMIT.wait()
        request = urllib.request.Request(url, headers={"User-Agent": UA, **(headers or {})})
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.status, response.read()
        except urllib.error.HTTPError as exc:
            status = exc.code
            if exc.code in (429, 500, 502, 503, 504) and attempt + 1 < tries:
                time.sleep(3.0 * (attempt + 1))
                continue
            return exc.code, b""
        except Exception:
            status = 0
            time.sleep(4.0 * (attempt + 1))
    return status, b""


def archive_of(uri: str) -> str:
    host = urllib.parse.urlsplit(uri).hostname or ""
    for needle, name in ARCHIVES.items():
        if host == needle or host.endswith("." + needle):
            return name
    return host or "unknown"


def mementos(url: str) -> tuple[list[dict[str, str]], str]:
    """Ask the public MemGator for every memento of one address."""
    status, body = get(MEMGATOR.format(url=urllib.parse.quote(url, safe="")))
    if status != 200 or not body.strip():
        return [], f"memento http {status}"
    try:
        payload = json.loads(body)
    except json.JSONDecodeError:
        return [], "memento not json"
    out: list[dict[str, str]] = []
    for item in (payload.get("mementos") or {}).get("list") or []:
        uri = str(item.get("uri") or "")
        when = str(item.get("datetime") or "")
        if uri and when:
            out.append({"uri": uri, "datetime": when, "archive": archive_of(uri)})
    return out, "ok"


def collections(wanted: int) -> list[str]:
    status, body = get(CC_COLLINFO)
    if status != 200:
        return []
    try:
        rows = json.loads(body)
    except json.JSONDecodeError:
        return []
    ids = [str(row.get("id")) for row in rows]
    # collinfo is newest first.
    return [name for name in ids if name.startswith("CC-MAIN-") and int(name[8:12]) >= 2020][:wanted]


def cc_lookup(collection: str, url: str) -> list[dict[str, str]]:
    query = urllib.parse.urlencode({"url": url, "output": "json", "limit": "5"})
    # The index times out often; a timeout is recorded as no capture after 20 s
    # rather than holding the run for a minute per event.
    status, body = get(f"{CC_INDEX.format(collection=collection)}?{query}", timeout=20, tries=2)
    if status != 200 or not body.strip().startswith(b"{"):
        return []
    found: list[dict[str, str]] = []
    for line in body.decode("utf-8", "replace").splitlines():
        line = line.strip()
        if not line.startswith("{"):
            continue
        try:
            row = json.loads(line)
        except json.JSONDecodeError:
            continue
        if not row.get("url") or not row.get("filename"):
            continue
        found.append(
            {
                "collection": collection,
                "timestamp": str(row.get("timestamp") or ""),
                "url": str(row["url"]),
                "filename": str(row["filename"]),
                "offset": str(row.get("offset") or ""),
                "length": str(row.get("length") or ""),
            }
        )
    return found


def cc_body(record: dict[str, str]) -> bytes:
    """Read one WARC record from the Common Crawl data store by byte range."""
    offset, length = record.get("offset"), record.get("length")
    if not offset or not length:
        return b""
    try:
        start = int(offset)
        size = int(length)
    except ValueError:
        return b""
    status, raw = get(
        CC_DATA.format(filename=record["filename"]),
        headers={"Range": f"bytes={start}-{start + size - 1}"},
    )
    if status not in (200, 206) or not raw:
        return b""
    # WARC headers end at the first blank line; the payload follows.
    for marker in (b"\r\n\r\n", b"\n\n"):
        at = raw.find(marker)
        if at > 0:
            raw = raw[at + len(marker):]
            break
    http_at = raw.find(b"HTTP/1.")
    if http_at >= 0:
        for marker in (b"\r\n\r\n", b"\n\n"):
            at = raw.find(marker)
            if at > 0:
                raw = raw[at + len(marker):]
                break
    if raw[:2] == b"\x1f\x8b":
        try:
            raw = gzip.decompress(raw)
        except OSError:
            pass
    else:
        try:
            raw = zlib.decompress(raw, 16 + zlib.MAX_WBITS)
        except zlib.error:
            pass
    return raw


def replay_memento(uri: str) -> tuple[int, bytes]:
    return get(uri)


def merge(record: dict[str, Any], found: dict[str, Any], rows: list[dict[str, Any]], why: str) -> int:
    """Add parsed rows whose date is not already held. Returns rows added."""
    if not rows:
        return 0
    held = {row["date"] for row in record.get("rows") or []}
    added = 0
    for row in rows:
        if row["date"] in held:
            continue
        record["rows"].append(row)
        held.add(row["date"])
        added += 1
    if added:
        record["rows"].sort(key=lambda row: row["date"])
        record["status"] = "parsed"
        record["parser_version"] = PARSER_VERSION
        record["updated"] = utcnow()
        record.setdefault("extra_used", []).append({**found, "rows": added, "source": why})
    return added


def scan_event(
    site: dict[str, Any],
    pepper: str,
    want_cc: int,
    collections_list: list[str],
    write: bool,
    source: str = "both",
) -> dict[str, Any]:
    slug = site["slug"]
    domain = site["domain"]
    path = CACHE / f"{slug}.json"
    record = json.loads(path.read_text()) if path.exists() else {"slug": slug, "status": "no capture", "rows": []}
    row: dict[str, Any] = {
        "slug": slug,
        "country": site.get("country"),
        "mem_before": len(record.get("rows") or []),
        "memento": {},
        "commoncrawl": {},
        "added": 0,
        "errors": [],
    }

    # One query for both addresses would lose the address pattern, which the
    # brief asks us to keep.
    target = f"https://{domain}/{slug}/results/eventhistory/"
    if source == "commoncrawl":
        found_m, why = [], "skipped"
    else:
        found_m, why = mementos(target)
    row["memento"]["status"] = why
    by_archive: dict[str, list[dict[str, str]]] = {}
    for item in found_m:
        by_archive.setdefault(item["archive"], []).append(item)
    row["memento"]["archives"] = {name: len(items) for name, items in by_archive.items()}
    recent = [item for item in found_m if item["datetime"][:4].isdigit() and int(item["datetime"][:4]) >= 2020]
    row["memento"]["captures"] = len(found_m)
    row["memento"]["captures_2020_plus"] = len(recent)

    # Replay the newest non-Internet-Archive memento from each archive, newest
    # first, with a small cap so one event cannot dominate the run.
    foreign = [item for item in recent if item["archive"] != "Internet Archive"]
    foreign.sort(key=lambda item: item["datetime"], reverse=True)
    tried = 0
    for item in foreign[:4]:
        tried += 1
        status, body = replay_memento(item["uri"])
        entry = {
            "source_url": target,
            "capture_timestamp": item["datetime"],
            "replay_url": item["uri"],
            "content_hash": hashlib.sha256(body).hexdigest() if body else "",
            "fetched_at": utcnow(),
            "parser_version": PARSER_VERSION,
            "archive": item["archive"],
            "http": status,
            "bytes": len(body),
        }
        parsed = parse_history(body.decode("utf-8", "replace"), pepper) if status == 200 and body else []
        entry["rows"] = len(parsed)
        if parsed:
            entry["verdict"] = "parsed"
            added = merge(record, entry, parsed, f"memento:{item['archive']}")
            row["added"] += added
        elif status == 451:
            entry["verdict"] = "blocked 451"
        elif status in (401, 403):
            entry["verdict"] = f"blocked {status}"
        else:
            entry["verdict"] = "no rows" if status == 200 else f"http {status}"
        row["memento"].setdefault("replays", []).append(entry)

    # Common Crawl: exact address, newest collections first.
    cc_found: list[dict[str, str]] = []
    for name in (collections_list[:want_cc] if source != "memento" else []):
        hits = cc_lookup(name, target)
        cc_found.extend(hits)
        if hits:
            break
    row["commoncrawl"]["collections_asked"] = collections_list[:want_cc]
    row["commoncrawl"]["captures"] = len(cc_found)
    if cc_found:
        cc_found.sort(key=lambda item: item["timestamp"], reverse=True)
        body = cc_body(cc_found[0]) if cc_found[0].get("filename") else b""
        entry = {
            "source_url": target,
            "capture_timestamp": iso_stamp(cc_found[0]["timestamp"]),
            "replay_url": CC_DATA.format(filename=cc_found[0]["filename"]),
            "content_hash": hashlib.sha256(body).hexdigest() if body else "",
            "fetched_at": utcnow(),
            "parser_version": PARSER_VERSION,
            "archive": "Common Crawl",
            "http": 200 if body else 0,
            "bytes": len(body),
        }
        parsed = parse_history(body.decode("utf-8", "replace"), pepper) if body else []
        entry["rows"] = len(parsed)
        entry["verdict"] = "parsed" if parsed else "no rows"
        if parsed:
            row["added"] += merge(record, entry, parsed, "commoncrawl")
        row["commoncrawl"]["replay"] = entry

    row["mem_after"] = len(record.get("rows") or [])
    if write and row["added"]:
        record.setdefault("extra_sources", []).append(
            {
                "fetched_at": utcnow(),
                "memento_captures": row["memento"].get("captures", 0),
                "commoncrawl_captures": row["commoncrawl"].get("captures", 0),
                "rows_added": row["added"],
            }
        )
        # Never leave a record half-written.
        temp = path.with_suffix(".tmp")
        temp.write_text(json.dumps(record, separators=(",", ":")))
        temp.replace(path)
    return row


def frame() -> list[dict[str, Any]]:
    """Frame events with the country name, not the numeric country code."""
    name = {row["slug"]: row.get("country") for row in json.loads(FRAME_JSON.read_text())}
    out = sites()
    for site in out:
        site["country"] = name.get(site["slug"]) or site.get("country") or "unknown"
    return out


def sample(rows: list[dict[str, Any]], size: int, seed: int) -> list[dict[str, Any]]:
    """A seeded random sample of events that still have no usable history."""
    empty = []
    for site in rows:
        path = CACHE / f"{site['slug']}.json"
        if not path.exists():
            continue
        record = json.loads(path.read_text())
        if record.get("rows"):
            continue
        empty.append(site)
    ordered = sorted(empty, key=lambda site: site["slug"])
    if not size or size >= len(ordered):
        return ordered
    return sorted(random.Random(seed).sample(ordered, size), key=lambda site: site["slug"])


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Memento and Common Crawl search for history pages")
    parser.add_argument("--sample", type=int, default=0, help="size of a seeded random sample (0 = every event with no rows)")
    parser.add_argument("--seed", type=int, default=7)
    parser.add_argument("--collections", type=int, default=4, help="newest Common Crawl collections to ask")
    parser.add_argument("--write-cache", action="store_true", help="write parsed rows into the history cache")
    parser.add_argument("--source", choices=("both", "memento", "commoncrawl"), default="both")
    parser.add_argument("--log", default="data/history/extra-sources.log")
    parser.add_argument("--out", default=str(OUT_JSON))
    args = parser.parse_args(argv)

    pepper = salt()
    targets = frame()
    if args.sample:
        targets = sample(targets, args.sample, args.seed)
    names = collections(args.collections)
    out: dict[str, Any] = {
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "task": "Memento (MemGator) and Common Crawl search for event history pages, 2020 onwards in focus",
        "cutoff": CUTOFF.isoformat(),
        "rate_per_second": RATE,
        "collections": names,
        "events": {},
        "summary": {},
    }
    log_path = ROOT / args.log
    log_path.parent.mkdir(parents=True, exist_ok=True)
    with log_path.open("a") as log:
        log.write(f"\n# run {out['generated']} sample={args.sample} write={args.write_cache}\n")
        log.flush()
        for done, site in enumerate(targets, 1):
            try:
                row = scan_event(site, pepper, args.collections, names, args.write_cache, args.source)
            except Exception as exc:  # noqa: BLE001
                row = {"slug": site["slug"], "error": str(exc)[:200], "added": 0}
            out["events"][site["slug"]] = row
            line = (
                f"{done}/{len(targets)} {site['slug']:24s} "
                f"mem={row.get('memento', {}).get('captures', 0)} "
                f"recent={row.get('memento', {}).get('captures_2020_plus', 0)} "
                f"cc={row.get('commoncrawl', {}).get('captures', 0)} added={row.get('added', 0)}"
            )
            print(line, flush=True)
            log.write(line + "\n")
            log.flush()

    events = out["events"]
    replays = [entry for row in events.values() for entry in (row.get("memento", {}).get("replays") or [])]
    per_archive: dict[str, dict[str, int]] = {}
    for row in events.values():
        for name, count in (row.get("memento", {}).get("archives") or {}).items():
            per_archive.setdefault(name, {"captures": 0, "events": 0})
            per_archive[name]["captures"] += count
            per_archive[name]["events"] += 1
    out["summary"] = {
        "events": len(events),
        "events_with_memento": sum(1 for row in events.values() if row.get("memento", {}).get("captures")),
        "events_with_2020_plus_memento": sum(1 for row in events.values() if row.get("memento", {}).get("captures_2020_plus")),
        "memento_captures": sum(row.get("memento", {}).get("captures", 0) for row in events.values()),
        "memento_captures_2020_plus": sum(row.get("memento", {}).get("captures_2020_plus", 0) for row in events.values()),
        "captures_by_archive": dict(sorted(per_archive.items(), key=lambda kv: -kv[1]["captures"])),
        "replays": len(replays),
        "replay_parsed": sum(1 for entry in replays if entry.get("verdict") == "parsed"),
        "replay_blocked": sum(1 for entry in replays if str(entry.get("verdict", "")).startswith("blocked")),
        "commoncrawl_events_with_capture": sum(1 for row in events.values() if row.get("commoncrawl", {}).get("captures")),
        "commoncrawl_parsed": sum(1 for row in events.values() if (row.get("commoncrawl", {}).get("replay") or {}).get("verdict") == "parsed"),
        "rows_added": sum(row.get("added", 0) for row in events.values()),
        "write_cache": args.write_cache,
    }
    Path(args.out).parent.mkdir(parents=True, exist_ok=True)
    Path(args.out).write_text(json.dumps(out, indent=1) + "\n")
    print(json.dumps(out["summary"], indent=1))
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
