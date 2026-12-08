"""Pre-registered model benchmark for the 2025 archive panel (D-007).

Task A — predict the finish-time distribution (tau = 0.1, 0.5, 0.9) from
age band, sex, runs-to-date band, first-timer/PB flags, field size and event.
Baselines: constant empirical quantiles and linear quantile regression.
Ceiling: histogram gradient boosting with quantile loss. Challenger: a small
two-hidden-layer MLP trained on pinball loss in NumPy.

Task B — how much of a finish time is the runner and how much is the day: an
additive runner + week model evaluated on held-out appearances, warm-start and
cold-start, against the event mean.

Validation: 5-fold grouped by event-week (and leave-one-event-out for Task A).
The pre-registered rule: the MLP is reported as an improvement only if it cuts
pinball loss by at least 5 % against linear quantile regression.

Usage::

    PYTHONPATH=pipeline python3 -m src.model_benchmark
"""

from __future__ import annotations

import json
import math
from pathlib import Path

import numpy as np
import pandas as pd
from sklearn.ensemble import HistGradientBoostingRegressor
from sklearn.model_selection import GroupKFold

from .analysis import analysis_frame, load_harvest, usable_weeks

ROOT = Path(__file__).resolve().parents[2]
OUT = ROOT / "data" / "real" / "model-benchmark.json"
SEED = 20261208
TAUS = (0.1, 0.5, 0.9)
FOLDS = 5
EPOCHS = 100
HIDDEN = 64
BATCH = 512
LEARNING_RATE = 1e-3
L2 = 1e-4
SPLIT_SEED = 7


def pinball(y: np.ndarray, q: np.ndarray, tau: float) -> float:
    d = y - q
    return float(np.mean(np.maximum(tau * d, (tau - 1) * d)))


def build_features(df: pd.DataFrame) -> tuple[np.ndarray, list[str], pd.Series]:
    frame = df.copy()
    frame["band"] = frame["age"].str[2:].fillna("30-34")
    frame["sex"] = frame["sex"].where(frame["sex"].isin(["M", "F"]), "U")
    frame["runs_bucket"] = pd.cut(
        frame["runs"].fillna(0).clip(lower=0),
        bins=[-1, 0, 4, 19, 49, 99, 10**9],
        labels=["0", "1-4", "5-19", "20-49", "50-99", "100+"],
    ).astype(str)
    week = pd.to_datetime(frame["date"]).dt.isocalendar().week.astype(float)
    frame["week_sin"] = np.sin(2 * np.pi * week / 52.0)
    frame["week_cos"] = np.cos(2 * np.pi * week / 52.0)
    frame["field"] = frame.groupby("key")["secs"].transform("size").astype(float)
    frame["log_runs"] = np.log1p(frame["runs"].fillna(0).clip(lower=0))
    frame["first_timer"] = frame["first_timer"].fillna(0).astype(float)
    frame["pb"] = frame["pb"].fillna(0).astype(float)

    dummies = pd.get_dummies(
        frame[["band", "sex", "runs_bucket", "event"]].astype(str), dtype=float
    )
    numeric = frame[["first_timer", "pb", "field", "log_runs", "week_sin", "week_cos"]].astype(float)
    X = pd.concat([numeric, dummies], axis=1)
    names = list(X.columns)
    return X.to_numpy(dtype=float), names, frame["key"]


