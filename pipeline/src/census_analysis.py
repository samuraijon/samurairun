"""Statistics and plot-ready series for the census paper.

Reads ``data/census/event-weeks.json`` and ``events.json``; writes
``data/census/figures.json`` and ``data/census/model.json``.  The browser draws
these series; it does not fit models.

Primary estimand (D-008): within-event association between race-window air
temperature and median finish time, among events with >= 3 usable weeks, with
event and ISO-week fixed effects and event-clustered standard errors.

Usage::

    PYTHONPATH=pipeline python3 -m src.census_analysis
"""

from __future__ import annotations

import glob
import json
import math
from collections import Counter, defaultdict
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
from scipy.stats import false_discovery_control, spearmanr
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.model_selection import GroupKFold

ROOT = Path(__file__).resolve().parents[2]
CENSUS = ROOT / "data" / "census"
HARVEST = CENSUS / "harvest"
OUT = CENSUS / "figures.json"
MODEL_OUT = CENSUS / "model.json"
MIN_CELL = 10
REPEAT_FLOOR = 2
COUNTRY_FLOOR = 7


def r(value: Any, digits: int = 3) -> float | None:
    try:
        number = float(value)
    except (TypeError, ValueError):
        return None
    return round(number, digits) if math.isfinite(number) else None


def load() -> tuple[pd.DataFrame, list[dict[str, Any]], dict[str, Any]]:
    weeks = pd.DataFrame(json.loads((CENSUS / "event-weeks.json").read_text()))
    events = json.loads((CENSUS / "events.json").read_text())
    coverage = json.loads((CENSUS / "coverage.json").read_text())
    weeks["date"] = pd.to_datetime(weeks["date"])
    weeks["month"] = weeks["date"].dt.month
    weeks["iso_week"] = weeks["date"].dt.isocalendar().week.astype(int)
    return weeks, events, coverage


def distribution(values: np.ndarray) -> dict[str, Any]:
    if values.size < MIN_CELL:
        return {"n": int(values.size), "suppressed": True}
    return {
        "n": int(values.size),
        "p10": r(np.quantile(values, 0.1), 1),
        "p25": r(np.quantile(values, 0.25), 1),
        "median": r(np.quantile(values, 0.5), 1),
        "p75": r(np.quantile(values, 0.75), 1),
        "p90": r(np.quantile(values, 0.9), 1),
        "mean": r(values.mean(), 1),
        "sd": r(values.std(ddof=1), 1) if values.size > 1 else None,
    }


def coverage_figure(weeks: pd.DataFrame, events: list[dict[str, Any]], coverage: dict[str, Any]) -> dict[str, Any]:
    counts = np.array([e["weeks"] for e in events], dtype=int)
    positive = np.sort(counts[counts > 0])
    ecdf = [
        {"weeks": int(k), "share": r(float((positive <= k).mean()), 4)}
        for k in sorted(set(positive.tolist()))
    ] if positive.size else []
    captured = [e for e in events if e["weeks"] > 0]
    rows = np.sort(np.array([e["rows"] for e in captured], dtype=float))
    lorenz = []
    if rows.size and rows.sum() > 0:
        cumulative = np.cumsum(rows) / rows.sum()
        for i, value in enumerate(cumulative):
            lorenz.append({"events": r((i + 1) / len(rows), 4), "rows": r(float(value), 4)})
    return {
        "ecdf": ecdf,
        "lorenz": lorenz,
        "zero_week_events": int((counts == 0).sum()),
        "weeks_histogram": {str(k): int((counts == k).sum()) for k in range(0, int(counts.max()) + 1)} if counts.size else {},
        "totals": coverage,
    }


def map_figure(events: list[dict[str, Any]]) -> list[dict[str, Any]]:
    return [
        {
            "slug": e["slug"],
            "country": e["country"],
            "lat": e["lat"],
            "lon": e["lon"],
            "weeks": e["weeks"],
            "rows": e["rows"],
            "median_min": r((e.get("median_secs") or 0) / 60, 2) if e.get("median_secs") else None,
        }
        for e in events
    ]


def ridgeline(weeks: pd.DataFrame) -> dict[str, Any]:
    groups: list[dict[str, Any]] = []
    for country, group in weeks.groupby("country"):
        values = group["median_min"].dropna().to_numpy()
        if values.size < COUNTRY_FLOOR:
            continue
        groups.append(
            {
                "country": country,
                "weeks": int(values.size),
                "quantiles": [r(np.quantile(values, q), 2) for q in np.linspace(0.02, 0.98, 25)],
                "median": r(np.median(values), 2),
            }
        )
    groups.sort(key=lambda g: -g["weeks"])
    return {
        "groups": groups[:12],
        "suppressed": max(0, len(groups) - 12),
        "floor": COUNTRY_FLOOR,
    }


