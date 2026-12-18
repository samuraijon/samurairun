"""Build the paper v3 manuscript from its template and results.json.

Inputs:
    paper/paper-v3.template.md    text with {{path}} and {{path:fmt}} placeholders
    data/paper/results.json       every number (written by paper_analysis.py)
    data/paper/panel.parquet      for Table 2 cross-checks (not required)

Outputs:
    paper/paper-v3.md             the manuscript with numbers filled in
    paper/paper-v3.pdf            PDF copy (fpdf2; skipped with a message if missing)
    docs/results-v3.md            auto-generated tables of every estimate
    qa/paper-v3-numbers.json      the numbers check result

Placeholder forms:
    {{rq1.full.temp_mean.pct_per_sd}}        value as stored
    {{rq1.full.temp_mean.beta:+.2f}}         python format spec after ':'
    {{pct:rq1.temp_curve.min_value}}         100*(exp(v)-1) as % with one decimal
    {{table:sources}} / {{table:sample}} / {{table:models}} / {{table:validation}}   generated markdown tables

Checks (exit code 1 on failure):
    1. every placeholder resolves;
    2. every numeric token in the rendered text either comes from results.json or
       is on the design whitelist below (years, units, section and figure numbers,
       reference years, DOIs);
    3. main-text word count is inside the brief's 6,000-8,000 window.

Usage:
    PYTHONPATH=pipeline .venv/bin/python -m src.paper_text
"""

from __future__ import annotations

import json
import math
import re
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
TEMPLATE = ROOT / "paper" / "paper-v3.template.md"
OUT_MD = ROOT / "paper" / "paper-v3.md"
OUT_PDF = ROOT / "paper" / "paper-v3.pdf"
RESULTS = ROOT / "data" / "paper" / "results.json"
DOCS = ROOT / "docs" / "results-v3.md"
QA = ROOT / "qa" / "paper-v3-numbers.json"

# Numbers that are part of the design, dates, units, section/figure/reference
# labels or DOIs, not results.  Everything else must trace to results.json.
DESIGN_WHITELIST = {
    # structural labels and units that are not results: section, table, figure and
    # RQ numbers; kilometres, metres, degrees and percentages used as design terms;
    # time-format examples and the valid time window; p/q decision thresholds.
    "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12",
    "15", "20", "30", "40", "45", "50", "60",
    "500", "600", "1500", "1827", "2400", "3599",
    "0.001", "0.01", "0.05",
}


def lookup(data, path: str):
    cur = data
    for part in path.split("."):
        if isinstance(cur, list):
            cur = cur[int(part)]
        else:
            cur = cur[part]
    return cur


def collect_numbers(obj, into: set[str]) -> None:
    if isinstance(obj, dict):
        for v in obj.values():
            collect_numbers(v, into)
    elif isinstance(obj, list):
        for v in obj:
            collect_numbers(v, into)
    elif isinstance(obj, bool):
        return
    elif isinstance(obj, (int, float)):
        v = float(obj)
        if not math.isfinite(v):
            return
        for nd in (0, 1, 2, 3, 4):
            s = f"{v:.{nd}f}"
            into.add(s)
            into.add(s.lstrip("-"))
            into.add(s.rstrip("0").rstrip(".") if "." in s else s)
        if abs(v) >= 1:
            into.add(str(int(round(v))))
        # percentage transform used for log outcomes (exp(b)-1)*100, one decimal
        if abs(v) < 5:
            into.add(f"{100.0 * (math.exp(v) - 1.0):.1f}")
            into.add(f"{100.0 * (math.exp(v) - 1.0):.1f}".lstrip("-"))
    elif isinstance(obj, str):
        for m in re.findall(r"-?\d+(?:\.\d+)?", obj):
            into.add(m)
            into.add(m.lstrip("-"))


def fmt_num(v, spec: str) -> str:
    return format(v, spec)


def _s10_coverage(res) -> str:
    wv = res.get("weather_validation") or {}
    sample = wv.get("sample") or {}
    if not sample.get("events"):
        return "validation sample: not built"
    return (
        f"validation sample: {sample['events']} events, {sample['saturdays']:,} held Saturdays; "
        f"{sample.get('n_min', 0):,}-{sample.get('n_max', 0):,} Saturdays with both values, by variable"
    )