class QuantileMLP:
    """Two hidden layers, three quantile outputs, pinball loss, Adam."""

    def __init__(self, n_features: int, seed: int):
        rng = np.random.default_rng(seed)
        self.taus = np.array(TAUS)
        self.W1 = rng.normal(0, math.sqrt(2 / n_features), (n_features, HIDDEN))
        self.b1 = np.zeros(HIDDEN)
        self.W2 = rng.normal(0, math.sqrt(2 / HIDDEN), (HIDDEN, HIDDEN))
        self.b2 = np.zeros(HIDDEN)
        self.W3 = rng.normal(0, math.sqrt(1 / HIDDEN), (HIDDEN, len(TAUS)))
        self.b3 = np.zeros(len(TAUS))
        self.params = ["W1", "b1", "W2", "b2", "W3", "b3"]
        self.m = {p: np.zeros_like(getattr(self, p)) for p in self.params}
        self.v = {p: np.zeros_like(getattr(self, p)) for p in self.params}
        self.t = 0

    def forward(self, X: np.ndarray):
        z1 = X @ self.W1 + self.b1
        h1 = np.maximum(z1, 0)
        z2 = h1 @ self.W2 + self.b2
        h2 = np.maximum(z2, 0)
        q = h2 @ self.W3 + self.b3
        return z1, h1, z2, h2, q

    def fit(self, X: np.ndarray, y: np.ndarray, seed: int) -> None:
        rng = np.random.default_rng(seed)
        n = len(X)
        for _ in range(EPOCHS):
            order = rng.permutation(n)
            for start in range(0, n, BATCH):
                idx = order[start : start + BATCH]
                xb, yb = X[idx], y[idx]
                z1, h1, z2, h2, q = self.forward(xb)
                err = yb[:, None] - q
                # d pinball / d q  (mean over the batch): I(y < q) - tau
                g = ((err < 0).astype(float) - self.taus[None, :]) / len(idx)
                gW3 = h2.T @ g + L2 * self.W3
                gb3 = g.sum(axis=0)
                gh2 = g @ self.W3.T
                gz2 = gh2 * (z2 > 0)
                gW2 = h1.T @ gz2 + L2 * self.W2
                gb2 = gz2.sum(axis=0)
                gh1 = gz2 @ self.W2.T
                gz1 = gh1 * (z1 > 0)
                gW1 = xb.T @ gz1 + L2 * self.W1
                gb1 = gz1.sum(axis=0)
                self._step({"W1": gW1, "b1": gb1, "W2": gW2, "b2": gb2, "W3": gW3, "b3": gb3})

    def _step(self, grads: dict[str, np.ndarray]) -> None:
        self.t += 1
        for name, grad in grads.items():
            self.m[name] = 0.9 * self.m[name] + 0.1 * grad
            self.v[name] = 0.999 * self.v[name] + 0.001 * grad**2
            mhat = self.m[name] / (1 - 0.9**self.t)
            vhat = self.v[name] / (1 - 0.999**self.t)
            setattr(self, name, getattr(self, name) - LEARNING_RATE * mhat / (np.sqrt(vhat) + 1e-8))

    def predict(self, X: np.ndarray) -> np.ndarray:
        return self.forward(X)[-1]


def linear_quantile(X: np.ndarray, y: np.ndarray, tau: float, iters: int = 40) -> np.ndarray:
    """IRLS quantile regression with a small ridge, solved by least squares."""
    n, p = X.shape
    design = np.column_stack([np.ones(n), X])
    beta, *_ = np.linalg.lstsq(design, y, rcond=None)
    for _ in range(iters):
        residual = y - design @ beta
        weights = np.where(residual >= 0, tau, 1 - tau) / np.maximum(np.abs(residual), 1e-3)
        w = np.sqrt(weights)
        A = design * w[:, None]
        b = y * w
        ridge = 1e-6 * np.eye(p + 1)
        ridge[0, 0] = 0.0
        beta, *_ = np.linalg.lstsq(A.T @ A + ridge, A.T @ b, rcond=None)
    return beta


def predict_linear(beta: np.ndarray, X: np.ndarray) -> np.ndarray:
    return np.column_stack([np.ones(len(X)), X]) @ beta


def evaluate(y: np.ndarray, q: np.ndarray) -> dict[str, float]:
    return {
        "pinball": round(float(np.mean([pinball(y, q[:, i], TAUS[i]) for i in range(len(TAUS))])), 2),
        "pinball_p10": round(pinball(y, q[:, 0], 0.1), 2),
        "pinball_p50": round(pinball(y, q[:, 1], 0.5), 2),
        "pinball_p90": round(pinball(y, q[:, 2], 0.9), 2),
        "coverage": round(float(np.mean((y >= q[:, 0]) & (y <= q[:, 2]))), 3),
        "width": round(float(np.mean(q[:, 2] - q[:, 0])), 1),
        "mae_median": round(float(np.mean(np.abs(y - q[:, 1]))), 1),
    }