def hexbin(weeks: pd.DataFrame) -> dict[str, Any]:
    data = weeks.dropna(subset=["finishers", "median_min"])
    x_edges = np.linspace(0, 2000, 41)
    y_edges = np.linspace(15, 60, 46)
    hist, _, _ = np.histogram2d(data["finishers"], data["median_min"], bins=[x_edges, y_edges])
    cells = [
        {"x": r((x_edges[i] + x_edges[i + 1]) / 2, 1), "y": r((y_edges[j] + y_edges[j + 1]) / 2, 2), "n": int(hist[i, j])}
        for i in range(len(x_edges) - 1)
        for j in range(len(y_edges) - 1)
        if hist[i, j] > 0
    ]
    # Within-event slopes for the 30 largest events with >= 4 weeks.
    slopes: list[dict[str, Any]] = []
    for slug, group in data.groupby("event"):
        if len(group) < 4:
            continue
        x = group["finishers"].to_numpy(float)
        y = group["median_min"].to_numpy(float)
        if x.std() == 0:
            continue
        slope = float(np.polyfit(x, y, 1)[0])
        slopes.append({"event": slug, "slope": r(slope, 4), "weeks": int(len(group)), "field": int(x.mean())})
    slopes.sort(key=lambda s: -s["field"])
    return {"cells": cells, "x_edges": [r(v, 1) for v in x_edges], "y_edges": [r(v, 2) for v in y_edges], "slopes": slopes[:30]}


def spline_basis(values: np.ndarray, knots: np.ndarray) -> np.ndarray:
    cols = [values]
    for knot in knots:
        cols.append(np.maximum(values - knot, 0))
    return np.column_stack(cols)


def two_way_design(frame: pd.DataFrame) -> tuple[np.ndarray, list[str], list[str]]:
    event_dummies = pd.get_dummies(frame["event"], drop_first=True, dtype=float)
    week_dummies = pd.get_dummies(frame["iso_week"], drop_first=True, dtype=float)
    design = np.column_stack([event_dummies.to_numpy(), week_dummies.to_numpy()])
    return design, list(event_dummies.columns), list(week_dummies.columns)


def cluster_ols(y: np.ndarray, X: np.ndarray, groups: np.ndarray) -> dict[str, Any]:
    beta, *_ = np.linalg.lstsq(X, y, rcond=None)
    residual = y - X @ beta
    bread = np.linalg.pinv(X.T @ X)
    meat = np.zeros((X.shape[1], X.shape[1]))
    for group in np.unique(groups):
        index = groups == group
        score = X[index].T @ residual[index]
        meat += np.outer(score, score)
    n, p = X.shape
    correction = n / max(1, n - p)
    covariance = bread @ meat @ bread * correction
    return {"beta": beta, "cov": covariance, "n": int(n), "residual_sd": float(residual.std(ddof=1))}


def temperature_model(weeks: pd.DataFrame) -> dict[str, Any]:
    """Primary: within event, events with >= 3 usable weeks."""
    data = weeks.dropna(subset=["median_min", "temperature_c"]).copy()
    counts = data.groupby("event").size()
    eligible = counts[counts >= 3].index
    data = data[data["event"].isin(eligible)]
    # Separate slopes are descriptive and do not need the pooled design to be
    # estimable.  They are the check Figure 8 draws, so compute them first.
    slopes: list[dict[str, Any]] = []
    for slug, group in data.groupby("event"):
        if len(group) < 4 or group["temperature_c"].std() < 0.5:
            continue
        x = group["temperature_c"].to_numpy(float)
        yy = group["median_min"].to_numpy(float)
        slope = float(np.polyfit(x, yy, 1)[0])
        slopes.append({"event": slug, "slope_per_c": r(slope, 3), "weeks": int(len(group))})
    slopes.sort(key=lambda s: s["slope_per_c"])
    slope_sd = r(float(np.std([s["slope_per_c"] for s in slopes], ddof=1)), 3) if len(slopes) > 2 else None
    if len(data) < 30 or data["event"].nunique() < 5:
        return {
            "estimable": False,
            "weeks": int(len(data)),
            "events": int(data["event"].nunique()),
            "slopes": slopes,
            "slope_sd": slope_sd,
            "reason": (
                "fewer than five events have at least three weather-joined weeks, so event "
                "fixed effects would absorb the exposure contrast"
            ),
        }
    temp = data["temperature_c"].to_numpy(float)
    knots = np.quantile(temp, [0.25, 0.5, 0.75])
    basis = spline_basis(temp, knots)
    fe, _, _ = two_way_design(data)
    X = np.column_stack([fe, basis])
    y = data["median_min"].to_numpy(float)
    fit = cluster_ols(y, X, data["event"].to_numpy())
    beta, cov = fit["beta"], fit["cov"]
    offset = fe.shape[1]
    grid = np.linspace(max(0, temp.min()), min(40, temp.max()), 80)
    reference = 10.0
    bg = spline_basis(grid, knots)
    br = spline_basis(np.array([reference]), knots)
    effect = bg @ beta[offset:] - br @ beta[offset:]
    contrast = bg - br
    se = np.sqrt(np.maximum(0, np.einsum("ij,jk,ik->i", contrast, cov[offset:, offset:], contrast)))
    # Per 10 C between 10 and 20 C.
    at20 = spline_basis(np.array([20.0]), knots)
    delta = (at20 - br) @ beta[offset:]
    var = float((at20 - br) @ cov[offset:, offset:] @ (at20 - br).T)
    return {
        "estimable": True,
        "weeks": int(len(data)),
        "events": int(data["event"].nunique()),
        "weeks_per_event_median": r(float(counts[counts >= 3].median()), 1),
        "curve": [{"temp": r(t, 1), "effect": r(e, 2), "lo": r(e - 1.96 * s, 2), "hi": r(e + 1.96 * s, 2)} for t, e, s in zip(grid, effect, se)],
        "per_10c": r(delta, 2),
        "per_10c_lo": r(delta - 1.96 * math.sqrt(max(0, var)), 2),
        "per_10c_hi": r(delta + 1.96 * math.sqrt(max(0, var)), 2),
        "residual_sd": r(fit["residual_sd"], 2),
        "slopes": slopes,
        "slope_sd": slope_sd,
        "knots": [r(k, 1) for k in knots],
    }


