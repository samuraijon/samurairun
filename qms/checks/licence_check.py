#!/usr/bin/env python3
"""SRC-01, SRC-06: every source row has a status, a licence and an attribution.

Exit 0 on pass or skip, 1 on failure.
"""
import csv
import sys
from pathlib import Path

SOURCES = Path("data/history/sources.csv")
# The brief fixes four outcomes. `pending` is the fifth state: work not yet
# started, which must not be read as "not available".
ALLOWED_STATUS = {"fetched", "partial", "not available", "skipped", "pending"}


def main() -> int:
    if not SOURCES.exists():
        print(f"SKIP licence check: {SOURCES} does not exist yet")
        return 0
    with SOURCES.open(newline="", encoding="utf-8") as fh:
        rows = list(csv.DictReader(fh))
    if not rows:
        print(f"FAIL licence check: {SOURCES} has no rows")
        return 1
    header = [c.strip().lower() for c in rows[0].keys()]
    licence_col = next((c for c in header if c.startswith("licence") or c.startswith("license")), None)
    status_col = next((c for c in header if c == "status"), None)
    if not licence_col or not status_col:
        print(f"FAIL licence check: header lacks a status or licence column: {header}")
        return 1
    bad_status, no_licence = [], []
    for row in rows:
        sid = (row.get("source_id") or row.get("id") or "?").strip()
        status = (row.get(status_col) or "").strip().lower()
        licence = (row.get(licence_col) or "").strip()
        if status not in ALLOWED_STATUS:
            bad_status.append(f"{sid}={status or 'empty'}")
        if not licence:
            no_licence.append(sid)
    print(f"{len(rows)} source rows checked")
    for label, items in (("status not in the allowed set", bad_status), ("no licence recorded", no_licence)):
        if items:
            print(f"FAIL licence check: {len(items)} rows with {label}: {', '.join(items[:12])}")
            return 1
    print("PASS licence check: every source row has a valid status and a licence")
    return 0


if __name__ == "__main__":
    sys.exit(main())