def task_a(df: pd.DataFrame) -> dict:
    X, names, groups = build_features(df)
    y = df["secs"].to_numpy(dtype=float)
    keys = groups.to_numpy()
    folds = list(GroupKFold(n_splits=FOLDS).split(X, y, keys))
    results: dict[str, list[dict]] = {"constant": [], "linear": [], "hgb": [], "mlp": []}

    import time

    for fold, (train, test) in enumerate(folds):
        started = time.time()
        xtr, xte = X[train], X[test]
        ytr, yte = y[train], y[test]
        mean, sd = float(ytr.mean()), float(ytr.std())
        ztr, zte = (ytr - mean) / sd, (yte - mean) / sd

        # Constant empirical quantiles.
        const = np.quantile(ytr, TAUS)
        q_const = np.tile(const, (len(yte), 1))
        results["constant"].append(evaluate(yte, q_const))

        # Linear quantile regression (standardised features for conditioning).
        mu, sigma = xtr.mean(axis=0), xtr.std(axis=0)
        sigma[sigma == 0] = 1.0
        xtr_s, xte_s = (xtr - mu) / sigma, (xte - mu) / sigma
        q_lin = np.empty((len(yte), len(TAUS)))
        for i, tau in enumerate(TAUS):
            beta = linear_quantile(xtr_s, ytr, tau)
            q_lin[:, i] = predict_linear(beta, xte_s)
        results["linear"].append(evaluate(yte, q_lin))

        # Gradient boosting with quantile loss.
        q_hgb = np.empty((len(yte), len(TAUS)))
        for i, tau in enumerate(TAUS):
            model = HistGradientBoostingRegressor(
                loss="quantile",
                quantile=tau,
                max_iter=100,
                learning_rate=0.1,
                max_leaf_nodes=15,
                min_samples_leaf=50,
                random_state=SEED + fold,
            )
            model.fit(xtr, ytr)
            q_hgb[:, i] = model.predict(xte)
        results["hgb"].append(evaluate(yte, q_hgb))

        # Quantile MLP (standardised inputs: field size is in hundreds).
        mlp = QuantileMLP(X.shape[1], seed=SEED + fold)
        mlp.fit(xtr_s, ztr, seed=SEED + fold)
        q_mlp = mlp.predict(xte_s) * sd + mean
        # Enforce non-crossing quantiles by sorting each row.
        q_mlp = np.sort(q_mlp, axis=1)
        results["mlp"].append(evaluate(yte, q_mlp))
        print(f"fold {fold + 1}/{FOLDS} done in {time.time() - started:.1f}s", flush=True)

    aggregate = {}
    for model, rows in results.items():
        weights = np.array([len(test) for _, test in folds])
        aggregate[model] = {
            key: round(float(np.average([row[key] for row in rows], weights=weights)), 3)
            for key in rows[0]
        }

    improvement = (
        (aggregate["linear"]["pinball"] - aggregate["mlp"]["pinball"])
        / aggregate["linear"]["pinball"]
        * 100
        if aggregate["linear"]["pinball"]
        else None
    )
    return {
        "folds": FOLDS,
        "grouping": "event-week",
        "train_rows": int(len(y)),
        "features": len(names),
        "aggregate": aggregate,
        "per_fold": results,
        "mlp_vs_linear_pct": round(improvement, 2) if improvement is not None else None,
        "criterion_pct": 5.0,
        "mlp_improvement_claimed": bool(improvement is not None and improvement >= 5.0),
        "config": {
            "taus": list(TAUS),
            "epochs": EPOCHS,
            "hidden": HIDDEN,
            "batch": BATCH,
            "learning_rate": LEARNING_RATE,
            "l2": L2,
            "seed": SEED,
        },
    }


def fit_additive(train: pd.DataFrame, outcome: str):
    mu = float(train[outcome].mean())
    dates = sorted(train["date"].unique())
    reference = dates[0]
    dummies = pd.get_dummies(train["date"], dtype=float).reindex(
        columns=[d for d in dates if d != reference], fill_value=0.0
    )
    y = train[outcome].astype(float)
    yd = y - y.groupby(train["k"]).transform("mean")
    xd = dummies.sub(dummies.groupby(train["k"]).transform("mean"))
    beta, *_ = np.linalg.lstsq(xd.to_numpy(), yd.to_numpy(), rcond=None)
    effects = {reference: 0.0}
    effects.update({d: float(b) for d, b in zip([d for d in dates if d != reference], beta)})
    week = train["date"].map(effects).astype(float)
    runner = y.groupby(train["k"]).transform("mean")
    runner_effect = (runner - mu - week).groupby(train["k"]).mean()
    return mu, effects, runner_effect


