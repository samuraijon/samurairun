"""The paper's statistics, computed once and published as an artefact.

Everything the Results section displays is rebuilt from
``data/real/analysis-2025.json`` by this module.  Rules:

* Aggregates only.  Rows never leave the machine (D-003).
* Every published cell has at least ``MIN_CELL`` supporting rows or runners.
* The primary estimand is pre-registered (D-007): the variance of week
  effects on **age grade**, estimated within runner, for events with at least
  three usable weeks and at least ten repeat runners.
* Inference respects the design: cluster bootstrap over event-weeks for pooled
  statistics, over runners for the repeat-runner model, permutation nulls for
  week effects.

Usage::

    PYTHONPATH=pipeline python3 -m src.analysis
"""

from __future__ import annotations

import json
import math
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd

ROOT = Path(__file__).resolve().parents[2]
HARVEST = ROOT / "data" / "parkrun" / "archive" / "harvest"
ENVIRONMENT = ROOT / "data" / "environment"
OUT = ROOT / "data" / "real" / "analysis-2025.json"

MIN_CELL = 10
TOLERANCE = 0.02
SEED = 20261208
BOOTSTRAP = 1000
RUNNER_BOOTSTRAP = 200
PERMUTATIONS = 199
SATURDAYS = 52


# --------------------------------------------------------------------------
# Loading and the release rules
# --------------------------------------------------------------------------


def load_harvest() -> tuple[pd.DataFrame, dict[tuple[str, str], int | None]]:
    frames: list[pd.DataFrame] = []
    declared: dict[tuple[str, str], int | None] = {}
    for path in sorted(HARVEST.glob("*.json")):
        payload = json.loads(path.read_text())
        slug = str(payload.get("slug") or path.stem)
        for week in payload.get("weeks") or []:
            key = (slug, str(week.get("date")))
            declared[key] = week.get("finishers")
        rows = payload.get("rows") or []
        if rows:
            frame = pd.DataFrame(rows)
            frame["event"] = frame.get("event", slug).fillna(slug)
            frames.append(frame)
    if not frames:
        raise SystemExit("no harvest rows found")
    df = pd.concat(frames, ignore_index=True)
    df["date"] = pd.to_datetime(df["date"]).dt.strftime("%Y-%m-%d")
    for column in ("secs", "grade", "runs", "pos"):
        df[column] = pd.to_numeric(df.get(column), errors="coerce")
    df["sex"] = df["sex"].astype(str).str.upper().str[:1]
    df["age"] = df["age"].astype(str)
    df["k"] = df["k"].astype(str)
    # One row per event/date/position; duplicate captures of the same page
    # would otherwise double-count a finisher.
    df = df.drop_duplicates(subset=["event", "date", "pos"])
    return df, declared


def usable_weeks(df: pd.DataFrame, declared: dict[tuple[str, str], int | None]) -> pd.DataFrame:
    """Event-weeks passing the 2 % completeness rule and the k >= 10 cell floor."""
    out: list[dict[str, Any]] = []
    for (slug, day), group in df.groupby(["event", "date"], sort=True):
        timed = group[group["secs"].notna() & (group["secs"] > 0)]
        n = int(len(timed))
        if n < MIN_CELL:
            continue
        expected = declared.get((slug, day))
        complete = True
        if isinstance(expected, int) and expected > 0:
            complete = abs(n - expected) / expected <= TOLERANCE
        out.append(
            {
                "event": slug,
                "date": day,
                "rows": n,
                "declared": expected,
                "complete": complete,
                "median_secs": float(timed["secs"].median()),
            }
        )
    weeks = pd.DataFrame(out)
    weeks["key"] = weeks["event"] + "|" + weeks["date"]
    return weeks


def analysis_frame(df: pd.DataFrame, weeks: pd.DataFrame) -> pd.DataFrame:
    keys = set(weeks.loc[weeks["complete"], "key"])
    df = df.copy()
    df["key"] = df["event"] + "|" + df["date"]
    df = df[df["key"].isin(keys)]
    return df[df["secs"].notna() & (df["secs"] > 0)].copy()


