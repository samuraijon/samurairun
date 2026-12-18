#!/usr/bin/env python3
"""Checks for the v7 integrated management system files (SEC-01, SEC-02, SEC-03, DQ-01).

Run from the repository root:
    python3 qms/checks/ims_check.py

Exits 0 when all checks pass, 1 otherwise. It checks structure and completeness of
the IMS artefacts, not the truth of the evidence they cite.
"""
from __future__ import annotations

import csv
import sys
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
QMS = ROOT / "qms"
failures: list[str] = []


def check(ok: bool, label: str, detail: str = "") -> None:
    print(f"{'PASS' if ok else 'FAIL'}  {label}{' — ' + detail if detail and not ok else ''}")
    if not ok:
        failures.append(label)


def read_csv(name: str) -> list[dict[str, str]]:
    with open(QMS / name, newline="", encoding="utf-8") as fh:
        return list(csv.DictReader(fh))


# 1. files exist
for name in (
    "ims-manual.md",
    "statement-of-applicability.csv",
    "information-asset-register.csv",
    "dpia.md",
    "records-of-processing.md",
    "retention-schedule.md",
    "data-quality-scorecard.csv",
):
    check((QMS / name).exists(), f"IMS file present: qms/{name}")

# 2. manual states alignment and no certification claim
manual = (QMS / "ims-manual.md").read_text(encoding="utf-8")
check(
    "not certified" in manual.lower(),
    "IMS manual says the system is not certified",
)
for standard in ("ISO 9001", "ISO/IEC 25012", "ISO/IEC 27001", "ISO/IEC 29100", "ISO/IEC 20889", "FAIR"):
    check(standard in manual, f"IMS manual names {standard}")
check(
    "ISO 9001:2015 certified" not in manual and "certified to ISO" not in manual.lower(),
    "IMS manual makes no certification claim",
)

# 3. statement of applicability: every Annex A 2022 control, once
soa = read_csv("statement-of-applicability.csv")
expected = (
    [f"A.5.{i}" for i in range(1, 38)]
    + [f"A.6.{i}" for i in range(1, 9)]
    + [f"A.7.{i}" for i in range(1, 15)]
    + [f"A.8.{i}" for i in range(1, 35)]
)
ids = [row["control_id"] for row in soa]
check(len(soa) == 93, "statement of applicability has 93 controls", str(len(soa)))
check(len(set(ids)) == len(ids), "every Annex A control appears once")
check(set(ids) == set(expected), "control ids cover A.5.1-A.5.37, A.6.1-A.6.8, A.7.1-A.7.14, A.8.1-A.8.34")
allowed = {"Adopted", "Partly adopted", "Excluded"}
check(all(row["status"] in allowed for row in soa), "every control status is Adopted, Partly adopted or Excluded")
check(all(len(row["reason_or_application"].strip()) >= 15 for row in soa), "every control has a one-line reason")
check(all(row["linked_document"].strip() for row in soa), "every control names a linked document")
counts = Counter(row["status"] for row in soa)
check(
    counts["Adopted"] + counts["Partly adopted"] + counts["Excluded"] == 93,
    "status counts add up",
    str(dict(counts)),
)
summary = (
    f"{counts['Adopted']} adopted, {counts['Partly adopted']} partly adopted, "
    f"{counts['Excluded']} excluded"
)
check(summary in manual, "IMS manual cites the current SoA summary", summary)

# 4. asset register: owner, class, and the required classifications
assets = read_csv("information-asset-register.csv")
classes = {"Public", "Internal", "Confidential", "Restricted"}
check(all(row["owner"].strip() for row in assets), "every asset has an owner")
check(all(row["classification"] in classes for row in assets), "every asset has a valid class")
raw = [row for row in assets if row["location"].startswith("data/history/cache")]
check(bool(raw) and all(row["classification"] == "Confidential" for row in raw), "raw cache is classified Confidential")
release = [row for row in assets if "data/paper/results.json" in row["location"]]
check(bool(release) and all(row["classification"] == "Public" for row in release), "derived paper release is classified Public")
check(all(row["retention"].strip() for row in assets), "every asset has a retention rule")

# 5. data-quality scorecard: each dataset scored, ratings valid
dq = read_csv("data-quality-scorecard.csv")
datasets = sorted({row["dataset_id"] for row in dq})
check(len(datasets) == 8 and datasets == [f"DS-0{i}" for i in range(1, 9)], "scorecard covers DS-01 to DS-08", str(datasets))
check(all(row["rating"] in {"1", "2", "3", "4"} for row in dq), "every rating is 1-4")
check(all(row["evidence"].strip() for row in dq), "every rating cites evidence")
check(all(row["gap_or_action"].strip() for row in dq), "every rating has a gap or 'None'")
chars = {row["characteristic"] for row in dq}
check({"completeness", "accuracy", "traceability", "credibility"} <= chars, "core 25012 characteristics scored")

# 6. retention schedule records the deletion-date rule
ret = (QMS / "retention-schedule.md").read_text(encoding="utf-8")
check("final publication" in ret and "No destruction has taken place" in ret, "retention schedule states the trigger and current status")

print()
if failures:
    print(f"{len(failures)} IMS CHECK(S) FAILED")
    sys.exit(1)
print("ALL IMS CHECKS PASSED")
