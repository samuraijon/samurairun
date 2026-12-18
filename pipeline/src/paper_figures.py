"""Main figures for paper v3, drawn from data/paper/results.json and panel.parquet.

Writes figures/v3/fig1_coverage.png ... fig8_post2021.png (150 dpi) and
figures/v3/manifest.csv.  Every plotted value comes from results.json or the
event-date panel built by paper_analysis.py.

Usage:
    PYTHONPATH=pipeline .venv/bin/python -m src.paper_figures
"""

from __future__ import annotations

import csv
import json
import math
from pathlib import Path

import matplotlib

matplotlib.use("Agg")
import matplotlib.pyplot as plt  # noqa: E402
import numpy as np  # noqa: E402
import pandas as pd  # noqa: E402

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "figures" / "v3"
RESULTS = ROOT / "data" / "paper" / "results.json"
PANEL = ROOT / "data" / "paper" / "panel.parquet"
MISSING = ROOT / "data" / "paper" / "missing.parquet"
EVENTS = ROOT / "data" / "census" / "events.json"

NAVY = "#1f3a5f"
TEAL = "#2a7f7f"
ORANGE = "#c45d2a"
GOLD = "#b58b2a"
GREY = "#8a8f98"
LIGHT = "#d9dde3"
BANDS = ["north_50plus", "south"]
BAND_LABEL = {"north_50plus": "North, 50° and above", "south": "Southern hemisphere"}


def style():
    plt.rcParams.update(
        {
            "figure.dpi": 110,
            "savefig.dpi": 150,
            "font.size": 8.5,
            "axes.titlesize": 9.5,
            "axes.titleweight": "bold",
            "axes.labelsize": 8.5,
            "axes.edgecolor": "#444444",
            "axes.linewidth": 0.7,
            "axes.spines.top": False,
            "axes.spines.right": False,
            "axes.grid": True,
            "grid.color": LIGHT,
            "grid.linewidth": 0.5,
            "legend.frameon": False,
            "legend.fontsize": 7.5,
            "xtick.labelsize": 7.5,
            "ytick.labelsize": 7.5,
            "figure.titlesize": 11,
            "figure.titleweight": "bold",
        }
    )


def panel_label(ax, letter, title):
    ax.set_title(f"{letter}   {title}", loc="left")


def fig1(res, panel, events):
    fig = plt.figure(figsize=(11, 3.6))
    gs = fig.add_gridspec(1, 3, width_ratios=[1.15, 1.0, 1.15], wspace=0.32)
    # (a) map of the frame
    ax = fig.add_subplot(gs[0, 0])
    parsed = set(panel["slug"].unique())
    lat = [e["lat"] for e in events]
    lon = [e["lon"] for e in events]
    is_parsed = [e["slug"] in parsed for e in events]
    ax.scatter([l for l, p in zip(lon, is_parsed) if not p], [l for l, p in zip(lat, is_parsed) if not p], s=2, color=LIGHT, label=f"no parsed history ({sum(not p for p in is_parsed):,})", rasterized=True)
    ax.scatter([l for l, p in zip(lon, is_parsed) if p], [l for l, p in zip(lat, is_parsed) if p], s=4, color=NAVY, alpha=0.75, label=f"parsed history ({sum(is_parsed):,})", rasterized=True)
    ax.set_xlim(-180, 180)
    ax.set_ylim(-60, 75)
    ax.set_xlabel("longitude")
    ax.set_ylabel("latitude")
    ax.legend(loc="lower left", markerscale=2.5, handletextpad=0.2)
    panel_label(ax, "a", "Frame events by longitude and latitude")
    # (b) funnel
    ax = fig.add_subplot(gs[0, 1])
    f = res["frame"]
    labels = ["Frame events", "With history page", "Saturdays 2004-2019", "With weather + light"]
    vals = [f["frame_events"], f["events_with_history"], f["scope_saturdays"], f["rows_with_weather"]]
    # plot as share of each stage's own maximum on log scale is misleading; show counts as text bars
    y = np.arange(len(labels))[::-1]
    ax.barh(y, vals, color=[NAVY, TEAL, GOLD, ORANGE], height=0.62)
    ax.set_yticks(y)
    ax.set_yticklabels(labels)
    ax.set_xscale("log")
    ax.set_xlim(50, max(vals) * 4)
    for yi, v in zip(y, vals):
        ax.text(v * 1.15, yi, f"{v:,}", va="center", fontsize=8)
    ax.grid(axis="y", visible=False)
    ax.set_xlabel("count (log scale)")
    panel_label(ax, "b", "What open sources see")
    # (c) Saturdays by year
    ax = fig.add_subplot(gs[0, 2])
    by_year = panel.groupby("year").agg(saturdays=("date", "count"), events=("slug", "nunique"))
    ax.bar(by_year.index, by_year["saturdays"], color=TEAL, alpha=0.85, label="Saturdays")
    ax.set_ylabel("Saturdays in the panel")
    ax2 = ax.twinx()
    ax2.plot(by_year.index, by_year["events"], color=ORANGE, marker="o", ms=2.5, lw=1.5, label="events")
    ax2.set_ylabel("events contributing")
    ax2.grid(False)
    ax2.spines["right"].set_visible(True)
    ax.set_xlabel("year")
    panel_label(ax, "c", "Panel rows and events by year")
    fig.suptitle("Figure 1. The network and what open data can see", x=0.01, ha="left")
    fig.savefig(OUT / "fig1_coverage.png", bbox_inches="tight")
    plt.close(fig)