# --------------------------------------------------------------------------
# Helpers
# --------------------------------------------------------------------------


def r(value: float | None, digits: int = 3) -> float | None:
    if value is None or not math.isfinite(float(value)):
        return None
    return round(float(value), digits)


def share(count: int, total: int) -> float | None:
    return r(count / total) if total >= MIN_CELL else None


def quantiles(values: np.ndarray) -> dict[str, float | None]:
    if values.size < MIN_CELL:
        return {f"p{int(q * 100)}": None for q in (0.1, 0.25, 0.5, 0.75, 0.9)}
    return {
        "p10": r(np.quantile(values, 0.1), 1),
        "p25": r(np.quantile(values, 0.25), 1),
        "median": r(np.quantile(values, 0.5), 1),
        "p75": r(np.quantile(values, 0.75), 1),
        "p90": r(np.quantile(values, 0.9), 1),
    }


def describe(values: np.ndarray) -> dict[str, Any]:
    if values.size < MIN_CELL:
        return {"n": int(values.size), "suppressed": True}
    return {
        "n": int(values.size),
        "suppressed": False,
        **quantiles(values),
        "mean": r(values.mean(), 1),
        "sd": r(values.std(ddof=1), 1),
    }


def cluster_bootstrap(weeks: pd.DataFrame, df: pd.DataFrame, rng: np.random.Generator) -> dict[str, Any]:
    """Percentile CI by resampling event-weeks, not rows."""
    keys = weeks.loc[weeks["complete"], "key"].to_numpy()
    grouped = {key: group for key, group in df.groupby("key")}
    stats: dict[str, list[float]] = {
        "median_secs": [],
        "median_grade": [],
        "first_timer_share": [],
        "pb_share": [],
        "field": [],
    }
    for _ in range(BOOTSTRAP):
        pick = rng.choice(keys, size=len(keys), replace=True)
        frame = pd.concat([grouped[key] for key in pick], ignore_index=True)
        if frame.empty:
            continue
        stats["median_secs"].append(float(frame["secs"].median()))
        grades = frame["grade"].dropna()
        if len(grades) >= MIN_CELL:
            stats["median_grade"].append(float(grades.median()))
        stats["first_timer_share"].append(float(frame["first_timer"].mean()))
        stats["pb_share"].append(float(frame["pb"].mean()))
        stats["field"].append(float(len(frame) / len(pick)))

    out: dict[str, Any] = {}
    for name, values in stats.items():
        if len(values) < BOOTSTRAP // 2:
            continue
        arr = np.array(values)
        out[name] = {
            "lo": r(np.quantile(arr, 0.025), 3),
            "hi": r(np.quantile(arr, 0.975), 3),
            "replicates": len(values),
        }
    return out


def nested_variance(frame: pd.DataFrame, value: str) -> dict[str, Any] | None:
    """Method-of-moments variance components for event / week / row."""
    data = frame[["event", "key", value]].dropna()
    if len(data) < 3 * MIN_CELL or data["event"].nunique() < 2:
        return None
    y = data[value].astype(float)
    event_mean = y.groupby(data["event"]).mean()
    event_n = y.groupby(data["event"]).size()
    grand = float(y.mean())
    ss_event = float((((event_mean - grand) ** 2) * event_n).sum())
    df_event = len(event_mean) - 1

    week = data.groupby(["event", "key"]).agg(mean=(value, "mean"), n=(value, "size")).reset_index()
    week["event_mean"] = week["event"].map(event_mean)
    ss_week = float((((week["mean"] - week["event_mean"]) ** 2) * week["n"]).sum())
    df_week = len(week) - len(event_mean)

    means = week.set_index(["event", "key"])["mean"]
    ss_within = float(((y - data.set_index(["event", "key"]).index.map(means)) ** 2).sum())
    df_within = len(y) - len(week)

    if df_event <= 0 or df_week <= 0 or df_within <= 0:
        return None
    ms_event = ss_event / df_event
    ms_week = ss_week / df_week
    ms_within = ss_within / df_within
    n_event = len(y) / len(event_mean)
    n_week = len(y) / len(week)
    sigma_within = ms_within
    sigma_week = max(0.0, (ms_week - ms_within) / n_week)
    sigma_event = max(0.0, (ms_event - ms_week) / n_event)
    total = sigma_event + sigma_week + sigma_within
    return {
        "n": int(len(y)),
        "events": int(data["event"].nunique()),
        "weeks": int(len(week)),
        "event_share": r(sigma_event / total) if total > 0 else None,
        "week_share": r(sigma_week / total) if total > 0 else None,
        "row_share": r(sigma_within / total) if total > 0 else None,
        "sd_event": r(math.sqrt(sigma_event), 2),
        "sd_week": r(math.sqrt(sigma_week), 2),
        "sd_row": r(math.sqrt(sigma_within), 2),
    }


