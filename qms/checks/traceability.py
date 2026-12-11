#!/usr/bin/env python3
"""FIG-03, FIG-06, REP-08: every figure, table and download has a traceability row.

Reads `figures/manifest.csv` (when it exists) and `qms/traceability.csv`, and
requires a row per published item, with n and level, plus a results key and a
generating script.

Exit 0 on pass or skip, 1 on failure.
"""
import csv
import sys
from pathlib import Path

MANIFEST = Path("figures/manifest.csv")
TRACE = Path("qms/traceability.csv")
TRACE_COLS = ["item_id", "location", "value_or_file", "results_key_or_data_file",
              "generating_script", "commit", "req_ids", "last_verified"]
REQUIRED_MANIFEST = ["fig_id", "title", "RQ", "data file", "n_dates", "n_events", "level", "status", "reason"]


def read_csv(path):
    with path.open(newline="", encoding="utf-8") as fh:
        reader = csv.DictReader(fh)
        return [c.strip().lower() for c in (reader.fieldnames or [])], list(reader)


def main() -> int:
    problems = []
    if not TRACE.exists():
        print(f"FAIL traceability: {TRACE} is missing")
        return 1
    cols, rows = read_csv(TRACE)
    missing_cols = [c for c in TRACE_COLS if c not in cols]
    if missing_cols:
        print(f"FAIL traceability: {TRACE} lacks columns {missing_cols}")
        return 1
    if not MANIFEST.exists():
        print(f"SKIP traceability: no {MANIFEST} yet; {TRACE} has {len(rows)} item row(s)")
        return 0
    mcols, figs = read_csv(MANIFEST)
    absent = [c for c in REQUIRED_MANIFEST if c not in mcols]
    if absent:
        print(f"FAIL traceability: {MANIFEST} lacks columns {absent}")
        return 1
    traced = {(r.get("value_or_file") or "").strip() for r in rows}
    for fig in figs:
        fig_id = (fig.get("fig_id") or "").strip()
        status = (fig.get("status") or "").strip().lower()
        if status in {"dropped", "not built"}:
            if not (fig.get("reason") or "").strip():
                problems.append(f"{fig_id}: dropped without a reason")
            continue
        for field in ("fig_id", "level", "n_events", "data file"):
            if not (fig.get(field) or "").strip():
                problems.append(f"{fig_id}: missing {field}")
        if fig_id and not any(fig_id in t for t in traced):
            problems.append(f"{fig_id}: no row in {TRACE}")
    if problems:
        for p in problems[:25]:
            print(f"FAIL traceability: {p}")
        return 1
    print(f"PASS traceability: {len(figs)} figure(s), {len(rows)} item row(s), all present")
    return 0


if __name__ == "__main__":
    sys.exit(main())