def fig2(res):
    fig, axes = plt.subplots(1, 2, figsize=(10, 3.3), gridspec_kw={"width_ratios": [1.1, 1.0]})
    r = res["rq7"]
    order = ["log_finishers", "male_secs", "female_secs"]
    names = ["log finishers", "winning time, men", "winning time, women"]
    parts = [("country_pct", NAVY, "country"), ("event_within_country_pct", TEAL, "event (within country)"), ("year_week_pct", GOLD, "year-week"), ("residual_pct", LIGHT, "residual")]
    left = np.zeros(len(order))
    ax = axes[0]
    for key, col, lab in parts:
        vals = np.array([r[o][key] for o in order])
        ax.barh(names, vals, left=left, color=col, label=lab, height=0.55)
        for i, (v, l) in enumerate(zip(vals, left)):
            if v >= 6:
                ax.text(l + v / 2, i, f"{v:.0f}%", ha="center", va="center", fontsize=7.5, color="white" if col in (NAVY, TEAL) else "#222")
        left += vals
    ax.set_xlim(0, 100)
    ax.set_xlabel("share of variance (%)")
    ax.legend(loc="lower center", bbox_to_anchor=(0.5, -0.42), ncol=4)
    panel_label(ax, "a", "Where the variation lives (null decomposition)")
    # (b) Table 2 style: events and median finishers by country (>=10 events)
    t2 = [row for row in res["table2"] if row["country"] not in ("Total",)]
    t2 = sorted(t2, key=lambda x: -x["events"])
    ax = axes[1]
    labels = [row["country"] for row in t2]
    ev = [row["events"] for row in t2]
    ax.barh(labels[::-1], ev[::-1], color=TEAL, height=0.6)
    for i, v in enumerate(ev[::-1]):
        ax.text(v + 2, i, str(v), va="center", fontsize=7.5)
    ax.set_xlabel("events with a parsed history page, 2004-2019")
    panel_label(ax, "b", "Sample by country")
    fig.suptitle("Figure 2. What we measure, and where the variation lives", x=0.01, ha="left")
    fig.tight_layout(rect=(0, 0, 1, 0.95))
    fig.savefig(OUT / "fig2_variance.png", bbox_inches="tight")
    plt.close(fig)


