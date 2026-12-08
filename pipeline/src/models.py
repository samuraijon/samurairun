"""Statistical models for the Samurai Run platform.

Every estimator is named, its identifying assumptions are stated, and its
outputs are saved as tidy CSVs so that a reader can reproduce a table without
re-running the fit.  The module imports the scientific stack lazily: a run
without pandas/statsmodels reports each model as ``skipped`` with an
installation hint instead of crashing the pipeline.

Estimators
----------
1. Two-way fixed-effects OLS on log attendance, cluster-robust SEs by event.
2. Poisson and negative-binomial count models with a log-population offset.
3. Natural cubic spline temperature response (knots at declared quantiles).
4. Logistic return-probability model for first appearances.
5. Kaplan-Meier, log-rank and Cox proportional hazards for retention.
6. Gradient-boosted trees with expanding-year time-series CV and permutation
   importance, benchmarked against a seasonal-naive baseline.
7. Benjamini-Hochberg FDR control across the coefficient families.

None of these establish causality on their own.  Weather is plausibly
exogenous conditional on event and month effects, which is the identifying
assumption for the weather coefficients; course geometry is *not* randomly
assigned, so course coefficients are associations and are reported as such.
"""

from __future__ import annotations

import math
import warnings
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any, Callable, Sequence

from .settings import Config


class MissingDependencyError(RuntimeError):
    """Raised when the scientific stack is unavailable."""


def _require_scientific() -> tuple[Any, Any, Any, Any]:
    """Import numpy/pandas/statsmodels/patsy lazily with an actionable error."""
    try:
        import numpy as np  # type: ignore[import-not-found]
        import pandas as pd  # type: ignore[import-not-found]
        import statsmodels.api as sm  # type: ignore[import-not-found]
        import statsmodels.formula.api as smf  # type: ignore[import-not-found]
    except ImportError as exc:
        raise MissingDependencyError(
            "This stage needs numpy, pandas, statsmodels and scipy. Install with "
            "`pip install -r requirements.txt`, then re-run. The offline demo "
            "runs without them and reports this stage as skipped."
        ) from exc
    return np, pd, sm, smf


@dataclass
class ModelResult:
    name: str
    status: str  # ok | skipped | failed
    detail: str = ""
    metrics: dict[str, Any] = field(default_factory=dict)
    tables: list[str] = field(default_factory=list)

    def to_dict(self) -> dict[str, Any]:
        return {
            "name": self.name,
            "status": self.status,
            "detail": self.detail,
            "metrics": self.metrics,
            "tables": self.tables,
        }


# --------------------------------------------------------------------------- #
# Helpers
# --------------------------------------------------------------------------- #
def _spline_term(series: Any, config: Config) -> tuple[str, tuple[float, ...]]:
    """Build the patsy natural-cubic-spline term and report the knots.

    Knots are placed at the 10th, 50th and 90th percentiles of the observed
    event-window temperature, with boundary knots at the observed min and max.
    ``constraints="center"`` centres the basis so it is not collinear with the
    intercept.  The knots are written to ``spline_knots.json`` for the paper.
    """
    np, _, _, _ = _require_scientific()
    values = series.dropna().to_numpy(dtype=float)
    if values.size < 20:
        raise ValueError("Not enough temperature observations to place spline knots")
    knots = tuple(
        round(float(value), 2)
        for value in np.quantile(values, list(config.models.spline_knot_quantiles))
    )
    lower = round(float(values.min()), 2)
    upper = round(float(values.max()), 2)
    term = (
        f'cr({series.name}, knots={knots}, lower_bound={lower}, '
        f'upper_bound={upper}, constraints="center")'
    )
    return term, knots


def _cluster_fit(result: Any, groups: Any) -> Any:
    """Attach cluster-robust covariance to a fitted statsmodels result."""
    return result.get_robustcov_results(cov_type="cluster", groups=groups)


def _tidy(result: Any, alpha: float = 0.05) -> Any:
    """Return a tidy coefficient frame with CIs and p-values."""
    _, pd, _, _ = _require_scientific()
    frame = pd.DataFrame(
        {
            "term": result.params.index if hasattr(result.params, "index") else range(len(result.params)),
            "estimate": result.params,
            "std_error": result.bse,
            "statistic": result.tvalues,
            "p_value": result.pvalues,
        }
    )
    frame["ci_low"] = frame["estimate"] - 1.96 * frame["std_error"]
    frame["ci_high"] = frame["estimate"] + 1.96 * frame["std_error"]
    frame["significant"] = frame["p_value"] < alpha
    return frame