def coefficients(weeks: pd.DataFrame) -> dict[str, Any]:
    data = weeks.dropna(subset=["median_min", "apparent_temperature_c", "wind_kmh", "sun_elevation_deg"]).copy()
    if len(data) < 30 or data["event"].nunique() < 5:
        return {"estimable": False, "weeks": int(len(data))}
    fe, _, _ = two_way_design(data)
    exposures = pd.DataFrame(
        {
            "temperature": data["apparent_temperature_c"] / 10,
            "rain": data["precipitation_mm"].fillna(0) / 10,
            "wind": data["wind_kmh"] / 10,
            "sun": data["sun_elevation_deg"] / 10,
            "humidity": data["humidity_pct"] / 10,
        }
    )
    X = np.column_stack([fe, exposures.to_numpy(float)])
    y = data["median_min"].to_numpy(float)
    if X.shape[1] >= len(data) - 5 or data["event"].nunique() < 10:
        return {
            "estimable": False,
            "weeks": int(len(data)),
            "events": int(data["event"].nunique()),
            "reason": "the fixed-effect design has more columns than usable weeks",
        }
    fit = cluster_ols(y, X, data["event"].to_numpy())
    beta, cov = fit["beta"], fit["cov"]
    offset = fe.shape[1]
    rows = []
    for i, name in enumerate(exposures.columns):
        rows.append(
            {
                "exposure": name,
                "effect": r(beta[offset + i], 2),
                "lo": r(beta[offset + i] - 1.96 * math.sqrt(max(0, cov[offset + i, offset + i])), 2),
                "hi": r(beta[offset + i] + 1.96 * math.sqrt(max(0, cov[offset + i, offset + i])), 2),
            }
        )
    return {"estimable": True, "weeks": int(len(data)), "events": int(data["event"].nunique()), "rows": rows}


def variance(weeks: pd.DataFrame) -> dict[str, Any]:
    data = weeks.dropna(subset=["median_min"])
    y = data["median_min"].to_numpy(float)
    grand = y.mean()
    event_means = data.groupby("event")["median_min"].mean()
    event_counts = data.groupby("event")["median_min"].size()
    ss_event = float((((event_means - grand) ** 2) * event_counts).sum())
    week_means = data.groupby(["event", "iso_week"])["median_min"].agg(["mean", "size"]).reset_index()
    week_means["event_mean"] = week_means["event"].map(event_means)
    ss_week = float((((week_means["mean"] - week_means["event_mean"]) ** 2) * week_means["size"]).sum())
    ss_within = float(sum(((group["median_min"] - group["median_min"].mean()) ** 2).sum() for _, group in data.groupby(["event", "iso_week"])))
    total = ss_event + ss_week + ss_within
    return {
        "events": int(data["event"].nunique()),
        "weeks": int(len(data)),
        "event_share": r(ss_event / total) if total else None,
        "week_share": r(ss_week / total) if total else None,
        "within_share": r(ss_within / total) if total else None,
    }