def fig3(res):
    rq1, rq3 = res["rq1"], res["rq3"]
    factors = ["temp_mean", "precip", "wind_max", "humidity", "radiation"]
    flabels = ["Temperature", "Rain", "Wind", "Humidity", "Sunshine"]
    cols = [("Finishers", "pct_per_sd", [rq1["full"][v] for v in factors], "%"), ("Winning M", None, [rq3["full"]["male"][v] for v in factors], "s"), ("Winning F", None, [rq3["full"]["female"][v] for v in factors], "s")]
    fig, ax = plt.subplots(figsize=(6.8, 4.2))
    M = np.zeros((len(factors), 3))
    P = np.zeros((len(factors), 3))
    for j, (nm, _p, coefs, unit) in enumerate(cols):
        for i, c in enumerate(coefs):
            M[i, j] = c["beta"]
            P[i, j] = c["p"]
    # colour by signed effect, annotate with value and stars
    vmax = max(abs(M).max(), 0.01)
    from matplotlib.colors import TwoSlopeNorm

    norm = TwoSlopeNorm(vmin=-vmax, vcenter=0, vmax=vmax)
    im = ax.imshow(M, cmap="RdBu_r", norm=norm, aspect="auto")
    for i in range(len(factors)):
        for j, (nm, _p, coefs, unit) in enumerate(cols):
            c = coefs[i]
            p = c["p"]
            val = c["pct_per_sd"] if j == 0 else c["beta"]
            txt = f"{val:+.1f}%" if j == 0 else f"{val:+.1f} s"
            star = "**" if c.get("q", 1) < 0.01 else ("*" if c.get("q", 1) < 0.05 else "")
            ax.text(j, i, f"{txt}{star}", ha="center", va="center", fontsize=8, color="white" if abs(M[i, j]) > 0.6 * vmax else "#111")
    ax.set_xticks(range(3))
    ax.set_xticklabels(["log finishers", "winning time, men", "winning time, women"])
    ax.set_yticks(range(len(factors)))
    ax.set_yticklabels(flabels)
    ax.grid(False)
    ax.set_xlabel("outcome (within event, same Saturday)")
    cb = fig.colorbar(im, ax=ax, fraction=0.035, pad=0.02)
    cb.set_label("standardised coefficient (log points for finishers, seconds for times)")
    ax.set_title("Figure 3. What moves attendance and speed: full within-event weather model", loc="left", fontsize=9.5)
    fig.text(0.01, 0.01, "Per 1 SD of the weather variable within event; event x month FE, year FE; cluster-robust by event. * q<0.05, ** q<0.01 (BH within family). n = {:,.0f} Saturday rows, {} events.".format(rq1["full_n"], rq1["full_events"]), fontsize=7)
    fig.savefig(OUT / "fig3_effects.png", bbox_inches="tight")
    plt.close(fig)


def fig4(res):
    fig, axes = plt.subplots(1, 3, figsize=(11, 3.3))
    # (a) finishers temp spline
    ax = axes[0]
    c = res["rq1"]["temp_curve"]
    g = np.array(c["grid"]); y = np.array(c["curve"]); ci = np.array(c["ci"])
    ax.fill_between(g, y - ci, y + ci, color=TEAL, alpha=0.18)
    ax.plot(g, y, color=TEAL, lw=2)
    ax.axhline(0, color="#555", lw=0.6)
    ax.set_xlabel("daily mean air temperature (°C)")
    ax.set_ylabel("log finishers vs 10 °C")
    panel_label(ax, "a", "Attendance by temperature")
    # (b) winning times temp spline
    ax = axes[1]
    for sex, col, lab in [("male", NAVY, "men"), ("female", ORANGE, "women")]:
        c = res["rq3"]["temp_curve"][sex]
        g = np.array(c["grid"]); y = np.array(c["curve"]); ci = np.array(c["ci"])
        ax.fill_between(g, y - ci, y + ci, color=col, alpha=0.15)
        ax.plot(g, y, color=col, lw=2, label=lab)
    ax.axhline(0, color="#555", lw=0.6)
    ax.set_xlabel("daily mean air temperature (°C)")
    ax.set_ylabel("winning time vs 10 °C (seconds)")
    ax.legend()
    panel_label(ax, "b", "Winning time by temperature")
    # (c) unrecorded Saturdays vs wind with bins
    ax = axes[2]
    wc = res["rq2"].get("wind_curve", {})
    if "wind" in wc:
        ax.plot(wc["wind"], [100 * p for p in wc["prob"]], color=ORANGE, lw=2, label="logistic curve (average)")
    bins = res["rq2"]["bins"]
    bx = ["wind_lt_30", "wind_30_40", "wind_40_50", "wind_ge_50"]
    bl = ["<30", "30-40", "40-50", "50+"]
    vals = [bins[k]["unrecorded_pct"] for k in bx]
    ax.bar(range(len(vals)), vals, color=GOLD, alpha=0.75, width=0.55, label="observed share by wind bin")
    ax.set_xticks(range(len(vals)))
    ax.set_xticklabels(bl)
    ax.set_xlabel("daily maximum wind (km/h)")
    ax.set_ylabel("Saturdays with no recorded run (%)")
    ax.legend(loc="upper left", fontsize=7)
    panel_label(ax, "c", "Unrecorded Saturdays and wind")
    fig.suptitle("Figure 4. Weather: attendance, speed and Saturdays with no row", x=0.01, ha="left")
    fig.tight_layout(rect=(0, 0, 1, 0.94))
    fig.savefig(OUT / "fig4_weather.png", bbox_inches="tight")
    plt.close(fig)