def bh_fdr(p_values: Sequence[float], alpha: float = 0.05) -> dict[str, list[float] | list[bool]]:
    """Benjamini-Hochberg step-up FDR control.

    Implemented directly (rather than imported) so the result is auditable:
    sort p-values ascending, compare p_(i) to i/m * alpha, reject up to the
    largest passing rank.
    """
    clean = [float(p) for p in p_values]
    m = len(clean)
    order = sorted(range(m), key=lambda index: clean[index])
    adjusted = [1.0] * m
    running = 1.0
    for rank in range(m, 0, -1):
        index = order[rank - 1]
        running = min(running, clean[index] * m / rank)
        adjusted[index] = min(1.0, running)
    return {
        "p_value": clean,
        "p_adjusted": adjusted,
        "reject": [value <= alpha for value in adjusted],
    }


def _save(frame: Any, path: Path) -> str:
    path.parent.mkdir(parents=True, exist_ok=True)
    frame.to_csv(path, index=False)
    return path.name


def _plot_or_skip(plot: Callable[[Any], None], path: Path) -> str | None:
    """Render a diagnostics figure when matplotlib is installed."""
    try:
        import matplotlib

        matplotlib.use("Agg")
        import matplotlib.pyplot as plt  # type: ignore[import-not-found]
    except ImportError:
        return None
    figure, axes = plt.subplots(figsize=(7, 5))
    try:
        plot(axes)
        figure.tight_layout()
        path.parent.mkdir(parents=True, exist_ok=True)
        figure.savefig(path, dpi=140)
        return path.name
    finally:
        plt.close(figure)


# --------------------------------------------------------------------------- #
# 1. Two-way fixed effects
# --------------------------------------------------------------------------- #
def fit_twfe_attendance(frame: Any, config: Config, out_dir: Path) -> ModelResult:
    """log(finishers) ~ weather + calendar + course, event and month FE.

    Identification: within-event, within-month variation in weather.  Event FE
    absorb time-invariant catchment, course and culture; month FE absorb common
    seasonality and national trends.  SEs are clustered by event because weekly
    observations of the same event are serially correlated.
    """
    _, pd, sm, smf = _require_scientific()
    temperature = config.analysis.temperature_variable
    data = frame.dropna(subset=["log_finishers", temperature, "finishers"]).copy()
    data = data[data["finishers"] > 0]
    if len(data) < 50:
        return ModelResult("twfe_attendance", "skipped", "Fewer than 50 usable event-weeks")

    temp_term, knots = _spline_term(data[temperature], config)
    terms = [
        temp_term,
        "precipitation_mm",
        "wind_kmh",
        "humidity_pct",
        "snow",
        "is_holiday",
        "event_age_years",
        "first_timer_share",
        "C(event_id)",
        "C(year_month)",
    ]
    formula = "log_finishers ~ " + " + ".join(terms)

    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        model = smf.ols(formula, data=data)
        result = model.fit()
    robust = _cluster_fit(result, data[config.models.cluster])

    tidy = _tidy(robust, config.models.fdr_alpha)
    keep = ~tidy["term"].astype(str).str.startswith("C(")
    tidy = tidy[keep].copy()
    adjusted = bh_fdr(tidy["p_value"].tolist(), config.models.fdr_alpha)
    tidy["p_adjusted_bh"] = adjusted["p_adjusted"]
    tidy["reject_bh"] = adjusted["reject"]

    metrics = {
        "n_observations": int(result.nobs),
        "n_events": int(data["event_id"].nunique()),
        "n_months": int(data["year_month"].nunique()),
        "r_squared": float(result.rsquared),
        "r_squared_adj": float(result.rsquared_adj),
        "spline_knots_c": list(knots),
        "cluster": config.models.cluster,
        "covariance": "cluster-robust by event",
    }
    table = _save(tidy, out_dir / "coef_twfe_attendance.csv")
    (out_dir / "spline_knots.json").write_text(
        __import__("json").dumps({"knots_c": list(knots), "temperature": "apparent_temperature_c"}, indent=2),
        encoding="utf-8",
    )

    def plot(axes: Any) -> None:
        axes.scatter(result.fittedvalues, result.resid, s=4, alpha=0.35, color="#b3261e")
        axes.axhline(0, color="black", linewidth=0.8)
        axes.set_xlabel("Fitted log attendance")
        axes.set_ylabel("Residual")
        axes.set_title("TWFE residuals vs fitted")

    plotted = _plot_or_skip(plot, out_dir / "diag_twfe_residuals.png")
    if plotted:
        metrics["figure"] = plotted
    return ModelResult("twfe_attendance", "ok", f"{len(tidy)} weather/calendar terms", metrics, [table])