def months(weeks: pd.DataFrame) -> list[dict[str, Any]]:
    rows = []
    for month, group in weeks.groupby("month"):
        rows.append(
            {
                "month": int(month),
                "weeks": int(len(group)),
                "events": int(group["event"].nunique()),
                "median_min": r(float(group["median_min"].median()), 2),
                "median_grade": r(float(group["median_grade"].dropna().median()), 1)
                if group["median_grade"].notna().any()
                else None,
                "daylight_hours": r(float(group["daylight_hours"].dropna().mean()), 2)
                if group["daylight_hours"].notna().any()
                else None,
                # Daylight runs on opposite phases in the two hemispheres, so a
                # pooled monthly mean mixes summer and winter. Keep them apart.
                "daylight_north": r(float(group.loc[group["lat"] >= 0, "daylight_hours"].dropna().mean()), 2)
                if group.loc[group["lat"] >= 0, "daylight_hours"].notna().any()
                else None,
                "daylight_south": r(float(group.loc[group["lat"] < 0, "daylight_hours"].dropna().mean()), 2)
                if group.loc[group["lat"] < 0, "daylight_hours"].notna().any()
                else None,
                "daylight_north_weeks": int(group.loc[group["lat"] >= 0, "daylight_hours"].notna().sum()),
                "daylight_south_weeks": int(group.loc[group["lat"] < 0, "daylight_hours"].notna().sum()),
                "temperature_c": r(float(group["apparent_temperature_c"].dropna().mean()), 1)
                if group["apparent_temperature_c"].notna().any()
                else None,
            }
        )
    return rows


def hemispheres(weeks: pd.DataFrame) -> dict[str, Any]:
    """Mean attendance by calendar month, split by hemisphere.

    Hemisphere is the sign of the event latitude, not the country label. The
    panel is uneven: the north is mostly the United Kingdom and the south mostly
    Australia, and a month's mean depends on which events were captured then.
    """
    data = weeks.dropna(subset=["finishers", "month", "lat"]).copy()
    data["hemisphere"] = np.where(data["lat"] < 0, "south", "north")
    rows = []
    for month in range(1, 13):
        entry: dict[str, Any] = {"month": month}
        for key in ("north", "south"):
            group = data[(data["month"] == month) & (data["hemisphere"] == key)]
            values = group["finishers"].to_numpy(float)
            entry[key] = {
                "n": int(values.size),
                "events": int(group["event"].nunique()),
                "mean": r(float(values.mean()), 1) if values.size else None,
                "median": r(float(np.median(values)), 1) if values.size else None,
                "se": r(float(values.std(ddof=1) / math.sqrt(values.size)), 1)
                if values.size > 1
                else None,
            }
        rows.append(entry)
    return {
        "months": rows,
        "weeks": {
            "north": int((data["hemisphere"] == "north").sum()),
            "south": int((data["hemisphere"] == "south").sum()),
        },
        "events": {
            "north": int(data[data["hemisphere"] == "north"]["event"].nunique()),
            "south": int(data[data["hemisphere"] == "south"]["event"].nunique()),
        },
        "method": "mean finishers per captured event-week, +/- one standard error",
    }


def environment(weeks: pd.DataFrame) -> dict[str, Any]:
    joined = weeks[~weeks["weather_missing"]]
    joined = joined.dropna(subset=["apparent_temperature_c"])
    multi = joined.groupby("event").size()
    return {
        "weeks_joined": int(len(joined)),
        "weeks_total": int(len(weeks)),
        "share": r(len(joined) / len(weeks), 3) if len(weeks) else None,
        "multi_week_events": int((multi >= 3).sum()),
        "multi_week_weeks": int(multi[multi >= 3].sum()) if len(multi) else 0,
        "temperature_min": r(float(joined["apparent_temperature_c"].min()), 1) if len(joined) else None,
        "temperature_max": r(float(joined["apparent_temperature_c"].max()), 1) if len(joined) else None,
        "sunrise_min": joined["sunrise"].dropna().min() if joined["sunrise"].notna().any() else None,
        "sunrise_max": joined["sunrise"].dropna().max() if joined["sunrise"].notna().any() else None,
    }


def selection(events: list[dict[str, Any]]) -> dict[str, Any]:
    frame = pd.DataFrame(events)
    frame["captured"] = (frame["weeks"] > 0).astype(int)
    by_country = []
    for country, group in frame.groupby("country"):
        if len(group) < 10:
            continue
        by_country.append(
            {
                "country": country,
                "events": int(len(group)),
                "capture_rate": r(float(group["captured"].mean()), 3),
            }
        )
    by_country.sort(key=lambda c: -c["events"])
    latitudes = pd.cut(frame["lat"], bins=np.arange(-50, 75, 5))
    by_lat = [
        {"lat": r(interval.mid, 1), "events": int(group.shape[0]), "capture_rate": r(float(group["captured"].mean()), 3)}
        for interval, group in frame.groupby(latitudes, observed=True)
    ]
    return {"by_country": by_country[:20], "by_latitude": by_lat}


