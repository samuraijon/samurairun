"""Same-country movement between captured events, from salted name keys.

A name key that appears at two events in the same country is a candidate move.
It is not a verified person: common names collide, and a name change breaks the
link. The release publishes event pairs and counts only, never a key or a
trajectory, and only pairs with at least one repeated name.

Same-country pairs are the movement flows. Cross-country pairs are published
separately, and the figure draws them at a higher floor by default, because a
name that shows up in Britain and Australia is far more likely to be a
collision than a traveller. They are drawn as a tourist check, not as a count
of journeys.

Usage::

    PYTHONPATH=pipeline python3 -m src.movement
"""

from __future__ import annotations

import glob
import json
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

ROOT = Path(__file__).resolve().parents[2]
CENSUS = ROOT / "data" / "census"
HARVEST = CENSUS / "harvest"
OUT = CENSUS / "movement.json"
FLOW_FLOOR = 3
# The release carries every same-country pair, down to one shared name, so the
# figure can be read at any floor.  Three is the default, because one shared
# name is usually a common name rather than a move.
MIN_FLOOR = 1
# Cross-country pairs are published from one repeated name up, so the reader
# can lower the floor and see every candidate.  Five is the default, because
# two events in different countries that share five names are still usually
# common names, not five tourists.
CROSS_FLOOR = 5
CROSS_MIN_FLOOR = 1


def main() -> int:
    weeks = json.loads((CENSUS / "event-weeks.json").read_text())
    events = json.loads((CENSUS / "events.json").read_text())
    event_rows = events.get("events", events) if isinstance(events, dict) else events
    catalogue = {str(event["slug"]): event for event in event_rows}
    captured = {str(row["event"]) for row in weeks}
    published = {(str(row["event"]), str(row["date"])) for row in weeks}

    seen: dict[str, set[str]] = defaultdict(set)
    for path in glob.glob(str(HARVEST / "*.json")):
        payload = json.loads(Path(path).read_text())
        slug = str(payload.get("slug"))
        if slug not in captured:
            continue
        for row in payload.get("rows") or []:
            key = row.get("k")
            day = str(row.get("date"))
            if key and (slug, day) in published:
                seen[str(key)].add(slug)

    pairs: Counter[tuple[str, str]] = Counter()
    cross: Counter[tuple[str, str]] = Counter()
    for value in seen.values():
        if len(value) < 2:
            continue
        ordered = sorted(value)
        for i, a in enumerate(ordered):
            for b in ordered[i + 1 :]:
                first, second = catalogue.get(a), catalogue.get(b)
                if not first or not second:
                    continue
                if first["country"] != second["country"]:
                    cross[(a, b)] += 1
                    continue
                pairs[(a, b)] += 1

    flows = [
        {
            "a": a,
            "b": b,
            "country": catalogue[a]["country"],
            "keys": count,
        }
        for (a, b), count in pairs.items()
        if count >= MIN_FLOOR
    ]
    flows.sort(key=lambda flow: -flow["keys"])
    cross_flows = [
        {
            "a": a,
            "b": b,
            "country": catalogue[a]["country"],
            "other_country": catalogue[b]["country"],
            "keys": count,
        }
        for (a, b), count in cross.items()
        if count >= CROSS_MIN_FLOOR
    ]
    cross_flows.sort(key=lambda flow: -flow["keys"])
    countries = Counter(flow["country"] for flow in flows)
    by_country = []
    for country, _ in countries.most_common():
        nodes = sorted({flow["a"] for flow in flows if flow["country"] == country} | {flow["b"] for flow in flows if flow["country"] == country})
        by_country.append(
            {
                "country": country,
                "flows": countries[country],
                "keys": int(sum(flow["keys"] for flow in flows if flow["country"] == country)),
                "events": len(nodes),
            }
        )

    nodes: dict[str, dict[str, Any]] = {}
    for flow in [*flows, *cross_flows]:
        for slug in (flow["a"], flow["b"]):
            event = catalogue[slug]
            nodes[slug] = {
                "slug": slug,
                "name": event.get("name") or slug,
                "country": event["country"],
                "lat": event["lat"],
                "lon": event["lon"],
            }

    payload = {
        "generated": "2026-12-09",
        "source": "de-identified harvest rows; salted name key",
        "floor": FLOW_FLOOR,
        "min_floor": MIN_FLOOR,
        "cross_floor": CROSS_FLOOR,
        "cross_min_floor": CROSS_MIN_FLOOR,
        "events": sorted(nodes.values(), key=lambda node: node["name"]),
        "flows": flows,
        "cross": cross_flows,
        "countries": by_country,
        "totals": {
            "captured_events": len(captured),
            "keys": len(seen),
            "pairs_same_country_at_floor": sum(1 for flow in flows if flow["keys"] >= FLOW_FLOOR),
            "pairs_same_country_at_min": len(flows),
            "pairs_cross_country_at_floor": sum(
                1 for flow in cross_flows if flow["keys"] >= CROSS_FLOOR
            ),
            "pairs_cross_country_at_min": len(cross_flows),
            "linked_events": len(nodes),
        },
        "note": (
            "A link is a repeated recorded name at two events. Common names collide "
            "and a name change breaks the link, so these are upper bounds on "
            "movement, not counts of people. Both layers are published from one "
            "repeated name up; the same-country figure opens there and can be raised, "
            "and the cross-country layer opens at one and is read at five or more, "
            "because across countries a shared name is far more often a collision "
            "than a journey."
        ),
    }
    OUT.write_text(json.dumps(payload, indent=1) + "\n")
    print(
        f"wrote {OUT.relative_to(ROOT)}: {len(flows)} same-country flows, "
        f"{len(cross_flows)} cross-country flows across {len(nodes)} events, "
        f"top {flows[0]['keys'] if flows else 0} repeated names"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