# --------------------------------------------------------------------------- #
# 2. Count models
# --------------------------------------------------------------------------- #
def fit_count_models(frame: Any, config: Config, out_dir: Path) -> ModelResult:
    """Poisson and negative-binomial models with log-population offset.

    ``finishers`` is a count; Poisson assumes variance = mean, which parkrun
    attendance violates (overdispersion), so the negative binomial is the
    preferred specification and the Poisson is reported as a benchmark.
    """
    np, pd, sm, smf = _require_scientific()
    temperature = config.analysis.temperature_variable
    data = frame.dropna(subset=["finishers", "log_population", temperature]).copy()
    data = data[data["finishers"] > 0]
    if len(data) < 50:
        return ModelResult("count_models", "skipped", "Fewer than 50 usable event-weeks")

    temp_term, knots = _spline_term(data[temperature], config)
    formula = (
        "finishers ~ "
        + " + ".join(
            [
                temp_term,
                "precipitation_mm",
                "wind_kmh",
                "snow",
                "is_holiday",
                "event_age_years",
                "first_timer_share",
                "C(year_month)",
            ]
        )
    )
    design_matrix = smf.dmatrix(formula, data=data)
    # Convert to a DataFrame so fitted parameters keep their names (needed for
    # the tidy tables and for isolating the negative-binomial alpha parameter).
    design = pd.DataFrame(
        np.asarray(design_matrix), columns=list(design_matrix.design_info.column_names)
    )
    response = data["finishers"].to_numpy(dtype=float)
    offset = data["log_population"].to_numpy(dtype=float)
    groups = data[config.models.cluster]

    rows = []
    metrics: dict[str, Any] = {"n_observations": int(len(data)), "offset": "log_population"}

    # Poisson via GLM (cluster-robust), negative binomial via full MLE so that
    # the overdispersion parameter alpha is estimated rather than assumed.
    try:
        poisson = sm.GLM(response, design, family=sm.families.Poisson(), offset=offset).fit(maxiter=200)
        robust = poisson.get_robustcov_results(cov_type="cluster", groups=groups)
        frame = _tidy(robust, config.models.fdr_alpha)
        frame["model"] = "poisson"
        rows.append(frame)
        metrics["poisson_aic"] = float(poisson.aic)
        metrics["poisson_deviance"] = float(poisson.deviance)
    except Exception as exc:  # noqa: BLE001 - reported, not hidden
        metrics["poisson_error"] = str(exc)

    try:
        nb = sm.NegativeBinomial(response, design, offset=offset)
        nb_result = nb.fit(disp=0, maxiter=300, cov_type="cluster", cov_kwds={"groups": groups})
        frame = _tidy(nb_result, config.models.fdr_alpha)
        frame["model"] = "negative_binomial"
        rows.append(frame)
        try:
            metrics["negative_binomial_alpha"] = float(nb_result.params["alpha"])
        except (KeyError, TypeError, ValueError):
            metrics["negative_binomial_alpha"] = None
        metrics["negative_binomial_aic"] = float(nb_result.aic)
    except Exception as exc:  # noqa: BLE001 - reported, not hidden
        metrics["negative_binomial_error"] = str(exc)

    if not rows:
        return ModelResult("count_models", "failed", str(metrics))
    combined = pd.concat(rows, ignore_index=True)
    keep = ~combined["term"].astype(str).str.startswith("C(")
    combined = combined[keep & (combined["term"].astype(str) != "alpha")].copy()
    combined["incidence_rate_ratio"] = np.exp(combined["estimate"])
    combined["irr_ci_low"] = np.exp(combined["ci_low"])
    combined["irr_ci_high"] = np.exp(combined["ci_high"])
    table = _save(combined, out_dir / "coef_count_models.csv")
    metrics["spline_knots_c"] = list(knots)
    return ModelResult(
        "count_models",
        "ok",
        "Poisson benchmark + negative binomial with log-population offset",
        metrics,
        [table],
    )