def model(weeks: pd.DataFrame) -> dict[str, Any]:
    data = weeks.dropna(subset=["median_min", "temperature_c"]).copy()
    features = ["apparent_temperature_c", "wind_kmh", "humidity_pct", "sun_elevation_deg", "finishers"]
    data = data.dropna(subset=features)
    if len(data) < 80 or data["event"].nunique() < 10:
        return {
            "estimable": False,
            "rows": int(len(data)),
            "reason": (
                "too few weather-joined weeks for grouped cross-validation to test "
                "transferable skill rather than event identity"
            ),
        }
    X = data[features].to_numpy(float)
    y = data["median_min"].to_numpy(float)
    groups = data["event"].to_numpy()
    folds = list(GroupKFold(n_splits=5).split(X, y, groups))
    results: dict[str, list[float]] = {"linear": [], "gbm": [], "constant": []}
    for train, test in folds:
        mean = y[train].mean()
        results["constant"].append(float(np.mean(np.abs(y[test] - mean))))
        design = np.column_stack([np.ones(len(train)), X[train]])
        beta, *_ = np.linalg.lstsq(design, y[train], rcond=None)
        pred = np.column_stack([np.ones(len(test)), X[test]]) @ beta
        results["linear"].append(float(np.mean(np.abs(y[test] - pred))))
        gbm = HistGradientBoostingRegressor(max_iter=200, learning_rate=0.06, max_leaf_nodes=15, random_state=20261208)
        gbm.fit(X[train], y[train])
        results["gbm"].append(float(np.mean(np.abs(y[test] - gbm.predict(X[test])))))
    metrics = {name: r(float(np.mean(values)), 3) for name, values in results.items()}
    return {
        "estimable": True,
        "rows": int(len(data)),
        "events": int(data["event"].nunique()),
        "features": features,
        "mae": metrics,
        "gbm_vs_linear_pct": r((metrics["linear"] - metrics["gbm"]) / metrics["linear"] * 100, 2) if metrics["linear"] else None,
        "folds": 5,
    }


#: Every measured event-week variable, in three blocks: what the results page
#: yields, what the weather join adds, and the solar geometry computed locally.
#: Identifiers and dates are left out because they are not measurements; sun
#: azimuth is left out because it is a circular angle and a rank correlation
#: across 0-360 degrees has no meaning.  Columns that are exact unit copies
#: (median in seconds, precipitation_mm) or mirrors (female share) are kept
#: once: their correlation is 1 or -1 by construction.
CORRELATION_VARIABLES: list[tuple[str, str]] = [
    # results page
    ("finishers", "field size"),
    ("mean", "mean time"),
    ("sd", "time SD"),
    ("p25", "p25 time"),
    ("p75", "p75 time"),
    ("median_min", "median time"),
    ("p10_min", "p10 time"),
    ("p90_min", "p90 time"),
    ("spread", "p10-p90 spread"),
    ("male_share", "male share"),
    ("first_timer_share", "first-timer share"),
    ("pb_share", "PB share"),
    ("median_grade", "median age grade"),
    ("returning_share", "returning runners"),
    # weather join
    ("temperature_c", "temperature"),
    ("humidity_pct", "humidity"),
    ("rain_mm", "rain in the race window"),
    ("wind_kmh", "wind"),
    ("cloud_pct", "cloud cover"),
    ("snow_depth_m", "snow depth"),
    # solar geometry
    ("daylight_hours", "daylight hours"),
    ("sunrise_gap_min", "minutes sunrise to start"),
    ("sunset_prev_h", "sunset the day before"),
    # Course score: corners and climb combined, one number per event.  Only the
    # only the traced events carry it, so its pairs are exploratory.
    ("course_score", "course score"),
    ("course_corners", "course corners per km"),
    ("course_climb", "course climb per km"),
    # Local census profile of the start area, copied onto each week of the
    # event.  It is an event-level measure, so it cannot vary within an event;
    # its pairs are cross-sectional and cover the joined countries only.
    ("area_median_age", "local median age"),
    ("area_share_65", "local share aged 65+"),
    ("area_share_0_17", "local share aged 0-17"),
    ("area_share_female", "local share female"),
    ("area_population_log", "log local population"),
    # Weekly volunteer counts.  Only a handful of weeks carry a volunteer
    # total, so these pairs are exploratory and labelled as such in the paper.
    ("volunteers", "volunteers"),
]

