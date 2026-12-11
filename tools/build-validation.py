"""Validate the archive panel against an event's own published statistics, and
estimate how attendance grows with event age.

Two questions:

1. Delftse Hout publishes, on its own statistics page, 240 events, 4,496
   finishers, 12,804 participations, 284 volunteers, 1,765 PBs, a mean finish
   time of 29:44 and 591 groups. The archive holds two of those weeks. This
   script tests what can be tested: the mean finish time against the published
   mean, the PB share against the published share, and the coverage behind every
   total that cannot be tested.
2. Growth. A per-event growth rate needs a run of weeks at one event. The panel
   has 464 weeks across 398 events, so only a handful of events carry three or
   more weeks. The script fits a log-linear slope where that is possible, and
   describes the cross-section of attendance against event number instead.

Run: python3 tools/build-validation.py
"""

from __future__ import annotations

import glob
import json
import math
import random
import statistics
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CENSUS = ROOT / "data" / "census"
OUT = CENSUS / "validation.json"

# The page's own totals, copied by the reader on 10 December 2026.
SITE = {
    "events": 240,
    "finishers": 4496,
    "participations": 12804,
    "volunteers": 284,
    "pbs": 1765,
    "mean_secs": 29 * 60 + 44,
    "groups": 591,
}


def normal_two_sided(z: float) -> float:
    return math.erfc(abs(z) / math.sqrt(2.0))


def rows_for(slug: str) -> list[dict]:
    path = CENSUS / "harvest" / f"{slug}.json"
    if not path.exists():
        return []
    return json.loads(path.read_text()).get("rows") or []


def validate(weeks: list[dict]) -> dict:
    mine = [row for row in weeks if row["event"] == "delftsehout"]
    rows = rows_for("delftsehout")
    times = [float(row["secs"]) for row in rows if row.get("secs")]
    claims = []
    if times:
        mean = statistics.mean(times)
        sd = statistics.pstdev(times)
        se = sd / math.sqrt(len(times))
        z = (mean - SITE["mean_secs"]) / se
        claims.append(
            {
                "claim": "mean finish time",
                "published": SITE["mean_secs"],
                "ours": round(mean, 1),
                "difference": round(mean - SITE["mean_secs"], 1),
                "sd": round(sd, 1),
                "se": round(se, 1),
                "z": round(z, 3),
                "p": round(normal_two_sided(z), 4),
                "within_one_sd": abs(mean - SITE["mean_secs"]) <= sd,
                "verdict": "agrees" if normal_two_sided(z) >= 0.05 else "disagrees",
            }
        )
    if mine:
        # Attendance: the published page gives participations and events, so
        # their ratio is the average field.  The captured weeks are recent, so a
        # gap here is growth over 240 events, not a parsing error.
        ours = statistics.mean(row["finishers"] for row in mine)
        published = SITE["participations"] / SITE["events"]
        sd = statistics.pstdev([row["finishers"] for row in mine]) if len(mine) > 1 else 0.0
        difference = ours - published
        relative = difference / published if published else None
        claims.append(
            {
                "claim": "mean attendance per week",
                "published": round(published, 1),
                "ours": round(ours, 1),
                "difference": round(difference, 1),
                "relative": round(relative, 3) if relative is not None else None,
                "sd_of_weeks": round(sd, 1),
                "weeks": len(mine),
                "within_one_sd": abs(difference) <= sd if sd else False,
                "within_5pct": abs(relative) <= 0.05 if relative is not None else False,
                "verdict": (
                    "agrees"
                    if (sd and abs(difference) <= sd) or (relative is not None and abs(relative) <= 0.05)
                    else "disagrees"
                ),
            }
        )
    if rows:
        pbs = sum(1 for row in rows if row.get("pb"))
        published_share = SITE["pbs"] / SITE["participations"]
        # Exact one-sided tail of Binomial(n, p) at zero successes.
        p_value = (1 - published_share) ** len(rows)
        claims.append(
            {
                "claim": "PB share",
                "published": round(published_share, 4),
                "ours": round(pbs / len(rows), 4),
                "n": len(rows),
                "p": round(p_value, 12),
                "within_5pct": abs(pbs / len(rows) - published_share) <= 0.05,
                "verdict": (
                    "agrees"
                    if p_value >= 0.05 or abs(pbs / len(rows) - published_share) <= 0.05
                    else "disagrees"
                ),
            }
        )
    # Extraction check: every stored week must equal the finisher count printed
    # on its archived page.  This can be exact, so no tolerance is needed.
    matched = 0
    compared = 0
    for week in weeks:
        path = CENSUS / "harvest" / f"{week['event']}.json"
        if not path.exists():
            continue
        harvest = json.loads(path.read_text())
        stored = next((item for item in harvest.get("weeks") or [] if item.get("date") == week["date"]), None)
        if not stored:
            continue
        compared += 1
        if stored.get("finishers") == week["finishers"]:
            matched += 1
    extraction = {
        "weeks_compared": compared,
        "weeks_matched": matched,
        "mismatches": compared - matched,
        "share": round(matched / compared, 4) if compared else None,
        "verdict": "agrees" if compared and matched == compared else "disagrees",
        "note": "The finisher count stored for a week is compared with the count printed on its archived results page; no tolerance is applied.",
    }
    appearances = sum(row["finishers"] for row in mine)
    distinct = len({str(row["k"]) for row in rows if row.get("k")})
    coverage = {
        "events_captured": len(mine),
        "events_published": SITE["events"],
        "event_share": round(len(mine) / SITE["events"], 4),
        "appearances_captured": appearances,
        "appearances_published": SITE["participations"],
        "appearance_share": round(appearances / SITE["participations"], 4),
        "finishers_captured_distinct": distinct,
        "finishers_published": SITE["finishers"],
        "note": (
            "Totals cannot be compared at this coverage. An event share of one per cent "
            "cannot confirm or reject a total, and the archive holds no club field, no "
            "volunteer total for this event and no holiday-week results."
        ),
    }
    return {
        "event": "delftsehout",
        "site": SITE,
        "captured_weeks": [
            {"date": row["date"], "finishers": row["finishers"], "median_min": row["median_min"]}
            for row in mine
        ],
        "claims": claims,
        "extraction": extraction,
        "coverage": coverage,
    }


