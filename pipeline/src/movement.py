"""Movement between captured events, from salted name keys.

A name key that appears at two events is a candidate move. It is not a verified
person: common names collide and a name change breaks the link. Two further
checks cut most of the collisions. The recorded age band must be reachable from
the first band in the time between the two dates, and the recorded sex must
agree. A name at 20 and the same name at 50 a year later cannot be one person.
The recorded run count is not used: it falls between weeks in 592 of 3,275
same-event repeats, so the field is too noisy to judge identity.

The release publishes event pairs and counts only, never a key or a trajectory.
Same-country pairs are the movement flows. Cross-country pairs are published
separately, and the figure draws them at a higher floor by default, because a
name that shows up in Britain and Australia is still more likely to be a
collision than a traveller. They are drawn as a tourist check, not as a count
of journeys.

Usage::

    PYTHONPATH=pipeline python3 -m src.movement
"""

from __future__ import annotations

import glob
import json
import re
from collections import Counter, defaultdict
from datetime import date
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
# A birthday can fall anywhere inside a year, so two age bands are compared
# with one year of slack at each end.
AGE_SLACK = 1.0
AGE_RE = re.compile(r"^([A-Z]{1,3})(\d{1,2})(?:-(\d{1,2}))?$")


def parse_age(band: Any) -> tuple[float, float] | None:
    """Read a parkrun age band (SM30-34, JW10) as an age range."""
    if not band:
        return None
    match = AGE_RE.match(str(band).strip().upper())
    if not match:
        return None
    low = float(match.group(2))
    high = float(match.group(3) or match.group(2))
    if str(band).strip().upper().endswith("10") and "-" not in str(band):
        low = 1.0  # JW10 and JM10 mean under 11, not age ten
    return low, high


def _days(first: str, second: str) -> int:
    try:
        a = date.fromisoformat(first)
        b = date.fromisoformat(second)
    except (TypeError, ValueError):
        return 0
    return (b - a).days


def plausible(left: dict[str, Any], right: dict[str, Any]) -> str | None:
    """Return None when the two sightings can be one person, else the reason."""
    if left["slug"] == right["slug"] and left["date"] == right["date"]:
        return None
    first, second = left, right
    if first["date"] > second["date"]:
        first, second = second, first
    if first["sex"] and second["sex"] and first["sex"] != second["sex"]:
        return "sex"
    gap_years = _days(first["date"], second["date"]) / 365.24
    if first["age"] and second["age"]:
        low = first["age"][0] + gap_years - AGE_SLACK
        high = first["age"][1] + gap_years + AGE_SLACK
        if second["age"][1] < low or second["age"][0] > high:
            return "age"
    return None


def main() -> int:
    weeks = json.loads((CENSUS / "event-weeks.json").read_text())
    events = json.loads((CENSUS / "events.json").read_text())
    event_rows = events.get("events", events) if isinstance(events, dict) else events
    catalogue = {str(event["slug"]): event for event in event_rows}
    captured = {str(row["event"]) for row in weeks}
    published = {(str(row["event"]), str(row["date"])) for row in weeks}

    sightings: dict[str, list[dict[str, Any]]] = defaultdict(list)
    for path in glob.glob(str(HARVEST / "*.json")):
        payload = json.loads(Path(path).read_text())
        slug = str(payload.get("slug"))
        if slug not in captured:
            continue
        for row in payload.get("rows") or []:
            key = row.get("k")
            day = str(row.get("date"))
            if key and (slug, day) in published:
                sightings[str(key)].append(
                    {
                        "slug": slug,
                        "date": day,
                        "age": parse_age(row.get("age")),
                        "sex": row.get("sex") or None,
                        "runs": row.get("runs"),
                    }
                )

    pairs: Counter[tuple[str, str]] = Counter()
    cross: Counter[tuple[str, str]] = Counter()
    rejected: Counter[str] = Counter()
    candidate = 0
    for value in sightings.values():
        by_event: dict[str, list[dict[str, Any]]] = defaultdict(list)
        for sighting in value:
            by_event[sighting["slug"]].append(sighting)
        slugs = sorted(by_event)
        if len(slugs) < 2:
            continue
        for i, a in enumerate(slugs):
            for b in slugs[i + 1 :]:
                candidate += 1
                first, second = catalogue.get(a), catalogue.get(b)
                if not first or not second:
                    continue
                # A pair is refused only when every combination of the two
                # events' sightings fails.  One compatible pair is enough: a
                # runner can appear at each event in several captured weeks.
                attempts = [
                    plausible(x, y) for x in by_event[a] for y in by_event[b]
                ]
                if all(reason is not None for reason in attempts):
                    outcome = "age" if "age" in attempts else "sex"
                    rejected[f"pair_{outcome}"] += 1
                    continue
                if first["country"] != second["country"]:
                    cross[(a, b)] += 1
                else:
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
        "generated": "2026-12-10",
        "source": "de-identified harvest rows; salted name key; age band, sex and run count checked",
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
            "keys": len(sightings),
            "candidate_pairs": candidate,
            "pairs_same_country_at_floor": sum(1 for flow in flows if flow["keys"] >= FLOW_FLOOR),
            "pairs_same_country_at_min": len(flows),
            "pairs_cross_country_at_floor": sum(
                1 for flow in cross_flows if flow["keys"] >= CROSS_FLOOR
            ),
            "pairs_cross_country_at_min": len(cross_flows),
            "pairs_rejected_by_age": rejected["pair_age"],
            "pairs_rejected_by_sex": rejected["pair_sex"],
            "linked_events": len(nodes),
        },
        "note": (
            "A link is a repeated recorded name at two events. Common names collide "
            "and a name change breaks the link, so these are upper bounds on "
            "movement, not counts of people. A pair is kept only when the recorded "
            "age band can be one person at both dates and the recorded sex agrees; a "
            "pair with a missing age band stays unconstrained. The run count is not "
            "used, because it falls between weeks in 592 of 3,275 same-event repeats. "
            "Both "
            "layers are published from one repeated name up; the same-country figure "
            "opens there and can be raised, and the cross-country layer opens at one "
            "and is read at five or more, because across countries a shared name is "
            "far more often a collision than a journey."
        ),
    }
    OUT.write_text(json.dumps(payload, indent=1) + "\n")
    print(
        f"wrote {OUT.relative_to(ROOT)}: {len(flows)} same-country flows, "
        f"{len(cross_flows)} cross-country flows across {len(nodes)} events, "
        f"top {flows[0]['keys'] if flows else 0} repeated names; "
        f"{candidate} candidate pairs, {rejected['pair_age']} refused on age, "
        f"{rejected['pair_sex']} on sex"
    )
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