#: Pairs that involve a sparsely measured column.  They are computed at a lower
#: floor and marked exploratory, so a cell is never mistaken for a tested pair.
EXPLORATORY_KEYS = {"volunteers", "course_score", "course_corners", "course_climb"}
EXPLORATORY_MIN_N = 6
def _floor(keys: list[str], i: int, j: int) -> int:
    return EXPLORATORY_MIN_N if (keys[i] in EXPLORATORY_KEYS or keys[j] in EXPLORATORY_KEYS) else 30


def correlations(weeks: pd.DataFrame) -> dict[str, Any]:
    """Pairwise Spearman rank correlations across event-weeks, FDR-controlled.

    The unit is the event-week, so a country or a large event can contribute more
    than one row.  The matrix is therefore a description of the captured panel,
    not a pooled runner-level correlation and not a causal statement.
    """
    data = weeks.copy()
    data["spread"] = data["p90_min"] - data["p10_min"]
    keys = [key for key, _ in CORRELATION_VARIABLES]
    labels = [label for _, label in CORRELATION_VARIABLES]
    size = len(keys)
    rho: list[list[float | None]] = [[None] * size for _ in range(size)]
    qvals: list[list[float | None]] = [[None] * size for _ in range(size)]
    counts: list[list[int]] = [[0] * size for _ in range(size)]
    for i, key in enumerate(keys):
        rho[i][i] = 1.0
        qvals[i][i] = 0.0
        counts[i][i] = int(data[key].notna().sum())

    pairs: list[dict[str, Any]] = []
    for i in range(size):
        for j in range(i + 1, size):
            pair = data[[keys[i], keys[j]]].apply(pd.to_numeric, errors="coerce").dropna()
            counts[i][j] = counts[j][i] = int(len(pair))
            if len(pair) < _floor(keys, i, j):
                continue
            value, pvalue = spearmanr(pair[keys[i]], pair[keys[j]])
            if not math.isfinite(float(value)) or not math.isfinite(float(pvalue)):
                continue
            rho[i][j] = rho[j][i] = r(float(value), 3)
            pairs.append(
                {
                    "a": keys[i],
                    "b": keys[j],
                    "label_a": labels[i],
                    "label_b": labels[j],
                    "rho": r(float(value), 3),
                    "n": int(len(pair)),
                    "exploratory": keys[i] in EXPLORATORY_KEYS or keys[j] in EXPLORATORY_KEYS,
                    "p": float(pvalue),
                }
            )
    if pairs:
        adjusted = false_discovery_control([pair["p"] for pair in pairs], method="bh")
        index = {frozenset((pair["a"], pair["b"])): float(q) for pair, q in zip(pairs, adjusted)}
        for i in range(size):
            for j in range(i + 1, size):
                q = index.get(frozenset((keys[i], keys[j])))
                qvals[i][j] = qvals[j][i] = r(q, 4)
        for pair, q in zip(pairs, adjusted):
            pair["q"] = r(float(q), 4)
            pair.pop("p", None)
    pairs.sort(key=lambda pair: -abs(pair["rho"]))
    values = sorted(pair["rho"] for pair in pairs)

    def quantile(share: float) -> float:
        if not values:
            return 0.0
        return float(values[min(len(values) - 1, max(0, round(share * (len(values) - 1))))])

    bins = []
    for step in range(20):
        lo = round(-1.0 + 0.1 * step, 1)
        hi = round(lo + 0.1, 1)
        group = [
            pair
            for pair in pairs
            if (lo <= pair["rho"] < hi) or (hi == 1.0 and pair["rho"] == 1.0)
        ]
        bins.append(
            {
                "lo": lo,
                "hi": hi,
                "total": len(group),
                "significant": sum(
                    1
                    for pair in group
                    if pair.get("q") is not None and float(pair["q"]) < 0.05
                ),
            }
        )
    return {
        "variables": [{"key": key, "label": label} for key, label in CORRELATION_VARIABLES],
        "rho": rho,
        "n": counts,
        "q": qvals,
        "pairs": pairs[:12],
        "pairs_tested": len(pairs),
        "spread": {
            "bins": bins,
            "n": int(len(values)),
            "min": r(quantile(0.0), 2),
            "p10": r(quantile(0.1), 2),
            "median": r(quantile(0.5), 2),
            "p90": r(quantile(0.9), 2),
            "max": r(quantile(1.0), 2),
            "positive": int(sum(1 for value in values if value > 0)),
            "significant": int(
                sum(
                    1
                    for pair in pairs
                    if pair.get("q") is not None and float(pair["q"]) < 0.05
                )
            ),
            "bin_width": 0.1,
        },
        "min_n": 30,
        "exploratory": {"keys": sorted(EXPLORATORY_KEYS), "min_n": EXPLORATORY_MIN_N},
        "weeks": int(len(data)),
        "method": "Spearman rank, pairwise complete event-weeks, Benjamini-Hochberg q",
    }