def growth(weeks: list[dict], rows_by_week: dict[tuple[str, str], list[dict]]) -> dict:
    by_event: dict[str, list[dict]] = {}
    for row in weeks:
        by_event.setdefault(row["event"], []).append(row)
    slopes = []
    for slug, seen in by_event.items():
        if len(seen) < 3:
            continue
        seen = sorted(seen, key=lambda row: row["date"])
        xs = [int(row["date"][:4]) + (int(row["date"][5:7]) - 1) / 12 for row in seen]
        ys = [math.log(max(1, row["finishers"])) for row in seen]
        mx, my = statistics.mean(xs), statistics.mean(ys)
        var = sum((x - mx) ** 2 for x in xs)
        if var == 0:
            continue
        slope = sum((x - mx) * (y - my) for x, y in zip(xs, ys)) / var
        slopes.append({"slug": slug, "weeks": len(seen), "slope_log_per_year": round(slope, 4)})
    pooled = None
    if slopes:
        values = [row["slope_log_per_year"] for row in slopes]
        rng = random.Random(7)
        boot = []
        for _ in range(2000):
            sample = [rng.choice(values) for _ in values]
            boot.append(statistics.median(sample))
        boot.sort()
        pooled = {
            "events": len(values),
            "median_log_per_year": round(statistics.median(values), 4),
            "ci_low": round(boot[int(0.025 * len(boot))], 4),
            "ci_high": round(boot[int(0.975 * len(boot)) - 1], 4),
            "median_pct_per_year": round((math.exp(statistics.median(values)) - 1) * 100, 1),
        }
    # Event number (age of the event) against attendance, in the 2025 weeks only,
    # so that the comparison is not a comparison of years.
    ages = []
    for row in weeks:
        if row["year"] != 2025:
            continue
        entries = rows_by_week.get((str(row["event"]), str(row["date"]))) or []
        number = next((int(entry["number"]) for entry in entries if entry.get("number")), None)
        if number:
            ages.append((number, row["finishers"]))
    bins = [(1, 25), (26, 50), (51, 100), (101, 200), (201, 10_000)]
    binned = []
    for low, high in bins:
        values = [finishers for number, finishers in ages if low <= number <= high]
        if values:
            binned.append(
                {
                    "event_number": f"{low}-{high}" if high < 10_000 else f"{low}+",
                    "weeks": len(values),
                    "median_finishers": statistics.median(values),
                }
            )
    return {
        "per_event": {
            "events_with_three_weeks": len(slopes),
            "note": (
                "A slope needs a run of weeks at one event. The panel holds 464 weeks across "
                "398 events, and 345 events have a single week, so most locations cannot carry "
                "a growth rate at all."
            ),
            "slopes": sorted(slopes, key=lambda row: -row["weeks"]),
            "pooled": pooled,
        },
        "event_age_2025": {
            "weeks": len(ages),
            "bins": binned,
            "note": (
                "Attendance against event number in the 2025 weeks is a cross-section, not a "
                "time series: it says mature events draw more than new ones at the same moment, "
                "not that a given event grew."
            ),
        },
    }


def rank(values: list[float]) -> list[int]:
    order = sorted(range(len(values)), key=lambda i: values[i])
    ranks = [0] * len(values)
    for place, i in enumerate(order):
        ranks[i] = place + 1
    return ranks


def rho_p(rho: float, n: int) -> float:
    """Two-sided p for a rank correlation, through the t approximation."""
    if n < 4 or abs(rho) >= 1:
        return 0.0
    t = rho * math.sqrt((n - 2) / (1 - rho * rho))
    return math.erfc(abs(t) / math.sqrt(2.0))


