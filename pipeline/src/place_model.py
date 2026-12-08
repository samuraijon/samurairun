"""Do nearby cafes, car parks and transport predict parkrun attendance?

This is an exploratory, event-level ecological model, not a causal estimate.
Most events contribute one captured week, so an amenity coefficient is a
between-event contrast, not the effect of adding a cafe to an existing course.
Country fixed effects remove the largest confounder (country-level size and
parkrun culture); month and year fixed effects remove the coarse season and
archive-year pattern.  Standard errors are heteroskedasticity-robust, not
clustered: with 18 countries, country-clustered errors would be optimistic.

Outputs ``data/census/place-model.json`` for the site and paper.  No individual
record is read.
"""

from __future__ import annotations

import json
import math
import warnings
from pathlib import Path
from typing import Any

import numpy as np
import pandas as pd
import statsmodels.formula.api as smf
from scipy import stats

ROOT = Path(__file__).resolve().parents[2]
CENSUS = ROOT / "data" / "census"
PLACES = ROOT / "data" / "places" / "index.json"
OUT = CENSUS / "place-model.json"

CONTINUOUS = {
    "cafe_1000": "cafes within 1 km",
    "parking_1000": "car parks within 1 km",
    "transit_1000": "bus/rail stops within 1 km",
    "park_1000": "parks/playgrounds within 1 km",
    "cafe_nearest": "distance to nearest cafe (m)",
    "parking_nearest": "distance to nearest car park (m)",
    "transit_nearest": "distance to nearest bus/rail stop (m)",
}

OUTCOMES = {
    "log_finishers": "log finishers",
    "share_35_49": "share aged 35-49",
    "share_20_34": "share aged 20-34",
    "female_share": "female share",
    "median_min": "median finish time (min)",
    "temperature_c": "temperature (placebo)",
}


def prepare() -> tuple[pd.DataFrame, dict[str, Any]]:
    weeks = pd.DataFrame(json.loads((CENSUS / "event-weeks.json").read_text()))
    places = pd.DataFrame(json.loads(PLACES.read_text())["events"].values())
    places["event"] = places["event"].astype(str)
    for group in ("cafe", "parking", "transit", "park", "supermarket"):
        if group not in places:
            continue
    rows: list[dict[str, Any]] = []
    for _, place in places.iterrows():
        nearest = place.get("nearest_m") or {}
        within = place.get("within_1000") or {}
        rows.append(
            {
                "event": place["event"],
                "cafe_1000": float(within.get("cafe") or 0),
                "parking_1000": float(within.get("parking") or 0),
                "transit_1000": float(within.get("public_transport") or 0),
                "park_1000": float(within.get("park") or 0),
                "cafe_nearest": float(nearest.get("cafe") or 1500),
                "parking_nearest": float(nearest.get("parking") or 1500),
                "transit_nearest": float(nearest.get("public_transport") or 1500),
                "has_cafe_500": float((place.get("within_500") or {}).get("cafe") or 0) > 0,
                "has_parking_500": float((place.get("within_500") or {}).get("parking") or 0) > 0,
                "has_transit_500": float((place.get("within_500") or {}).get("public_transport") or 0) > 0,
            }
        )
    frame = weeks.merge(pd.DataFrame(rows), on="event", how="left")
    frame["log_finishers"] = np.log(frame["finishers"].clip(lower=1))
    frame["share_35_49"] = frame["age_bands"].apply(lambda x: (x or {}).get("35-49"))
    frame["share_20_34"] = frame["age_bands"].apply(lambda x: (x or {}).get("20-34"))
    frame["country"] = frame["country"].astype(str)
    frame["year"] = frame["year"].astype(str)
    frame["month"] = frame["month"].astype(str)
    frame["median_min"] = frame["median_min"].astype(float)
    meta = {
        "weeks": int(len(frame)),
        "events": int(frame["event"].nunique()),
        "with_places": int(frame["cafe_1000"].notna().sum()),
        "countries": int(frame["country"].nunique()),
        "one_week_events": int((frame.groupby("event").size() == 1).sum()),
        "age_35_49": int(frame["share_35_49"].notna().sum()),
        "age_20_34": int(frame["share_20_34"].notna().sum()),
        "weather": int((~frame["weather_missing"].astype(bool)).sum()),
    }
    return frame, meta


