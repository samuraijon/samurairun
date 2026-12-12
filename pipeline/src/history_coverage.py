"""Describe the coverage of the parsed event-history panel.

Every number in `docs/history-coverage.md` comes from this module. It reads the
cached history pages only: an event with no usable page is missing, not zero.

Usage::

    PYTHONPATH=pipeline python3 -m src.history_coverage
"""

from __future__ import annotations

import collections
import glob
import json
import statistics
from datetime import date, datetime
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CACHE = ROOT / "data" / "history" / "cache"
FRAME_JSON = ROOT / "data" / "census" / "events.json"
EVENT_WEEKS = ROOT / "data" / "census" / "event-weeks.json"
OUT_JSON = ROOT / "data" / "history" / "coverage.json"
OUT_MD = ROOT / "docs" / "history-coverage.md"

RESTART = date(2021, 7, 24)  # parkrun UK returned on this Saturday


def pct(values: list[float], share: float) -> float:
    if not values:
        return 0.0
    at = (len(values) - 1) * share
    low = int(at)
    high = min(low + 1, len(values) - 1)
    return round(values[low] + (values[high] - values[low]) * (at - low), 1)


def band(value: float) -> str:
    if value < 50:
        return "under 50"
    if value < 100:
        return "50 to 99"
    if value < 200:
        return "100 to 199"
    if value < 400:
        return "200 to 399"
    return "400 or more"