def fig5(res):
    fig, axes = plt.subplots(1, 3, figsize=(11, 3.3))
    ax = axes[0]
    r5 = res["rq5"]["season"]
    for band, col in zip(BANDS, [NAVY, ORANGE]):
        if band in r5:
            ax.plot(r5[band]["woy"], [100 * v for v in r5[band]["index"]], color=col, lw=1.8, label=BAND_LABEL[band])
    ax.axhline(0, color="#555", lw=0.6)
    ax.set_xlabel("calendar week of year")
    ax.set_ylabel("log finishers vs event and year mean (%)")
    ax.legend(fontsize=7)
    panel_label(ax, "a", "Season by hemisphere")
    ax = axes[1]
    ny = res["rq5"]["new_year"]
    ks = list(ny.keys())
    ax.bar([k.split("_")[1] for k in ks], [ny[k] for k in ks], color=TEAL, width=0.6)
    ax.axhline(res["rq5"]["new_year_mean_other_pct"], color=GREY, ls="--", lw=1)
    ax.set_xlabel("calendar week (1 = 1-7 January)")
    ax.set_ylabel("finishers vs other weeks (%)")
    panel_label(ax, "b", "January weeks")
    ax = axes[2]
    dst = res["rq5"].get("dst", {})
    for direction, col, lab in [("spring", NAVY, "clocks forward (darker mornings)"), ("autumn", ORANGE, "clocks back (lighter mornings)")]:
        if direction in dst and "by_k" in dst[direction]:
            byk = dst[direction]["by_k"]
            ks2 = sorted(int(k) for k in byk)
            ax.plot(ks2, [byk[str(k)] if str(k) in byk else byk[k] for k in ks2], color=col, marker="o", ms=3, lw=1.6, label=lab)
    ax.axhline(0, color="#555", lw=0.6)
    ax.axvline(0, color=GREY, ls=":", lw=1)
    ax.set_xlabel("Saturdays from the clock change (0 = first after)")
    ax.set_ylabel("finishers vs week before (%)")
    ax.legend(fontsize=7)
    panel_label(ax, "c", "Clock change")
    fig.suptitle("Figure 5. Season and light", x=0.01, ha="left")
    fig.tight_layout(rect=(0, 0, 1, 0.94))
    fig.savefig(OUT / "fig5_season.png", bbox_inches="tight")
    plt.close(fig)


def fig6(res, panel):
    fig, axes = plt.subplots(1, 2, figsize=(10, 3.4))
    ax = axes[0]
    courses = pd.DataFrame(json.loads((ROOT / "data" / "course_geo" / "courses.json").read_text())["courses"])
    p = panel[(panel["year"] >= 2004) & (panel["year"] <= 2019) & (panel["finishers"].notna())]
    evs = p.groupby("slug").agg(male=("male_secs", "mean"), weeks=("date", "count")).reset_index()
    cm = courses[courses["valid"] == True].merge(evs, on="slug")
    cm = cm[cm["weeks"] >= 20]
    ax.scatter(cm["climb_per_km"], cm["male"], s=22, color=NAVY, alpha=0.8)
    if len(cm) > 2:
        b, a = np.polyfit(cm["climb_per_km"], cm["male"], 1)
        xs = np.linspace(cm["climb_per_km"].min(), cm["climb_per_km"].max(), 20)
        ax.plot(xs, a + b * xs, color=ORANGE, lw=1.6)
    ax.set_xlabel("climb (m per km, 10 m resample, SRTM 30 m)")
    ax.set_ylabel("mean winning time, men (s)")
    panel_label(ax, "a", f"Climb and winning time (n = {len(cm)} events)")
    ax = axes[1]
    models = res["rq4"].get("models", {})
    rows = []
    for outcome, lab in [("male_secs", "Men"), ("female_secs", "Women")]:
        if outcome in models:
            for v, vn in [("climb_per_km", "climb"), ("corners_per_km", "corners")]:
                if v in models[outcome] and "beta_per_sd" in models[outcome][v]:
                    rows.append((f"{lab}: {vn}", models[outcome][v]))
    if rows:
        ys = np.arange(len(rows))[::-1]
        for yi, (lab, e) in zip(ys, rows):
            ax.plot([e["ci_low_sd"], e["ci_high_sd"]], [yi, yi], color=NAVY, lw=1.6)
            ax.plot([e["beta_per_sd"]], [yi], "o", color=ORANGE, ms=5)
        ax.axvline(0, color="#555", lw=0.7)
        ax.set_yticks(ys)
        ax.set_yticklabels([r[0] for r in rows])
        ax.set_xlabel("seconds per 1 SD of the course measure (95% CI)")
    panel_label(ax, "b", "Terrain effects, between events")
    fig.suptitle("Figure 6. Courses and terrain", x=0.01, ha="left")
    fig.tight_layout(rect=(0, 0, 1, 0.94))
    fig.savefig(OUT / "fig6_courses.png", bbox_inches="tight")
    plt.close(fig)


