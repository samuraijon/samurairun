"""First look: does the local census profile move with the field size?

Outcome: mean finishers per captured week for an event.
Predictors: the census values of the area around the start point.
Method: rank correlation inside each country, then pooled after centring each
value on its country mean. This is descriptive; it does not separate the area
from the event or the course.
"""

from __future__ import annotations

import json
import math
import statistics
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FIELDS = ["population", "median_age", "share_0_17", "share_65_plus", "share_female"]


def ranks(values: list[float]) -> list[float]:
    order = sorted(range(len(values)), key=lambda i: values[i])
    out = [0.0] * len(values)
    i = 0
    while i < len(order):
        j = i
        while j + 1 < len(order) and values[order[j + 1]] == values[order[i]]:
            j += 1
        rank = (i + j) / 2 + 1
        for k in range(i, j + 1):
            out[order[k]] = rank
        i = j + 1
    return out


def pearson(xs: list[float], ys: list[float]) -> float | None:
    n = len(xs)
    if n < 4:
        return None
    mx, my = statistics.fmean(xs), statistics.fmean(ys)
    sx = math.sqrt(sum((x - mx) ** 2 for x in xs))
    sy = math.sqrt(sum((y - my) ** 2 for y in ys))
    if not sx or not sy:
        return None
    return sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / (sx * sy)


def spearman(xs: list[float], ys: list[float]) -> float | None:
    return pearson(ranks(xs), ranks(ys))


def main() -> int:
    events = {
        event["slug"]: event
        for event in json.loads((ROOT / "data/census/events.json").read_text())
        if event.get("weeks", 0) > 0
    }
    demo = json.loads((ROOT / "data/demography/index.json").read_text())["events"]
    rows = []
    for slug, values in demo.items():
        event = events.get(slug)
        if not event or not event.get("weeks"):
            continue
        field = event["rows"] / event["weeks"]
        if field < 10:
            continue
        rows.append({"slug": slug, "country": values["country"], "field": field, **values})

    by_country: dict[str, list[dict]] = {}
    for row in rows:
        by_country.setdefault(row["country"], []).append(row)

    result: dict = {"events": len(rows), "by_country": {}, "pooled": {}}
    for country, group in sorted(by_country.items()):
        if len(group) < 8:
            continue
        entry = {"events": len(group), "median_field": round(statistics.median(r["field"] for r in group), 1)}
        logs = [math.log(r["field"]) for r in group]
        for field in FIELDS:
            pairs = [(math.log(r["field"]), r[field]) for r in group if r.get(field) is not None]
            if len(pairs) >= 8:
                entry[field] = round(spearman([p[0] for p in pairs], [p[1] for p in pairs]) or 0, 3)
        entry["log_field_vs_log_population"] = round(
            spearman([math.log(r["field"]) for r in group], [math.log(r["population"]) for r in group]) or 0, 3
        )
        result["by_country"][country] = entry

    # Pooled: centre each value and the outcome on the country mean, so a
    # country difference in size cannot create a correlation.
    centred = []
    for group in by_country.values():
        if len(group) < 8:
            continue
        mean_log = statistics.fmean(math.log(r["field"]) for r in group)
        for row in group:
            item = {"y": math.log(row["field"]) - mean_log, "population": math.log(row["population"]) - statistics.fmean(math.log(r["population"]) for r in group)}
            for field in FIELDS:
                if row.get(field) is not None:
                    mean = statistics.fmean(r[field] for r in group if r.get(field) is not None)
                    item[field] = row[field] - mean
            centred.append(item)
    for field in ["population", *FIELDS]:
        pairs = [(r["y"], r[field]) for r in centred if r.get(field) is not None]
        if len(pairs) >= 20:
            result["pooled"][field] = round(spearman([p[0] for p in pairs], [p[1] for p in pairs]) or 0, 3)
    result["pooled"]["events"] = len(centred)

    (ROOT / "data/demography/analysis.json").write_text(json.dumps(result, indent=1) + "\n")
    print(json.dumps(result, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
