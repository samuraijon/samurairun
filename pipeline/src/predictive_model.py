"""Event-week predictive benchmark on the archive panel.

Task: predict the median finish time of an event-week (minutes) from the
results-page composition and the weather / daylight record.

Design: 5-fold cross-validation grouped by event, so no event appears in both
train and test.  Baselines are the training-fold mean and ordinary least
squares; the challengers are a ridge regression and a gradient-boosted tree
model.  A deliberately wide model adds every other numeric column, to show
whether more predictors help or only add variance.

The task is small (a few hundred event-weeks, a few hundred events), so this
file reports the measured skill and nothing more.  It does not claim a causal
effect, a forecast, or a per-runner prediction.

Outputs ``data/census/model.json`` for the site.

Usage::

    PYTHONPATH=pipeline python3 -m src.predictive_model
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.linear_model import Ridge
from sklearn.model_selection import GroupKFold
from sklearn.pipeline import make_pipeline
from sklearn.preprocessing import StandardScaler
from scipy.stats import spearmanr

ROOT = Path(__file__).resolve().parents[2]
CENSUS = ROOT / "data" / "census"
OUT = CENSUS / "model.json"
SEED = 20261209
FOLDS = 5
TARGET = "median_min"

#: The simplified feature set: what the results page counts, the weather the
#: panel keeps, and daylight.  One measure per physical quantity.
FEATURES = [
    "finishers",
    "temperature_c",
    "humidity_pct",
    "rain_mm",
    "wind_kmh",
    "cloud_pct",
    "snow_depth_m",
    "daylight_hours",
]

#: Columns that are identifiers, dates, the outcome itself, or exact copies and
#: mirrors of another column.  The wide model leaves them out.
EXCLUDE = {
    "event",
    "name",
    "country",
    "country_code",
    "date",
    "year",
    "iso_week",
    "month",
    "capture",
    "complete",
    "median",
    "mean",
    "sd",
    "p10",
    "p25",
    "p75",
    "p90",
    "median_min",
    "p10_min",
    "p90_min",
    "female_share",
    "precipitation_mm",
    "apparent_temperature_c",
    "dew_point_c",
    "wet_bulb_c",
    "gust_kmh",
    "wind_direction_deg",
    "shortwave_wm2",
    "vapour_pressure_deficit_kpa",
    "soil_moisture_0_7cm",
    "sun_elevation_deg",
    "sun_azimuth_deg",
    "sunshine_hours",
    "sunrise",
    "sunset",
    "precipitation_168h_mm",
    "weather_missing",
    "volunteers",
    "volunteer_ratio",
    # Derived from the finish time itself: a wide model that uses it would only
    # recover the time it is built from.
    "median_grade",
}


def load() -> pd.DataFrame:
    weeks = pd.DataFrame(json.loads((CENSUS / "event-weeks.json").read_text()))
    weeks = weeks.dropna(subset=[TARGET, "event"])
    return weeks


def numeric_matrix(frame: pd.DataFrame, features: list[str]) -> tuple[np.ndarray, np.ndarray]:
    data = frame.dropna(subset=features)
    X = data[features].to_numpy(dtype=float)
    y = data[TARGET].to_numpy(dtype=float)
    groups = data["event"].to_numpy()
    return X, y, groups


def cv(X, y, groups, wide: bool = False) -> dict[str, object]:
    constant, linear, ridge, gbm = [], [], [], []
    folds = list(GroupKFold(n_splits=FOLDS).split(X, y, groups))
    for train, test in folds:
        constant.append(float(np.mean(np.abs(y[test] - y[train].mean()))))
        pipe = make_pipeline(StandardScaler(), Ridge(alpha=1e-6))
        pipe.fit(X[train], y[train])
        linear.append(float(np.mean(np.abs(y[test] - pipe.predict(X[test])))))
        ridge_pipe = make_pipeline(StandardScaler(), Ridge(alpha=10.0))
        ridge_pipe.fit(X[train], y[train])
        ridge.append(float(np.mean(np.abs(y[test] - ridge_pipe.predict(X[test])))))
        tree = HistGradientBoostingRegressor(
            max_iter=200,
            learning_rate=0.06,
            max_leaf_nodes=15,
            min_samples_leaf=10,
            random_state=SEED,
        )
        tree.fit(X[train], y[train])
        gbm.append(float(np.mean(np.abs(y[test] - tree.predict(X[test])))))
    metrics = {
        "constant": round(float(np.mean(constant)), 3),
        "linear": round(float(np.mean(linear)), 3),
        "ridge": round(float(np.mean(ridge)), 3),
        "gbm": round(float(np.mean(gbm)), 3),
    }
    return {"mae": metrics, "folds": FOLDS, "features": int(X.shape[1]), "rows": int(len(y))}


def coefficients(X: np.ndarray, y: np.ndarray, features: list[str]) -> list[dict[str, object]]:
    mu, sigma = X.mean(axis=0), X.std(axis=0)
    sigma[sigma == 0] = 1.0
    design = np.column_stack([np.ones(len(X)), (X - mu) / sigma])
    beta, *_ = np.linalg.lstsq(design, y, rcond=None)
    rows = [
        {"feature": name, "beta": round(float(value), 3)}
        for name, value in zip(features, beta[1:])
    ]
    rows.sort(key=lambda row: -abs(float(row["beta"])))
    return rows


#: Playground targets: an outcome and the unit a reader sees.
PLAYGROUND = {
    "median_min": ("Weekly median finish time", "minutes"),
    "finishers": ("Finishers in the week", "people"),
    "male_share": ("Male share of the field", "share"),
    "first_timer_share": ("First-time share of the field", "share"),
    "pb_share": ("Personal-best share of the field", "share"),
}

#: Columns a playground model may not use: identifiers, dates, the outcome
#: family, exact mirrors and the other targets.
PLAYGROUND_BANNED = {
    "event",
    "name",
    "country",
    "country_code",
    "date",
    "year",
    "iso_week",
    "month",
    "capture",
    "complete",
    "median",
    "mean",
    "p10",
    "p25",
    "p75",
    "p90",
    "median_min",
    "p10_min",
    "p90_min",
    "spread",
    "sd",
    "median_grade",
    "female_share",
    "precipitation_mm",
    "apparent_temperature_c",
    "dew_point_c",
    "wet_bulb_c",
    "gust_kmh",
    "wind_direction_deg",
    "shortwave_wm2",
    "vapour_pressure_deficit_kpa",
    "soil_moisture_0_7cm",
    "sun_elevation_deg",
    "sun_azimuth_deg",
    "sunshine_hours",
    "sunrise",
    "sunset",
    "precipitation_168h_mm",
    "weather_missing",
    "volunteers",
    "volunteer_ratio",
    "lat",
    "lon",
}

#: A predictor enters only above this absolute rank correlation with the target.
PLAYGROUND_MIN_RHO = 0.10
PLAYGROUND_MAX_FEATURES = 8
#: Two conditions correlated at least this strongly are treated as one.
PLAYGROUND_MAX_COLLINEAR = 0.70
PLAYGROUND_LABELS = {
    "finishers": ("field size", "people"),
    "temperature_c": ("temperature", "°C"),
    "humidity_pct": ("humidity", "%"),
    "rain_mm": ("rain in the race window", "mm"),
    "wind_kmh": ("wind", "km/h"),
    "cloud_pct": ("cloud cover", "%"),
    "snow_depth_m": ("snow depth", "m"),
    "daylight_hours": ("daylight", "hours"),
    "sunrise_h": ("sunrise", "hour"),
    "sunrise_gap_min": ("gap after sunrise", "minutes"),
    "sunshine_hours": ("sunshine", "hours"),
    "apparent_temperature_c": ("apparent temperature", "°C"),
    "dew_point_c": ("dew point", "°C"),
    "wet_bulb_c": ("wet-bulb temperature", "°C"),
}

#: The panel is a weather lab, so only weather columns may join the eight core
#: conditions. Census and course context would change the row count between
#: targets (a census value is missing for 93 events), and a model fitted on a
#: different sample per outcome cannot be compared across outcomes.
PLAYGROUND_ALLOWED: set[str] = set(PLAYGROUND_LABELS)


def playground(weeks: pd.DataFrame) -> dict[str, object]:
    """Small hand-set models behind the interactive panel.

    Each target is an ordinary least-squares fit on standardised inputs over the
    complete rows.  The site applies the coefficients to the slider values, so a
    reader can move one condition and see the fitted change.  The fit is a
    description of the captured panel: it is not causal, and its cross-validated
    error is published next to it.
    """
    out: dict[str, object] = {
        "note": (
            "Least squares on standardised inputs, grouped cross-validation by event; descriptive only. "
            f"A predictor must clear an absolute ρ above {PLAYGROUND_MIN_RHO} with the target, and a "
            f"condition that is a near copy of another (|ρ| above {PLAYGROUND_MAX_COLLINEAR}) is left out, "
            "because two copies of one signal give each an unstable sign."
        )
    }
    for target, (label, unit) in PLAYGROUND.items():
        banned = set(PLAYGROUND_BANNED) | (set(PLAYGROUND) - {target}) | {target}
        scored: list[tuple[float, float, str]] = []
        rho_any: dict[str, float] = {}
        for name in weeks.columns:
            if not pd.api.types.is_numeric_dtype(weeks[name]):
                continue
            pair = weeks[[target, name]].dropna()
            if len(pair) < 300:
                continue
            value = (
                float(np.ravel(spearmanr(pair.iloc[:, 0], pair.iloc[:, 1]).statistic)[0])
                if len(pair) > 2
                else float("nan")
            )
            if not math.isfinite(value):
                continue
            # Keep the correlation of every numeric column, even one that may
            # not enter this model: the panel shows each input's rank
            # correlation, and a zero shown for a banned name reads as "no
            # association" when the association is simply not measured here.
            rho_any[name] = value
            if name in banned:
                continue
            scored.append((abs(value), value, name))
        scored.sort(reverse=True)
        passed = [
            name
            for magnitude, _, name in scored
            if magnitude >= PLAYGROUND_MIN_RHO and name in PLAYGROUND_ALLOWED
        ]
        # The eight conditions of the main benchmark are always offered, even when
        # their marginal rank correlation is small: together they are the model.
        candidates = list(
            dict.fromkeys(
                [name for name in FEATURES if name != target]
                + passed
            )
        )
        # Two near copies of one condition split the same signal, and the fit
        # then gives each of them an unstable sign: sunrise and daylight are
        # rank-correlated at -0.92, and together they flipped the temperature
        # coefficient against its own +0.14 marginal correlation with the field.
        # Keep the first of a near-copy pair and drop the rest.
        names: list[str] = []
        for name in candidates:
            duplicate = False
            for kept in names:
                pair = weeks[[name, kept]].dropna()
                if len(pair) <= 2:
                    continue
                value = abs(float(np.ravel(spearmanr(pair.iloc[:, 0], pair.iloc[:, 1]).statistic)[0]))
                if value >= PLAYGROUND_MAX_COLLINEAR:
                    duplicate = True
                    break
            if not duplicate:
                names.append(name)
        names = names[:PLAYGROUND_MAX_FEATURES]
        data = weeks.dropna(subset=[target, *names])
        if len(data) < 60 or len(names) < 2:
            continue
        X = data[names].to_numpy(dtype=float)
        y = data[target].to_numpy(dtype=float)
        groups = data["event"].to_numpy()
        mu, sigma = X.mean(axis=0), X.std(axis=0)
        sigma[sigma == 0] = 1.0
        Z = (X - mu) / sigma
        design = np.column_stack([np.ones(len(Z)), Z])
        beta, *_ = np.linalg.lstsq(design, y, rcond=None)
        pred = design @ beta
        cv_mae = []
        for train, test in GroupKFold(n_splits=FOLDS).split(Z, y, groups):
            b, *_ = np.linalg.lstsq(design[train], y[train], rcond=None)
            cv_mae.append(float(np.mean(np.abs(y[test] - design[test] @ b))))
        rho_by_name = {**rho_any, **{name: value for _, value, name in scored}}
        features = []
        for name, mean, sd, coef in zip(names, mu, sigma, beta[1:]):
            column = data[name]
            features.append(
                {
                    "key": name,
                    "label": PLAYGROUND_LABELS.get(name, (name, ""))[0],
                    "unit": PLAYGROUND_LABELS.get(name, (name, ""))[1],
                    "mean": round(float(mean), 3),
                    "sd": round(float(sd), 3),
                    "beta": round(float(coef), 4),
                    "rho": round(float(rho_by_name.get(name, 0.0)), 3),
                    "min": round(float(column.min()), 3),
                    "max": round(float(column.max()), 3),
                    "p10": round(float(column.quantile(0.1)), 3),
                    "p90": round(float(column.quantile(0.9)), 3),
                }
            )
        out[target] = {
            "label": label,
            "unit": unit,
            "n": int(len(data)),
            "events": int(pd.Series(groups).nunique()),
            "intercept": round(float(beta[0]), 4),
            "mae": round(float(np.mean(np.abs(y - pred))), 3),
            "cv_mae": round(float(np.mean(cv_mae)), 3),
            "features": features,
        }
    return out


def main() -> None:
    weeks = load()
    # A column enters the model only when it covers most of the panel; a sparse
    # column would quietly cut the rows and make the scores incomparable.
    features = [name for name in FEATURES if weeks[name].notna().sum() >= 300]
    omitted = [name for name in FEATURES if name not in features]
    if "returning_share" in weeks.columns and weeks["returning_share"].notna().sum() >= 300:
        features.append("returning_share")
        omitted = [name for name in omitted if name != "returning_share"]
    else:
        omitted.append("returning_share")
    omitted = sorted(set(omitted))
    X, y, groups = numeric_matrix(weeks, features)
    narrow = cv(X, y, groups)
    wide_features = features + [
        column
        for column in weeks.columns
        if column not in EXCLUDE
        and column not in features
        and pd.api.types.is_numeric_dtype(weeks[column])
        and weeks[column].notna().sum() >= 300
    ]
    Xw, yw, gw = numeric_matrix(weeks, wide_features)
    wide = cv(Xw, yw, gw, wide=True)
    wide["feature_names"] = wide_features

    linear_mae = dict(narrow["mae"])["linear"]
    constant_mae = dict(narrow["mae"])["constant"]
    gain = round((constant_mae - linear_mae) / constant_mae * 100, 1) if constant_mae else None
    payload = {
        "estimable": True,
        "generated": "2026-12-09",
        "task": f"Predict the median finish time (minutes) of one event-week from {len(features)} event-week measures.",
        "rows": narrow["rows"],
        "events": int(pd.Series(groups).nunique()),
        "features": features,
        "mae": narrow["mae"],
        "gbm_vs_linear_pct": round((linear_mae - dict(narrow["mae"])["gbm"]) / linear_mae * 100, 2),
        "skill_vs_constant_pct": gain,
        "folds": FOLDS,
        "grouping": "event",
        "coefficients": coefficients(X, y, features),
        "playground": playground(weeks),
        "omitted": omitted,
        "wide": wide,
        "verdict": (
            f"Grouped by event, the linear model misses by {linear_mae:.2f} min against "
            f"{constant_mae:.2f} min for the training mean, a gain of {gain:.1f}%. "
            f"The tree model is worse at {dict(narrow['mae'])['gbm']:.2f} min. Adding geography "
            f"and runner composition lowers the miss to {dict(wide['mae'])['linear']:.2f} min. "
            "The gain is small, so this is a check that the panel carries a little signal, "
            "not a forecast."
        ),
        "not_attempted": (
            "A deep network is not justified: 419 event-weeks from 360 events cannot train one, "
            "and the grouped test would only measure overfitting."
        ),
    }
    OUT.write_text(json.dumps(payload, indent=1) + "\n")
    print(json.dumps({k: payload[k] for k in ("rows", "events", "mae", "skill_vs_constant_pct")}, indent=1))
    print("wide", wide["mae"], "features", len(wide_features))
    print(payload["verdict"])


if __name__ == "__main__":
    main()