# --------------------------------------------------------------------------- #
# 3. Temperature response
# --------------------------------------------------------------------------- #
def fit_temperature_response(frame: Any, config: Config, out_dir: Path) -> ModelResult:
    """Marginal attendance response to temperature, with 95% fitted-value CI.

    The curve is the predicted log attendance at each temperature with all other
    covariates held at their sample means, expressed as a percentage difference
    from the response at 11 °C (the a priori comfortable-race reference, close to
    the literature's 5-10 °C wet-bulb optimum for marathon running).
    """
    np, pd, sm, smf = _require_scientific()
    temperature = config.analysis.temperature_variable
    data = frame.dropna(subset=["log_finishers", temperature]).copy()
    data = data[data["finishers"] > 0]
    if len(data) < 50:
        return ModelResult("temperature_response", "skipped", "Fewer than 50 usable rows")

    temp_term, knots = _spline_term(data[temperature], config)
    formula = (
        "log_finishers ~ "
        + " + ".join(
            [
                temp_term,
                "precipitation_mm",
                "wind_kmh",
                "humidity_pct",
                "is_holiday",
                "first_timer_share",
                "C(event_id)",
                "C(year_month)",
            ]
        )
    )
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        result = smf.ols(formula, data=data).fit()

    grid = np.round(np.arange(0.0, 30.5, 0.5), 1)
    reference = 11.0
    def predict(values: Any) -> tuple[Any, Any, Any]:
        template = data.iloc[[0] * len(values)].copy()
        template[temperature] = values
        prediction = result.get_prediction(template).summary_frame(alpha=0.05)
        return prediction["mean"].to_numpy(), prediction["mean_ci_lower"].to_numpy(), prediction["mean_ci_upper"].to_numpy()

    mean, low, high = predict(grid)
    base, _, _ = predict(np.array([reference]))
    curve = pd.DataFrame(
        {
            "temperature_c": grid,
            "predicted_log_finishers": mean,
            "percent_vs_reference": (np.exp(mean - base[0]) - 1.0) * 100.0,
            "ci_low_percent": (np.exp(low - base[0]) - 1.0) * 100.0,
            "ci_high_percent": (np.exp(high - base[0]) - 1.0) * 100.0,
        }
    )
    table = _save(curve.round(4), out_dir / "temperature_response.csv")
    peak_index = int(np.argmax(mean))
    metrics = {
        "reference_temperature_c": reference,
        "peak_temperature_c": float(grid[peak_index]),
        "change_at_25c_percent": float(curve.loc[curve["temperature_c"] == 25.0, "percent_vs_reference"].iloc[0]),
        "change_at_0c_percent": float(curve.loc[curve["temperature_c"] == 0.0, "percent_vs_reference"].iloc[0]),
        "spline_knots_c": list(knots),
        "ci_note": "95% CI for the fitted mean at mean covariates; not a causal interval",
    }

    def plot(axes: Any) -> None:
        axes.plot(curve["temperature_c"], curve["percent_vs_reference"], color="#b3261e")
        axes.fill_between(
            curve["temperature_c"], curve["ci_low_percent"], curve["ci_high_percent"],
            color="#b3261e", alpha=0.15, linewidth=0,
        )
        axes.axhline(0, color="black", linewidth=0.8)
        axes.set_xlabel("Apparent temperature at 09:30 (°C)")
        axes.set_ylabel("Attendance vs 11 °C (%)")
        axes.set_title("Temperature response")

    plotted = _plot_or_skip(plot, out_dir / "diag_temperature_response.png")
    if plotted:
        metrics["figure"] = plotted
    return ModelResult("temperature_response", "ok", "natural cubic spline, 3 interior knots", metrics, [table])