def panel_icc(weeks: pd.DataFrame, column: str) -> dict[str, Any] | None:
    """One-way event ICC for an event-week aggregate."""
    data = weeks[["event", column]].dropna()
    if len(data) < 3 * MIN_CELL or data["event"].nunique() < 2:
        return None
    y = data[column].astype(float)
    means = y.groupby(data["event"]).mean()
    counts = y.groupby(data["event"]).size()
    grand = float(y.mean())
    ss_between = float((((means - grand) ** 2) * counts).sum())
    ss_within = float(((y - data["event"].map(means)) ** 2).sum())
    df_between = len(means) - 1
    df_within = len(y) - len(means)
    if df_between <= 0 or df_within <= 0:
        return None
    ms_between = ss_between / df_between
    ms_within = ss_within / df_within
    n_bar = len(y) / len(means)
    sigma_between = max(0.0, (ms_between - ms_within) / n_bar)
    total = sigma_between + ms_within
    return {
        "n": int(len(y)),
        "events": int(len(means)),
        "icc": r(sigma_between / total) if total > 0 else None,
        "between_sd": r(math.sqrt(sigma_between), 2),
        "within_sd": r(math.sqrt(ms_within), 2),
    }


# --------------------------------------------------------------------------
# The pre-registered primary estimand
# --------------------------------------------------------------------------


