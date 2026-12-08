"""Scour non-Internet-Archive web archives for refused parkrun events.

The census primary index is the Internet Archive CDX.  When that index refuses
an event, this pass asks a local MemGator aggregator for the event's results
index.  MemGator fans the query out to Archive-It, UK Web Archive, Australian
Web Archive, New Zealand, Library and Archives Canada, Arquivo.pt, the national
archives of Japan and Scotland, and the other Memento endpoints.

A non-IA memento is metadata, not a usable result page.  Each one is recorded
with its host and replay URI; ingestion still requires a successful replay and
the same parser as the primary path.  Sources that answer with a login wall,
bot check, 403/451 or a dead endpoint are recorded as blocked, not as absence.

Usage:
  memgator server --port 1208
  PYTHONPATH=pipeline python3 -m src.other_archives --limit 20
"""

from __future__ import annotations

import argparse
import concurrent.futures
import json
import shutil
import subprocess
import sys
import time
import urllib.error
import urllib.parse
import urllib.request
from datetime import date
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
CENSUS = ROOT / "data" / "census"
FRAME = ROOT / "data" / "parkrun" / "archive" / "parkrun-events-2026-11-24.json"

SOURCES = {
    "web.archive.org": "Internet Archive",
    "webarchive.org.uk": "UK Web Archive",
    "web.archive.org.au": "Australian Web Archive",
    "ndhadeliver.natlib.govt.nz": "New Zealand Web Archive",
    "webarchiveweb.bac-lac.canada.ca": "Library and Archives Canada",
    "arquivo.pt": "Arquivo.pt",
    "wayback.archive-it.org": "Archive-It",
    "webarchive.loc.gov": "Library of Congress",
    "webarchive.nationalarchives.gov.uk": "UK National Archives",
    "webarchive.nrscotland.gov.uk": "National Records of Scotland",
    "warp.da.ndl.go.jp": "National Diet Library, Japan",
    "wayback.vefsafn.is": "Icelandic Web Archive",
    "vefsafn.is": "Icelandic Web Archive",
    "web.archive.bibalex.org": "Bibliotheca Alexandrina",
    "swap.stanford.edu": "Stanford Web Archive",
    "perma.cc": "Perma.cc",
    "waext.banq.qc.ca": "BAnQ",
    "wayback.nli.org.il": "National Library of Israel",
    "archive.today": "archive.today",
    "archive.ph": "archive.today",
}


def sites() -> dict[str, dict[str, str]]:
    payload = json.loads(FRAME.read_text())
    countries = payload.get("countries") or {}
    out: dict[str, dict[str, str]] = {}
    for feature in payload["events"]["features"]:
        props = feature.get("properties") or {}
        slug = str(props.get("eventname") or "").strip()
        code = str(props.get("countrycode"))
        domain = (countries.get(code) or {}).get("url")
        if slug and domain:
            out[slug] = {"slug": slug, "domain": domain}
    return out


def unavailable() -> list[str]:
    rows = []
    for path in sorted((CENSUS / "manifests").glob("*.json")):
        try:
            manifest = json.loads(path.read_text())
        except Exception:
            continue
        if manifest.get("status") == "unavailable":
            rows.append(str(manifest.get("slug")))
    return rows


def source_of(uri: str) -> str:
    host = urllib.parse.urlsplit(uri).hostname or ""
    for needle, name in SOURCES.items():
        if host == needle or host.endswith("." + needle):
            return name
    return host or "unknown"


def replay(uri: str) -> dict[str, Any]:
    """Fetch one Memento and record whether it is usable.

    UK Web Archive often returns 451 for parkrun captures.  A 451 is a real
    capture but its content cannot be read, so it must never enter the census.
    """
    try:
        request = urllib.request.Request(
            uri, headers={"User-Agent": "Mozilla/5.0 (compatible; samurai-run-research/1.0)"}
        )
        with urllib.request.urlopen(request, timeout=30) as response:
            body = response.read(4000)
            return {
                "http": response.status,
                "bytes": len(body),
                "type": response.headers.get("Content-Type", ""),
                "usable": response.status == 200 and len(body) > 500,
            }
    except urllib.error.HTTPError as exc:
        return {"http": exc.code, "bytes": 0, "type": "", "usable": False}
    except Exception as exc:  # noqa: BLE001
        return {"http": 0, "bytes": 0, "type": "", "usable": False, "error": str(exc)[:120]}


def summarize(result: dict[str, Any]) -> dict[str, Any]:
    counts: dict[str, int] = {}
    usable = 0
    blocked = 0
    for row in result["events"].values():
        for name, captures in (row.get("sources") or {}).items():
            counts[name] = counts.get(name, 0) + len(captures)
        for mementos in (row.get("sources") or {}).values():
            for memento in mementos:
                status = memento.get("replay") or {}
                if status.get("usable"):
                    usable += 1
                elif status.get("http") in {401, 403, 451}:
                    blocked += 1
    return {
        "queried": len(result["events"]),
        "with_any_capture": sum(1 for r in result["events"].values() if r.get("total")),
        "with_other_archive_capture": sum(1 for r in result["events"].values() if r.get("other_archive_captures")),
        "captures_by_source": dict(sorted(counts.items(), key=lambda kv: -kv[1])),
        "replay_usable": usable,
        "replay_blocked": blocked,
        "ingested": 0,
    }