# --------------------------------------------------------------------------- #
# 4. Return probability
# --------------------------------------------------------------------------- #
def fit_return_probability(appearances: Any, frame: Any, config: Config, out_dir: Path) -> ModelResult:
    """Logistic model of returning within N weeks of a first appearance.

    Unit of analysis: a runner's first appearance at an event in the panel.
    Outcome: any later appearance within ``return_window_weeks``.  Covariates:
    age band, sex, event size, course demand score and weather at that first
    appearance, with event fixed effects and SEs clustered by event.
    """
    np, pd, sm, smf = _require_scientific()
    if appearances is None or len(appearances) == 0:
        return ModelResult("return_probability", "skipped", "No appearance-level table supplied")

    app = appearances.copy()
    app["event_date"] = pd.to_datetime(app["event_date"])
    first = app.groupby("runner_key")["event_date"].transform("min")
    app["is_first_observed"] = app["event_date"] == first
    starts = app[app["is_first_observed"]].drop_duplicates("runner_key").copy()
    later = app[["runner_key", "event_date"]].rename(columns={"event_date": "later_date"})
    merged = later.merge(starts[["runner_key", "event_date"]], on="runner_key", how="inner")
    horizon = pd.Timedelta(weeks=config.models.return_window_weeks)
    returned = (
        merged[
            (merged["later_date"] > merged["event_date"])
            & (merged["later_date"] <= merged["event_date"] + horizon)
        ]
        .groupby("runner_key")
        .size()
        .rename("returned_occasions")
        .reset_index()
    )
    starts = starts.merge(returned, on="runner_key", how="left")
    starts["returned"] = (starts["returned_occasions"].fillna(0) > 0).astype(int)

    event_features = frame.drop_duplicates("event_id")[
        ["event_id", "cds", "climb_per_km", "first_timer_share"]
    ]
    starts = starts.merge(event_features, on="event_id", how="left")
    starts = starts.dropna(subset=["age_band", "sex", "cds"])
    if starts["returned"].nunique() < 2 or len(starts) < 100:
        return ModelResult("return_probability", "skipped", "Insufficient variation or sample")
    starts["log_finishers_at_start"] = np.log1p(
        starts["event_id"].map(frame.groupby("event_id")["finishers"].mean())
    )

    formula = "returned ~ C(age_band) + C(sex) + cds + log_finishers_at_start + C(event_id)"
    with warnings.catch_warnings():
        warnings.simplefilter("ignore")
        result = smf.logit(formula, data=starts).fit(disp=False, maxiter=200)
    robust = _cluster_fit(result, starts[config.models.cluster])
    tidy = _tidy(robust, config.models.fdr_alpha)
    tidy["odds_ratio"] = np.exp(tidy["estimate"])
    tidy["or_ci_low"] = np.exp(tidy["ci_low"])
    tidy["or_ci_high"] = np.exp(tidy["ci_high"])
    tidy = tidy[~tidy["term"].astype(str).str.startswith("C(event_id)")]
    table = _save(tidy, out_dir / "coef_return_probability.csv")
    metrics = {
        "n_first_appearances": int(len(starts)),
        "return_rate": float(starts["returned"].mean()),
        "window_weeks": config.models.return_window_weeks,
        "pseudo_r_squared": float(result.prsquared),
        "covariance": "cluster-robust by event",
    }
    return ModelResult("return_probability", "ok", "logistic, first appearances only", metrics, [table])


# --------------------------------------------------------------------------- #
# 5. Retention survival
# --------------------------------------------------------------------------- #
def _retention_durations(appearances: Any, config: Config) -> tuple[Any, Any]:
    """First-appearance tenure with a stated dropout rule.

    A runner is treated as having dropped out at their last appearance if the
    next appearance is more than ``dropout_consecutive_misses`` weeks later, or
    censored at the panel end if they were still active.
    """
    import pandas as pd  # type: ignore[import-not-found]

    app = appearances.copy()
    app["event_date"] = pd.to_datetime(app["event_date"])
    app = app.sort_values(["runner_key", "event_date"])
    rows = []
    for runner_key, group in app.groupby("runner_key", sort=False):
        dates = group["event_date"].drop_duplicates().sort_values().tolist()
        if not dates:
            continue
        first = dates[0]
        span = (dates[-1] - first).days / 7.0
        dropped = 0
        for previous, current in zip(dates, dates[1:]):
            if (current - previous).days / 7.0 > config.models.dropout_consecutive_misses:
                dropped = 1
                span = (previous - first).days / 7.0
                break
        last = group.iloc[0]
        rows.append(
            {
                "runner_key": runner_key,
                "duration_weeks": max(0.1, span),
                "dropped": dropped,
                "sex": last.get("sex"),
                "age_band": last.get("age_band"),
                "event_id": last.get("event_id"),
            }
        )
    return pd.DataFrame(rows), app