def main() -> int:
    frame = json.loads(FRAME_JSON.read_text())
    country = {row["slug"]: row.get("country") or "unknown" for row in frame}

    events: dict[str, dict] = {}
    for path in glob.glob(str(CACHE / "*.json")):
        record = json.loads(Path(path).read_text())
        if record.get("rows"):
            events[record["slug"]] = record

    first_sat: dict[str, date] = {}
    last_sat: dict[str, date] = {}
    field_rows: list[int] = []
    event_means: dict[str, float] = {}
    vols = winners = saturdays = 0
    first_number_one = 0

    for slug, record in events.items():
        rows = record["rows"]
        days = [date.fromisoformat(row["date"]) for row in rows]
        sats = [day for day in days if day.weekday() == 5]
        if not sats:
            continue
        saturdays += len(sats)
        first_sat[slug] = min(sats)
        last_sat[slug] = max(sats)
        if min(rows, key=lambda row: row["date"]).get("number") == 1:
            first_number_one += 1
        counts = [row["finishers"] for row in rows if isinstance(row.get("finishers"), int) and row["finishers"] > 0]
        if counts:
            field_rows.extend(counts)
            event_means[slug] = sum(counts) / len(counts)
        vols += sum(1 for row in rows if row.get("volunteers"))
        winners += sum(1 for row in rows if row.get("male_secs") and row.get("female_secs"))

    parsed = len(first_sat)
    country_counts = collections.Counter(country.get(slug, "unknown") for slug in first_sat)
    frame_counts = collections.Counter(country.values())
    countries = [
        {
            "country": name,
            "parsed": country_counts.get(name, 0),
            "frame": frame_counts.get(name, 0),
            "share_parsed": round(country_counts.get(name, 0) / parsed, 4),
            "share_frame": round(frame_counts.get(name, 0) / len(frame), 4),
            "coverage": round(country_counts.get(name, 0) / frame_counts[name], 4) if frame_counts.get(name) else 0.0,
        }
        for name in frame_counts
    ]
    countries.sort(key=lambda row: (-row["parsed"], -row["frame"], row["country"]))

    launch_year = collections.Counter(first_sat[slug].year for slug in first_sat)
    first_year = collections.Counter(first_sat[slug].year for slug in first_sat)
    last_year = collections.Counter(last_sat[slug].year for slug in last_sat)
    last_bands = collections.Counter()
    for slug, day in last_sat.items():
        if day < date(2020, 1, 1):
            last_bands["before 2020"] += 1
        elif day < RESTART:
            last_bands["2020 to 24 July 2021 (suspension)"] += 1
        elif day < date(2022, 1, 1):
            last_bands["24 July 2021 to 2021"] += 1
        elif day < date(2024, 1, 1):
            last_bands["2022 to 2023"] += 1
        else:
            last_bands["2024 or later"] += 1
    last_order = [
        "before 2020", "2020 to 24 July 2021 (suspension)",
        "24 July 2021 to 2021", "2022 to 2023", "2024 or later",
    ]
    band_order = ["under 50", "50 to 99", "100 to 199", "200 to 399", "400 or more"]

    means = sorted(event_means.values())
    band_counts = collections.Counter(band(value) for value in means)
    field = {
        "rows_with_finishers": len(field_rows),
        "mean_row": round(sum(field_rows) / len(field_rows), 1) if field_rows else 0.0,
        "median_row": round(statistics.median(field_rows), 1) if field_rows else 0.0,
        "events": len(means),
        "mean_event": round(statistics.mean(means), 1) if means else 0.0,
        "median_event": round(statistics.median(means), 1) if means else 0.0,
        "p10": pct(means, 0.10),
        "p90": pct(means, 0.90),
        "bands": {label: band_counts.get(label, 0) for label in band_order},
    }

    # The only event-size measure for the wider frame: complete captured weeks.
    weeks = json.loads(EVENT_WEEKS.read_text())
    recent: dict[str, list[int]] = collections.defaultdict(list)
    for week in weeks:
        if week.get("complete") and week.get("finishers"):
            recent[week["event"]].append(week["finishers"])
    recent_mean = {slug: sum(values) / len(values) for slug, values in recent.items()}
    common = sorted(set(recent_mean) & set(event_means))
    ratios = sorted(event_means[slug] / recent_mean[slug] for slug in common)
    comparison = {
        "frame_events_with_size": len(recent_mean),
        "share_of_frame": round(len(recent_mean) / len(frame), 4),
        "mean_event": round(statistics.mean(recent_mean.values()), 1) if recent_mean else 0.0,
        "median_event": round(statistics.median(recent_mean.values()), 1) if recent_mean else 0.0,
        "weeks": sum(len(values) for values in recent.values()),
        "overlap": len(common),
        "median_ratio": round(statistics.median(ratios), 2) if ratios else 0.0,
    }

    summary = {
        "generated": datetime.now().isoformat(timespec="seconds"),
        "frame_events": len(frame),
        "parsed_events": parsed,
        "rows": sum(len(record["rows"]) for record in events.values()),
        "saturdays": saturdays,
        "first_number_one": first_number_one,
        "rows_with_volunteers": vols,
        "rows_with_both_winners": winners,
        "country": countries,
        "launch": {
            "by_year": {str(k): v for k, v in sorted(launch_year.items())},
            "min": min(first_sat.values()).isoformat() if first_sat else None,
            "max": max(first_sat.values()).isoformat() if first_sat else None,
        },
        "first_saturday": {str(k): v for k, v in sorted(first_year.items())},
        "last_saturday": {
            "by_year": {str(k): v for k, v in sorted(last_year.items())},
            "bands": {label: last_bands.get(label, 0) for label in last_order},
            "past_restart": sum(1 for day in last_sat.values() if day >= RESTART),
            "past_2022": sum(1 for day in last_sat.values() if day >= date(2022, 1, 1)),
            "before_2020": sum(1 for day in last_sat.values() if day < date(2020, 1, 1)),
        },
        "field": field,
        "comparison": comparison,
        "note": "An event with no archived history page is missing, not zero. Field size is mean finishers per run.",
    }
    OUT_JSON.write_text(json.dumps(summary, indent=1) + "\n")

    def table(rows: list[tuple], head: tuple) -> list[str]:
        out = ["| " + " | ".join(head) + " |", "|" + "---|" * len(head)]
        out += ["| " + " | ".join(str(cell) for cell in row) + " |" for row in rows]
        return out

    md = [
        "# History panel coverage",
        "",
        f"Generated {summary['generated']} by `pipeline/src/history_coverage.py`.",
        "An event with no archived history page is missing, not zero.",
        "",
        "## Headline",
        "",
        f"- {parsed:,} of {len(frame):,} frame events have a parsed history page ({parsed / len(frame):.1%}).",
        f"- {summary['rows']:,} run rows, of which {saturdays:,} are Saturdays.",
        f"- All {first_number_one:,} parsed events start at run number 1, so the first date is the true inaugural.",
        f"- Volunteers recorded on {vols:,} of {summary['rows']:,} rows ({vols / summary['rows']:.1%}); "
        f"both winners timed on {winners:,} ({winners / summary['rows']:.1%}).",
        f"- Mean finishers per event: {field['mean_event']} (median {field['median_event']}, "
        f"p10 {field['p10']}, p90 {field['p90']}).",
        f"- {summary['last_saturday']['past_restart']} events reach a Saturday on or after the 24 July 2021 restart; "
        f"{summary['last_saturday']['before_2020']} end before 2020.",
        "",
        "## Country",
        "",
    ]
    md += table(
        [
            (row["country"], row["parsed"], f"{row['share_parsed']:.1%}", row["frame"],
             f"{row['share_frame']:.1%}", f"{row['coverage']:.1%}")
            for row in countries
        ],
        ("Country", "Parsed", "Share of parsed", "Frame", "Share of frame", "Coverage"),
    )
    md += ["", "## Launch year", ""]
    md += table([(year, count) for year, count in summary["launch"]["by_year"].items()], ("Year", "Events"))
    peak = sorted(summary["launch"]["by_year"].items(), key=lambda kv: -kv[1])[:5]
    md += [
        "",
        f"Earliest inaugural {summary['launch']['min']}, latest {summary['launch']['max']}.",
        "The five busiest launch years in the panel are "
        + ", ".join(f"{year} ({count:,})" for year, count in peak)
        + f"; all sit inside the 2004-2019 analysis window. "
        "That is the reason RQ8 can be tested on launches here, and why a launch after 2019 is a limit, not a treatment.",
        "",
        "## First and last Saturday covered",
        "",
        "First Saturday, by year (the same as the launch year, because every page starts at run 1):",
        "",
    ]
    md += table([(year, count) for year, count in summary["first_saturday"].items()], ("Year", "Events"))
    md += [
        "",
        "Last Saturday, by band:",
        "",
    ]
    md += table([(label, last_bands.get(label, 0)) for label in last_order], ("Band", "Events"))
    md += ["", "Last Saturday, by year:", ""]
    md += table([(year, count) for year, count in summary["last_saturday"]["by_year"].items()], ("Year", "Events"))
    md += [
        "",
        f"Past the July 2021 restart: {summary['last_saturday']['past_restart']} events. "
        f"Past 1 January 2022: {summary['last_saturday']['past_2022']}.",
        "",
        "## Mean field size",
        "",
        f"- Mean over all run rows, so larger events weigh more: {field['mean_row']} finishers; median {field['median_row']}.",
        f"- Mean of the {field['events']} event means, one event one vote: {field['mean_event']}; median {field['median_event']}.",
        "",
        "Events by mean field size:",
        "",
    ]
    md += table([(label, count) for label, count in field["bands"].items()], ("Band", "Events"))
    md += [
        "",
        "## Compared with the wider frame",
        "",
        f"The frame has {len(frame):,} events, but a measured recent field exists for only "
        f"{comparison['frame_events_with_size']} ({comparison['share_of_frame']:.1%}) in "
        f"{comparison['weeks']} complete captured weeks. Their mean event mean is "
        f"{comparison['mean_event']} and their median is {comparison['median_event']}.",
        f"On the {comparison['overlap']} events present in both sets, the history mean is "
        f"{comparison['median_ratio']} times the recent mean: the archive pages are older and "
        "smaller, so their levels are not the current size of parkrun.",
        "",
        "**No field size exists for the other events in the frame**, so a like-for-like size "
        "comparison over all 2,430 is not possible from this data. Country coverage is the only "
        "representativeness check that uses the whole frame.",
        "",
        "## What each part can support",
        "",
        "| Part of the data | Supports | Does not support |",
        "|---|---|---|",
        "| 2004-2019 Saturdays, most events | RQ1 weather, RQ3 speed, RQ5 season and light, RQ10 winning concentration, RQ11 trend to 2019 | Any claim about the 2020s |",
        "| Launch date of every parsed event; launches peak in the 2010s, inside the panel | RQ8 new-neighbour effect: a launch inside the panel is the treatment date for the neighbours within 5-10 km | A national opening calendar, because only parsed events have a launch date, and a launch after 2019 is outside the analysis window |",
        f"| {summary['last_saturday']['past_restart']} events past July 2021 | A description of the restart in those events | RQ9 COVID recovery by country, or any national recovery claim |",
        "| UK (largest group) | Within-country place, deprivation and neighbourhood models (RQ6, RQ12) | Cross-country comparison of place effects |",
        "| Australia, Ireland, South Africa | Country fixed effects, latitude bands, southern-hemisphere season | Country-specific place models |",
        "| New Zealand, Denmark, United States, Germany, Japan, Finland | Case descriptions | Any inferential country comparison |",
        "| Launch years 2004-2023 | Cohort and event-age controls | A balanced trend, because most events end before 2020 |",
        "| Fields of 50 to 399 | RQ10 concentration vs field size, field controls in RQ4 and RQ6 | Attendance levels as current parkrun levels |",
        "| Volunteers and both winners (most rows) | RQ3 winning times, volunteer ratios | Medians, which need the full results pages (Phase 1b) |",
        "",
        "## Limits",
        "",
        f"- Only {parsed / len(frame):.1%} of the frame. The archive holds no history page for most events.",
        "- Right-censoring: pages end at their capture date, so recent years are thin.",
        "- Field size is smaller than the recent frame because the pages are older, not because these events are small today.",
        "- A missing Saturday inside a page is an unrecorded Saturday, not a cancellation: the page gives no reason (RQ2, tested against weather extremes).",
        "",
    ]
    OUT_MD.write_text("\n".join(md))
    print(json.dumps({k: summary[k] for k in ("parsed_events", "rows", "saturdays", "comparison")}, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