def table_sources(res) -> str:
    f = res["frame"]
    c = res["cleaning"]
    rows = [
        ("S1", "Event history pages (Internet Archive)", "event-date", f"events {f['events_with_history']:,} of {f['frame_events']:,}; {f['saturdays']:,} Saturdays", "2004-2024", "archive snapshots; no redistribution"),
        ("S4", "events.json (current public event index)", "event", f"{f['frame_events']:,} events, {f['frame_countries']} countries", "current", "public event list"),
        ("S2", "Full results pages (Phase 1b sweep)", "event-date", "not used in this version; sweep in progress on the archive", "2020-2026 captures", "archive snapshots"),
        ("S5", "Course lines (event-drawn Google My Maps, via archive)", "event", f"{res['rq4']['courses_measured']} lines measured, {res['rq4']['courses_valid']} pass validation", "course pages", "derived lines only"),
        ("S7", "SRTM 30 m elevation (OpenTopoData)", "10 m route points", f"{res['rq4']['courses_measured']} courses", "static", "NASA/USGS, public"),
        ("S8", "Daily reanalysis weather (NASA POWER, MERRA-2)", "event-date", f"{f['rows_with_weather']:,} rows, {f['events_with_weather']} events, {f['weather_share_scope_pct']}% of scope rows", "2004-2019", "NASA POWER open data; ERA5 via Open-Meteo returned HTTP 429 at the join and again at validation; checked against S10 at 50 events"),
        ("S10", "Meteostat daily station records", "station-day", _s10_coverage(res), "2004-2019", "Meteostat bulk data, open; observation sources only (GHCND, ISD-lite, METAR, DWD POI); MOSMIX forecast and model values excluded"),
        ("S11", "Solar geometry (computed, NOAA equations) and IANA time zones", "event-date", f"{f['rows_with_weather']:,} rows", "2004-2019", "computed; tz database public domain"),
        ("S12-S14", "Census, deprivation, population joins", "event", "not used in this version (v1 census sample only)", "-", "-"),
        ("S42", "Event statistics block validation", "event", "not built", "-", "-"),
    ]
    out = ["| Source | What it gives | Level | Coverage | Period | Licence / status |", "|---|---|---|---|---|---|"]
    for r in rows:
        out.append("| " + " | ".join(r) + " |")
    return "\n".join(out)


def table_sample(res) -> str:
    out = [
        "| Country | Events | Saturdays | Weeks per event (median) | Years | Median finishers | Median winning time, men | Median winning time, women | Unrecorded Saturdays |",
        "|---|---:|---:|---:|---|---:|---:|---:|---:|",
    ]
    for r in res["table2"]:
        def hms(sec):
            if sec is None:
                return "-"
            sec = int(round(sec))
            return f"{sec // 60}:{sec % 60:02d}"
        out.append(
            f"| {r['country']} | {r['events']} | {r['saturdays']:,} | {r['weeks_median']:,.0f} | {r['first_year']}-{r['last_year']} | {r['median_finishers']:,.0f} | {hms(r['median_male_secs'])} | {hms(r['median_female_secs'])} | {r['unrecorded_pct']}% |"
        )
    return "\n".join(out)


