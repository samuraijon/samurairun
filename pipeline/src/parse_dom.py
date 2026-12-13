"""Second, independent results parser: DOM tree, not a regex over the source.

`src.harvest.parse_page` reads the page with regular expressions. This module
builds a small element tree with the standard library `html.parser` and reads
the same fields from the tree: attributes of each `tr.Results-table-row`, the
time from the `Results-table-td--time` cell, the date from `format-date`, the
event number from the `#N` span. The two parsers share no code and no markup
assumption beyond the class names parkrun has used since 2020.

Phase 1b keeps an event-week only when both parsers agree on the finisher count
and on the median finish time (v7 DAT-08).

Usage::

    PYTHONPATH=pipeline python3 -m src.parse_dom page.html
"""

from __future__ import annotations

import hashlib
import re
import sys
from datetime import date
from html.parser import HTMLParser
from pathlib import Path
from typing import Any

SALT = "samurai-run-2025"
PARSER_VERSION = "results-dom-1.1"

FIRST_TIMER_MARKERS = (
    "first timer",
    "first time",
    "nieuwe loper",
    "nieuw lid",
    "første gang",
    "första gång",
    "初参加",
    "erste mal",
    "neuling",
    "debiut",
    "ensimmäinen",
    "première",
    "primer",
)
PB_MARKERS = (
    "pb",
    " pr",
    "personal best",
    "record",
    "rekord",
    "bestzeit",
    "best",
    "ベスト",
)


class Node:
    __slots__ = ("tag", "attrs", "children", "parent", "raw")

    def __init__(self, tag: str, attrs: dict[str, str], parent: "Node | None") -> None:
        self.tag = tag
        self.attrs = attrs
        self.children: list["Node | str"] = []
        self.parent = parent
        self.raw = ""

    @property
    def classes(self) -> set[str]:
        return set((self.attrs.get("class") or "").split())

    def text(self) -> str:
        parts: list[str] = []
        stack: list[Node | str] = [self]
        while stack:
            item = stack.pop()
            if isinstance(item, str):
                parts.append(item)
            else:
                stack.extend(reversed(item.children))
        return " ".join("".join(parts).split())

    def walk(self) -> "list[Node]":
        out: list[Node] = []
        stack: list[Node] = [self]
        while stack:
            item = stack.pop()
            out.append(item)
            for child in reversed(item.children):
                if isinstance(child, Node):
                    stack.append(child)
        return out


class Tree(HTMLParser):
    VOID = {"br", "img", "meta", "link", "input", "hr", "source", "area", "base", "col"}

    def __init__(self) -> None:
        super().__init__(convert_charrefs=True)
        self.root = Node("#document", {}, None)
        self.stack: list[Node] = [self.root]

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        node = Node(tag, {key: (value or "") for key, value in attrs}, self.stack[-1])
        node.raw = self.get_starttag_text() or ""
        self.stack[-1].children.append(node)
        if tag not in self.VOID:
            self.stack.append(node)

    def handle_startendtag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        node = Node(tag, {key: (value or "") for key, value in attrs}, self.stack[-1])
        self.stack[-1].children.append(node)

    def handle_endtag(self, tag: str) -> None:
        for index in range(len(self.stack) - 1, 0, -1):
            if self.stack[index].tag == tag:
                del self.stack[index:]
                return

    def handle_data(self, data: str) -> None:
        self.stack[-1].children.append(data)


def build(body: str) -> Node:
    tree = Tree()
    tree.feed(body)
    tree.close()
    return tree.root


def parse_time(text: str) -> int | None:
    match = re.fullmatch(r"(\d{1,2}):(\d{2}):(\d{2})", text.strip())
    if match:
        hours, minutes, seconds = (int(group) for group in match.groups())
        return hours * 3600 + minutes * 60 + seconds
    match = re.fullmatch(r"(\d{1,3}):(\d{2})", text.strip())
    if match:
        minutes, seconds = (int(group) for group in match.groups())
        return minutes * 60 + seconds
    return None


def _first(nodes: list[Node]) -> Node | None:
    return nodes[0] if nodes else None


def parse_page(body: str) -> tuple[str | None, int | None, list[dict[str, Any]]]:
    """Return (event_date, event_number, rows) read from the element tree."""
    root = build(body)
    nodes = root.walk()

    event_date = None
    for node in nodes:
        if "format-date" in node.classes:
            raw = node.text()
            match = re.fullmatch(r"(\d{2})/(\d{2})/(\d{4})", raw)
            if match:
                day, month, year = (int(group) for group in match.groups())
                event_date = date(day=day, month=month, year=year).isoformat()
                break

    number = None
    for node in nodes:
        if node.tag == "span":
            raw = node.text()
            if re.fullmatch(r"#\d+", raw):
                number = int(raw[1:])
                break

    rows: list[dict[str, Any]] = []
    for row in nodes:
        if row.tag != "tr" or "Results-table-row" not in row.classes:
            continue
        attrs = row.attrs
        secs = None
        for cell in row.walk():
            if cell.tag != "td" or "Results-table-td--time" not in cell.classes:
                continue
            for inner in cell.walk():
                if "compact" in inner.classes:
                    secs = parse_time(inner.text())
                    break
            if secs is None:
                secs = parse_time(cell.text().split(" ")[0] if cell.text() else "")
            break
        if secs is None:
            continue
        try:
            position = int(attrs.get("data-position", ""))
        except ValueError:
            continue
        name = (attrs.get("data-name") or "").strip()
        # `html.parser` decodes character references inside attribute values.
        # The regex parser hashes the name as the source spells it, so take the
        # raw start tag for the name only and keep the two keys identical.
        raw_name = re.search(r'data-name="([^"]*)"', row.raw or "")
        if raw_name:
            name = raw_name.group(1).strip()
        achievement = (attrs.get("data-achievement") or "").lower()
        first_timer = any(marker in achievement for marker in FIRST_TIMER_MARKERS)
        rows.append(
            {
                "k": hashlib.sha256(f"{SALT}:{name}".encode()).hexdigest()[:16],
                "pos": position,
                "sex": (attrs.get("data-gender") or "")[:1].upper(),
                "age": attrs.get("data-agegroup") or "",
                "grade": float(attrs["data-agegrade"]) if attrs.get("data-agegrade") else None,
                "runs": int(attrs["data-runs"]) if (attrs.get("data-runs") or "").isdigit() else None,
                "secs": secs,
                "first_timer": 1 if first_timer else 0,
                "pb": 0 if first_timer else int(any(marker in achievement for marker in PB_MARKERS)),
            }
        )
    return event_date, number, rows


def main(argv: list[str]) -> int:
    for name in argv[1:]:
        body = Path(name).read_text(encoding="utf-8", errors="replace")
        event_date, number, rows = parse_page(body)
        print(f"{name}: date={event_date} number={number} rows={len(rows)}")
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main(sys.argv))
