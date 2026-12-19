#!/usr/bin/env python3
"""PRV-09, SEC-05: secret scan of tracked and staged files.

Scans every file that git tracks, plus the staged version of every added,
copied, modified or renamed file, so a commit is checked even when the working
tree differs from the index.  Binary files (a NUL byte in the first 8 KiB) are
skipped.  A tracked or staged path that looks like key material (.env, .salt,
*.pem, *.key, secrets.*) fails the scan even when its content has no pattern.

Patterns: GitHub tokens, AWS access keys, Google API keys, Slack tokens,
private-key blocks, Anthropic and OpenAI-style keys.  When a token value is
present in the environment (github_token, GITHUB_TOKEN, GH_TOKEN,
OPEN_METEO_API_KEY), its exact value is searched for too; the value is never
printed, only the variable name and the file.

Exit 0 on pass, 1 on a hit.  No matched value is ever printed.
"""
from __future__ import annotations

import argparse
import os
import re
import subprocess
import sys
from pathlib import Path

ROOT_DEFAULT = Path(__file__).resolve().parents[2]

PATTERNS = [
    ("GitHub token", re.compile(rb"\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{30,}\b")),
    ("GitHub fine-grained token", re.compile(rb"\bgithub_pat_[A-Za-z0-9_]{20,}\b")),
    ("AWS access key", re.compile(rb"\b(?:AKIA|ASIA)[0-9A-Z]{16}\b")),
    ("Google API key", re.compile(rb"\bAIza[0-9A-Za-z_-]{35}\b")),
    ("Slack token", re.compile(rb"\bxox[baprs]-[0-9A-Za-z-]{10,}\b")),
    ("private-key block", re.compile(rb"-----BEGIN [A-Z ]*PRIVATE KEY-----")),
    ("Anthropic API key", re.compile(rb"\bsk-ant-[A-Za-z0-9_-]{20,}\b")),
    ("OpenAI-style key", re.compile(rb"\bsk-[A-Za-z0-9]{32,}\b")),
]
ENV_NAMES = ("github_token", "GITHUB_TOKEN", "GH_TOKEN", "OPEN_METEO_API_KEY")
PLACEHOLDER = re.compile(rb"(example|sample|placeholder|changeme|your[_-]?(?:token|key)|xxx+)", re.I)


def forbidden_name(path: str) -> bool:
    """True for a path that looks like key material and must not be tracked."""
    name = path.rsplit("/", 1)[-1].lower()
    if name == ".salt":
        return True
    if re.match(r"^\.env(\.(?!example$|sample$|template$).*)?$", name):
        return True
    if re.match(r"^secrets?\.(env|json|ya?ml|txt)$", name):
        return True
    return name.endswith((".pem", ".key"))


def git(root: Path, *args: str) -> bytes:
    proc = subprocess.run(["git", *args], cwd=root, capture_output=True)
    if proc.returncode != 0:
        message = proc.stderr.decode("utf-8", "replace").strip()
        raise RuntimeError(message or f"git {' '.join(args)} failed")
    return proc.stdout


def collect(root: Path) -> tuple[list[str], set[str]]:
    tracked = [
        p.decode("utf-8", "surrogateescape")
        for p in git(root, "ls-files", "-z").split(b"\0")
        if p
    ]
    staged = [
        p.decode("utf-8", "surrogateescape")
        for p in git(root, "diff", "--cached", "--name-only", "--diff-filter=ACMR", "-z").split(b"\0")
        if p
    ]
    return sorted(set(tracked) | set(staged)), set(staged)


def read_content(root: Path, path: str, staged: bool) -> bytes | None:
    if staged:
        return git(root, "show", f":{path}")
    try:
        return (root / path).read_bytes()
    except OSError:
        return None


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT_DEFAULT,
                        help="git repository to scan (default: this repository)")
    args = parser.parse_args()
    root = args.root.resolve()
    try:
        paths, staged = collect(root)
    except RuntimeError as exc:
        print(f"FAIL secret scan: {exc}")
        return 1

    env: list[tuple[str, bytes]] = []
    for name in ENV_NAMES:
        value = os.environ.get(name)
        if value and len(value) >= 12:
            env.append((name, value.encode()))

    hits: list[tuple[str, str]] = []
    binary = 0
    checked = 0
    for path in paths:
        if forbidden_name(path):
            hits.append((path, "key-material file name is tracked or staged"))
        data = read_content(root, path, path in staged)
        if data is None:
            continue
        if b"\x00" in data[:8192]:
            binary += 1
            continue
        checked += 1
        matched = False
        for label, rx in PATTERNS:
            m = rx.search(data)
            if m and not PLACEHOLDER.search(m.group(0)):
                hits.append((path, label))
                matched = True
                break
        if matched:
            continue
        for name, value in env:
            if value in data:
                hits.append((path, f"value of environment variable {name}"))
                break

    if hits:
        for path, label in hits[:40]:
            print(f"FAIL secret scan: {path}: {label}")
        if len(hits) > 40:
            print(f"FAIL secret scan: {len(hits) - 40} more hit(s) not shown")
        print(f"FAIL secret scan: {len(hits)} hit(s) across {len(paths)} tracked/staged path(s)")
        return 1
    env_note = f"; {len(env)} environment value(s) checked" if env else ""
    print(
        f"PASS secret scan: {checked} text files checked of {len(paths)} tracked/staged paths "
        f"({binary} binary skipped){env_note}"
    )
    print("NOTE: tracked files and staged content only; git history and chat logs are not scanned")
    return 0


if __name__ == "__main__":
    sys.exit(main())