def table_models(res) -> str:
    rq1 = res["rq1"]
    rq3 = res["rq3"]
    out = [
        "| Outcome | Model | Temperature | Rain | Wind | Humidity | Sunshine | n | Events |",
        "|---|---|---:|---:|---:|---:|---:|---:|---:|",
    ]

    def cell(c, unit):
        if c is None:
            return "-"
        pv = "<0.001" if c["p"] < 0.001 else f"{c['p']:.3f}"
        if unit == "pct":
            return f"{c['pct_per_sd']:+.2f}% ({pv})"
        return f"{c['beta']:+.2f} s ({pv})"
    labels = [("temp_mean", "Temperature"), ("precip", "Rain"), ("wind_max", "Wind"), ("humidity", "Humidity"), ("radiation", "Sunshine")]
    f = rq1["full"]
    out.append("| log finishers | full | " + " | ".join(cell(f[k], "pct") for k, _ in labels) + f" | {rq1['full_n']:,} | {rq1['full_events']} |")
    s = rq1["single"]
    out.append("| log finishers | single factor | " + " | ".join(cell(s[k], "pct") for k, _ in labels) + f" | {s['temp_mean']['n']:,} | {s['temp_mean']['events']} |")
    for sex, lab in [("male", "winning time, men"), ("female", "winning time, women")]:
        f3 = rq3["full"][sex]
        s3 = rq3["single"][sex]
        out.append(f"| {lab} | full | " + " | ".join(cell(f3[k], "s") for k, _ in labels) + f" | {f3['n']:,} | {f3['events']} |")
        out.append(f"| {lab} | single factor | " + " | ".join(cell(s3[k], "s") for k, _ in labels) + f" | {f3['n']:,} | {f3['events']} |")
    return "\n".join(out)


def table_validation(res) -> str:
    wv = res.get("weather_validation") or {}
    if not wv:
        return (
            "| Variable | n | r | Bias | RMSE | 95% limits of agreement |\n"
            "|---|---:|---:|---:|---:|---|\n| not available | - | - | - | - | - |"
        )
    ns = wv["nasa_vs_station"]
    out = [
        "| Variable | n | r | Bias | RMSE | 95% limits of agreement |",
        "|---|---:|---:|---:|---:|---|",
    ]
    names = [
        ("temp_mean", "Mean temperature (°C)"),
        ("temp_min", "Minimum temperature (°C)"),
        ("temp_max", "Maximum temperature (°C)"),
        ("precip", "Rain (mm/day)"),
        ("wind_mean", "Mean wind (km/h)"),
    ]
    for key, label in names:
        b = ns.get(key) or {}
        if not b.get("n"):
            out.append(f"| {label} | - | - | - | - | - |")
            continue
        out.append(
            f"| {label} | {b['n']:,} | {b['r']:.2f} | {b['bias']:+.2f} | {b['rmse']:.2f} | "
            f"{b['loa_low']:+.2f} to {b['loa_high']:+.2f} |"
        )
    return "\n".join(out)