def fig7(res):
    fig, axes = plt.subplots(1, 3, figsize=(11, 3.4))
    rq8 = res["rq8"]
    ax = axes[0]
    bins = rq8.get("bins", {})
    order = ["pre_far", "b0_4", "b5_12", "b13_26", "b27_52", "b53_104"]
    lab = ["-26..-5", "0..4", "5..12", "13..26", "27..52", "53..104"]
    if bins:
        vals = [bins[b]["pct"] for b in order if b in bins]
        lo = [bins[b]["ci_low_pct"] for b in order if b in bins]
        hi = [bins[b]["ci_high_pct"] for b in order if b in bins]
        xs = np.arange(len(vals))
        ax.errorbar(xs, vals, yerr=[np.array(vals) - np.array(lo), np.array(hi) - np.array(vals)], fmt="o", color=NAVY, ecolor=GREY, capsize=2.5, ms=5)
        ax.axhline(0, color="#555", lw=0.7)
        ax.set_xticks(xs)
        ax.set_xticklabels(lab)
        ax.set_xlabel("weeks from the neighbour's launch (reference -4..-1)")
        ax.set_ylabel("finishers vs reference (%)")
    panel_label(ax, "a", "New neighbour within 10 km")
    ax = axes[1]
    t2 = res["table2"]
    tot = [r for r in t2 if r["country"] == "Total"][0]
    countries = [r for r in t2 if r["country"] not in ("Total",)]
    ax.barh([r["country"] for r in countries][::-1], [r["unrecorded_pct"] for r in countries][::-1], color=GOLD, height=0.55)
    ax.axvline(tot["unrecorded_pct"], color=NAVY, ls="--", lw=1.2)
    ax.set_xlabel("Saturdays with no row (%)")
    panel_label(ax, "b", "Unrecorded Saturdays by country")
    ax = axes[2]
    rq11 = res["rq11"]
    by = rq11.get("finishers_by_year", {})
    yrs = sorted(int(y) for y in by)
    ax.errorbar(yrs, [by[str(y)]["pct_vs_base"] if str(y) in by else by[y]["pct_vs_base"] for y in yrs], yerr=[[by[str(y)]["pct_vs_base"] - by[str(y)]["ci_low_pct"] if str(y) in by else by[y]["pct_vs_base"] - by[y]["ci_low_pct"] for y in yrs], [by[str(y)]["ci_high_pct"] - (by[str(y)]["pct_vs_base"] if str(y) in by else by[y]["pct_vs_base"]) for y in yrs]], fmt="o-", color=TEAL, ecolor=GREY, capsize=2.5, ms=4, lw=1.5)
    ax.axhline(0, color="#555", lw=0.7)
    ax.set_xlabel("year")
    ax.set_ylabel("finishers vs 2006 (%), established events")
    panel_label(ax, "c", "Attendance trend, event FE")
    fig.suptitle("Figure 7. Network dynamics: new neighbours, unrecorded Saturdays, trend", x=0.01, ha="left")
    fig.tight_layout(rect=(0, 0, 1, 0.94))
    fig.savefig(OUT / "fig7_network.png", bbox_inches="tight")
    plt.close(fig)


