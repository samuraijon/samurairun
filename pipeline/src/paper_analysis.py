"""Paper v3 analysis: history panel x weather x light x courses.

Reads:
    data/history/history.csv              (583 events, 93,573 Saturdays)
    data/history/weather/<slug>.json      (NASA POWER daily MERRA-2, 2004-2019)
    data/census/events.json               (frame coordinates, country)
    data/course_geo/courses.json          (RQ4 lines, corners, climb)
    data/demography/index.json            (context counts only)

Writes:
    data/paper/panel.parquet              (event-date panel with weather and light)
    data/paper/missing.parquet            (unrecorded Saturdays and present Saturdays)
    data/paper/results.json               (every number printed in the paper)
    docs/results-v3.md                    (auto-generated tables of all estimates)

Scope: 2004-2019 (docs/scope.md).  2021 onwards is described, not tested.
All effects are within-event unless labelled between-event.  Standard errors
are clustered by event.  Benjamini-Hochberg q values are within a family.

Usage:
    PYTHONPATH=pipeline .venv/bin/python -m src.paper_analysis
"""

from __future__ import annotations

import json
import math
import sys
import time
import warnings
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

import numpy as np
import pandas as pd
from patsy import build_design_matrices, dmatrix
from scipy import stats
from scipy.linalg import null_space

warnings.filterwarnings("ignore")

ROOT = Path(__file__).resolve().parents[2]
HISTORY = ROOT / "data" / "history"
OUT = ROOT / "data" / "paper"
DOCS = ROOT / "docs"
EVENTS = ROOT / "data" / "census" / "events.json"
COURSES = ROOT / "data" / "course_geo" / "courses.json"
GENERATED = datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")

YEAR_MIN, YEAR_MAX = 2004, 2019
TO_RAD = math.pi / 180.0


# --------------------------------------------------------------------------
# small helpers
# --------------------------------------------------------------------------
def rnd(x, nd=4):
    if x is None:
        return None
    try:
        v = float(x)
    except Exception:
        return None
    if not math.isfinite(v):
        return None
    return round(v, nd)