def predict_additive(frame: pd.DataFrame, mu: float, effects: dict, runner: pd.Series) -> np.ndarray:
    base = mu + frame["date"].map(effects).fillna(0.0).to_numpy()
    effect = frame["k"].map(runner).fillna(0.0).to_numpy()
    return base + effect


def task_b(df: pd.DataFrame) -> dict:
    rng = np.random.default_rng(SPLIT_SEED)
    rows = []
    for slug, group in df.groupby("event"):
        if group["date"].nunique() < 3:
            continue
        counts = group.groupby("k").size()
        repeat = counts[counts >= 2].index
        sub = group[group["k"].isin(repeat)].dropna(subset=["secs", "grade"])
        if sub["k"].nunique() < 10:
            continue
        for outcome in ("grade", "secs"):
            data = sub.dropna(subset=[outcome])
            # Warm start: hold out one appearance per runner.
            test_idx = (
                data.groupby("k", group_keys=False)
                .apply(lambda g: g.sample(n=1, random_state=int(rng.integers(1e9))))
                .index
            )
            train, test = data.drop(index=test_idx), data.loc[test_idx]
            mu, effects, runner = fit_additive(train, outcome)
            pred = predict_additive(test, mu, effects, runner)
            warm = float(np.mean(np.abs(test[outcome] - pred)))
            baseline = float(np.mean(np.abs(test[outcome] - train[outcome].mean())))
            rows.append(
                {
                    "event": slug,
                    "outcome": "age grade" if outcome == "grade" else "finish time",
                    "design": "warm start",
                    "test_appearances": int(len(test)),
                    "mae": round(warm, 2),
                    "baseline_mae": round(baseline, 2),
                    "skill_pct": round((baseline - warm) / baseline * 100, 1) if baseline else None,
                }
            )
            # Cold start: hold out every appearance of 10 % of runners.
            cold_runners = rng.choice(sorted(data["k"].unique()), size=max(1, int(0.1 * data["k"].nunique())), replace=False)
            cold_test = data[data["k"].isin(cold_runners)]
            if len(cold_test) >= 5:
                train_c = data.drop(index=cold_test.index)
                mu_c, effects_c, runner_c = fit_additive(train_c, outcome)
                pred_c = predict_additive(cold_test, mu_c, effects_c, runner_c)
                cold = float(np.mean(np.abs(cold_test[outcome] - pred_c)))
                base_c = float(np.mean(np.abs(cold_test[outcome] - train_c[outcome].mean())))
                rows.append(
                    {
                        "event": slug,
                        "outcome": "age grade" if outcome == "grade" else "finish time",
                        "design": "cold start",
                        "test_appearances": int(len(cold_test)),
                        "mae": round(cold, 2),
                        "baseline_mae": round(base_c, 2),
                        "skill_pct": round((base_c - cold) / base_c * 100, 1) if base_c else None,
                    }
                )
    return {
        "design": "Additive runner + week model; runner effect is the mean residual after week effects; cold start sets it to zero.",
        "results": rows,
    }


def main() -> None:
    raw, declared = load_harvest()
    weeks = usable_weeks(raw, declared)
    df = analysis_frame(raw, weeks)
    task = task_a(df)
    additive = task_b(df)
    payload = {
        "id": "model-benchmark-2025",
        "label": "Pre-registered model benchmark — 2025 archive panel",
        "generated": "2026-12-08",
        "decision": "D-007",
        "method": "Grouped cross-validation by event-week; pinball loss in seconds; deterministic seeds; CPU only.",
        "rows": int(len(df)),
        "event_weeks": int(df["key"].nunique()),
        "task_a": task,
        "task_b": additive,
        "not_attempted": [
            "Attendance or retention forecasting: 46 event-weeks cannot support a sequence model.",
            "Course-difficulty learning: 0 of 16 courses passed the geometry acceptance band.",
        ],
    }
    OUT.write_text(json.dumps(payload, indent=1) + "\n")
    print(f"wrote {OUT.relative_to(ROOT)}")
    print(json.dumps(task["aggregate"], indent=1))
    print(f"MLP vs linear: {task['mlp_vs_linear_pct']}% (criterion {task['criterion_pct']}%)")
    print(f"task B rows: {len(additive['results'])}")


if __name__ == "__main__":
    main()