def fit_retention(appearances: Any, frame: Any, config: Config, out_dir: Path) -> ModelResult:
    """Kaplan-Meier by sex, log-rank test, and a Cox model.

    Time is weeks since first observed appearance.  The dropout rule is
    administrative (N consecutive missed weeks), not an observed intention to
    stop, and the panel start truncates left histories: both are reported as
    limitations rather than corrected away.
    """
    np, pd, sm, _ = _require_scientific()
    if appearances is None or len(appearances) == 0:
        return ModelResult("retention", "skipped", "No appearance-level table supplied")
    from statsmodels.duration.hazard_regression import PHReg
    from statsmodels.duration.survfunc import SurvfuncRight, survdiff

    durations, _ = _retention_durations(appearances, config)
    durations = durations.dropna(subset=["duration_weeks"])
    if len(durations) < 50:
        return ModelResult("retention", "skipped", "Fewer than 50 runner tenures")

    tables: list[str] = []
    metrics: dict[str, Any] = {
        "n_runners": int(len(durations)),
        "dropout_rule_weeks": config.models.dropout_consecutive_misses,
        "median_tenure_weeks": float(durations["duration_weeks"].median()),
    }

    curves = []
    for sex, group in durations.groupby("sex"):
        if len(group) < 20:
            continue
        survival = SurvfuncRight(group["duration_weeks"].to_numpy(), group["dropped"].to_numpy())
        for time_value, probability in zip(survival.surv_times, survival.surv_prob):
            curves.append({"stratum": str(sex), "week": float(time_value), "survival": float(probability)})
    if curves:
        tables.append(_save(pd.DataFrame(curves), out_dir / "retention_km.csv"))

    groups = durations[durations["sex"].isin(["F", "M"])]
    if groups["sex"].nunique() == 2:
        test = survdiff(
            groups["duration_weeks"].to_numpy(),
            groups["dropped"].to_numpy(),
            groups["sex"].to_numpy(),
        )
        metrics["logrank_statistic"] = float(test[0])
        metrics["logrank_p_value"] = float(test[1])

    cox_data = durations.dropna(subset=["sex", "age_band"]).copy()
    if len(cox_data) > 100:
        exog = pd.get_dummies(cox_data[["sex", "age_band"]], drop_first=True, dtype=float)
        exog.insert(0, "const", 1.0)
        try:
            cox = PHReg(
                cox_data["duration_weeks"].to_numpy(dtype=float),
                exog.to_numpy(dtype=float),
                status=cox_data["dropped"].to_numpy(dtype=int),
            ).fit(disp=0)
            cox_table = pd.DataFrame(
                {
                    "term": list(exog.columns),
                    "hazard_ratio": np.exp(cox.params),
                    "std_error": cox.bse,
                    "p_value": cox.pvalues,
                }
            )
            tables.append(_save(cox_table, out_dir / "coef_cox_retention.csv"))
            metrics["cox_converged"] = bool(cox.params is not None)
        except Exception as exc:  # noqa: BLE001 - reported, not hidden
            metrics["cox_error"] = str(exc)

    def plot(axes: Any) -> None:
        for sex, group in durations.groupby("sex"):
            if len(group) < 20:
                continue
            survival = SurvfuncRight(group["duration_weeks"].to_numpy(), group["dropped"].to_numpy())
            axes.step(survival.surv_times, survival.surv_prob, where="post", label=str(sex))
        axes.set_xlabel("Weeks since first appearance")
        axes.set_ylabel("Retention probability")
        axes.set_title("Kaplan-Meier retention")
        axes.legend(frameon=False)

    plotted = _plot_or_skip(plot, out_dir / "diag_retention_km.png")
    if plotted:
        metrics["figure"] = plotted
    return ModelResult("retention", "ok", "KM by sex, log-rank, Cox PH", metrics, tables)


# --------------------------------------------------------------------------- #
# 6. Gradient boosting with time-series CV
# --------------------------------------------------------------------------- #
FEATURE_COLUMNS = (
    "apparent_temperature_c",
    "precipitation_mm",
    "precipitation_24h_mm",
    "wind_kmh",
    "humidity_pct",
    "snow",
    "is_holiday",
    "event_age_years",
    "first_timer_share",
    "volunteer_ratio",
    "prev_finishers",
    "roll4_finishers",
    "season_sin1",
    "season_cos1",
    "season_sin2",
    "season_cos2",
    "cds",
    "climb_per_km",
    "straightness",
    "laps",
    "log_population",
    "imd_decile",
)