def ask(memgator: str, url: str, timeout: int = 45) -> dict[str, Any]:
    command = [memgator, "-f", "JSON", "-r", f"{timeout}s", url]
    started = time.time()
    try:
        result = subprocess.run(command, capture_output=True, text=True, timeout=timeout + 25)
        payload = json.loads(result.stdout) if result.stdout.strip() else {}
        mementos = (payload.get("mementos") or {}).get("list") or []
        return {
            "http": 0 if result.returncode else 200,
            "seconds": round(time.time() - started, 2),
            "mementos": mementos,
            "error": None if result.returncode == 0 else (result.stderr or "")[-240:],
        }
    except Exception as exc:  # noqa: BLE001
        return {"http": 0, "seconds": round(time.time() - started, 2), "mementos": [], "error": str(exc)[:240]}


def main(argv: list[str] | None = None) -> int:
    parser = argparse.ArgumentParser(description="Query other web archives for refused parkrun events")
    parser.add_argument("--limit", type=int, default=0)
    parser.add_argument("--workers", type=int, default=4)
    parser.add_argument("--memgator", default="", help="path to memgator binary (default: PATH or /tmp/memgator)")
    parser.add_argument("--out", default=str(CENSUS / "other-archives.json"))
    parser.add_argument("--verify-only", action="store_true", help="re-check replay URLs in an existing file")
    args = parser.parse_args(argv)

    binary = args.memgator or shutil.which("memgator") or "/tmp/memgator"
    if not Path(binary).exists():
        print(
            "memgator is not installed. Download the linux-amd64 binary from "
            "https://github.com/oduwsdl/MemGator/releases and pass --memgator PATH.",
            file=sys.stderr,
        )
        return 2
    frame = sites()
    slugs = unavailable()
    if args.limit:
        slugs = slugs[: args.limit]
    out_path = Path(args.out)
    result: dict[str, Any] = {
        "generated": date.today().isoformat(),
        "tool": "MemGator 1.0-rc9",
        "scope": "events with an Internet Archive CDX unavailable verdict",
        "sources": sorted(set(SOURCES.values())),
        "events": {},
        "summary": {},
    }
    if out_path.exists():
        try:
            prior = json.loads(out_path.read_text())
            result["events"] = prior.get("events") or {}
        except Exception:
            pass

    def verify_row(row: dict[str, Any]) -> dict[str, Any]:
        checked = 0
        for name, mementos in (row.get("sources") or {}).items():
            if name == "Internet Archive" or not mementos:
                continue
            latest = max(mementos, key=lambda m: str(m.get("datetime") or ""))
            status = replay(str(latest.get("uri") or ""))
            latest["replay"] = status
            checked += 1
        row["replay_checked"] = checked
        return row

    if args.verify_only:
        with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
            futures = {pool.submit(verify_row, row): slug for slug, row in result["events"].items()}
            for future in concurrent.futures.as_completed(futures):
                slug = futures[future]
                try:
                    result["events"][slug] = future.result()
                except Exception as exc:  # noqa: BLE001
                    result["events"][slug]["verify_error"] = str(exc)[:160]
        result["summary"] = summarize(result)
        out_path.write_text(json.dumps(result, indent=1) + "\n")
        print(json.dumps(result["summary"], indent=1))
        return 0

    def one(slug: str) -> tuple[str, dict[str, Any]]:
        site = frame.get(slug)
        if not site:
            return slug, {"error": "not in frame"}
        target = f"https://{site['domain']}/{slug}/results/"
        response = ask(binary, target)
        by_source: dict[str, list[dict[str, str]]] = {}
        for memento in response.get("mementos") or []:
            uri = str(memento.get("uri") or "")
            name = source_of(uri)
            by_source.setdefault(name, []).append(
                {"datetime": memento.get("datetime"), "uri": uri}
            )
        non_ia = {k: v for k, v in by_source.items() if k != "Internet Archive"}
        return slug, {
            "query": target,
            "http": response.get("http"),
            "seconds": response.get("seconds"),
            "total": sum(len(v) for v in by_source.values()),
            "sources": by_source,
            "other_archive_captures": sum(len(v) for v in non_ia.values()),
            "other_archives": sorted(non_ia),
            "error": response.get("error"),
            "ingested": False,
        }

    with concurrent.futures.ThreadPoolExecutor(max_workers=max(1, args.workers)) as pool:
        for slug, row in pool.map(one, slugs):
            result["events"][slug] = row
            print(f"{slug:22s} total={row.get('total', 0):2d} other={row.get('other_archive_captures', 0):2d} {','.join(row.get('other_archives', []))}", file=sys.stderr)

    result["summary"] = summarize(result)
    out_path.write_text(json.dumps(result, indent=1) + "\n")
    print(json.dumps(result["summary"], indent=1))
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