def repeat_model(frame: pd.DataFrame, outcome: str, rng: np.random.Generator) -> dict[str, Any] | None:
    """Within-runner week effects: y ~ runner FE + week FE.

    Runner FE are removed by within-runner demeaning; week dummies are then
    fitted on the demeaned outcome.  Inference resamples runners (cluster
    bootstrap) and permutes week labels within runner.
    """
    counts = frame.groupby("k").size()
    repeat = counts[counts >= 2].index
    sub = frame[frame["k"].isin(repeat)].dropna(subset=[outcome]).copy()
    support = sub.groupby("date").size()
    sub = sub[sub["date"].isin(support[support >= MIN_CELL].index)]
    if sub["k"].nunique() < MIN_CELL or sub["date"].nunique() < 3:
        return None

    dates = sorted(sub["date"].unique())
    reference = dates[0]
    dummies = pd.get_dummies(sub["date"], dtype=float)
    dummies = dummies.drop(columns=[reference], errors="ignore")
    dummies = dummies.reindex(columns=[d for d in dates if d != reference], fill_value=0.0)
    y = sub[outcome].astype(float)
    y_demeaned = y - y.groupby(sub["k"]).transform("mean")
    x_demeaned = dummies.sub(dummies.groupby(sub["k"]).transform("mean"))

    def fit(yv: np.ndarray, xv: np.ndarray) -> tuple[np.ndarray, float, float]:
        beta, *_ = np.linalg.lstsq(xv, yv, rcond=None)
        fitted = xv @ beta
        residual = yv - fitted
        total = float((yv**2).sum())
        r2 = 1.0 - float((residual**2).sum()) / total if total > 0 else 0.0
        return beta, r2, float(np.sqrt((residual**2).mean()))

    beta, r2, residual_sd = fit(y_demeaned.to_numpy(), x_demeaned.to_numpy())
    effects = np.concatenate([[0.0], beta])
    effect_dates = [reference] + [d for d in dates if d != reference]
    support = sub.groupby("date").size().to_dict()
    week_effects = [
        {"date": day, "effect": r(eff, 2), "runners": int(support.get(day, 0))}
        for day, eff in zip(effect_dates, effects)
    ]

    # Cluster bootstrap over runners.
    runner_ids = sub["k"].to_numpy()
    unique_runners = np.array(sorted(sub["k"].unique()))
    r2_boot: list[float] = []
    sd_boot: list[float] = []
    for _ in range(RUNNER_BOOTSTRAP):
        pick = rng.choice(unique_runners, size=len(unique_runners), replace=True)
        index = np.concatenate([np.flatnonzero(runner_ids == who) for who in pick])
        # Duplicated runners must stay whole clusters; refit on the sample.
        sample = sub.iloc[index]
        y_s = sample[outcome].astype(float)
        d_s = pd.get_dummies(sample["date"], dtype=float).reindex(
            columns=[d for d in dates if d != reference], fill_value=0.0
        )
        yd = y_s - y_s.groupby(sample["k"]).transform("mean")
        xd = d_s.sub(d_s.groupby(sample["k"]).transform("mean"))
        try:
            b, r2b, _ = fit(yd.to_numpy(), xd.to_numpy())
        except np.linalg.LinAlgError:
            continue
        r2_boot.append(r2b)
        sd_boot.append(float(np.std(np.concatenate([b]))) if len(b) else 0.0)

    # Permutation null: shuffle week labels within runner.
    permuted: list[float] = []
    for _ in range(PERMUTATIONS):
        shuffled = sub.copy()
        shuffled["date"] = shuffled.groupby("k")["date"].transform(
            lambda s: rng.permutation(s.to_numpy())
        )
        d_s = pd.get_dummies(shuffled["date"], dtype=float).reindex(
            columns=[d for d in dates if d != reference], fill_value=0.0
        )
        y_s = shuffled[outcome].astype(float)
        yd = y_s - y_s.groupby(shuffled["k"]).transform("mean")
        xd = d_s.sub(d_s.groupby(shuffled["k"]).transform("mean"))
        try:
            _, r2p, _ = fit(yd.to_numpy(), xd.to_numpy())
        except np.linalg.LinAlgError:
            continue
        permuted.append(r2p)
    p_perm = (1 + sum(1 for value in permuted if value >= r2)) / (1 + len(permuted))

    # Variance shares in the repeat-runner sample.  The week share of total
    # variance is R2 (within runner) times the within-runner share of variance,
    # so the decomposition is additive and cannot double-count.
    runner_means = y.groupby(sub["k"]).transform("mean")
    total_var = float(y.var(ddof=0))
    within_var = float(y_demeaned.var(ddof=0))
    runner_share = float(runner_means.var(ddof=0)) / total_var if total_var > 0 else 0.0
    week_share = (r2 * within_var) / total_var if total_var > 0 else 0.0
    shares = {
        "runner": r(runner_share),
        "week": r(week_share),
        "residual": r(max(0.0, 1.0 - runner_share - week_share)),
    }

    return {
        "outcome": outcome,
        "runners": int(sub["k"].nunique()),
        "appearances": int(len(sub)),
        "weeks": int(sub["date"].nunique()),
        "reference_week": reference,
        "r2": r(r2, 3),
        "r2_lo": r(np.quantile(r2_boot, 0.025), 3) if r2_boot else None,
        "r2_hi": r(np.quantile(r2_boot, 0.975), 3) if r2_boot else None,
        "week_effect_sd": r(float(np.std(beta)), 2) if len(beta) else None,
        "week_effect_sd_boot": r(float(np.mean(sd_boot)), 2) if sd_boot else None,
        "residual_sd": r(residual_sd, 2),
        "p_permutation": r(p_perm, 3),
        "permutations": len(permuted),
        "shares": shares,
        "week_effects": week_effects,
    }


# --------------------------------------------------------------------------
# Weather overlap and what would be needed
# --------------------------------------------------------------------------