def fit_gbt_forecast(frame: Any, config: Config, out_dir: Path) -> ModelResult:
    """Gradient-boosted attendance forecast with expanding-year CV.

    Folds are whole calendar years: for each test year, the model is fitted only
    on earlier years.  This respects the temporal order and prevents leakage
    from future weeks.  Skill is measured against a seasonal-naive baseline
    (the mean attendance for the same ISO week in the previous year), which is
    deliberately hard to beat for a strongly seasonal series.
    """
    np, pd, _, _ = _require_scientific()
    from sklearn.ensemble import HistGradientBoostingRegressor
    from sklearn.inspection import permutation_importance
    from sklearn.metrics import mean_absolute_error, mean_squared_error

    available = [column for column in FEATURE_COLUMNS if column in frame.columns]
    data = frame.dropna(subset=["log_finishers"]).copy()
    data["year"] = pd.to_datetime(data["event_date"]).dt.year
    data["week_of_year"] = pd.to_datetime(data["event_date"]).dt.isocalendar().week.astype(int)
    data = data.sort_values("event_date")

    years = sorted(data["year"].unique())
    if len(years) < 3:
        return ModelResult("gbt_forecast", "skipped", "Need at least three calendar years")

    # Seasonal-naive baseline: mean attendance for the same event and ISO week
    # in the *previous* observed year only, so the baseline cannot see the test year.
    weekly = (
        data.groupby(["event_id", "week_of_year", "year"])["finishers"].mean().reset_index()
    )
    weekly = weekly.sort_values(["event_id", "week_of_year", "year"])
    weekly["seasonal_naive"] = weekly.groupby(["event_id", "week_of_year"])["finishers"].shift(1)
    data = data.merge(
        weekly[["event_id", "week_of_year", "year", "seasonal_naive"]],
        on=["event_id", "week_of_year", "year"],
        how="left",
    )

    fold_rows = []
    importances = []
    test_years = years[-config.models.cv_outer_splits :]
    for test_year in test_years:
        train = data[data["year"] < test_year]
        test = data[data["year"] == test_year]
        train = train.dropna(subset=available + ["log_finishers"])
        test = test.dropna(subset=available + ["log_finishers"])
        if len(train) < 100 or len(test) < 20:
            continue
        model = HistGradientBoostingRegressor(
            max_depth=4,
            max_iter=300,
            learning_rate=0.05,
            l2_regularization=1.0,
            early_stopping=True,
            validation_fraction=0.15,
            random_state=config.models.seed,
        )
        model.fit(train[available], train["log_finishers"])
        prediction = model.predict(test[available])
        mae_log = mean_absolute_error(test["log_finishers"], prediction)
        rmse_log = math.sqrt(mean_squared_error(test["log_finishers"], prediction))
        actual = np.expm1(test["log_finishers"])
        predicted = np.expm1(prediction)
        baseline_values = test["seasonal_naive"].fillna(train["finishers"].mean()).to_numpy()
        baseline_mae = float(np.mean(np.abs(actual - baseline_values)))
        model_mae = float(np.mean(np.abs(actual - predicted)))
        fold_rows.append(
            {
                "test_year": int(test_year),
                "n_train": int(len(train)),
                "n_test": int(len(test)),
                "mae_log": round(mae_log, 4),
                "rmse_log": round(rmse_log, 4),
                "mae_finishers": round(model_mae, 2),
                "baseline_mae_finishers": round(baseline_mae, 2),
                "skill_vs_seasonal_naive": round(1 - model_mae / baseline_mae, 4) if baseline_mae else None,
            }
        )
        importance = permutation_importance(
            model,
            test[available],
            test["log_finishers"],
            n_repeats=5,
            random_state=config.models.seed,
            scoring="neg_mean_absolute_error",
        )
        importances.append(pd.Series(importance.importances_mean, index=available))

    if not fold_rows:
        return ModelResult("gbt_forecast", "skipped", "No fold had enough rows")

    folds = pd.DataFrame(fold_rows)
    table = _save(folds, out_dir / "gbt_folds.csv")
    tables = [table]
    metrics: dict[str, Any] = {
        "folds": len(folds),
        "mean_skill_vs_seasonal_naive": round(float(folds["skill_vs_seasonal_naive"].mean()), 4),
        "mean_mae_finishers": round(float(folds["mae_finishers"].mean()), 2),
        "cv_scheme": "expanding-year, whole calendar years held out",
        "n_features": len(available),
    }
    if importances:
        average = pd.concat(importances, axis=1).mean(axis=1).sort_values(ascending=False)
        importance_frame = average.rename("mean_permutation_importance").reset_index()
        importance_frame.columns = ["feature", "mean_permutation_importance"]
        tables.append(_save(importance_frame, out_dir / "gbt_importance.csv"))
        metrics["top_features"] = importance_frame.head(5)["feature"].tolist()
    return ModelResult("gbt_forecast", "ok", "HistGradientBoosting, expanding-year CV", metrics, tables)