def z(frame: pd.DataFrame, columns: list[str]) -> pd.DataFrame:
    out = frame.copy()
    for column in columns:
        series = pd.to_numeric(out[column], errors="coerce")
        mean = series.mean()
        sd = series.std(ddof=0)
        out[column] = (series - mean) / sd if sd and not math.isnan(sd) else 0.0
    return out


def fit(frame: pd.DataFrame, outcome: str, features: list[str], group: str | None = None) -> dict[str, Any] | None:
    columns = [outcome] + features + ["country", "year", "month"]
    data = frame.dropna(subset=columns).copy()
    if len(data) < 40:
        return None
    data = z(data, features)
    formula = f"{outcome} ~ " + " + ".join(features) + " + C(country) + C(year) + C(month)"
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        model = smf.ols(formula, data=data).fit(cov_type="HC1")
    terms = {}
    for name in features:
        if name not in model.params:
            continue
        beta = float(model.params[name])
        se = float(model.bse[name])
        terms[name] = {
            "label": CONTINUOUS[name],
            "beta_per_sd": round(beta, 3),
            "se": round(se, 3),
            "ci_lo": round(beta - 1.96 * se, 3),
            "ci_hi": round(beta + 1.96 * se, 3),
            "p": round(float(model.pvalues[name]), 4),
        }
    return {
        "n": int(model.nobs),
        "events": int(data["event"].nunique()),
        "countries": int(data["country"].nunique()),
        "r2": round(float(model.rsquared), 3),
        "terms": terms,
        "outcome": OUTCOMES.get(outcome, outcome),
        "group": group,
    }


def spearman(frame: pd.DataFrame, outcome: str) -> dict[str, Any]:
    out = {}
    y = pd.to_numeric(frame[outcome], errors="coerce")
    for column, label in CONTINUOUS.items():
        x = pd.to_numeric(frame[column], errors="coerce")
        mask = x.notna() & y.notna()
        if mask.sum() < 20:
            continue
        rho, p = stats.spearmanr(x[mask], y[mask])
        out[column] = {"label": label, "rho": round(float(rho), 3), "p": round(float(p), 4), "n": int(mask.sum())}
    return out


def main() -> None:
    frame, meta = prepare()
    features = list(CONTINUOUS)
    results = {
        "meta": meta,
        "features": CONTINUOUS,
        "models": {},
        "correlations": {},
        "notes": [
            "Exploratory ecological association, not a causal effect.",
            "Most events have one captured week; amenities are event-level and absorbed by event identity.",
            "Country, year and month fixed effects; HC1 robust standard errors.",
            "Straight-line OSM distances, not walking routes. OSM data (c) OpenStreetMap contributors, ODbL.",
            "A temperature model is a placebo: amenities cannot cause weather.",
        ],
        "generated": "2026-12-08",
    }
    for outcome in OUTCOMES:
        model = fit(frame, outcome, features)
        if model:
            results["models"][outcome] = model
        results["correlations"][outcome] = spearman(frame, outcome)

    # Event-level cross-section: average repeated weeks so a multi-week event
    # does not carry more weight than a one-week event.
    event = frame.groupby("event").first(numeric_only=False).reset_index()
    for outcome in OUTCOMES:
        model = fit(event, outcome, features, group="event-average")
        if model:
            results["models"][f"{outcome}_event"] = model

    OUT.write_text(json.dumps(results, indent=1) + "\n")
    print(json.dumps({"meta": meta, "models": list(results["models"])}, indent=1))


if __name__ == "__main__":  # pragma: no cover
    main()
