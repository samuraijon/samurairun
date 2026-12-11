"""Copy the local census profile onto every captured event-week.

The census value belongs to the event, not to the week, so it repeats across
the weeks of one event. That is what the rank matrix needs: one column per
measure, aligned with the other event-week columns.
"""

from __future__ import annotations

import json
import math
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
CENSUS = ROOT / "data" / "census"
PUBLIC = ROOT / "public" / "census"
DEMO = ROOT / "data" / "demography" / "index.json"

FIELDS = {
    "area_median_age": "median_age",
    "area_share_65": "share_65_plus",
    "area_share_0_17": "share_0_17",
    "area_share_female": "share_female",
}


def main() -> int:
    demo = json.loads(DEMO.read_text())["events"]
    for folder in (CENSUS, PUBLIC):
        path = folder / "event-weeks.json"
        if not path.exists():
            continue
        weeks = json.loads(path.read_text())
        for row in weeks:
            values = demo.get(row.get("event"), {})
            for column, source in FIELDS.items():
                row[column] = values.get(source)
            population = values.get("population")
            row["area_population_log"] = round(math.log(population), 4) if population else None
        path.write_text(json.dumps(weeks, separators=(",", ":")) + "\n")
        print(f"{path.relative_to(ROOT)}: {len(weeks)} rows, {sum(1 for r in weeks if r.get('area_median_age') is not None)} with a profile")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