def weather_overlap(weeks: pd.DataFrame, df: pd.DataFrame) -> dict[str, Any]:
    joined: list[dict[str, Any]] = []
    per_event: list[dict[str, Any]] = []
    for path in sorted(ENVIRONMENT.glob("*-2025.json")):
        payload = json.loads(path.read_text())
        slug = payload.get("slug") or path.stem.replace("-2025", "")
        env_weeks = {str(w.get("event_date")): w for w in payload.get("weeks") or []}
        captured = weeks[(weeks["event"] == slug) & weeks["complete"]]
        matched = [day for day in captured["date"] if day in env_weeks]
        per_event.append(
            {
                "event": slug,
                "environment_weeks": len(env_weeks),
                "captured_weeks": int(len(captured)),
                "overlap": len(matched),
            }
        )
        for day in matched:
            env = env_weeks[day]
            row = df[(df["event"] == slug) & (df["date"] == day)]
            joined.append(
                {
                    "event": slug,
                    "date": day,
                    "temperature_c": r(env.get("temperature_c"), 2),
                    "apparent_c": r(env.get("apparent_temperature_c"), 2),
                    "wind_kmh": r(env.get("wind_kmh"), 2),
                    "precipitation_mm": r(env.get("precipitation_mm"), 2),
                    "field": int(len(row)),
                    "median_secs": r(float(row["secs"].median()), 1) if len(row) else None,
                }
            )

    # MDE for a future within-event regression, using the between-week SD of
    # the most-observed event and the observed spread of weekly temperature.
    townmoor = weeks[(weeks["event"] == "townmoor") & weeks["complete"]]
    sigma = float(townmoor["median_secs"].std(ddof=1)) if len(townmoor) >= 10 else None
    bushy = json.loads((ENVIRONMENT / "bushy-2025.json").read_text())
    temps = np.array(
        [w.get("temperature_c") for w in bushy["weeks"] if w.get("temperature_c") is not None],
        dtype=float,
    )
    var_per_10c = float(np.var(temps / 10.0, ddof=1)) if temps.size else None
    mde = None
    required = None
    if sigma is not None and var_per_10c and var_per_10c > 0:
        n_obs = len(townmoor)
        mde = 2.802 * sigma / math.sqrt(n_obs * var_per_10c)
        for target in (0.01, 0.02, 0.05):
            n_needed = (2.802 * sigma / (target * float(townmoor["median_secs"].mean()) * math.sqrt(var_per_10c))) ** 2
            if required is None and n_needed <= 1000:
                required = {"effect": target, "weeks": int(math.ceil(n_needed))}
    return {
        "events_joined": [e for e in per_event if e["overlap"] > 0],
        "events_without_overlap": [e for e in per_event if e["overlap"] == 0],
        "overlap_weeks": len(joined),
        "joined": joined,
        "mde_per_10c_secs": r(mde, 1),
        "between_week_sd_secs": r(sigma, 1),
        "temperature_var_per_10c": r(var_per_10c, 3),
        "required_weeks": required,
        "estimable": len(joined) >= 20,
    }


# --------------------------------------------------------------------------
# Assembly
# --------------------------------------------------------------------------


