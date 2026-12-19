#!/usr/bin/env python3
"""Checks for the v7 integrated management system files (SEC-01, SEC-02, SEC-03, DQ-01).

Run from the repository root:
    python3 qms/checks/ims_check.py

Exits 0 when all checks pass, 1 otherwise. It checks structure, counts and
cross-references of the IMS artefacts, not the truth of the evidence they cite.
"""
from __future__ import annotations

import csv
import re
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

# 2. known qms ids for link resolution
known_ids: set[str] = set()
for md in QMS.rglob("*.md"):
    text = md.read_text(encoding="utf-8", errors="replace")
    m = re.search(r"^id:\s*(\S+)", text, re.M)
    if m:
        known_ids.add(m.group(1))
    for tok in re.findall(r"\b(?:QM|QP|WI|REG|F|MC|D|NCR|CAPA|AUD|REL)(?:-|\s?)\d{2,4}\b", md.name):
        known_ids.add(tok.replace(" ", "-"))

manual = (QMS / "ims-manual.md").read_text(encoding="utf-8")

# 3. manual states alignment and no certification claim
check("not certified" in manual.lower(), "IMS manual says the system is not certified")
for standard in ("ISO 9001", "ISO/IEC 25012", "ISO/IEC 27001", "ISO/IEC 29100", "ISO/IEC 20889", "FAIR"):
    check(standard in manual, f"IMS manual names {standard}")
check(
    "ISO 9001:2015 certified" not in manual and "certified to iso" not in manual.lower(),
    "IMS manual makes no certification claim",
)

# 4. statement of applicability: every Annex A 2022 control, once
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
counts = Counter(row["status"] for row in soa)
summary = (
    f"{counts['Adopted']} adopted, {counts['Partly adopted']} partly adopted, "
    f"{counts['Excluded']} excluded"
)
check(summary in manual, "IMS manual cites the current SoA summary", summary)
for row in soa:
    where = row["control_id"]
    for tok in (t.strip() for t in row["linked_document"].split(",")):
        if not tok:
            continue
        if re.match(r"^(QM|QP|WI|REG|F|MC|D|NCR|CAPA|AUD|REL)[- ]\d", tok):
            ok = tok in known_ids or re.match(r"^(SEC|PRV|DQ|DAT|ANA|FIG|TXT|REP|SRC)-\d", tok) is not None
        elif "/" in tok or "." in tok:
            ok = any((base / tok).exists() for base in (ROOT, QMS, QMS / "checks", ROOT / "docs"))
        else:
            ok = True
        check(ok, f"SoA {where} linked document resolves: {tok}")

# 5. asset register: owner, class, and the required classifications
assets = read_csv("information-asset-register.csv")
classes = {"Public", "Internal", "Confidential", "Restricted"}
check(all(row["owner"].strip() for row in assets), "every asset has an owner")
check(all(row["classification"] in classes for row in assets), "every asset has a valid class")
raw = [row for row in assets if row["location"].startswith("data/history/cache")]
check(bool(raw) and all(row["classification"] == "Confidential" for row in raw), "raw cache is classified Confidential")
release = [row for row in assets if "data/paper/results.json" in row["location"]]
check(bool(release) and all(row["classification"] == "Public" for row in release), "derived paper release is classified Public")
check(all(row["retention"].strip() for row in assets), "every asset has a retention rule")
cls_counts = Counter(row["classification"] for row in assets)
check(len(assets) == 17, "asset register has 17 assets", str(len(assets)))
manual_counts = {
    m.group(1): int(m.group(2))
    for m in re.finditer(r"^\|\s*(Public|Internal|Confidential|Restricted)\s*\|[^|\n]*\|\s*(\d+)\s*\|", manual, re.M)
}
check(manual_counts == dict(cls_counts), "IMS manual asset-class counts match the asset register", f"manual={manual_counts} register={dict(cls_counts)}")
check(dict(cls_counts).get("Confidential", 0) == 2, "asset register has 2 Confidential assets", str(dict(cls_counts)))

# 6. data-quality scorecard: each dataset scored, ratings valid
dq = read_csv("data-quality-scorecard.csv")
datasets = sorted({row["dataset_id"] for row in dq})
check(datasets == [f"DS-0{i}" for i in range(1, 9)], "scorecard covers DS-01 to DS-08", str(datasets))
check(all(row["rating"] in {"1", "2", "3", "4"} for row in dq), "every rating is 1-4")
check(all(row["evidence"].strip() for row in dq), "every rating cites evidence")
check(all(row["gap_or_action"].strip() for row in dq), "every rating has a gap or 'None'")
chars = {row["characteristic"] for row in dq}
check({"completeness", "accuracy", "traceability", "credibility"} <= chars, "core 25012 characteristics scored")

# 7. line endings and retention status
for name in ("statement-of-applicability.csv", "information-asset-register.csv", "data-quality-scorecard.csv"):
    check(b"\r\n" not in (QMS / name).read_bytes(), f"qms/{name} uses LF line endings")
ret = (QMS / "retention-schedule.md").read_text(encoding="utf-8")
check("final publication" in ret and "No destruction has taken place" in ret, "retention schedule states the trigger and current status")
check((QMS / "records/ncr/NCR-004.md").exists(), "NCR-004 for the late DPIA is recorded")

# 8. secret scanner (SEC-05, PRV-09) present and wired to a pre-commit hook
import os
import subprocess

scanner = QMS / "checks" / "secret_scan.py"
hook = QMS / "hooks" / "pre-commit"
check(scanner.exists(), "secret scanner qms/checks/secret_scan.py exists")
check(
    hook.exists() and "secret_scan.py" in hook.read_text(encoding="utf-8"),
    "pre-commit hook script qms/hooks/pre-commit calls the secret scanner",
)
check(os.access(hook, os.X_OK), "pre-commit hook script is executable")
try:
    proc = subprocess.run(["git", "config", "--get", "core.hooksPath"], cwd=ROOT, capture_output=True, text=True)
    hooks_path = proc.stdout.strip() if proc.returncode == 0 else ""
except Exception:  # noqa: BLE001
    hooks_path = ""
print(f"INFO  core.hooksPath is {hooks_path or 'unset'}: hook is {'enabled' if hooks_path == 'qms/hooks' else 'not enabled'} in this clone")

print()
if failures:
    print(f"{len(failures)} IMS CHECK(S) FAILED")
    sys.exit(1)
print("ALL IMS CHECKS PASSED")