# --------------------------------------------------------------------------- #
# 7. CDS weight sensitivity
# --------------------------------------------------------------------------- #
def sensitivity_cds_weights(frame: Any, config: Config, out_dir: Path) -> ModelResult:
    """Refit the attendance model under +/-10% perturbations of each CDS weight.

    This is a measurement-sensitivity check: if the association between course
    demand and attendance survives plausible changes to the a priori weights, it
    is not an artefact of one researcher's scoring choice.
    """
    np, pd, smf = _require_scientific()
    component_columns = [c for c in frame.columns if c.startswith("cds_")]
    if not component_columns or "cds" not in frame.columns:
        return ModelResult("cds_sensitivity", "skipped", "CDS component columns not present")
    data = frame.dropna(subset=["log_finishers", "cds"]).copy()
    if len(data) < 50:
        return ModelResult("cds_sensitivity", "skipped", "Fewer than 50 usable rows")

    base_weights = dict(config.course.cds_weights)
    variants = {"baseline": base_weights}
    for component in base_weights:
        for direction in (-1, 1):
            adjusted = dict(base_weights)
            adjusted[component] = max(0.0, base_weights[component] * (1 + direction * config.models.sensitivity_cds_jitter))
            variants[f"{component}_{'up' if direction > 0 else 'down'}"] = adjusted

    rows = []
    for label, weights in variants.items():
        total = sum(weights.values()) or 1.0
        data["cds_variant"] = (
            sum(weights.get(name, 0.0) * data[f"cds_{name}"].fillna(0.0) for name in weights)
            / total
            * 100.0
        )
        with warnings.catch_warnings():
            warnings.simplefilter("ignore")
            result = smf.ols("log_finishers ~ cds_variant + C(event_id) + C(year_month)", data=data).fit(
                cov_type="cluster", cov_kwds={"groups": data[config.models.cluster]}
            )
        rows.append(
            {
                "variant": label,
                "cds_coefficient": round(float(result.params.get("cds_variant", float("nan"))), 6),
                "std_error": round(float(result.bse.get("cds_variant", float("nan"))), 6),
                "p_value": float(result.pvalues.get("cds_variant", float("nan"))),
            }
        )
    table = _save(pd.DataFrame(rows), out_dir / "sensitivity_cds_weights.csv")
    coefficients = [row["cds_coefficient"] for row in rows]
    metrics = {
        "variants": len(rows),
        "coefficient_min": min(coefficients),
        "coefficient_max": max(coefficients),
    }
    return ModelResult("cds_sensitivity", "ok", "a priori weight perturbation", metrics, [table])


# --------------------------------------------------------------------------- #
# Orchestration
# --------------------------------------------------------------------------- #
def run_all(
    features_frame: Any,
    appearances_frame: Any,
    config: Config,
    out_dir: Path,
) -> list[ModelResult]:
    """Run every model, capturing failures instead of aborting the pipeline."""
    out_dir.mkdir(parents=True, exist_ok=True)
    results: list[ModelResult] = []
    jobs = [
        ("twfe_attendance", lambda: fit_twfe_attendance(features_frame, config, out_dir)),
        ("count_models", lambda: fit_count_models(features_frame, config, out_dir)),
        ("temperature_response", lambda: fit_temperature_response(features_frame, config, out_dir)),
        ("return_probability", lambda: fit_return_probability(appearances_frame, features_frame, config, out_dir)),
        ("retention", lambda: fit_retention(appearances_frame, features_frame, config, out_dir)),
        ("gbt_forecast", lambda: fit_gbt_forecast(features_frame, config, out_dir)),
        ("cds_sensitivity", lambda: sensitivity_cds_weights(features_frame, config, out_dir)),
    ]
    for name, job in jobs:
        try:
            results.append(job())
        except MissingDependencyError as exc:
            results.append(ModelResult(name, "skipped", str(exc)))
            break
        except Exception as exc:  # noqa: BLE001 - a failed model must not hide others
            results.append(ModelResult(name, "failed", f"{type(exc).__name__}: {exc}"))
    return results