def build_results_doc(res) -> str:
    r1, r2, r3, r4, r5, r7, r8, r9, r10, r11 = (res[k] for k in ("rq1", "rq2", "rq3", "rq4", "rq5", "rq7", "rq8", "rq9", "rq10", "rq11"))
    L = []
    L.append("# Paper v3 results\n")
    L.append(f"Generated {res['generated']} by `pipeline/src/paper_analysis.py`. Every value in `data/paper/results.json`; this file is a reading copy.\n")
    L.append("## Frame and cleaning\n")
    for k, v in res["frame"].items():
        L.append(f"- {k}: {v}")
    L.append("")
    for k, v in res["cleaning"].items():
        L.append(f"- {k}: {v}")
    L.append("\nModel notes: RQ1, RQ3 and RQ5 light models use event fixed effects (within-event estimator), year dummies and week-of-year dummies, with SEs clustered by event. RQ2, RQ8 and RQ11 use event FE with year and week-of-year terms as stated in the code. RQ4 is between-event OLS with country dummies and HC1 SEs, events with >= 20 held weeks.\n")
    L.append("\n## RQ1 attendance (within event)\n")
    L.append(table_models(res))
    L.append(f"\nTemperature spline: min at {r1['temp_curve']['min_at_c']} C ({r1['temp_curve']['min_value']:.3f} log points), max at {r1['temp_curve']['max_at_c']} C ({r1['temp_curve']['max_value']:.3f}); p non-linear {r1['temp_curve']['p_nonlinear']:.3g}.")
    L.append("\n## RQ2 unrecorded Saturdays\n")
    L.append(f"{r2['unrecorded']:,} of {r2['saturdays_total']:,} Saturdays ({r2['share_pct']}%), {r2['events']} events.")
    for k, v in r2["single"].items():
        L.append(f"- {k}: {v['beta_pp']:+.3f} pp per SD (p={v['p']:.3g}, q={v['q']:.3g})")
    for k, v in r2["indicators"].items():
        L.append(f"- {k}: {v['beta_pp']:+.3f} pp (share {v['share_pct']}%, p={v['p']:.3g}, q={v['q']:.3g})")
    L.append("- bins: " + "; ".join(f"{k} {v['unrecorded_pct']}% (n={v['n']:,})" for k, v in r2["bins"].items()))
    wc = r2["wind_curve"]
    nn = lambda v: "not reached" if v is None else v  # noqa: E731
    L.append(f"- logistic wind curve: base {wc.get('base_rate_pct')}%, at 40 km/h {wc.get('prob_at_40_pct')}%, max {wc.get('max_prob_pct')}%; wind at 5%: {nn(wc.get('wind_at_5pct'))}; wind at 20%: {nn(wc.get('wind_at_20pct'))}")
    L.append("\n## RQ3 winning times (within event)\n")
    L.append(table_models(res))
    for sex in ("male", "female"):
        c = r3["temp_curve"][sex]
        L.append(f"- {sex} temperature curve: min at {c['min_at_c']} C, value at 0 C {c['value_at_0']:+.2f} s, at 25 C {c['value_at_25']:+.2f} s (p non-linear {c['p_nonlinear']:.3g})")
    L.append("\n## RQ4 courses (between events)\n")
    for k, v in r4.items():
        if isinstance(v, (str, int, float)):
            L.append(f"- {k}: {v}")
    L.append(f"- summary: {r4.get('summary')}")
    for k, v in r4.get("models", {}).items():
        L.append(f"- {k} (n={v['n']}): " + "; ".join(f"{kk} {vv['beta_per_sd']:+.1f} per SD ({vv['ci_low_sd']}, {vv['ci_high_sd']}; p={vv['p']:.3g})" for kk, vv in v.items() if isinstance(vv, dict) and "beta_per_sd" in vv))
    L.append(f"- corner sensitivity: {r4.get('corner_sensitivity')}")
    L.append("\n## RQ5 season, light, clock change\n")
    for b, v in r5["season"].items():
        L.append(f"- season {b}: peak week {v['peak_week']} ({v['peak_pct']:+.1f}%), trough week {v['trough_week']} ({v['trough_pct']:+.1f}%), amplitude {v['amplitude_pct']}%, n={v['n']:,}")
    L.append(f"- January weeks: {r5['new_year']}; other weeks {r5['new_year_mean_other_pct']}%")
    L.append(f"- daylight per-event slope: {r5['daylight_slope']}")
    L.append("- light models: " + "; ".join(f"{k} {v['pct_per_sd']:+.2f}% per SD (q={v['q']:.3g})" for k, v in r5["light_models"].items()))
    for k, v in r5["dst"].items():
        L.append(f"- DST {k}: {v.get('pct', v.get('beta'))} (CI {v.get('ci_low_pct', v.get('ci_low'))} to {v.get('ci_high_pct', v.get('ci_high'))}); p={v['p']:.3g}; n={v['n']:,}; events {v.get('events')}" + (f"; treated {v.get('treated_events')} vs control {v.get('control_events')}; transitions {v.get('transitions')}" if "treated_events" in v else f"; transitions {v.get('transitions')}"))
        if "by_k" in v:
            L.append(f"  - by week from change: {v['by_k']}")
    L.append("\n## RQ7 variance shares (%)\n")
    for k, v in r7.items():
        L.append(f"- {v['label']}: country {v['country_pct']}, event within country {v['event_within_country_pct']}, year-week {v['year_week_pct']}, residual {v['residual_pct']} (n={v['n']:,})")
    L.append("\n## RQ8 new neighbour within 10 km\n")
    L.append(f"{r8.get('treated_events')} treated events, {r8.get('pairs_in_sample')} neighbours, median distance {r8.get('median_distance_km')} km, n={r8.get('n'):,}" if isinstance(r8.get("n"), (int, float)) else f"- {r8}")
    for k, v in r8.get("bins", {}).items():
        L.append(f"- {k}: {v['pct']:+.2f}% (CI {v['ci_low_pct']}, {v['ci_high_pct']}; p={v['p']:.3g})")
    L.append("\n## RQ9 after the restart (descriptive)\n")
    for k, v in r9.items():
        L.append(f"- {k}: {v}")
    L.append("\n## RQ10 winning concentration\n")
    for k, v in r10.items():
        if not isinstance(v, dict):
            L.append(f"- {k}: {v}")
    for k, v in r10.get("winning_time_vs_field", {}).items():
        L.append(f"- winning time vs field size, {k}: rho {v['rho']} (n={v['n']:,})")
    L.append("\n## RQ11 trends, 2004-2019 (within event)\n")
    L.append(f"- finishers, established events: {r11['finishers_trend']}")
    L.append(f"- finishers, all weeks: {r11['finishers_trend_all']}")
    L.append(f"- men's winning time, established: {r11['male_trend']}")
    L.append(f"- women's winning time, established: {r11['female_trend']}")
    L.append(f"- sex gap: {r11['sex_gap']}; trend {r11.get('sex_gap_trend_secs_per_year')}")
    L.append(f"- sex gap by country (median seconds): {r11.get('sex_gap_by_country')}")
    wv = res.get("weather_validation")
    if wv:
        L.append("\n## Weather validation (50 events with a Meteostat station within 10 km)\n")
        s = wv["sample"]
        L.append(f"Sample: {s['events']} events, {s['saturdays']:,} Saturdays; countries {s['countries']}; median station distance {s.get('median_station_distance_km')} km.")
        for k, v in wv["nasa_vs_station"].items():
            L.append(
                f"- NASA POWER vs station, {k}: n={v.get('n')}, r={v.get('r')}, bias={v.get('bias')}, "
                f"rmse={v.get('rmse')}, limits={v.get('loa_low')} to {v.get('loa_high')}"
            )
        L.append(
            f"- Station-source filter: {s.get('excluded_non_observation_values', 0):,} numeric values "
            "excluded across the station files because their source was not GHCND, ISD-lite, METAR or DWD POI (MOSMIX forecast / Meteostat model)."
        )
        L.append(f"- ERA5 comparison: {wv.get('era5_comparison', 'not run')}")
    L.append("\n## Not estimated in this version\n")
    for k, v in res["not_estimated"].items():
        L.append(f"- {k}: {v}")
    return "\n".join(L) + "\n"