def fig8(res, panel):
    fig, axes = plt.subplots(1, 2, figsize=(9, 3.2))
    rq9 = res["rq9"]
    ax = axes[0]
    post = panel[panel["date"] >= pd.Timestamp("2021-07-24")]
    by_year = post.groupby(post["date"].dt.year)["slug"].nunique()
    ax.bar(by_year.index, by_year.values, color=TEAL, width=0.55)
    for x, v in by_year.items():
        ax.text(x, v + 0.5, str(v), ha="center", fontsize=7.5)
    ax.set_xlabel("year of held Saturday after the restart")
    ax.set_ylabel("events with a row")
    panel_label(ax, "a", "Archive coverage after 24 July 2021")
    ax = axes[1]
    ratio = []
    for slug, sub in post.groupby("slug"):
        base = panel[(panel["slug"] == slug) & (panel["date"] >= pd.Timestamp("2019-01-01")) & (panel["date"] < pd.Timestamp("2020-03-01"))]
        if len(base) >= 5 and len(sub) >= 5:
            ratio.append((float(base["finishers"].mean()), float(sub["finishers"].mean())))
    if ratio:
        r = np.array(ratio)
        ax.scatter(r[:, 0], r[:, 1], s=18, color=NAVY, alpha=0.8)
        lim = max(r.max(), 10) * 1.05
        ax.plot([0, lim], [0, lim], color=GREY, ls="--", lw=1)
        ax.set_xlim(0, lim); ax.set_ylim(0, lim)
        ax.set_xlabel("mean finishers, 2019 baseline")
        ax.set_ylabel("mean finishers, first rows after restart")
        ax.text(0.04, 0.92, f"n = {len(r)} events; median ratio {rq9['median_ratio_post_vs_2019']:.2f}", transform=ax.transAxes, fontsize=7.5)
    panel_label(ax, "b", "Field size after restart vs 2019")
    fig.suptitle("Figure 8. After the restart: a description of covered events only", x=0.01, ha="left")
    fig.tight_layout(rect=(0, 0, 1, 0.94))
    fig.savefig(OUT / "fig8_post2021.png", bbox_inches="tight")
    plt.close(fig)


def main():
    OUT.mkdir(parents=True, exist_ok=True)
    style()
    res = json.loads(RESULTS.read_text())
    panel = pd.read_parquet(PANEL)
    events = json.loads(EVENTS.read_text())
    fig1(res, panel, events)
    fig2(res)
    fig3(res)
    fig4(res)
    fig5(res)
    fig6(res, panel)
    fig7(res)
    fig8(res, panel)
    manifest = [
        ("fig1", "Figure 1. The network and what open data can see", "coverage", "all", "events, rows", "between+coverage", "figures/v3/fig1_coverage.png", "included"),
        ("fig2", "Figure 2. What we measure, and where the variation lives", "RQ7, sample", "all", "rows", "both", "figures/v3/fig2_variance.png", "included"),
        ("fig3", "Figure 3. What moves attendance and speed", "RQ1, RQ3", "all", "rows", "within", "figures/v3/fig3_effects.png", "included"),
        ("fig4", "Figure 4. Weather: attendance, speed and unrecorded Saturdays", "RQ1, RQ2, RQ3", "all", "rows", "within", "figures/v3/fig4_weather.png", "included"),
        ("fig5", "Figure 5. Season and light", "RQ5", "all", "rows", "within", "figures/v3/fig5_season.png", "included"),
        ("fig6", "Figure 6. Courses and terrain", "RQ4", "92 courses, 34 with panel rows", "events", "between", "figures/v3/fig6_courses.png", "included"),
        ("fig7", "Figure 7. Network dynamics: new neighbours, unrecorded Saturdays, trend", "RQ2, RQ8, RQ11", "138 treated events, all", "rows/events", "within", "figures/v3/fig7_network.png", "included"),
        ("fig8", "Figure 8. After the restart (descriptive)", "RQ9", "55 events", "events", "descriptive", "figures/v3/fig8_post2021.png", "included"),
        ("S1", "Power curve", "power", "", "", "", "", "not built: no simulation, minimum detectable effect not computed"),
        ("S2", "Age x sex median heatmap", "composition", "", "", "", "", "not built: needs the full-results release"),
        ("S3", "Place gradient (deprivation)", "RQ6", "", "", "", "", "dropped: no deprivation join for the history frame"),
        ("S4", "Variable soup (SHAP)", "RQ12", "", "", "", "", "dropped: place joins cover the v1 census sample only"),
    ]
    with (OUT / "manifest.csv").open("w", newline="") as fh:
        w = csv.writer(fh)
        w.writerow(["fig_id", "title", "rq", "n_events", "unit", "level", "file", "status"])
        w.writerows(manifest)
    print("wrote", len(list(OUT.glob('*.png'))), "figures and manifest.csv to", OUT)


if __name__ == "__main__":
    main()