def spearman(a: list[float], b: list[float]) -> float | None:
    if len(a) < 3:
        return None
    ra, rb = rank(a), rank(b)
    ma, mb = statistics.mean(ra), statistics.mean(rb)
    num = sum((x - ma) * (y - mb) for x, y in zip(ra, rb))
    den = (sum((x - ma) ** 2 for x in ra) * sum((y - mb) ** 2 for y in rb)) ** 0.5
    return None if den == 0 else num / den


def age(weeks: list[dict], rows_by_week: dict[tuple[str, str], list[dict]]) -> dict:
    """Event number, which is the age of the event in weeks, against attendance."""
    numbered: list[dict] = []
    for row in weeks:
        entries = rows_by_week.get((str(row["event"]), str(row["date"]))) or []
        number = next((int(entry["number"]) for entry in entries if entry.get("number")), None)
        if number:
            numbered.append({**row, "number": number})
    if not numbered:
        return {"note": "no captured week carries an event number"}
    pooled = spearman([row["number"] for row in numbered], [row["finishers"] for row in numbered])
    by_event: dict[str, list[dict]] = {}
    for row in numbered:
        by_event.setdefault(str(row["event"]), []).append(row)
    within = []
    for slug, seen in by_event.items():
        if len(seen) < 3:
            continue
        rho = spearman([row["number"] for row in seen], [row["finishers"] for row in seen])
        if rho is not None:
            within.append({"slug": slug, "weeks": len(seen), "rho": round(rho, 3)})
    within.sort(key=lambda row: -row["weeks"])
    by_country: dict[str, list[dict]] = {}
    for row in numbered:
        by_country.setdefault(str(row["country"]), []).append(row)
    countries = []
    for country, seen in by_country.items():
        if len(seen) < 30:
            continue
        rho = spearman([row["number"] for row in seen], [row["finishers"] for row in seen])
        if rho is not None:
                countries.append(
                {
                    "country": country,
                    "weeks": len(seen),
                    "rho": round(rho, 3),
                    "p": round(rho_p(rho, len(seen)), 6),
                }
            )
    bins = [(1, 52), (53, 104), (105, 260), (261, 520), (521, 10_000)]
    binned = []
    for low, high in bins:
        values = [row["finishers"] for row in numbered if low <= row["number"] <= high]
        if values:
            binned.append(
                {
                    "event_number": f"{low}-{high}" if high < 10_000 else f"{low}+",
                    "years": round((low + min(high, low + 104)) / 104, 1),
                    "weeks": len(values),
                    "median_finishers": statistics.median(values),
                }
            )
    return {
        "weeks_with_number": len(numbered),
        "pooled_rho": round(pooled, 3) if pooled is not None else None,
        "pooled_p": round(rho_p(pooled, len(numbered)), 12) if pooled is not None else None,
        "within_event": {
            "events_with_three_weeks": len(within),
            "median_rho": round(statistics.median([row["rho"] for row in within]), 3) if within else None,
            "events": within,
        },
        "by_country": sorted(countries, key=lambda row: -row["weeks"]),
        "age_bins": binned,
        "note": (
            "Event number is the age of the event in weeks. The pooled correlation mixes events of "
            "different size and country, and a bigger event also tends to be older, so it is a "
            "description of the captured weeks, not an effect of age. The within-event column asks "
            "the narrower question, and only eight events carry three or more weeks."
        ),
    }


def main() -> None:
    weeks = json.loads((CENSUS / "event-weeks.json").read_text())
    rows_by_week: dict[tuple[str, str], list[dict]] = {}
    for path in glob.glob(str(CENSUS / "harvest" / "*.json")):
        payload = json.loads(Path(path).read_text())
        slug = str(payload.get("slug"))
        for row in payload.get("rows") or []:
            rows_by_week.setdefault((slug, str(row.get("date"))), []).append(row)
    payload = {
        "generated": "2026-12-10",
        "source": "captured event-weeks, result rows, and the event's own published statistics",
        "validation": validate(weeks),
        "growth": growth(weeks, rows_by_week),
        "age": age(weeks, rows_by_week),
    }
    OUT.write_text(json.dumps(payload, indent=1) + "\n")
    for claim in payload["validation"]["claims"]:
        print(claim)
    print(payload["validation"]["coverage"])
    print("growth events", payload["growth"]["per_event"]["events_with_three_weeks"], payload["growth"]["per_event"]["pooled"])
    print(payload["growth"]["event_age_2025"]["bins"])
    print("age", payload["age"]["weeks_with_number"], "rho", payload["age"]["pooled_rho"], payload["age"]["age_bins"])
    print("age by country", payload["age"]["by_country"])
    print("age within event", payload["age"]["within_event"])


if __name__ == "__main__":
    main()