def render(template: str, res: dict) -> tuple[str, list[str]]:
    errors: list[str] = []
    tables = {"sources": table_sources(res), "sample": table_sample(res), "models": table_models(res), "validation": table_validation(res)}

    def repl(m):
        token = m.group(1)
        if token.startswith("table:"):
            name = token.split(":", 1)[1]
            if name in tables:
                return tables[name]
            errors.append(f"unknown table {token}")
            return m.group(0)
        if token.startswith("pct:"):
            rest = token[4:]
            path, _, spec = rest.partition(":")
            try:
                v = lookup(res, path)
                return f"{100.0 * (math.exp(float(v)) - 1.0):.1f}"
            except Exception as exc:  # noqa: BLE001
                errors.append(f"{token}: {exc}")
                return m.group(0)
        if ":" in token:
            path, spec = token.split(":", 1)
        else:
            path, spec = token, None
        try:
            v = lookup(res, path)
        except Exception as exc:  # noqa: BLE001
            errors.append(f"unresolved {token}: {exc}")
            return m.group(0)
        if v is None:
            return "not reached"
        if spec and isinstance(v, (int, float)):
            try:
                return fmt_num(v, spec)
            except Exception as exc:  # noqa: BLE001
                errors.append(f"format {token}: {exc}")
                return str(v)
        if isinstance(v, bool):
            return "yes" if v else "no"
        if isinstance(v, float):
            return f"{v:g}"
        return str(v)

    used: list[str] = []

    def repl_track(m):
        used.append(m.group(1))
        return repl(m)

    text = re.sub(r"\{\{([^{}]+)\}\}", repl_track, template)
    return text, errors, used


def words(text: str) -> int:
    return len(re.findall(r"[A-Za-z0-9][A-Za-z0-9'’\-]*", text))


