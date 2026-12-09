"""Aggregate cross-event linkage of the salted name key.

The key links rows with the same recorded name across the captured panel. This
is not a person identifier. The module publishes counts and event pairs only;
no key, row or trajectory leaves the analysis.
"""

from __future__ import annotations

import glob
import json
from collections import Counter, defaultdict
from pathlib import Path

from .census import CENSUS, HARVEST

OUT = CENSUS / "linkage.json"


def main() -> int:
    events: dict[str, set[str]] = defaultdict(set)
    rows = 0
    for path in glob.glob(str(HARVEST / "*.json")):
        payload = json.loads(Path(path).read_text())
        for row in payload.get("rows") or []:
            key = row.get("k")
            event = row.get("event")
            if key and event:
                events[str(key)].add(str(event))
                rows += 1
    multi = {key: value for key, value in events.items() if len(value) >= 2}
    pairs = Counter(tuple(sorted(value)) for value in multi.values())
    payload = {
        "generated": "2026-12-09",
        "source": "de-identified harvest rows; salted name key",
        "rows": rows,
        "keys": len(events),
        "keys_multi_event": len(multi),
        "share_multi_event": round(len(multi) / len(events), 4) if events else 0,
        "max_events_for_one_key": max((len(value) for value in events.values()), default=0),
        "pairs": len(pairs),
        "top_pairs": [
            {"events": list(pair), "keys": count}
            for pair, count in pairs.most_common(20)
        ],
        "note": "A repeated name key is not a verified person. Common names collide and a name change breaks the link. No key or person trajectory is published.",
    }
    OUT.write_text(json.dumps(payload, indent=1) + "\n")
    print(json.dumps({key: payload[key] for key in ("rows", "keys", "keys_multi_event", "share_multi_event", "max_events_for_one_key", "pairs")}, indent=1))
    return 0


if __name__ == "__main__":  # pragma: no cover
    raise SystemExit(main())
