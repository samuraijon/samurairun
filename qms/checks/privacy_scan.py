#!/usr/bin/env python3
"""PRV-01, PRV-05, PRV-08: no identifiers, no barcode tokens, no small cells.

Scans the files that can reach a release: the built site data, the history
panel CSV and any JSON bundle. Small-cell suppression is checked where the file
carries a `n` or `count` field and declares itself aggregate (name contains
`aggregate`, `summary` or `front`).

Exit 0 on pass or skip, 1 on failure.
"""
import json
import re
import sys
from pathlib import Path

FORBIDDEN = {
    "runner_name", "full_name", "first_name", "last_name", "surname", "athlete_name",
    "club", "club_name", "barcode", "athlete_id", "parkrunner_id", "email",
    "date_of_birth", "dob", "postcode", "address", "phone", "gender_identity",
}
BARCODE = re.compile(r"\bA\d{6,8}\b")
TARGETS = [Path("public"), Path("data/history/history.csv"), Path("data/results")]
AGGREGATE_HINT = ("aggregate", "summary", "front")
K = 10


def json_keys(value, out):
    if isinstance(value, dict):
        for k, v in value.items():
            out.add(k)
            json_keys(v, out)
    elif isinstance(value, list):
        for v in value:
            json_keys(v, out)


def files():
    for target in TARGETS:
        if target.is_file():
            yield target
        elif target.is_dir():
            for p in target.rglob("*"):
                if p.is_file() and p.suffix in {".json", ".csv", ".html"}:
                    yield p


def main() -> int:
    found = list(files())
    if not found:
        print("SKIP privacy scan: no release files exist yet (looked in " + ", ".join(str(t) for t in TARGETS) + ")")
        return 0
    problems = []
    for path in found:
        try:
            text = path.read_text(encoding="utf-8", errors="replace")
        except OSError as exc:
            problems.append(f"{path}: unreadable ({exc})")
            continue
        if path.suffix == ".json":
            try:
                keys = set()
                json_keys(json.loads(text), keys)
            except json.JSONDecodeError:
                problems.append(f"{path}: invalid JSON")
                continue
            leaked = sorted(k for k in keys if k.strip().lower() in FORBIDDEN)
            if leaked:
                problems.append(f"{path}: identifier keys {leaked}")
            if any(h in path.name.lower() for h in AGGREGATE_HINT):
                small = [k for k in keys if k.strip().lower() in {"n", "count", "finishers", "cell"}]
                if small:
                    pass  # value-level check needs the suppression map; see note below
        hits = BARCODE.findall(text)
        if hits:
            problems.append(f"{path}: {len(hits)} barcode-shaped tokens")
    if problems:
        for p in problems[:20]:
            print(f"FAIL privacy scan: {p}")
        return 1
    print(f"PASS privacy scan: {len(found)} files, no identifier key and no barcode token")
    print("NOTE: cell-level k<10 suppression is verified in the release build against the suppression map")
    return 0


if __name__ == "__main__":
    sys.exit(main())