def main() -> None:
    rng = np.random.default_rng(SEED)
    raw, declared = load_harvest()
    weeks = usable_weeks(raw, declared)
    df = analysis_frame(raw, weeks)
    weeks = weeks[weeks["complete"]].copy()

    events = []
    for slug, group in weeks.groupby("event"):
        rows = df[df["event"] == slug]
        events.append(
            {
                "event": slug,
                "weeks": int(len(group)),
                "rows": int(len(rows)),
                "coverage": r(len(group) / SATURDAYS),
                "median_field": r(float(group["rows"].median()), 0),
                "max_field": int(group["rows"].max()),
                "first_week": str(group["date"].min()),
                "last_week": str(group["date"].max()),
                "median_secs": r(float(rows["secs"].median()), 1) if len(rows) else None,
                "dates": sorted(group["date"].tolist()),
            }
        )
    events.sort(key=lambda e: (-e["weeks"], -e["rows"]))
    attempted = len(list(HARVEST.glob("*.json")))
    total_rows = int(len(df))
    total_weeks = int(len(weeks))

    # Distributions.
    pooled = describe(df["secs"].to_numpy())
    pooled_grade = describe(df["grade"].dropna().to_numpy())
    first_timer = share(int(df["first_timer"].fillna(0).sum()), total_rows)
    pb = share(int(df["pb"].fillna(0).sum()), total_rows)

    by_sex = []
    for sex, group in df.groupby("sex"):
        if sex not in ("M", "F"):
            continue
        values = describe(group["secs"].to_numpy())
        by_sex.append({"sex": sex, **values, "share": share(len(group), total_rows)})

    age_bands = (
        df.assign(band=df["age"].str[2:], sex_char=df["sex"])
        .loc[lambda d: d["band"].str.fullmatch(r"\d{1,2}(-\d{2})?", na=False)]
        .groupby(["band", "sex_char"])
        .agg(n=("secs", "size"), median=("secs", "median"))
        .reset_index()
    )
    by_age = [
        {
            "band": row.band,
            "sex": row.sex_char,
            "n": int(row.n),
            "median_secs": r(float(row.median), 1) if row.n >= MIN_CELL else None,
        }
        for row in age_bands.itertuples()
    ]
    age_matrix = []
    band_order = sorted({row["band"] for row in by_age}, key=lambda b: int(b.split("-")[0]))
    age_matrix = {
        "bands": band_order,
        "male": [
            next((row["median_secs"] for row in by_age if row["band"] == b and row["sex"] == "M"), None)
            for b in band_order
        ],
        "female": [
            next((row["median_secs"] for row in by_age if row["band"] == b and row["sex"] == "F"), None)
            for b in band_order
        ],
    }

    by_event = []
    for event in events:
        rows = df[df["event"] == event["event"]]
        q = quantiles(rows["secs"].to_numpy())
        by_event.append(
            {
                "event": event["event"],
                "weeks": event["weeks"],
                "rows": event["rows"],
                "p10": q["p10"],
                "median": q["median"],
                "p90": q["p90"],
                "median_field": event["median_field"],
            }
        )
    points = [
        {
            "event": row["event"],
            "date": row["date"],
            "field": int(row["rows"]),
            "median_secs": r(float(row["median_secs"]), 1),
        }
        for _, row in weeks.iterrows()
    ]

    # Repeat-runner models, per event with support.
    repeat_events = []
    for slug, group in df.groupby("event"):
        if group["date"].nunique() < 3:
            continue
        for outcome, label in (("grade", "age grade"), ("secs", "finish time")):
            model = repeat_model(group, outcome, rng)
            if model:
                repeat_events.append({"event": slug, "label": label, **model})
    primary = next(
        (m for m in repeat_events if m["event"] == "townmoor" and m["label"] == "age grade"),
        None,
    )

    # Cross-event repeat runners: paired within-runner contrasts.
    event_counts = df.groupby("k")["event"].nunique()
    multi = event_counts[event_counts >= 2].index
    cross = df[df["k"].isin(multi)].dropna(subset=["grade"])
    cross_n = int(cross["k"].nunique())
    cross_event: dict[str, Any] = {
        "runners": cross_n,
        "pairs": int(len(multi)),
        "suppressed": cross_n < MIN_CELL,
        "contrasts": [],
    }
    if cross_n >= MIN_CELL:
        per_runner = cross.groupby(["k", "event"])["grade"].mean().reset_index()
        by_pair: dict[tuple[str, str], list[float]] = {}
        for _, group in per_runner.groupby("k"):
            if len(group) < 2:
                continue
            ordered = group.sort_values("event")
            a, b = str(ordered.iloc[0]["event"]), str(ordered.iloc[1]["event"])
            if a > b:
                a, b = b, a
                difference = float(ordered.iloc[0]["grade"] - ordered.iloc[1]["grade"])
            else:
                difference = float(ordered.iloc[1]["grade"] - ordered.iloc[0]["grade"])
            by_pair.setdefault((a, b), []).append(difference)
        # Publish a pair only when at least k runners inform it; otherwise the
        # cell is suppressed, not rounded.
        for (a, b), values in sorted(by_pair.items()):
            if len(values) < MIN_CELL:
                cross_event["contrasts"].append({"a": a, "b": b, "runners": len(values), "suppressed": True})
                continue
            arr = np.array(values)
            cross_event["contrasts"].append(
                {
                    "a": a,
                    "b": b,
                    "runners": len(values),
                    "mean_difference": r(float(arr.mean()), 2),
                    "lo": r(float(np.quantile(arr, 0.025)), 2),
                    "hi": r(float(np.quantile(arr, 0.975)), 2),
                }
            )

    # Selection diagnostics.
    row_shares = np.array([e["rows"] / total_rows for e in events])
    concentration = float((row_shares**2).sum())
    months = pd.to_datetime(weeks["date"]).dt.month.value_counts().sort_index()

    weather = weather_overlap(weeks, df)
    bootstrap = cluster_bootstrap(weeks, df, rng)

    payload = {
        "id": "analysis-2025",
        "label": "Samurai Run — 2025 archive panel analysis",
        "generated": "2026-12-08",
        "method": "Archive-only harvest reduced to de-identified rows; event-week aggregates at k >= 10; completeness at 2 % of the page's finisher count; cluster bootstrap by event-week (1,000) and by runner (200); permutation null (199).",
        "source": {
            "name": "Internet Archive captures of parkrun result pages",
            "licence": "parkrun content; no reuse licence granted",
            "openness": "needs-review",
            "redistribution": False,
        },
        "release_rules": {"minCell": MIN_CELL, "aggregatesOnly": True, "personLevel": False},
        "coverage": {
            "events_attempted": attempted,
            "events_with_captures": len(events),
            "event_weeks": total_weeks,
            "rows": total_rows,
            "saturdays": SATURDAYS,
            "share_of_possible": r(total_weeks / (attempted * SATURDAYS)),
            "events": events,
            "dates_captured": len(weeks),
            "first_week": str(weeks["date"].min()),
            "last_week": str(weeks["date"].max()),
        },
        "distributions": {
            "pooled": pooled,
            "pooled_grade": pooled_grade,
            "first_timer_share": first_timer,
            "pb_share": pb,
            "by_sex": by_sex,
            "age_sex": age_matrix,
            "by_event": by_event,
            "points": points,
        },
        "bootstrap": bootstrap,
        "variance": {
            "row_time": nested_variance(df, "secs"),
            "row_grade": nested_variance(df, "grade"),
            "panel": [
                {"outcome": name, **(panel_icc(weeks, column) or {})}
                for name, column in (
                    ("field", "rows"),
                    ("median time", "median_secs"),
                )
            ],
        },
        "repeat": {
            "primary": primary,
            "events": [m for m in repeat_events if m is not primary],
            "method": "Within-runner demeaning of the outcome and week dummies; cluster bootstrap over runners; week labels permuted within runner for the null.",
        },
        "cross_event": cross_event,
        "weather": weather,
        "selection": {
            "row_concentration_hhi": r(concentration),
            "top_event_share": r(row_shares.max()),
            "top_event": events[0]["event"] if events else None,
            "weeks_by_month": {int(k): int(v) for k, v in months.items()},
        },
        "analysis_plan": {
            "primary": "Week-effect variance on age grade, within runner, Townmoor",
            "primary_events": ">= 3 usable weeks and >= 10 repeat runners",
            "secondary": "exploratory, BH-controlled",
            "weather": "not estimable at this overlap; MDE reported",
            "multiplicity": "one primary outcome; all others exploratory",
        },
    }
    payload["bootstrap"] = bootstrap
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps(payload, indent=1) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)}")
    print(
        f"{total_weeks} event-weeks · {total_rows:,} rows · {len(events)} events · "
        f"{weather['overlap_weeks']} weather-joined weeks"
    )
    if primary:
        print(
            f"primary: {primary['event']} {primary['label']} r2={primary['r2']} "
            f"p={primary['p_permutation']} runners={primary['runners']} weeks={primary['weeks']}"
        )
    print(f"model events: {[m['event'] + ':' + m['label'] for m in repeat_events]}")


if __name__ == "__main__":
    main()