def repeats(weeks: pd.DataFrame) -> dict[str, Any]:
    """Within-event repeat appearances, using the salted name key.

    A key is stable within the census and carries no name.  It is a
    pseudonymous name key, not an identity: two people with the same name may
    collide, and a name change breaks the link.  Only aggregate counts and
    paired changes leave this function.
    """
    published = {
        (str(event), str(day))
        for event, day in zip(weeks["event"], weeks["date"].dt.strftime("%Y-%m-%d"))
    }
    week_counts = weeks.groupby("event").size().to_dict()
    by_event: list[dict[str, Any]] = []
    rows_multi = 0
    repeat_appearances = 0
    repeat_runners = 0
    runners_multi = 0
    changes: list[float] = []
    for path in glob.glob(str(HARVEST / "*.json")):
        payload = json.loads(Path(path).read_text())
        slug = payload.get("slug")
        if slug not in week_counts or week_counts[slug] < REPEAT_FLOOR:
            continue
        rows = [
            row
            for row in payload.get("rows") or []
            if (slug, str(row.get("date"))) in published
        ]
        if len(rows) < MIN_CELL:
            continue
        seen: dict[str, list[tuple[str, float]]] = defaultdict(list)
        for row in rows:
            try:
                seen[str(row["k"])].append((str(row["date"]), float(row["secs"])))
            except (KeyError, TypeError, ValueError):
                continue
        event_changes: list[float] = []
        repeats = 0
        returning = 0
        for appearances in seen.values():
            appearances.sort()
            if len(appearances) < 2:
                continue
            returning += 1
            repeats += len(appearances) - 1
            for (_, before), (_, after) in zip(appearances, appearances[1:]):
                event_changes.append(after - before)
        runner_count = len(seen)
        appearance_counts = Counter(len(appearances) for appearances in seen.values())
        rows_multi += len(rows)
        repeat_appearances += repeats
        repeat_runners += returning
        runners_multi += runner_count
        changes.extend(event_changes)
        by_event.append(
            {
                "event": slug,
                "weeks": int(week_counts[slug]),
                "rows": int(len(rows)),
                "runners": int(runner_count),
                "repeat_runners": int(returning),
                "repeat_appearances": int(repeats),
                "repeat_share": r(repeats / len(rows), 4),
                "median_change_secs": r(float(np.median(event_changes)), 1) if event_changes else None,
                "appearances": {str(k): int(appearance_counts[k]) for k in sorted(appearance_counts)},
            }
        )
    by_event.sort(key=lambda row: -row["rows"])
    pooled = Counter()
    for row in by_event:
        for appearances, keys in row["appearances"].items():
            pooled[int(appearances)] += keys
    all_rows = int(len(weeks))
    return {
        "events_with_multiple_weeks": int(len(by_event)),
        "events_in_panel": int(week_counts and len(week_counts)),
        "rows_multiweek": int(rows_multi),
        "rows_all": int(weeks["finishers"].sum()),
        "runners_multiweek": int(runners_multi),
        "repeat_runners": int(repeat_runners),
        "repeat_appearances": int(repeat_appearances),
        "repeat_share_multiweek": r(repeat_appearances / rows_multi, 4) if rows_multi else None,
        "repeat_share_all": r(repeat_appearances / weeks["finishers"].sum(), 4)
        if weeks["finishers"].sum()
        else None,
        "paired_changes": int(len(changes)),
        "median_change_secs": r(float(np.median(changes)), 1) if changes else None,
        "share_faster": r(float(np.mean(np.array(changes) < 0)), 4) if changes else None,
        "by_event": by_event,
        "by_appearances": [
            {
                "appearances": int(k),
                "keys": int(pooled[k]),
                "share": r(pooled[k] / sum(pooled.values()), 4) if pooled else None,
            }
            for k in sorted(pooled)
        ],
        "floor_weeks": REPEAT_FLOOR,
        "method": "salted name key, within event; collisions possible; aggregates only",
    }


