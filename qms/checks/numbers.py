#!/usr/bin/env python3
"""TXT-01, TXT-02, TXT-07: every number traces to results.json; DOIs resolve.

Contract: the generated results file is `results.json` at the repo root (or
`data/results/results.json`); the paper text is `paper/**/*.md` with numbers
inserted as `{{key}}` template tokens.

Exit 0 on pass or skip, 1 on failure.
"""
import json
import re
import sys
from pathlib import Path

RESULTS_CANDIDATES = [Path("results.json"), Path("data/results/results.json")]
PAPER_DIRS = [Path("paper"), Path("src/paper")]
TOKEN = re.compile(r"\{\{\s*([A-Za-z0-9_.\-]+)\s*\}\}")
UNTRACED_NUMBER = re.compile(r"(?<![\w.{])\d[\d,]*(?:\.\d+)?(?![\w}])")
ALLOWED_PLAIN = {"2004", "2026", "5", "10", "1", "2", "3", "4", "6", "7", "8", "9"}
DOI = re.compile(r"10\.\d{4,9}/[^\s)\"'<>]+")


def flatten(value, prefix, out):
    if isinstance(value, dict):
        for k, v in value.items():
            flatten(v, f"{prefix}.{k}" if prefix else k, out)
    elif isinstance(value, list):
        for i, v in enumerate(value):
            flatten(v, f"{prefix}.{i}", out)
    else:
        out[prefix] = value


def main() -> int:
    results = next((p for p in RESULTS_CANDIDATES if p.exists()), None)
    papers = [p for d in PAPER_DIRS if d.is_dir() for p in d.rglob("*.md")]
    if not results and not papers:
        print("SKIP numbers check: no results.json and no paper text yet")
        return 0
    if not results:
        print(f"FAIL numbers check: paper text exists ({len(papers)} files) but no results.json")
        return 1
    keys = {}
    flatten(json.loads(results.read_text(encoding="utf-8")), "", keys)
    problems = []
    if not papers:
        print(f"NOTE numbers check: results.json has {len(keys)} keys; no paper text yet")
        return 0
    for path in papers:
        text = path.read_text(encoding="utf-8")
        for key in TOKEN.findall(text):
            if key not in keys:
                problems.append(f"{path}: token {{{{{key}}}}} has no results.json key")
        stripped = TOKEN.sub(" ", text)
        for token in UNTRACED_NUMBER.findall(stripped):
            plain = token.replace(",", "")
            if plain in ALLOWED_PLAIN:
                continue
            problems.append(f"{path}: number {token} is not a template key")
    if problems:
        for p in problems[:25]:
            print(f"FAIL numbers check: {p}")
        print(f"{len(problems)} problem(s) across {len(papers)} files")
        return 1
    print(f"PASS numbers check: {len(keys)} results keys, {len(papers)} paper files, every number traced")
    dois = sorted({m.group(0).rstrip(".,;") for p in papers for m in DOI.finditer(p.read_text(encoding="utf-8"))})
    print(f"NOTE numbers check: {len(dois)} DOI(s) found; resolve them with `python3 qms/checks/dois.py --list` at Phase 6")
    return 0


if __name__ == "__main__":
    sys.exit(main())