def haversine_km(lat1, lon1, lat2, lon2):
    r = 6371.0088
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dp = p2 - p1
    dl = math.radians(lon2 - lon1)
    a = math.sin(dp / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    return 2 * r * math.asin(min(1.0, math.sqrt(a)))


def bh(pvals):
    """Benjamini-Hochberg q values, same order as input."""
    p = np.asarray(pvals, dtype=float)
    ok = np.isfinite(p)
    q = np.full_like(p, np.nan)
    if ok.sum() == 0:
        return q
    idx = np.where(ok)[0]
    order = idx[np.argsort(p[ok])]
    m = len(order)
    ranked = p[order] * m / np.arange(1, m + 1)
    ranked = np.minimum.accumulate(ranked[::-1])[::-1]
    q[order] = np.clip(ranked, 0, 1)
    return q


# --------------------------------------------------------------------------
# solar geometry (NOAA approximate equations)
# --------------------------------------------------------------------------
def solar_geometry(lat: float, lon: float, d: date, offset_hours: float, start_hour: float = 9.0) -> dict:
    doy = d.timetuple().tm_yday
    gamma = 2 * math.pi / 365.0 * (doy - 1 + 0.5)
    eqtime = 229.18 * (
        0.000075
        + 0.001868 * math.cos(gamma)
        - 0.032077 * math.sin(gamma)
        - 0.014615 * math.cos(2 * gamma)
        - 0.040849 * math.sin(2 * gamma)
    )
    decl = (
        0.006918
        - 0.399912 * math.cos(gamma)
        + 0.070257 * math.sin(gamma)
        - 0.006758 * math.cos(2 * gamma)
        + 0.000907 * math.sin(2 * gamma)
        - 0.002697 * math.cos(3 * gamma)
        + 0.00148 * math.sin(3 * gamma)
    )
    latr = lat * TO_RAD
    cos_ha = math.cos(78.0 * TO_RAD) / (math.cos(latr) * math.cos(decl)) - math.tan(latr) * math.tan(decl)
    cos_ha = max(-1.0, min(1.0, cos_ha))
    ha_deg = math.degrees(math.acos(cos_ha))
    daylight_min = 8.0 * ha_deg
    sunrise_local = 720.0 - 4.0 * (lon + ha_deg) - eqtime + offset_hours * 60.0
    sunset_local = 720.0 - 4.0 * (lon - ha_deg) - eqtime + offset_hours * 60.0
    # solar elevation at the start hour (local clock)
    utc_min = start_hour * 60.0 - offset_hours * 60.0
    tst = utc_min + eqtime + 4.0 * lon
    hour_angle = tst / 4.0 - 180.0
    cos_zen = math.sin(latr) * math.sin(decl) + math.cos(latr) * math.cos(decl) * math.cos(hour_angle * TO_RAD)
    cos_zen = max(-1.0, min(1.0, cos_zen))
    elev = 90.0 - math.degrees(math.acos(cos_zen))
    return {
        "sunrise_min": sunrise_local,
        "sunset_min": sunset_local,
        "daylight_min": daylight_min,
        "sun_elevation_start": elev,
        "from_sunrise_min": start_hour * 60.0 - sunrise_local,
    }


# --------------------------------------------------------------------------
# regression helpers
# --------------------------------------------------------------------------
def _ols_core(X: np.ndarray, y: np.ndarray, groups: np.ndarray | None = None, n_absorbed: int = 0) -> dict:
    n, k = X.shape
    xtx_inv = np.linalg.pinv(X.T @ X)
    beta = xtx_inv @ (X.T @ y)
    resid = y - X @ beta
    if groups is not None:
        meat = np.zeros((k, k))
        uniq = np.unique(groups)
        for g in uniq:
            idx = groups == g
            s = X[idx].T @ resid[idx]
            meat += np.outer(s, s)
        G = len(uniq)
    else:
        meat = (X * resid[:, None]).T @ (X * resid[:, None])
        G = n
    K = k + n_absorbed
    scale = (G / max(G - 1, 1)) * ((n - 1) / max(n - K, 1))
    V = xtx_inv @ meat @ xtx_inv * scale
    se = np.sqrt(np.maximum(np.diag(V), 0))
    with np.errstate(divide="ignore", invalid="ignore"):
        t = np.where(se > 0, beta / se, np.nan)
    p = 2 * stats.t.sf(np.abs(t), df=max(G - 1, 1))
    return {"beta": beta, "se": se, "t": t, "p": p, "V": V, "n": n, "clusters": int(G), "k": k}


def fe_ols(df: pd.DataFrame, y: str, xs: list[str], absorb: str | None = None, dummies: tuple[str, ...] = (), cluster: str = "slug", n_absorbed: int | None = None) -> dict | None:
    cols = list(dict.fromkeys([y] + xs + list(dummies) + ([absorb] if absorb else []) + [cluster]))
    d = df[cols].dropna().copy()
    if len(d) < 30:
        return None
    blocks = [d[xs].astype(float).reset_index(drop=True)]
    names = list(xs)
    for dm in dummies:
        du = pd.get_dummies(d[dm].astype(int).astype(str), prefix=dm, drop_first=True, dtype=float)
        blocks.append(du.reset_index(drop=True))
        names.extend(du.columns)
    X = pd.concat(blocks, axis=1)
    yv = d[y].astype(float).reset_index(drop=True)
    ngroups = 0
    if absorb:
        g = d[absorb].astype(str).reset_index(drop=True)
        X = X - X.groupby(g).transform("mean")
        yv = yv - yv.groupby(g).transform("mean")
        ngroups = g.nunique()
        if n_absorbed is None:
            n_absorbed = ngroups
    Xv = X.to_numpy(dtype=float)
    # drop zero-variance columns among xs (keep dummies too)
    keep = Xv.std(axis=0) > 0
    if keep.sum() == 0:
        return None
    kept_names = [nm for nm, kp in zip(names, keep) if kp]
    Xv = Xv[:, keep]
    groups = d[cluster].astype(str).to_numpy()
    res = _ols_core(Xv, yv.to_numpy(dtype=float), groups, n_absorbed or 0)
    out = {"n": res["n"], "events": int(d[cluster].nunique()), "names": kept_names, "coef": {}}
    V = res["V"]
    for i, nm in enumerate(kept_names):
        if nm in xs or nm.startswith("year_"):
            out["coef"][nm] = {
                "beta": rnd(res["beta"][i], 6),
                "se": rnd(res["se"][i], 6),
                "p": float(res["p"][i]),
                "ci_low": rnd(res["beta"][i] - 1.96 * res["se"][i], 6),
                "ci_high": rnd(res["beta"][i] + 1.96 * res["se"][i], 6),
            }
    return out


def ols_robust(df: pd.DataFrame, y: str, xs: list[str], dummies: tuple[str, ...] = (), cluster: str | None = None) -> dict | None:
    cols = list(dict.fromkeys([y] + xs + list(dummies) + ([cluster] if cluster else [])))
    d = df[cols].dropna().copy()
    if len(d) < 20:
        return None
    blocks = [d[xs].astype(float).reset_index(drop=True)]
    names = list(xs)
    for dm in dummies:
        du = pd.get_dummies(d[dm].astype(str), prefix=dm, drop_first=True, dtype=float)
        blocks.append(du.reset_index(drop=True))
        names.extend(du.columns)
    X = pd.concat(blocks, axis=1)
    Xv = X.to_numpy(dtype=float)
    yv = d[y].to_numpy(dtype=float)
    keep = np.concatenate([[True] * len(xs), Xv[:, len(xs):].std(axis=0) > 0])
    names = [nm for nm, kp in zip(names, keep) if kp]
    Xv = Xv[:, keep]
    groups = d[cluster].astype(str).to_numpy() if cluster else None
    res = _ols_core(Xv, yv, groups, 0)
    out = {"n": res["n"], "clusters": res["clusters"], "coef": {}}
    for i, nm in enumerate(names):
        if nm in xs:
            out["coef"][nm] = {
                "beta": rnd(res["beta"][i], 6),
                "se": rnd(res["se"][i], 6),
                "p": float(res["p"][i]),
                "ci_low": rnd(res["beta"][i] - 1.96 * res["se"][i], 6),
                "ci_high": rnd(res["beta"][i] + 1.96 * res["se"][i], 6),
            }
    return out


def fe_spline(df: pd.DataFrame, y: str, x: str, absorb: str, dummies: tuple[str, ...], cluster: str, grid: np.ndarray, df_knots: int = 4) -> dict | None:
    cols = list(dict.fromkeys([y, x, absorb] + list(dummies) + [cluster]))
    d = df[cols].dropna().copy().reset_index(drop=True)
    if len(d) < 100:
        return None
    dm = dmatrix(f"cr({x}, df={df_knots}) - 1", data=d, return_type="dataframe")
    B = dm.copy()
    B.columns = [f"s{i}" for i in range(B.shape[1])]
    X = pd.concat([B, pd.get_dummies(d[list(dummies)].astype(int).astype(str), drop_first=True, dtype=float).reset_index(drop=True)], axis=1) if dummies else B
    yv = d[y].astype(float)
    g = d[absorb].astype(str)
    Xc = X - X.groupby(g).transform("mean")
    yc = yv - yv.groupby(g).transform("mean")
    Xv = Xc.to_numpy(dtype=float)
    names = list(X.columns)
    keep = Xv.std(axis=0) > 0
    Xv = Xv[:, keep]
    res = _ols_core(Xv, yc.to_numpy(dtype=float), d[cluster].astype(str).to_numpy(), g.nunique())
    # linear model for comparison
    lin = fe_ols(d, y, [x], absorb=absorb, dummies=dummies, cluster=cluster)
    # curve on grid
    grid_df = pd.DataFrame({x: grid})
    Bg = build_design_matrices([dm.design_info], grid_df)[0]
    Bg = np.asarray(Bg)
    # locate spline coefficients in kept columns (first df_knots columns are spline terms if not dropped)
    idx_s = [i for i, nm in enumerate(names) if nm.startswith("s") and nm[1:].isdigit()]
    # align: spline columns come first in X
    b_all = np.zeros(len(names))
    b_all[keep] = res["beta"]
    beta_s = b_all[: df_knots]
    V_s = res["V"][: df_knots, : df_knots] if keep[:df_knots].all() else None
    ref_idx = int(np.argmin(np.abs(grid - 10.0)))
    ref = Bg[ref_idx]
    curve = Bg @ beta_s - ref @ beta_s
    ci = []
    for j in range(len(grid)):
        delta = Bg[j] - ref
        var = float(delta @ V_s @ delta) if V_s is not None else float("nan")
        ci.append(1.96 * math.sqrt(max(var, 0.0)))
    # Wald test of linearity: beta_s must lie in span of c where B c = x
    x_dm = dmatrix(f"cr({x}, df={df_knots}) - 1", data=d, return_type="dataframe").to_numpy()
    c = np.linalg.lstsq(x_dm, d[x].to_numpy(dtype=float), rcond=None)[0]
    R = null_space(c[None, :])
    if V_s is not None and R.size:
        w = R.T @ beta_s
        W = float(w @ np.linalg.pinv(R.T @ V_s @ R) @ w)
        p_nonlin = float(stats.chi2.sf(W, df=R.shape[1]))
    else:
        p_nonlin = None
    # turning point in the grid range
    imax, imin = int(np.argmax(curve)), int(np.argmin(curve))
    at = {}
    for t in (0.0, 5.0, 10.0, 15.0, 20.0, 25.0):
        if grid[0] <= t <= grid[-1]:
            j = int(np.argmin(np.abs(grid - t)))
            at[f"value_at_{int(t)}"] = rnd(curve[j], 5)
            at[f"ci_at_{int(t)}"] = rnd(ci[j], 5)
    return {
        "n": res["n"],
        "events": int(d[cluster].nunique()),
        "grid": [rnd(v, 1) for v in grid],
        "curve": [rnd(v, 5) for v in curve],
        "ci": [rnd(v, 5) for v in ci],
        "reference_c": 10.0,
        "p_nonlinear": p_nonlin,
        **at,
        "max_at_c": rnd(grid[imax], 1),
        "max_value": rnd(curve[imax], 5),
        "min_at_c": rnd(grid[imin], 1),
        "min_value": rnd(curve[imin], 5),
        "linear_beta": lin["coef"][x]["beta"] if lin and x in lin["coef"] else None,
        "linear_p": lin["coef"][x]["p"] if lin and x in lin["coef"] else None,
    }


# --------------------------------------------------------------------------
# build the panel
# --------------------------------------------------------------------------
def load_weather(slug: str) -> dict | None:
    path = HISTORY / "weather" / f"{slug}.json"
    if not path.exists():
        return None
    rec = json.loads(path.read_text())
    param = rec.get("properties", {}).get("parameter", {})
    dates = list(param.get("T2M", {}).keys())
    if len(dates) != 5844:
        return None
    out = {"dates": dates}
    for k, v in param.items():
        out[k] = v
    return out


def build_panel(events: dict) -> tuple[pd.DataFrame, pd.DataFrame, dict]:
    hist = pd.read_csv(HISTORY / "history.csv", dtype={"event": str, "country": str})
    hist["date"] = pd.to_datetime(hist["date"]).dt.date
    # keep Saturdays only for the weekly series (all rows are Saturdays; check)
    hist = hist[hist["date"].map(lambda d: d.weekday() == 5)].copy()
    hist["year"] = hist["date"].map(lambda d: d.year)
    slugs = sorted(hist["event"].unique())
    try:
        from timezonefinder import TimezoneFinder
        tzf = TimezoneFinder()
    except Exception:
        tzf = None

    panel_rows = []
    missing_rows = []
    tz_cache = {}
    weather_ok = 0
    for slug in slugs:
        ev = events.get(slug)
        if ev is None:
            continue
        lat, lon = float(ev["lat"]), float(ev["lon"])
        if slug not in tz_cache:
            tzn = tzf.timezone_at(lng=lon, lat=lat) if tzf else None
            tz_cache[slug] = tzn or "UTC"
        tzname = tz_cache[slug]
        try:
            from zoneinfo import ZoneInfo
            zi = ZoneInfo(tzname)
        except Exception:
            from zoneinfo import ZoneInfo
            zi = ZoneInfo("UTC")
            tzname = "UTC"
        w = load_weather(slug)
        if w is not None:
            weather_ok += 1
        h = hist[hist["event"] == slug]
        held_by_date = {row.date: row for row in h.itertuples(index=False)}
        in_scope = [d for d in held_by_date if YEAR_MIN <= d.year <= YEAR_MAX]
        all_dates = sorted(held_by_date)
        if all_dates:
            # Saturdays between the first and last held Saturday in the history page (2004-2019)
            scope_dates = [d for d in all_dates if YEAR_MIN <= d.year <= YEAR_MAX]
            if scope_dates:
                first, last = min(scope_dates), max(scope_dates)
            else:
                first = last = None
        else:
            first = last = None

        def weather_at(d: date, key: str):
            if w is None or key not in w:
                return None
            val = w[key].get(d.strftime("%Y%m%d"))
            return None if val is None or val <= -900 else float(val)

        def add_row(d: date, row, held: bool):
            off = datetime(d.year, d.month, d.day, 9, tzinfo=zi).utcoffset().total_seconds() / 3600.0
            sol = solar_geometry(lat, lon, d, off, 9.0)
            t2m = weather_at(d, "T2M")
            tmin = weather_at(d, "T2M_MIN")
            tmax = weather_at(d, "T2M_MAX")
            precip = weather_at(d, "PRECTOTCORR")
            base = {
                "slug": slug,
                "name": ev.get("name"),
                "country": ev.get("country"),
                "lat": lat,
                "lon": lon,
                "tz": tzname,
                "date": d,
                "year": d.year,
                "month": d.month,
                "woy": ((d.timetuple().tm_yday - 1) // 7) + 1,
                "held": held,
                "temp_mean": t2m,
                "temp_max": tmax,
                "temp_min": tmin,
                "wetbulb": weather_at(d, "T2MWET"),
                "dewpoint": weather_at(d, "T2MDEW"),
                "humidity": weather_at(d, "RH2M"),
                "precip": precip,
                "wind_max": weather_at(d, "WS10M_MAX"),
                "wind_mean": weather_at(d, "WS10M"),
                "radiation": weather_at(d, "ALLSKY_SFC_SW_DWN"),
                "daylight_min": sol["daylight_min"],
                "sunrise_min": sol["sunrise_min"],
                "sunset_min": sol["sunset_min"],
                "sun_elevation_start": sol["sun_elevation_start"],
                "from_sunrise_min": sol["from_sunrise_min"],
            }
            if held and row is not None:
                base.update(
                    {
                        "number": row.number,
                        "finishers": row.finishers,
                        "volunteers": row.volunteers,
                        "male_secs": row.male_secs,
                        "female_secs": row.female_secs,
                        "male_key": row.male_key,
                        "female_key": row.female_key,
                        "content_hash": row.content_hash if isinstance(row.content_hash, str) else None,
                    }
                )
            else:
                base.update({"number": None, "finishers": None, "volunteers": None, "male_secs": None, "female_secs": None, "male_key": None, "female_key": None})
            return base

        for d in all_dates:
            row = held_by_date[d]
            rec = add_row(d, row, True)
            panel_rows.append(rec)
            if YEAR_MIN <= d.year <= YEAR_MAX:
                rec2 = dict(rec)
                rec2["unrecorded"] = 0
                missing_rows.append(rec2)
        if first and last and first < last:
            d = first + timedelta(days=7)
            while d < last:
                if d not in held_by_date and not ((d.month == 12 and d.day == 25) or (d.month == 1 and d.day == 1)):
                    rec = add_row(d, None, False)
                    rec["unrecorded"] = 1
                    missing_rows.append(rec)
                d += timedelta(days=7)
    panel = pd.DataFrame(panel_rows)
    miss = pd.DataFrame(missing_rows)
    panel["date"] = pd.to_datetime(panel["date"])
    miss["date"] = pd.to_datetime(miss["date"])
    meta = {"weather_events": weather_ok, "events": len(slugs), "tz_missing": sum(1 for s, t in tz_cache.items() if t == "UTC")}
    return panel, miss, meta


def _mmss(v):
    """Digits stored as MM:SS (for example 1827 for 18:27) to seconds."""
    return np.where((v >= 1000) & (v <= 5959) & ((v % 100) < 60), (v // 100) * 60 + (v % 100), v)


def add_derived(panel: pd.DataFrame) -> pd.DataFrame:
    p = panel.copy()
    # --- winner-time cleaning (see docs/results-v3.md, data-quality note) ---
    # Some parkrun sites store the first-finisher time attribute as MM:SS digits
    # (1827 = 18:27) instead of seconds.  An event is on that convention when its
    # median raw winner time is above 25 minutes (1500 s); values are converted
    # for the whole event.  Times outside 10:00-40:00 are unknown sentinels
    # (for example 3599) and are set to missing, never to zero.
    raw_med = p.groupby("slug")[["male_secs", "female_secs"]].median().median(axis=1)
    mm_events = set(raw_med[raw_med > 1500].index)
    cleaning = {"mmss_events": int(len(mm_events)), "mmss_rows": int(p["slug"].isin(mm_events).sum())}
    for c in ("male_secs", "female_secs"):
        v = p[c].astype(float)
        conv = _mmss(v)
        p[c] = np.where(p["slug"].isin(mm_events), conv, v)
        bad = p[c].notna() & ((p[c] < 600) | (p[c] > 2400))
        cleaning[f"{c}_out_of_range"] = int(bad.sum())
        p.loc[bad, c] = np.nan
        cleaning[f"{c}_observed_min"] = float(p[c].min())
        cleaning[f"{c}_observed_max"] = float(p[c].max())
    cleaning["valid_min_secs"] = 600
    cleaning["valid_max_secs"] = 2400
    p["wind_max"] = p["wind_max"] * 3.6
    p["wind_mean"] = p["wind_mean"] * 3.6
    launch = p.groupby("slug")["date"].transform("min")
    p["age_years"] = (p["date"] - launch).dt.days / 365.25
    p["age_years2"] = p["age_years"] ** 2
    p["year_c"] = p["year"] - 2004
    p["event_month"] = p["slug"].astype(str) + "_" + p["month"].astype(str)
    p["yw"] = p["year"].astype(int).astype(str) + "-W" + p["woy"].astype(int).astype(str).str.zfill(2)
    p["log_finishers"] = np.where(p["finishers"] > 0, np.log(p["finishers"].where(p["finishers"] > 0)), np.nan)
    p["log_volunteers"] = np.where(p["volunteers"] > 0, np.log(p["volunteers"].where(p["volunteers"] > 0)), np.nan)
    p["freeze_precip"] = ((p["temp_min"] <= 0.0) & (p["precip"] > 0.0)).astype(float)
    p["hot_day"] = (p["temp_max"] >= 28.0).astype(float)
    p["wet_day"] = (p["precip"] >= 1.0).astype(float)
    p["daylight_hours"] = p["daylight_min"] / 60.0
    p.attrs["cleaning"] = cleaning
    return p


def standardise_within(p: pd.DataFrame, cols: list[str], by: str = "slug", prefix: str = "z_") -> pd.DataFrame:
    out = p.copy()
    for c in cols:
        g = out.groupby(by)[c]
        mu = g.transform("mean")
        sd = g.transform("std")
        out[prefix + c] = (out[c] - mu) / sd.replace(0, np.nan)
    return out


# --------------------------------------------------------------------------
# main analysis
# --------------------------------------------------------------------------
def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    started = time.time()
    events_list = json.loads(EVENTS.read_text())
    events = {e["slug"]: e for e in events_list}
    frame_events = len(events)
    panel_raw, miss_raw, meta = build_panel(events)
    print(f"panel rows {len(panel_raw)}, unrecorded rows {int(miss_raw['unrecorded'].sum())}, weather events {meta['weather_events']} ({time.time()-started:.0f}s)", flush=True)

    panel = add_derived(panel_raw)
    miss = add_derived(miss_raw)
    scope = panel[(panel["year"] >= YEAR_MIN) & (panel["year"] <= YEAR_MAX)].copy()
    print("scope rows", len(scope), "events", scope["slug"].nunique(), flush=True)

    # ---------------- frame & coverage funnel ----------------
    all_hist_dates = pd.to_datetime(panel["date"])
    frame = {
        "frame_events": frame_events,
        "frame_countries": len({e["country"] for e in events_list}),
        "events_with_history": int(panel["slug"].nunique()),
        "share_history_pct": rnd(100 * panel["slug"].nunique() / frame_events, 1),
        "saturdays": int(len(panel)),
        "scope_saturdays": int(len(scope)),
        "scope_events": int(scope["slug"].nunique()),
        "finishers": int(panel["finishers"].sum(skipna=True)),
        "scope_finishers": int(scope["finishers"].sum(skipna=True)),
        "volunteers": int(panel["volunteers"].sum(skipna=True)),
        "finishers_missing_rows": int(panel["finishers"].isna().sum()),
        "scope_finishers_missing_rows": int(scope["finishers"].isna().sum()),
        "volunteers_missing_rows": int(panel["volunteers"].isna().sum()),
        "weeks_both_winners": int((panel["male_secs"].notna() & panel["female_secs"].notna()).sum()),
        "events_with_weather": int(scope.dropna(subset=["temp_mean"])["slug"].nunique()),
        "rows_with_weather": int(scope["temp_mean"].notna().sum()),
        "weather_share_scope_pct": rnd(100 * scope["temp_mean"].notna().mean(), 1),
        "first_date": str(all_hist_dates.min().date()),
        "last_date": str(all_hist_dates.max().date()),
    }
    funnel = [
        {"stage": "Frame events (current events.json)", "events": frame_events, "rows": None},
        {"stage": "Events with a parsed history page", "events": frame["events_with_history"], "rows": frame["saturdays"]},
        {"stage": "Saturdays 2004-2019", "events": frame["scope_events"], "rows": frame["scope_saturdays"]},
        {"stage": "Saturdays 2004-2019 with weather and light", "events": frame["events_with_weather"], "rows": frame["rows_with_weather"]},
    ]

    # ---------------- analysis sample A: held Saturdays 2004-2019 with weather ----------------
    a = scope.dropna(subset=["log_finishers", "temp_mean", "precip", "wind_max", "humidity", "radiation"]).copy()
    weather_vars = ["temp_mean", "precip", "wind_max", "humidity", "radiation"]
    a = standardise_within(a, weather_vars)
    a = standardise_within(a, ["daylight_hours", "sun_elevation_start", "from_sunrise_min"])
    print("analysis sample A", len(a), "events", a["slug"].nunique(), flush=True)

    results: dict = {
        "generated": GENERATED,
        "version": "v3",
        "title": "How weather, daylight, terrain and neighbourhood shape attendance and performance at parkrun worldwide across two decades: a secondary open-data analysis",
        "scope": {"panel": "2004-2019", "descriptive": "2021 onwards", "excluded": "2020 and the suspension (March 2020 to 23 July 2021)"},
        "frame": frame,
        "funnel": funnel,
        "cleaning": panel.attrs.get("cleaning", {}),
        "sources": {
            "history": "Internet Archive captures of parkrun event history pages (583 events, parsed by history-1.1)",
            "weather": "NASA POWER daily MERRA-2 reanalysis, 2004-2019 (ERA5 via Open-Meteo answered HTTP 429 when the join ran; NASA POWER is checked against Meteostat stations at 50 events, see weather_validation; an ERA5 comparison stayed blocked by HTTP 429)",
            "light": "computed solar geometry (NOAA equations) at 09:00 local time; DST from the IANA time zone database",
            "courses": "event-drawn Google My Maps lines in data/routes; elevation SRTM 30 m via OpenTopoData",
            "meta": meta,
        },
        "rq1": {}, "rq2": {}, "rq3": {}, "rq4": {}, "rq5": {}, "rq7": {}, "rq8": {}, "rq9": {}, "rq10": {}, "rq11": {},
        "not_estimated": {},
    }

    # ---------------- RQ1: weather and attendance (within event) ----------------
    print("RQ1 ...", flush=True)
    rq1 = {"outcome": "log finishers", "n": int(len(a)), "events": int(a["slug"].nunique()), "single": {}, "full": {}}
    pvals, keys = [], []
    labels = {
        "temp_mean": "mean air temperature",
        "precip": "daily precipitation",
        "wind_max": "maximum 10 m wind speed",
        "humidity": "mean relative humidity",
        "radiation": "all-sky shortwave radiation",
    }
    for v in weather_vars:
        m = fe_ols(a, "log_finishers", [f"z_{v}"], absorb="slug", dummies=("year", "woy"), cluster="slug")
        c = m["coef"][f"z_{v}"]
        rq1["single"][v] = {
            "label": labels[v],
            "beta": c["beta"], "se": c["se"], "ci_low": c["ci_low"], "ci_high": c["ci_high"], "p": c["p"],
            "pct_per_sd": rnd(100 * (math.exp(c["beta"]) - 1), 2),
            "sd": rnd(a[v].std(), 3),
            "n": m["n"], "events": m["events"],
        }
        pvals.append(c["p"]); keys.append(v)
    q = bh(pvals)
    for k, qv in zip(keys, q):
        rq1["single"][k]["q"] = rnd(qv, 5)
    mfull = fe_ols(a, "log_finishers", [f"z_{v}" for v in weather_vars], absorb="slug", dummies=("year", "woy"), cluster="slug")
    for v in weather_vars:
        c = mfull["coef"][f"z_{v}"]
        rq1["full"][v] = {"label": labels[v], "beta": c["beta"], "se": c["se"], "ci_low": c["ci_low"], "ci_high": c["ci_high"], "p": c["p"], "pct_per_sd": rnd(100 * (math.exp(c["beta"]) - 1), 2)}
    pf = [rq1["full"][v]["p"] for v in weather_vars]
    qf = bh(pf)
    for v, qv in zip(weather_vars, qf):
        rq1["full"][v]["q"] = rnd(qv, 5)
    rq1["full_n"] = mfull["n"]
    rq1["full_events"] = mfull["events"]
    grid = np.arange(0.0, 27.0, 1.0)
    rq1["temp_curve"] = fe_spline(a.dropna(subset=["temp_mean"]), "log_finishers", "temp_mean", absorb="slug", dummies=("year", "woy"), cluster="slug", grid=grid)
    results["rq1"] = rq1

    # ---------------- RQ1 secondary: volunteers ----------------
    av = a.dropna(subset=["log_volunteers"])
    mv = fe_ols(av, "log_volunteers", [f"z_{v}" for v in weather_vars], absorb="slug", dummies=("year", "woy"), cluster="slug")
    results["rq1"]["volunteers_full"] = {"n": mv["n"], "events": mv["events"], "coef": {v: mv["coef"][f"z_{v}"] for v in weather_vars}}

    # ---------------- RQ3: weather and winning times (within event) ----------------
    print("RQ3 ...", flush=True)
    rq3 = {"single": {}, "full": {}, "temp_curve": {}}
    for sex in ("male", "female"):
        col = f"{sex}_secs"
        sub = a.dropna(subset=[col]).copy()
        rq3["single"][sex] = {}
        pv, ks = [], []
        for v in weather_vars:
            m = fe_ols(sub, col, [f"z_{v}"], absorb="slug", dummies=("year", "woy"), cluster="slug")
            c = m["coef"][f"z_{v}"]
            rq3["single"][sex][v] = {"beta": c["beta"], "se": c["se"], "ci_low": c["ci_low"], "ci_high": c["ci_high"], "p": c["p"], "n": m["n"], "events": m["events"]}
            pv.append(c["p"]); ks.append(v)
        qs = bh(pv)
        for k, qv in zip(ks, qs):
            rq3["single"][sex][k]["q"] = rnd(qv, 5)
        mf = fe_ols(sub, col, [f"z_{v}" for v in weather_vars], absorb="slug", dummies=("year", "woy"), cluster="slug")
        rq3["full"][sex] = {v: mf["coef"][f"z_{v}"] for v in weather_vars}
        rq3["full"][sex]["n"] = mf["n"]; rq3["full"][sex]["events"] = mf["events"]
        rq3["temp_curve"][sex] = fe_spline(sub, col, "temp_mean", absorb="slug", dummies=("year", "woy"), cluster="slug", grid=grid)
        # pooled BH over both sexes
    allp = [rq3["single"][s][v]["p"] for s in ("male", "female") for v in weather_vars]
    qall = bh(allp)
    i = 0
    for s in ("male", "female"):
        for v in weather_vars:
            rq3["single"][s][v]["q"] = rnd(qall[i], 5); i += 1
    # temperature spline pooled BH across the two sexes
    ps = [rq3["temp_curve"][s]["p_nonlinear"] for s in ("male", "female") if rq3["temp_curve"].get(s) and rq3["temp_curve"][s].get("p_nonlinear") is not None]
    qn = bh(ps)
    j = 0
    for s in ("male", "female"):
        if rq3["temp_curve"].get(s) and rq3["temp_curve"][s].get("p_nonlinear") is not None:
            rq3["temp_curve"][s]["q_nonlinear"] = rnd(qn[j], 5); j += 1
    results["rq3"] = rq3

    # ---------------- RQ2: unrecorded Saturdays ----------------
    print("RQ2 ...", flush=True)
    b = miss.dropna(subset=["temp_mean", "temp_min", "temp_max", "precip", "wind_max"]).copy()
    # standardise within event over held+unrecorded Saturdays
    b = standardise_within(b, ["temp_min", "temp_max", "precip", "wind_max"])
    rq2 = {
        "saturdays_total": int(len(b)),
        "unrecorded": int(b["unrecorded"].sum()),
        "share_pct": rnd(100 * b["unrecorded"].mean(), 2),
        "events": int(b["slug"].nunique()),
        "single": {},
    }
    for v in ["temp_min", "temp_max", "precip", "wind_max"]:
        m = fe_ols(b, "unrecorded", [f"z_{v}"], absorb="slug", dummies=("year", "woy"), cluster="slug")
        c = m["coef"][f"z_{v}"]
        rq2["single"][v] = {"beta_pp": rnd(100 * c["beta"], 3), "se_pp": rnd(100 * c["se"], 3), "ci_low_pp": rnd(100 * c["ci_low"], 3), "ci_high_pp": rnd(100 * c["ci_high"], 3), "p": c["p"], "n": m["n"], "events": m["events"]}
    pv = [rq2["single"][v]["p"] for v in ["temp_min", "temp_max", "precip", "wind_max"]]
    for v, qv in zip(["temp_min", "temp_max", "precip", "wind_max"], bh(pv)):
        rq2["single"][v]["q"] = rnd(qv, 5)
    # indicators: freezing precipitation, hot day, wet day, windy
    b["very_windy"] = (b["wind_max"] >= 50.0).astype(float)
    rq2["indicators"] = {}
    for v in ["freeze_precip", "hot_day", "wet_day", "very_windy"]:
        if b[v].std() == 0:
            continue
        m = fe_ols(b, "unrecorded", [v], absorb="slug", dummies=("year", "woy"), cluster="slug")
        c = m["coef"][v]
        rq2["indicators"][v] = {"share_pct": rnd(100 * b[v].mean(), 2), "beta_pp": rnd(100 * c["beta"], 3), "ci_low_pp": rnd(100 * c["ci_low"], 3), "ci_high_pp": rnd(100 * c["ci_high"], 3), "p": c["p"]}
    pv = [rq2["indicators"][v]["p"] for v in rq2["indicators"]]
    for v, qv in zip(list(rq2["indicators"]), bh(pv)):
        rq2["indicators"][v]["q"] = rnd(qv, 5)
    # share of unrecorded Saturdays in weather bins (descriptive)
    bins = {
        "wind_ge_50": b["wind_max"] >= 50.0,
        "wind_40_50": (b["wind_max"] >= 40.0) & (b["wind_max"] < 50.0),
        "wind_30_40": (b["wind_max"] >= 30.0) & (b["wind_max"] < 40.0),
        "wind_lt_30": b["wind_max"] < 30.0,
        "freeze_precip": b["freeze_precip"] == 1.0,
        "no_freeze_precip": b["freeze_precip"] == 0.0,
        "hot_ge_35": b["temp_max"] >= 35.0,
        "hot_28_35": (b["temp_max"] >= 28.0) & (b["temp_max"] < 35.0),
        "hot_lt_28": b["temp_max"] < 28.0,
        "precip_ge_10": b["precip"] >= 10.0,
    }
    rq2["bins"] = {k: {"n": int(mask.sum()), "unrecorded_pct": rnd(100 * b.loc[mask, "unrecorded"].mean(), 2) if mask.sum() else None} for k, mask in bins.items()}
    # logistic curve for wind: probability of unrecorded vs wind_max, country + month + year fixed effects
    try:
        import statsmodels.api as sm
        lb = b.dropna(subset=["wind_max", "unrecorded"]).copy()
        X = pd.concat(
            [
                lb[["wind_max"]].astype(float),
                pd.get_dummies(lb["country"].astype(str), prefix="c", drop_first=True, dtype=float).reset_index(drop=True),
                pd.get_dummies(lb["month"].astype(int).astype(str), prefix="m", drop_first=True, dtype=float).reset_index(drop=True),
                pd.get_dummies(lb["year"].astype(int).astype(str), prefix="y", drop_first=True, dtype=float).reset_index(drop=True),
            ],
            axis=1,
        )
        X = sm.add_constant(X)
        yv = lb["unrecorded"].astype(float)
        logit = sm.GLM(yv.to_numpy(), X.to_numpy(dtype=float), family=sm.families.Binomial()).fit()
        wgrid = np.arange(10.0, 85.0, 1.0)
        rows_curve = []
        # average predicted probability over the sample (g-computation): every row
        # keeps its own country, month and year, and wind is set to each grid value
        Xa = X.to_numpy(dtype=float)
        beta = logit.params
        j_wind = X.columns.get_loc("wind_max")
        eta0 = Xa @ beta - beta[j_wind] * Xa[:, j_wind]
        for wv in wgrid:
            eta = eta0 + beta[j_wind] * wv
            p = float(np.mean(1.0 / (1.0 + np.exp(-eta))))
            rows_curve.append((float(wv), p))
        def crossing(level):
            for (wv, pv_) in rows_curve:
                if pv_ >= level:
                    return rnd(wv, 0)
            return None
        rq2["wind_curve"] = {
            "model": "logistic GLM, country + month + year fixed effects; average predicted probability over the sample at each wind speed",
            "max_prob_pct": rnd(100 * max(p for _, p in rows_curve), 2),
            "prob_at_40_pct": rnd(100 * rows_curve[30][1], 2),
            "wind": [int(w) for w, _ in rows_curve],
            "prob": [rnd(p, 4) for _, p in rows_curve],
            "wind_at_5pct": crossing(0.05),
            "wind_at_20pct": crossing(0.20),
            "base_rate_pct": rnd(100 * yv.mean(), 2),
            "wind_p95": rnd(float(lb["wind_max"].quantile(0.95)), 1),
        }
    except Exception as exc:  # noqa: BLE001
        rq2["wind_curve"] = {"error": str(exc)[:200]}
    results["rq2"] = rq2

    # ---------------- RQ5: season, light, DST ----------------
    print("RQ5 ...", flush=True)
    rq5 = {}
    # seasonal index by latitude band (event and year demeaned)
    s = scope.dropna(subset=["log_finishers"]).copy()
    s["lat_abs"] = s["lat"].abs()
    s["band"] = np.where(s["lat"] >= 50, "north_50plus", np.where(s["lat"] >= 30, "north_30_50", np.where(s["lat"] < 0, "south", "north_under_30")))
    # two-way demean (event, year)
    for _ in range(4):
        s["res"] = s["log_finishers"] - s.groupby("slug")["log_finishers"].transform("mean")
        s["res"] = s["res"] - s.groupby("year")["res"].transform("mean")
    s["res"] = s["res"] - s.groupby("slug")["res"].transform("mean")
    seas = {}
    for band in ["north_50plus", "north_30_50", "south"]:
        sub = s[s["band"] == band]
        if len(sub) < 1000:
            continue
        wk = sub.groupby("woy")["res"].agg(["mean", "count"])
        wk = wk[wk["count"] >= 30]
        seas[band] = {"woy": [int(i) for i in wk.index], "index": [rnd(v, 4) for v in wk["mean"]]}
        if len(wk):
            seas[band]["peak_week"] = int(wk["mean"].idxmax())
            seas[band]["trough_week"] = int(wk["mean"].idxmin())
            seas[band]["amplitude_pct"] = rnd(100 * (math.exp(wk["mean"].max()) - math.exp(wk["mean"].min())), 1)
            seas[band]["peak_pct"] = rnd(100 * (math.exp(wk["mean"].max()) - 1), 1)
            seas[band]["trough_pct"] = rnd(100 * (math.exp(wk["mean"].min()) - 1), 1)
            seas[band]["n"] = int(len(sub))
    rq5["season"] = seas
    # New Year week and decay
    ny = s.groupby("woy")["res"].mean()
    rq5["new_year"] = {f"week_{int(w)}": rnd(100 * (math.exp(ny.get(w, np.nan)) - 1), 1) for w in range(1, 8) if w in ny.index}
    rq5["new_year_mean_other_pct"] = rnd(100 * (math.exp(ny.drop(index=[1, 52, 53], errors="ignore").mean()) - 1), 1)
    # per-event daylight slope
    sl = []
    for slug, sub in s.groupby("slug"):
        if sub["daylight_hours"].nunique() < 10 or len(sub) < 30:
            continue
        x = sub["daylight_hours"].to_numpy()
        yy = sub["res"].to_numpy()
        b1 = float(np.cov(x, yy, bias=True)[0, 1] / np.var(x))
        sl.append({"slug": slug, "lat_abs": float(sub["lat_abs"].iloc[0]), "slope_per_hour": b1, "n": len(sub)})
    sld = pd.DataFrame(sl)
    rq5["daylight_slope"] = {
        "events": int(len(sld)),
        "median_pct_per_hour": rnd(100 * (math.exp(sld["slope_per_hour"].median()) - 1), 2) if len(sld) else None,
        "iqr_low_pct": rnd(100 * (math.exp(sld["slope_per_hour"].quantile(0.25)) - 1), 2) if len(sld) else None,
        "iqr_high_pct": rnd(100 * (math.exp(sld["slope_per_hour"].quantile(0.75)) - 1), 2) if len(sld) else None,
    }
    for lo, hi, nm in [(50, 90, "lat_50plus"), (35, 50, "lat_35_50"), (0, 35, "lat_under_35")]:
        sub = sld[(sld["lat_abs"] >= lo) & (sld["lat_abs"] < hi)]
        if len(sub):
            rq5["daylight_slope"][nm] = {"events": int(len(sub)), "median_pct_per_hour": rnd(100 * (math.exp(sub["slope_per_hour"].median()) - 1), 2)}
    # within-event light models
    rq5["light_models"] = {}
    for v in ["daylight_hours", "sun_elevation_start", "from_sunrise_min"]:
        m = fe_ols(a, "log_finishers", [f"z_{v}"], absorb="slug", dummies=("year", "woy"), cluster="slug")
        c = m["coef"][f"z_{v}"]
        rq5["light_models"][v] = {"beta": c["beta"], "se": c["se"], "ci_low": c["ci_low"], "ci_high": c["ci_high"], "p": c["p"], "pct_per_sd": rnd(100 * (math.exp(c["beta"]) - 1), 2), "n": m["n"], "events": m["events"]}
    pv = [rq5["light_models"][v]["p"] for v in rq5["light_models"]]
    for v, qv in zip(list(rq5["light_models"]), bh(pv)):
        rq5["light_models"][v]["q"] = rnd(qv, 5)

    # DST: use UTC offset of local 09:00 on each Saturday; a change marks the first affected Saturday (k=0)
    dst_rows = []
    for slug, sub in s.sort_values("date").groupby("slug"):
        sub = sub.reset_index(drop=True)
        dates = sub["date"].dt.date.tolist()
        offsets = []
        from zoneinfo import ZoneInfo
        try:
            zi = ZoneInfo(sub["tz"].iloc[0])
        except Exception:
            continue
        for d in dates:
            offsets.append(datetime(d.year, d.month, d.day, 9, tzinfo=zi).utcoffset().total_seconds() / 3600.0)
        off = np.array(offsets)
        trans = np.where(np.diff(off) != 0)[0]
        for ti in trans:
            # transition between index ti (before) and ti+1 (first affected Saturday)
            direction = "spring" if off[ti + 1] > off[ti] else "autumn"
            tdate = dates[ti + 1]
            if not (YEAR_MIN <= tdate.year <= YEAR_MAX):
                continue
            for k in range(-3, 4):
                j = ti + 1 + k
                if 0 <= j < len(sub):
                    dst_rows.append({"slug": slug, "transition": f"{slug}_{tdate.isoformat()}", "k": k, "post": 1 if k >= 0 else 0, "direction": direction, "transition_date": tdate, "month": tdate.month, "year": tdate.year, "res": float(sub.loc[j, "res"]), "log_finishers": float(sub.loc[j, "log_finishers"]), "country": sub.loc[j, "country"], "tz": sub.loc[j, "tz"]})
    dst = pd.DataFrame(dst_rows)
    rq5["dst"] = {}
    if len(dst):
        for direction in ("spring", "autumn"):
            sub = dst[dst["direction"] == direction].copy()
            if len(sub) < 50:
                continue
            m = fe_ols(sub, "res", ["post", "k"], absorb="transition", dummies=(), cluster="slug")
            c = m["coef"]["post"]
            rq5["dst"][direction] = {"beta": c["beta"], "se": c["se"], "ci_low": c["ci_low"], "ci_high": c["ci_high"], "p": c["p"], "pct": rnd(100 * (math.exp(c["beta"]) - 1), 2), "n": m["n"], "events": m["events"], "transitions": int(sub["transition"].nunique())}
            # event-study means by k (relative to k=-1)
            means = sub.groupby("k")["res"].mean()
            rq5["dst"][direction]["by_k"] = {int(k): rnd(100 * (math.exp(v - means.get(-1, 0)) - 1), 2) for k, v in means.items()}
        # Australia DiD: DST zones (NSW, Victoria, South Australia) vs Queensland,
        # Western Australia and the Northern Territory, which do not change clocks.
        # Control events get a pseudo-transition on the same first Saturday of October.
        dst_tz = {"Australia/Sydney", "Australia/Melbourne", "Australia/Hobart", "Australia/Adelaide", "Australia/Canberra", "Australia/Currie", "Australia/Lord_Howe"}
        au_list = []
        au = dst[(dst["country"] == "Australia") & (dst["direction"] == "spring") & (dst["month"].isin([9, 10, 11]))].copy()
        if len(au):
            au["treated"] = au["tz"].isin(dst_tz).astype(float)
            au_list.append(au)
        aus = s[s["country"] == "Australia"].copy()
        ctl_rows = []
        for slug, sub in aus[~aus["tz"].isin(dst_tz)].groupby("slug"):
            by_date = {d.date(): float(r["res"]) for d, r in zip(sub["date"], sub.to_dict("records"))}
            for yr in range(YEAR_MIN, YEAR_MAX + 1):
                d0 = date(yr, 10, 1)
                while d0.weekday() != 5:
                    d0 = d0 + timedelta(days=1)
                for k in range(-3, 4):
                    dd = d0 + timedelta(days=7 * k)
                    if dd in by_date:
                        ctl_rows.append({"slug": slug, "transition": f"{slug}_{d0.isoformat()}", "k": k, "post": 1 if k >= 0 else 0, "direction": "spring", "transition_date": d0, "month": d0.month, "year": dd.year, "res": by_date[dd], "log_finishers": float(sub.loc[sub["date"].dt.date == dd, "log_finishers"].iloc[0]), "country": "Australia", "tz": sub["tz"].iloc[0], "treated": 0.0})
        if ctl_rows:
            au_list.append(pd.DataFrame(ctl_rows))
        if au_list:
            aud = pd.concat(au_list, ignore_index=True)
            aud["did"] = aud["treated"] * aud["post"]
            if aud["treated"].nunique() > 1 and len(aud) > 40:
                m = fe_ols(aud, "res", ["did", "post", "k"], absorb="transition", dummies=(), cluster="slug")
                c = m["coef"]["did"]
                rq5["dst"]["au_did"] = {"beta": c["beta"], "se": c["se"], "ci_low": c["ci_low"], "ci_high": c["ci_high"], "p": c["p"], "pct": rnd(100 * (math.exp(c["beta"]) - 1), 2), "ci_low_pct": rnd(100 * (math.exp(c["ci_low"]) - 1), 2), "ci_high_pct": rnd(100 * (math.exp(c["ci_high"]) - 1), 2), "n": m["n"], "events": m["events"], "transitions": int(aud["transition"].nunique()), "treated_events": int(aud[aud["treated"] == 1]["slug"].nunique()), "control_events": int(aud[aud["treated"] == 0]["slug"].nunique())}
    results["rq5"] = rq5

    # ---------------- RQ7: variance decomposition ----------------
    print("RQ7 ...", flush=True)
    rq7 = {}
    for outcome, label in [("log_finishers", "log finishers"), ("male_secs", "winning time, men (s)"), ("female_secs", "winning time, women (s)")]:
        sub = scope.dropna(subset=[outcome]).copy().reset_index(drop=True)
        # random-effects variance shares via one-way ANOVA components, cross-classified approximation:
        # total variance split into country, event within country, year-week, residual.
        y = sub[outcome].to_numpy(dtype=float)
        grand = y.mean()
        sst = float(((y - grand) ** 2).sum())
        n = len(sub)

        def ss_between(groups):
            g = sub.groupby(groups)[outcome]
            means = g.transform("mean").to_numpy(dtype=float)
            counts = g.transform("count").to_numpy(dtype=float)
            return float(((means - grand) ** 2).sum())

        # sequential: country, then event (within country), then year-week within event, residual = within event-week (0 here)
        ss_country = ss_between("country")
        sub["_res_after_country"] = y - sub.groupby("country")[outcome].transform("mean").to_numpy()
        ss_event = ss_between("slug")
        # residual after event means
        sub["_res_event"] = y - sub.groupby("slug")[outcome].transform("mean").to_numpy()
        ss_within_event = float((sub["_res_event"] ** 2).sum())
        # date share: part of within-event variance explained by year-week means (two-way: fit date on within-event residual)
        date_means = sub.groupby("yw")["_res_event"].transform("mean").to_numpy()
        ss_date = float((date_means ** 2).sum())
        ss_resid = ss_within_event - ss_date
        # country share of total; event share is between-event total minus country share
        rq7[outcome] = {
            "label": label, "n": n, "events": int(sub["slug"].nunique()),
            "country_pct": rnd(100 * ss_country / sst, 1),
            "event_within_country_pct": rnd(100 * (ss_event - ss_country) / sst, 1),
            "year_week_pct": rnd(100 * ss_date / sst, 1),
            "residual_pct": rnd(100 * ss_resid / sst, 1),
            "total_variance": rnd(float(np.var(y)), 3),
        }
    results["rq7"] = rq7

    # ---------------- RQ8: new-neighbour event study ----------------
    print("RQ8 ...", flush=True)
    ev_meta = []
    for slug, sub in scope.groupby("slug"):
        ev_meta.append({"slug": slug, "lat": float(sub["lat"].iloc[0]), "lon": float(sub["lon"].iloc[0]), "launch": sub["date"].min().date(), "first_year": int(sub["year"].min())})
    evdf = pd.DataFrame(ev_meta)
    pairs = []
    for i, row_i in evdf.iterrows():
        for j, row_j in evdf.iterrows():
            if i == j:
                continue
            if row_j["launch"] <= row_i["launch"] + timedelta(days=180):
                continue
            if row_j["launch"] > date(2018, 12, 31):
                continue
            d = haversine_km(row_i["lat"], row_i["lon"], row_j["lat"], row_j["lon"])
            if d <= 10.0:
                pairs.append({"slug": row_i["slug"], "neighbour": row_j["slug"], "launch_j": row_j["launch"], "distance_km": d})
    pdf = pd.DataFrame(pairs)
    if len(pdf):
        pdf = pdf.sort_values(["slug", "launch_j", "distance_km"]).drop_duplicates("slug", keep="first")
        sdates = scope[["slug", "date", "log_finishers", "year", "woy"]].dropna(subset=["log_finishers"]).copy()
        rows8 = []
        for _, pr in pdf.iterrows():
            sub = sdates[sdates["slug"] == pr["slug"]].copy()
            k = (sub["date"].dt.date.map(lambda d: (d - pr["launch_j"]).days) / 7.0).round().astype(int)
            sub = sub[(k >= -26) & (k <= 104)].copy()
            sub["k"] = k[(k >= -26) & (k <= 104)]
            if len(sub) < 20 or (sub["k"] < 0).sum() < 5:
                continue
            sub["neighbour"] = pr["neighbour"]; sub["distance_km"] = pr["distance_km"]
            rows8.append(sub)
        if rows8:
            e8 = pd.concat(rows8, ignore_index=True)
            def bin_k(k):
                if k < -4:
                    return "pre_far"
                if k < 0:
                    return "ref"
                if k <= 4:
                    return "b0_4"
                if k <= 12:
                    return "b5_12"
                if k <= 26:
                    return "b13_26"
                if k <= 52:
                    return "b27_52"
                return "b53_104"
            e8["bin"] = e8["k"].map(bin_k)
            bins_keep = ["b0_4", "b5_12", "b13_26", "b27_52", "b53_104", "pre_far"]
            for bn in bins_keep:
                e8[f"is_{bn}"] = (e8["bin"] == bn).astype(float)
            xs8 = [f"is_{bn}" for bn in bins_keep if e8[f"is_{bn}"].std() > 0]
            m = fe_ols(e8, "log_finishers", xs8, absorb="slug", dummies=("year", "woy"), cluster="slug")
            est = {}
            for bn in bins_keep:
                if f"is_{bn}" in m["coef"]:
                    c = m["coef"][f"is_{bn}"]
                    est[bn] = {"beta": c["beta"], "ci_low": c["ci_low"], "ci_high": c["ci_high"], "p": c["p"], "pct": rnd(100 * (math.exp(c["beta"]) - 1), 2), "ci_low_pct": rnd(100 * (math.exp(c["ci_low"]) - 1), 2), "ci_high_pct": rnd(100 * (math.exp(c["ci_high"]) - 1), 2)}
            rq8 = {
                "treated_events": int(e8["slug"].nunique()),
                "neighbour_pairs": int(pdf.shape[0]),
                "pairs_in_sample": int(e8["neighbour"].nunique()),
                "median_distance_km": rnd(float(e8.drop_duplicates("slug")["distance_km"].median()), 2),
                "n": m["n"], "events": m["events"],
                "bins": est,
                "definition": "first parsed event launched at least 180 days after the event and within 10 km; relative week 0 is the neighbour's launch Saturday; reference -4..-1 weeks; event FE, year FE, week-of-year FE; cluster by event",
                "caveat": "only 583 of 2,430 events have a parsed history page, so some unparsed neighbours are unobserved; the estimate is a lower bound on exposure and the sample is small",
            }
        else:
            rq8 = {"error": "no treated events with enough rows"}
    else:
        rq8 = {"error": "no neighbour pairs within 10 km among parsed events"}
    results["rq8"] = rq8

    # ---------------- RQ10: winning concentration ----------------
    print("RQ10 ...", flush=True)
    w10 = scope.dropna(subset=["finishers"]).copy()
    conc = []
    key_events: dict[str, set] = {}
    for slug, sub in w10.groupby("slug"):
        sub = sub.sort_values("date")
        if len(sub) < 20:
            continue
        wins = {}
        for sex in ("male", "female"):
            keys = sub[f"{sex}_key"].dropna().astype(str)
            for k in keys:
                wins[k] = wins.get(k, 0) + 1
                key_events.setdefault(k, set()).add(slug)
        tot = sum(wins.values())
        if tot < 20:
            continue
        counts = np.array(sorted(wins.values(), reverse=True))
        shares = counts / tot
        # longest streak within a sex series
        def streak(series):
            best = cur = 0; prev = None
            for k in series:
                if k is None or (isinstance(k, float) and math.isnan(k)):
                    cur = 0; prev = None; continue
                k = str(k)
                if k == prev:
                    cur += 1
                else:
                    cur = 1; prev = k
                best = max(best, cur)
            return best
        st_m = streak(sub["male_key"].tolist()); st_f = streak(sub["female_key"].tolist())
        conc.append({"slug": slug, "country": sub["country"].iloc[0], "saturdays": len(sub), "wins": tot, "keys": len(wins), "top1": float(shares[0]), "top5": float(shares[:5].sum()), "hhi": float((shares ** 2).sum()), "streak": max(st_m, st_f), "mean_finishers": float(sub["finishers"].mean())})
    cdf = pd.DataFrame(conc)
    total_keys = len(key_events)
    multi_keys = sum(1 for k, s in key_events.items() if len(s) >= 2)
    if len(cdf):
        sp_field = stats.spearmanr(cdf["top1"], cdf["mean_finishers"])
        sp_age = stats.spearmanr(cdf["top1"], cdf["saturdays"])
        q_field = cdf["mean_finishers"].quantile([0.25, 0.75]).tolist()
        low = cdf[cdf["mean_finishers"] <= q_field[0]]; high = cdf[cdf["mean_finishers"] >= q_field[1]]
        rq10 = {
            "events": int(len(cdf)),
            "top1_median_pct": rnd(100 * cdf["top1"].median(), 1),
            "top1_p10_pct": rnd(100 * cdf["top1"].quantile(0.1), 1),
            "top1_p90_pct": rnd(100 * cdf["top1"].quantile(0.9), 1),
            "top5_median_pct": rnd(100 * cdf["top5"].median(), 1),
            "hhi_median": rnd(cdf["hhi"].median(), 4),
            "streak_median": rnd(cdf["streak"].median(), 1),
            "streak_max": int(cdf["streak"].max()),
            "rho_top1_field": rnd(sp_field.statistic, 3), "p_top1_field": float(sp_field.pvalue),
            "rho_top1_age": rnd(sp_age.statistic, 3), "p_top1_age": float(sp_age.pvalue),
            "top1_small_field_pct": rnd(100 * low["top1"].median(), 1),
            "top1_large_field_pct": rnd(100 * high["top1"].median(), 1),
            "distinct_winning_keys": int(total_keys),
            "keys_winning_at_two_or_more_events": int(multi_keys),
            "multi_event_share_pct": rnd(100 * multi_keys / total_keys, 2) if total_keys else None,
            "keys_with_multiplicity_single_check": "upper bound: salted names can collide; no name-frequency correction available in this release",
        }
        # winning time vs field size (order statistics)
        rq10["winning_time_vs_field"] = {}
        for defn in ("male", "female"):
            sub = w10.dropna(subset=[f"{defn}_secs", "finishers"])
            if len(sub) > 100:
                rho = stats.spearmanr(sub[f"{defn}_secs"], sub["finishers"])
                rq10["winning_time_vs_field"][defn] = {"rho": rnd(rho.statistic, 3), "p": float(rho.pvalue), "n": int(len(sub))}
    else:
        rq10 = {"error": "no events"}
    results["rq10"] = rq10

    # ---------------- RQ11: long-run trends ----------------
    print("RQ11 ...", flush=True)
    rq11 = {}
    s2 = scope.dropna(subset=["log_finishers"]).copy()
    # Within one event, calendar year and event age rise together, so event FE
    # cannot separate a period effect from maturation.  Primary estimates use
    # established events only (at least 2 years since the first held Saturday);
    # all weeks are reported beside them and labelled as mixed with launch growth.
    s2_est = s2[s2["age_years"] >= 2.0].copy()

    def trend(df, outcome, unit):
        m = fe_ols(df, outcome, ["year_c"], absorb="slug", dummies=("woy",), cluster="slug")
        c = m["coef"]["year_c"]
        exp_ = (lambda b: 100.0 * (math.exp(b) - 1.0)) if unit == "pct" else (lambda b: b)
        out = {"per_year": rnd(exp_(c["beta"]), 2), "ci_low": rnd(exp_(c["ci_low"]), 2), "ci_high": rnd(exp_(c["ci_high"]), 2), "p": c["p"], "n": m["n"], "events": m["events"], "unit": unit}
        if unit == "pct":
            out["pct_10y"] = rnd(100 * (math.exp(c["beta"] * 10) - 1), 1)
        return out

    rq11["finishers_trend_all"] = trend(s2, "log_finishers", "pct")
    rq11["finishers_trend"] = trend(s2_est, "log_finishers", "pct")
    rq11["finishers_trend"]["note"] = "established events only (at least 2 years since the first held Saturday); event FE, week-of-year FE; cluster by event"
    my = fe_ols(s2_est, "log_finishers", [], absorb="slug", dummies=("year", "woy"), cluster="slug")
    by_year = {}
    for y in sorted(int(v) for v in s2_est["year"].unique()):
        key = f"year_{y}"
        if key in my["coef"]:
            cy = my["coef"][key]
            by_year[y] = {"pct_vs_base": rnd(100 * (math.exp(cy["beta"]) - 1), 1), "ci_low_pct": rnd(100 * (math.exp(cy["ci_low"]) - 1), 1), "ci_high_pct": rnd(100 * (math.exp(cy["ci_high"]) - 1), 1)}
        else:
            by_year[y] = {"pct_vs_base": 0.0, "ci_low_pct": 0.0, "ci_high_pct": 0.0, "base_year": True}
    rq11["finishers_by_year"] = by_year
    rq11["finishers_by_year_base_year"] = int(min(by_year))
    rq11["n_events_by_year"] = {int(y): int(v) for y, v in scope.groupby("year")["slug"].nunique().items()}
    rq11["n_established_events_by_year"] = {int(y): int(v) for y, v in s2_est.groupby("year")["slug"].nunique().items()}
    rq11["established_events"] = int(s2_est["slug"].nunique())
    for sex in ("male", "female"):
        sub = scope.dropna(subset=[f"{sex}_secs"]).copy()
        rq11[f"{sex}_trend_all"] = trend(sub, f"{sex}_secs", "secs")
        rq11[f"{sex}_trend"] = trend(sub[sub["age_years"] >= 2.0], f"{sex}_secs", "secs")
    # sex gap
    gap = scope.dropna(subset=["male_secs", "female_secs"]).copy()
    gap["gap"] = gap["female_secs"] - gap["male_secs"]
    rq11["sex_gap"] = {"median_secs": rnd(float(gap["gap"].median()), 0), "mean_secs": rnd(float(gap["gap"].mean()), 1), "n": int(len(gap))}
    mg = fe_ols(gap[gap["age_years"] >= 2.0], "gap", ["year_c"], absorb="slug", dummies=("woy",), cluster="slug")
    if mg and "year_c" in mg["coef"]:
        cg = mg["coef"]["year_c"]
        rq11["sex_gap_trend_secs_per_year"] = {"beta": cg["beta"], "ci_low": cg["ci_low"], "ci_high": cg["ci_high"], "p": cg["p"], "n": mg["n"]}
    byc = gap.groupby("country")["gap"].agg(["median", "count"]).sort_values("count", ascending=False)
    rq11["sex_gap_by_country"] = {str(k): {"median_secs": rnd(v["median"], 0), "weeks": int(v["count"])} for k, v in byc.iterrows() if v["count"] >= 500}
    results["rq11"] = rq11

    # ---------------- RQ4: course terrain (between events) ----------------
    print("RQ4 ...", flush=True)
    rq4 = {"status": "between-event, winning times and field size only"}
    if COURSES.exists():
        cj = json.loads(COURSES.read_text())
        courses = pd.DataFrame(cj.get("courses", []))
        valid = courses[courses["valid"] == True].copy() if len(courses) else pd.DataFrame()
        rq4["courses_measured"] = int(len(courses))
        rq4["courses_valid"] = int(len(valid))
        if len(valid):
            evs = scope.dropna(subset=["log_finishers"]).groupby("slug").agg(mean_finishers=("finishers", "mean"), mean_log=("log_finishers", "mean"), male_secs=("male_secs", "mean"), female_secs=("female_secs", "mean"), weeks=("date", "count")).reset_index()
            cm = valid.merge(evs, on="slug", how="inner")
            rq4["matched_events"] = int(len(cm))
            if len(cm) >= 20:
                cm["log_field"] = np.log(cm["mean_finishers"])
                cm["climb_sd"] = cm["climb_per_km"].std()
                cm["corners_sd"] = cm["corners_per_km"].std()
                rq4["summary"] = {
                    "climb_per_km_median": rnd(float(valid["climb_per_km"].median()), 1),
                    "climb_per_km_p10": rnd(float(valid["climb_per_km"].quantile(0.1)), 1),
                    "climb_per_km_p90": rnd(float(valid["climb_per_km"].quantile(0.9)), 1),
                    "corners_per_km_median": rnd(float(valid["corners_per_km"].median()), 1),
                    "corners_per_km_p10": rnd(float(valid["corners_per_km"].quantile(0.1)), 1),
                    "corners_per_km_p90": rnd(float(valid["corners_per_km"].quantile(0.9)), 1),
                    "length_m_median": rnd(float(valid["length_m"].median()), 0),
                }
                rq4["models"] = {}
                for outcome, label in [("male_secs", "winning time, men (s)"), ("female_secs", "winning time, women (s)"), ("mean_log", "mean log finishers")]:
                    sub = cm.dropna(subset=[outcome, "climb_per_km", "corners_per_km", "mean_finishers"])
                    sub = sub[sub["weeks"] >= 20]
                    if len(sub) < 20:
                        continue
                    m = ols_robust(sub, outcome, ["climb_per_km", "corners_per_km", "log_field"], dummies=("country",))
                    if not m:
                        continue
                    est = {"n": m["n"], "label": label}
                    for v, sdkey in [("climb_per_km", "climb_sd"), ("corners_per_km", "corners_sd")]:
                        c = m["coef"][v]
                        sd = float(sub[v].std())
                        est[v] = {"beta_per_unit": c["beta"], "se_per_unit": c["se"], "p": c["p"], "ci_low_unit": c["ci_low"], "ci_high_unit": c["ci_high"], "beta_per_sd": rnd(c["beta"] * sd, 2), "ci_low_sd": rnd(c["ci_low"] * sd, 2), "ci_high_sd": rnd(c["ci_high"] * sd, 2)}
                    c = m["coef"]["log_field"]
                    est["log_field"] = {"beta": c["beta"], "se": c["se"], "p": c["p"]}
                    rq4["models"][outcome] = est
                # sensitivity corner thresholds at 30 and 60 degrees
                rq4["corner_sensitivity"] = {}
                for thr, col in [(30, "corners_per_km_30"), (60, "corners_per_km_60")]:
                    sub = cm.dropna(subset=["male_secs", col, "climb_per_km"]).copy()
                    sub = sub[sub["weeks"] >= 20]
                    sub["log_field"] = np.log(sub["mean_finishers"])
                    m = ols_robust(sub, "male_secs", [col, "climb_per_km", "log_field"], dummies=("country",))
                    if m and col in m["coef"]:
                        c = m["coef"][col]
                        rq4["corner_sensitivity"][f"threshold_{thr}"] = {"beta_per_unit": c["beta"], "p": c["p"], "median_per_km": rnd(float(sub[col].median()), 1), "sd": rnd(float(sub[col].std()), 2)}
                # route source limitation
                rq4["caveat"] = "event-drawn route lines from Google My Maps (not a survey), SRTM 30 m elevation, winning times only; median times need the full-results release"
    results["rq4"] = rq4

    # ---------------- RQ9: post-2021 description ----------------
    print("RQ9 ...", flush=True)
    post = panel[panel["date"] >= pd.Timestamp("2021-07-24")].copy()
    rq9 = {"events_with_post_restart_rows": int(post["slug"].nunique()), "rows": int(len(post)), "last_date": str(panel["date"].max().date())}
    ratio = []
    for slug, sub in post.groupby("slug"):
        base = panel[(panel["slug"] == slug) & (panel["date"] >= pd.Timestamp("2019-01-01")) & (panel["date"] < pd.Timestamp("2020-03-01"))]
        if len(base) >= 5 and len(sub) >= 5:
            ratio.append({"slug": slug, "base": float(base["finishers"].mean()), "post": float(sub["finishers"].mean()), "ratio": float(sub["finishers"].mean() / base["finishers"].mean()), "n_post": int(len(sub))})
    if ratio:
        rdf = pd.DataFrame(ratio)
        rq9["events_with_baseline"] = int(len(rdf))
        rq9["median_ratio_post_vs_2019"] = rnd(float(rdf["ratio"].median()), 3)
        rq9["median_base_finishers"] = rnd(float(rdf["base"].median()), 1)
        rq9["median_post_finishers"] = rnd(float(rdf["post"].median()), 1)
        rq9["share_below_baseline_pct"] = rnd(100 * float((rdf["ratio"] < 1).mean()), 1)
        rq9["events_covered_share_pct"] = rnd(100 * post["slug"].nunique() / panel["slug"].nunique(), 1)
        rq9["by_last_year"] = {int(y): int(n) for y, n in panel[panel["date"] >= pd.Timestamp("2021-07-24")].groupby(panel["date"].dt.year)["slug"].nunique().items()}
    results["rq9"] = rq9

    # ---------------- Table 2: sample by country ----------------
    main_countries = scope["country"].value_counts()
    keep_countries = [c for c, n in main_countries.items() if n >= 10]
    rows_t2 = []
    for c in keep_countries + ["__other__"]:
        sub = scope[scope["country"] == c] if c != "__other__" else scope[~scope["country"].isin(keep_countries)]
        if sub.empty:
            continue
        ev_med = sub.dropna(subset=["finishers"]).groupby("slug")["finishers"].median()
        male_med = sub.dropna(subset=["male_secs"]).groupby("slug")["male_secs"].median()
        fem_med = sub.dropna(subset=["female_secs"]).groupby("slug")["female_secs"].median()
        rows_t2.append({
            "country": "Other countries" if c == "__other__" else c,
            "events": int(sub["slug"].nunique()),
            "saturdays": int(len(sub)),
            "weeks_median": rnd(float(sub.groupby("slug").size().median()), 0),
            "first_year": int(sub["year"].min()),
            "last_year": int(sub["year"].max()),
            "median_finishers": rnd(float(ev_med.median()), 0) if len(ev_med) else None,
            "median_male_secs": rnd(float(male_med.median()), 0) if len(male_med) else None,
            "median_female_secs": rnd(float(fem_med.median()), 0) if len(fem_med) else None,
            "weather_rows_pct": rnd(100 * float(sub["temp_mean"].notna().mean()), 1),
            "unrecorded_pct": rnd(100 * float(miss[miss["country"] == sub["country"].iloc[0]]["unrecorded"].mean()), 1) if c != "__other__" else rnd(100 * float(miss[~miss["country"].isin(keep_countries)]["unrecorded"].mean()), 1),
        })
    ev_med = scope.dropna(subset=["finishers"]).groupby("slug")["finishers"].median()
    male_med = scope.dropna(subset=["male_secs"]).groupby("slug")["male_secs"].median()
    fem_med = scope.dropna(subset=["female_secs"]).groupby("slug")["female_secs"].median()
    rows_t2.append({
        "country": "Total",
        "events": int(scope["slug"].nunique()),
        "saturdays": int(len(scope)),
        "weeks_median": rnd(float(scope.groupby("slug").size().median()), 0),
        "first_year": int(scope["year"].min()),
        "last_year": int(scope["year"].max()),
        "median_finishers": rnd(float(ev_med.median()), 0),
        "median_male_secs": rnd(float(male_med.median()), 0),
        "median_female_secs": rnd(float(fem_med.median()), 0),
        "weather_rows_pct": rnd(100 * float(scope["temp_mean"].notna().mean()), 1),
        "unrecorded_pct": rnd(100 * float(miss["unrecorded"].mean()), 1),
    })
    results["table2"] = rows_t2

    # hits per 1,000 rows: provenance
    results["provenance"] = {
        "rows_total": int(len(panel)),
        "rows_with_content_hash": int(panel["content_hash"].notna().sum()) if "content_hash" in panel else None,
        "rows_with_replay_url_pct": None,
        "parser_version": "history-1.1",
        "note": "content hash present when the parser version 1.1 parse wrote the row; provenance backfill is separate (STATUS.md)",
    }

    # ---------------- weather validation (NASA POWER vs ERA5 and Meteostat stations) ----------------
    validation_path = OUT / "weather_validation.json"
    if validation_path.exists():
        wv = json.loads(validation_path.read_text())
        if wv.get("sample", {}).get("events") and wv.get("nasa_vs_station"):
            results["weather_validation"] = wv
        else:
            print("WARNING: weather_validation.json lacks sample/nasa_vs_station; skipped", flush=True)

    # ---------------- not estimated ----------------
    results["not_estimated"] = {
        "rq6_place": "not estimated in this version: the history backbone carries no composition outcomes (female share, first-timer share) and no within-country deprivation index; the full-results release and place joins are pending",
        "rq12_variable_soup": "not estimated in this version: the place joins cover the 398-event v1 census sample, not the 2,430-event frame",
        "rq3_median": "median finish times not estimated: they need the whole-frame full-results release (Phase 1b sweep in progress); winning times come from the history pages",
        "era5_vs_station": "not run: Open-Meteo archive API answered HTTP 429 (daily request limit of the shared address) at the join and again at validation; the NASA POWER weather used in the models is validated against Meteostat station records at 50 events instead",
        "era5_hourly": "hourly ERA5 at the 09:00 start time not fetched; weather values are daily",
    }

    (OUT / "results.json").write_text(json.dumps(results, indent=1, default=str))
    panel.to_parquet(OUT / "panel.parquet", index=False)
    miss.to_parquet(OUT / "missing.parquet", index=False)
    print(f"wrote {OUT/'results.json'} and panel.parquet ({time.time()-started:.0f}s)", flush=True)

    # quick console summary
    print("RQ1 single:", {k: (v["pct_per_sd"], v["q"]) for k, v in rq1["single"].items()})
    print("RQ1 full:", {k: (v["pct_per_sd"], v["p"]) for k, v in rq1["full"].items()})
    print("RQ2:", rq2["unrecorded"], "of", rq2["saturdays_total"], "single:", {k: (v["beta_pp"], v["q"]) for k, v in rq2["single"].items()})
    print("RQ3 male:", {k: (v["beta"], v["q"]) for k, v in rq3["single"]["male"].items()})
    print("RQ7:", {k: (v["country_pct"], v["event_within_country_pct"], v["year_week_pct"], v["residual_pct"]) for k, v in rq7.items()})
    print("RQ11:", rq11.get("finishers_trend"))
    print("RQ9:", {k: v for k, v in rq9.items() if not isinstance(v, dict)})
    return 0


if __name__ == "__main__":
    sys.exit(main())
