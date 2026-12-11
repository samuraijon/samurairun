"""Audit the fitted models for the faults that flipped the temperature sign.

Three checks per fitted model:

1. **Sign.** A condition with a clear marginal rank correlation (|rho| >= 0.10)
   whose fitted coefficient has the opposite sign.  The coefficient is
   conditional, so a small reversal can be legitimate, but a large one usually
   means two conditions share one signal.
2. **Near copies.** Two conditions in the same fit with |rho| >= 0.70.
3. **Sample.** All five panel outcomes must use the same row count, or the
   panels cannot be compared with each other.

Usage::

    PYTHONPATH=pipeline python3 tools/audit-model.py
"""

from __future__ import annotations

import itertools
import json
import sys
from pathlib import Path

import numpy as np
from scipy.stats import spearmanr

ROOT = Path(__file__).resolve().parents[1]
WEEKS = ROOT / "data" / "census" / "event-weeks.json"
MODEL = ROOT / "data" / "census" / "model.json"
OUT = ROOT / "data" / "census" / "model-audit.json"

SIGN_RHO = 0.10
COLLINEAR = 0.70


def main() -> int:
    rows = json.loads(WEEKS.read_text())
    model = json.loads(MODEL.read_text())
    panels = {key: value for key, value in (model.get("playground") or {}).items() if key != "note"}

    findings = []
    samples = {}
    for target, panel in panels.items():
        samples[target] = panel["n"]
        keys = [feature["key"] for feature in panel["features"]]
        for feature in panel["features"]:
            rho = float(feature["rho"])
            beta = float(feature["beta"])
            if abs(rho) >= SIGN_RHO and rho * beta < 0:
                findings.append(
                    {
                        "target": target,
                        "condition": feature["key"],
                        "kind": "sign",
                        "rho": round(rho, 3),
                        "beta": round(beta, 4),
                        "size_per_sd": round(beta, 1),
                    }
                )
        for a, b in itertools.combinations(keys, 2):
            pair = [(row[a], row[b]) for row in rows if row.get(a) is not None and row.get(b) is not None]
            if len(pair) < 30:
                continue
            value = abs(float(spearmanr([x for x, _ in pair], [y for _, y in pair]).statistic))
            if value >= COLLINEAR:
                findings.append(
                    {"target": target, "condition": f"{a} / {b}", "kind": "collinear", "rho": round(value, 3)}
                )

    consistent = len(set(samples.values())) == 1
    if not consistent:
        findings.append({"target": "*", "condition": "sample size", "kind": "sample", "values": samples})

    benchmark = model.get("mae") or {}
    payload = {
        "generated": model.get("generated"),
        "panels": {target: {"n": panel["n"], "cv_mae": panel["cv_mae"]} for target, panel in panels.items()},
        "main": {
            "rows": model.get("rows"),
            "features": len(model.get("features") or []),
            "mae": benchmark,
            "skill_vs_constant_pct": model.get("skill_vs_constant_pct"),
        },
        "checks": {
            "sign_threshold": SIGN_RHO,
            "collinear_threshold": COLLINEAR,
            "samples_equal": consistent,
        },
        "findings": findings,
        "verdict": "clean" if not findings else "review",
    }
    OUT.write_text(json.dumps(payload, indent=1) + "\n")
    print(json.dumps(payload["panels"], indent=1))
    print(f"findings: {len(findings)}")
    for item in findings:
        print(" ", item)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