def main() -> int:
    res = json.loads(RESULTS.read_text())
    template = TEMPLATE.read_text()
    text, errors, used_placeholders = render(template, res)
    OUT_MD.write_text(text)
    DOCS.write_text(build_results_doc(res))

    # number check: prose only (abstract through statements). Markdown tables are
    # generated by this script from results.json; headings, figure captions and
    # table lines are display items and are not scanned. Every number in prose must
    # be a value from results.json (any rounding or derived percentage), a calendar
    # year, or a design constant from the whitelist.
    allowed: set[str] = set(DESIGN_WHITELIST)
    collect_numbers(res, allowed)
    body = text[text.index("## Abstract"):text.index("## References")]
    body = re.sub(r"^\[\^?\d+\]:.*$", "", body, flags=re.M)
    body = re.sub(r"doi\.org/[^\s)]+", "", body)
    body = re.sub(r"10\.\d{4,9}/[^\s)]+", "", body)
    prose_lines = []
    for line in body.split("\n"):
        st = line.strip()
        if not st or st.startswith("#") or st.startswith("|") or st.startswith("![") or st.startswith("*Figure") or st.startswith("**Table"):
            continue
        prose_lines.append(line)
    prose = "\n".join(prose_lines)
    prose = re.sub(r"\d{1,2}:\d{2}(?::\d{2})?", " ", prose)  # clock times like 09:00
    prose = re.sub(r"Section \d+(?:\.\d+)?", "Section", prose)  # section labels
    prose = re.sub(r"DAT-\d+", "DAT", prose)  # rule label
    tokens = re.findall(r"-?\d+(?:[.,]\d+)*", prose)
    unmatched = {}
    for tok in tokens:
        norm = tok.replace(",", "").rstrip(".")
        variants = {norm, norm.lstrip("-"), norm.lstrip("0") or "0"}
        if any(v in allowed for v in variants):
            continue
        if re.fullmatch(r"\d{4}", norm) and 1900 <= int(norm) <= 2030:
            continue  # calendar years
        unmatched[norm] = unmatched.get(norm, 0) + 1
    wordnum = re.findall(r"\b(?:one|two|three|four|five|six|seven|eight|nine|ten|eleven|twelve|twenty|thirty|forty|fifty|hundred|thousand)\s+(?:runners|finishers|events|countries|points|percentage points|per cent|percent|Saturdays|weeks|seconds|minutes|kilometres)\b", prose, flags=re.I)
    wordnum = sorted(set(m.lower() for m in wordnum))

    # word count: between "## 1. Introduction" and "## Statements", excluding
    # markdown tables, image lines and figure captions (display items)
    def text_only(block: str) -> str:
        keep = []
        for line in block.split("\n"):
            st = line.strip()
            if st.startswith("|") or st.startswith("![") or st.startswith("*Figure"):
                continue
            keep.append(line)
        return "\n".join(keep)

    ma = re.search(r"^## Abstract\n(.*?)^---", text, flags=re.S | re.M)
    abstract_words = words(ma.group(1)) if ma else None
    m = re.search(r"^## 1\. Introduction(.*?)^## Statements", text, flags=re.S | re.M)
    main_words = words(text_only(m.group(1))) if m else None
    sec_counts = {}
    if m:
        block = m.group(1)
        heads = re.split(r"^## ", block, flags=re.M)
        for h in heads:
            first = h.split("\n", 1)[0].strip()
            if first:
                sec_counts[first[:40]] = words(text_only(h))

    qa = {
        "generated": res["generated"],
        "placeholder_errors": errors,
        "placeholders_used": len(used_placeholders),
        "placeholders": sorted(set(used_placeholders)),
        "unmatched_numeric_tokens": unmatched,
        "number_words_with_units": wordnum,
        "number_check_scope": "prose from Abstract to Statements (markdown tables, headings, figure captions and table captions excluded; clock times stripped); values from results.json (0-4 dp, integer rounding, exp() percentage transform), calendar years, or DESIGN_WHITELIST",
        "residual_risk": "tables and captions are generated from results.json by this script but not token-scanned; number words without units are not checked",
        "abstract_words": abstract_words,
        "abstract_limit": 300,
        "main_text_words": main_words,
        "section_words": sec_counts,
        "main_text_target": [6000, 8000],
        "word_count_note": "main text between section 1 and Statements; markdown tables, image lines and figure captions excluded",
        "passed": (not errors) and (not unmatched) and (not wordnum) and main_words is not None and 6000 <= main_words <= 8000 and abstract_words is not None and abstract_words <= 300,
    }
    QA.write_text(json.dumps(qa, indent=1))
    print(f"wrote {OUT_MD} ({words(text)} words total); main text {main_words} words; abstract {abstract_words} words")
    print("section words:", sec_counts)
    if errors:
        print("PLACEHOLDER ERRORS:", errors[:10])
    if unmatched:
        print("UNMATCHED NUMBERS:", dict(sorted(unmatched.items(), key=lambda kv: -kv[1])[:20]))
    if wordnum:
        print("NUMBER WORDS WITH UNITS:", wordnum)
    print("passed:", qa["passed"])

    # PDF (optional dependency)
    if "--pdf" in sys.argv:
        try:
            build_pdf(text)
            print("wrote", OUT_PDF)
        except Exception as exc:  # noqa: BLE001
            print("PDF build skipped:", type(exc).__name__, exc)
    return 0 if qa["passed"] else 1