def activity(weeks: pd.DataFrame) -> dict[str, Any]:
    """Captured activity volume: finishers, finisher-hours and 5 km finisher-km.

    This is a lower bound on activity in the captured fields, not a national
    estimate: the captured weeks are a small, selected set of Saturdays.
    """
    meta = {
        (str(event), str(day)): (country, int(month))
        for event, day, country, month in zip(
            weeks["event"], weeks["date"].dt.strftime("%Y-%m-%d"), weeks["country"], weeks["month"]
        )
    }
    country_hours: Counter[str] = Counter()
    country_km: Counter[str] = Counter()
    month_hours: Counter[int] = Counter()
    month_rows: Counter[int] = Counter()
    total_secs = 0.0
    total_rows = 0
    for path in glob.glob(str(HARVEST / "*.json")):
        payload = json.loads(Path(path).read_text())
        slug = payload.get("slug")
        for row in payload.get("rows") or []:
            key = (slug, str(row.get("date")))
            if key not in meta:
                continue
            try:
                secs = float(row["secs"])
            except (KeyError, TypeError, ValueError):
                continue
            country, month = meta[key]
            total_secs += secs
            total_rows += 1
            country_hours[country] += secs / 3600
            country_km[country] += 5
            month_hours[month] += secs / 3600
            month_rows[month] += 1
    by_country = [
        {
            "country": country,
            "finishers": int(country_km[country] / 5),
            "hours": r(hours, 1),
            "km": int(country_km[country]),
        }
        for country, hours in country_hours.most_common()
    ]
    by_month = [
        {
            "month": month,
            "finishers": int(month_rows[month]),
            "hours": r(month_hours[month], 1),
        }
        for month in range(1, 13)
        if month_rows[month]
    ]
    return {
        "rows": int(total_rows),
        "finisher_hours": r(total_secs / 3600, 1),
        "finisher_km": int(total_rows * 5),
        "mean_minutes": r(total_secs / 60 / total_rows, 2) if total_rows else None,
        "by_country": by_country,
        "by_month": by_month,
        "note": "captured weeks only; a lower bound, not a national or annual estimate",
    }


def census_links(weeks: pd.DataFrame, events: list[dict[str, Any]]) -> dict[str, Any]:
    """One point per event that has both a field and a census profile.

    The x value is the local median age from the census; the y value is the mean
    captured field.  A point is an event, not a week, so repeated weeks do not
    get extra weight.
    """
    path = ROOT / "data" / "demography" / "index.json"
    if not path.exists():
        return {"points": [], "note": "no demography file"}
    demo = json.loads(path.read_text()).get("events") or {}
    names = {event["slug"]: event["name"] for event in events}
    field = weeks.groupby("event")["finishers"].mean()
    counts = weeks.groupby("event").size()
    points = []
    for slug, value in field.items():
        row = demo.get(slug)
        if not row or row.get("median_age") is None:
            continue
        points.append(
            {
                "slug": slug,
                "name": names.get(slug, slug),
                "country": row["country"],
                "field": r(float(value), 1),
                "weeks": int(counts[slug]),
                "median_age": row["median_age"],
                "share_65": row.get("share_65_plus"),
                "share_0_17": row.get("share_0_17"),
                "population": row.get("population"),
            }
        )
    points.sort(key=lambda point: point["median_age"])
    return {
        "points": points,
        "note": "event-level: mean captured field against the census profile of the start area",
    }


def main() -> None:
    weeks, events, coverage = load()
    # Keep the blocks that other builders add (attendance by temperature, the
    # sunrise gap, the traced courses), so a rerun of this module does not drop
    # them from the published artefact.
    existing = json.loads(OUT.read_text()) if OUT.exists() else {}
    figures = {
        "generated": "2026-12-09",
        "coverage": coverage_figure(weeks, events, coverage),
        "map": map_figure(events),
        "ridgeline": ridgeline(weeks),
        "hexbin": hexbin(weeks),
        "temperature": temperature_model(weeks),
        "coefficients": coefficients(weeks),
        "variance": variance(weeks),
        "selection": selection(events),
        "months": months(weeks),
        "hemispheres": hemispheres(weeks),
        "environment": environment(weeks),
        "correlations": correlations(weeks),
        "census_links": census_links(weeks, events),
        "repeats": repeats(weeks),
        "activity": activity(weeks),
    }
    figures = {**existing, **figures}
    OUT.write_text(json.dumps(figures, separators=(",", ":")) + "\n")
    # predictive_model.py owns the full benchmark, with the ridge and wide rows.
    # This module only fills a key that is missing, so a rerun here cannot strip
    # those rows from the published model.
    benchmark = model(weeks)
    if MODEL_OUT.exists():
        previous = json.loads(MODEL_OUT.read_text())
        for key, value in benchmark.items():
            previous.setdefault(key, value)
        benchmark = previous
    MODEL_OUT.write_text(json.dumps(benchmark, indent=1) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)} and {MODEL_OUT.relative_to(ROOT)}")
    print(
        f"weeks={len(weeks)} events={weeks['event'].nunique()} "
        f"temp estimable={figures['temperature'].get('estimable')} "
        f"per10={figures['temperature'].get('per_10c')}"
    )


if __name__ == "__main__":
    main()
