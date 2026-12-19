#!/usr/bin/env python3
"""PRV-09, SEC-05: secret scan of what a commit would contain.

Scans every blob in the git index: tracked files and the staged version of
every added, copied, modified or renamed file.  Untracked files and unstaged
edits are not scanned, so the result matches the content of a commit.  Binary
files (a NUL byte in the first 8 KiB, unless they are UTF-16 text with a byte
order mark) are skipped; UTF-16 text is decoded and scanned.  A tracked or
staged path that looks like key material (.env, .salt, .netrc,
.git-credentials, id_rsa, secrets.*, *.pem, *.key) fails the scan even when its
content has no pattern.

Patterns: GitHub tokens, AWS access keys, Google API keys, Slack tokens,
private-key blocks, Anthropic keys, OpenAI-style keys.  When a token value is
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
    ("OpenAI API key", re.compile(rb"\bsk-(?:proj-|svcacct-|admin-)?[A-Za-z0-9]{20,}\b")),
]
ENV_NAMES = ("github_token", "GITHUB_TOKEN", "GH_TOKEN", "OPEN_METEO_API_KEY")
PLACEHOLDER = re.compile(rb"(example|sample|placeholder|changeme|your[_-]?(?:token|key)|xxx+)", re.I)
KEY_FILES = {
    ".salt", ".netrc", ".git-credentials", ".pgpass", ".npmrc", ".pypirc",
    "id_rsa", "id_dsa", "id_ecdsa", "id_ed25519",
}


def forbidden_name(path: str) -> bool:
    """True for a path that looks like key material and must not be tracked."""
    name = path.rsplit("/", 1)[-1].lower()
    if name in KEY_FILES:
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


def index_paths(root: Path) -> list[str]:
    return sorted(
        p.decode("utf-8", "surrogateescape")
        for p in git(root, "ls-files", "-z").split(b"\0")
        if p
    )


def index_blob(root: Path, path: str) -> bytes:
    return git(root, "show", f":{path}")


def text_bytes(data: bytes) -> bytes | None:
    """Return UTF-8 text bytes for scanning, or None for binary content."""
    if data.startswith((b"\xff\xfe", b"\xfe\xff")):
        try:
            return data.decode("utf-16").encode("utf-8")
        except UnicodeError:
            pass
    if b"\x00" in data[:8192]:
        return None
    return data


def scan_text(text: bytes, env: list[tuple[str, bytes]]) -> list[str]:
    labels: list[str] = []
    for label, rx in PATTERNS:
        m = rx.search(text)
        if m and not PLACEHOLDER.search(m.group(0)):
            labels.append(label)
    for name, value in env:
        if value in text:
            labels.append(f"value of environment variable {name}")
            break
    return labels


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, default=ROOT_DEFAULT,
                        help="git repository to scan (default: this repository)")
    args = parser.parse_args()
    root = args.root.resolve()
    try:
        paths = index_paths(root)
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
        labels: list[str] = []
        if forbidden_name(path):
            labels.append("key-material file name")
        try:
            data = index_blob(root, path)
        except RuntimeError as exc:
            hits.append((path, f"cannot read index blob ({exc})"))
            continue
        text = text_bytes(data)
        if text is None:
            binary += 1
        else:
            checked += 1
            labels.extend(scan_text(text, env))
        if labels:
            hits.append((path, "; ".join(labels)))

    if hits:
        for path, label in hits[:40]:
            print(f"FAIL secret scan: {path}: {label}")
        if len(hits) > 40:
            print(f"FAIL secret scan: {len(hits) - 40} more hit(s) not shown")
        print(f"FAIL secret scan: {len(hits)} file(s) with hits across {len(paths)} index path(s)")
        return 1
    env_note = f"; {len(env)} environment value(s) checked" if env else ""
    print(
        f"PASS secret scan: {checked} text files checked of {len(paths)} index paths "
        f"({binary} binary skipped){env_note}"
    )
    print("NOTE: git index content only (tracked and staged files); unstaged edits, untracked files, history and chat are not scanned")
    return 0


if __name__ == "__main__":
    sys.exit(main())