def build_pdf(text: str) -> None:
    import markdown  # type: ignore
    from fpdf import FPDF  # type: ignore

    html = markdown.markdown(text, extensions=["tables", "fenced_code"])
    html = html.replace('src="../figures/', f'src="{ROOT / "figures"}/')
    html = html.replace("<table>", '<table border="1" cellpadding="3">')
    html = html.replace("<code>", '<font face="courier">').replace("</code>", "</font>")

    def img_repl(m):
        alt, src = m.group(1), m.group(2)
        path = (ROOT / src).resolve()
        try:
            from PIL import Image  # type: ignore
            with Image.open(path) as im:
                w, h = im.size
            width_mm = 160.0
            height_mm = width_mm * h / w
            return f'<p align="center"><img src="{path}" width="{width_mm:.1f}" height="{height_mm:.1f}" alt="{alt}"></p>'
        except Exception:  # noqa: BLE001
            return f"<p><i>[Figure: {alt}]</i></p>"

    html = re.sub(r'<img alt="([^"]*)" src="([^"]*)"\s*/?>', img_repl, html)
    pdf = FPDF(format="A4")
    pdf.set_auto_page_break(auto=True, margin=18)
    pdf.set_margins(18, 16, 18)
    pdf.add_page()
    font_dir = Path("/usr/share/fonts/truetype/dejavu")
    if not (font_dir / "DejaVuSans.ttf").exists():
        import matplotlib  # type: ignore
        font_dir = Path(matplotlib.get_data_path()) / "fonts" / "ttf"
    if (font_dir / "DejaVuSans.ttf").exists():
        pdf.add_font("DejaVu", "", str(font_dir / "DejaVuSans.ttf"))
        pdf.add_font("DejaVu", "B", str(font_dir / "DejaVuSans-Bold.ttf"))
        pdf.add_font("DejaVu", "I", str(font_dir / "DejaVuSans-Oblique.ttf"))
        pdf.add_font("DejaVu", "BI", str(font_dir / "DejaVuSans-BoldOblique.ttf"))
        family = "DejaVu"
    else:
        family = "helvetica"
    for tag in ("h1", "h2", "h3", "h4"):
        html = html.replace(f"<{tag}>", f'<{tag}><font face="{family}">').replace(f"</{tag}>", f"</font></{tag}>")
    html = html.replace("<p>", f'<p><font face="{family}">').replace("</p>", f"</font></p>")
    html = html.replace("<li>", f'<li><font face="{family}">').replace("</li>", f"</font></li>")
    html = html.replace("<th>", f'<th><font face="{family}">').replace("</th>", f"</font></th>")
    html = html.replace("<td>", f'<td><font face="{family}">').replace("</td>", f"</font></td>")
    pdf.set_font(family, size=10)
    pdf.write_html(html)
    pdf.output(str(OUT_PDF))


if __name__ == "__main__":
    sys.exit(main())
