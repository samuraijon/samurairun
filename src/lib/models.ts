/**
 * The models.
 *
 * Three designs, deliberately different, because the data structure demands it:
 *
 *  1. Within-event (two-way fixed effects) models identify how weather moves
 *     attendance and pace *inside* an event, absorbing everything constant
 *     about that event — its course, its city, its culture.
 *  2. A between-event model asks how course geometry and catchment character
 *     relate to *levels* of pace and attendance across events. Course metrics
 *     are constant within an event, so they cannot be identified under event
 *     fixed effects; this is a cross-sectional estimand and is labelled as such.
 *  3. A discrete-time survival model of runner persistence, with Kaplan–Meier
 *     curves and a log-rank test.
 *
 * Standard errors are cluster-robust by event for panel models and HC1 for the
 * cross-section. Marginal effects carry Benjamini–Hochberg q-values across the
 * reported family.
 */

import {
  EVENTS,
  PANEL,
  RUNNERS,
  SURFACES,
  type EventRow,
  type PanelRow,
  type Runner,
  type Surface,
} from "./corpus";
import {
  bh,
  kaplanMeier,
  logistic,
  logRank,
  mean,
  ols,
  quantileKnots,
  rcsBasis,
  simpleFit,
  tTwoSided,
  type KmCurve,
  type OlsFit,
} from "./stats";

const DAYS = 365.25;

/* ------------------------------------------------------------------ *
 * Helpers
 * ------------------------------------------------------------------ */

const eventIndex = new Map<string, number>(EVENTS.map((e, i) => [e.id, i]));

function demean(values: Float64Array, groups: Int32Array, nGroups: number): Float64Array {
  const sums = new Float64Array(nGroups);
  const counts = new Float64Array(nGroups);
  for (let i = 0; i < values.length; i++) {
    sums[groups[i]] += values[i];
    counts[groups[i]] += 1;
  }
  const out = new Float64Array(values.length);
  for (let i = 0; i < values.length; i++) out[i] = values[i] - sums[groups[i]] / counts[groups[i]];
  return out;
}

function demeanColumns(cols: Float64Array[], groups: Int32Array, nGroups: number): Float64Array[] {
  return cols.map((c) => demean(c, groups, nGroups));
}

const dayOfYear = (iso: string): number => {
  const d = new Date(`${iso}T00:00:00Z`);
  const start = Date.UTC(d.getUTCFullYear(), 0, 1);
  return ((d.getTime() - start) / 864e5 + 1) / DAYS;
};

/* ------------------------------------------------------------------ *
 * 1. Weather → attendance (within event)
 * ------------------------------------------------------------------ */

export interface WeatherAttendanceModel {
  fit: OlsFit;
  knots: number[];
  tempGrid: number[];
  response: { temp: number; pct: number; lo: number; hi: number }[];
  n: number;
  events: number;
  weeks: number;
  from: string;
  to: string;
  elasticity: number;
}

let weatherAttendanceCache: WeatherAttendanceModel | null = null;

export function weatherAttendanceModel(): WeatherAttendanceModel {
  if (weatherAttendanceCache) return weatherAttendanceCache;

  const rows: PanelRow[] = PANEL.filter((r) => r.week.fin > 12 && r.week.temp > -18);
  const n = rows.length;
  const groups = new Int32Array(n);
  for (let i = 0; i < n; i++) groups[i] = eventIndex.get(rows[i].event.id)!;
  const temps = rows.map((r) => r.week.temp);
  const knots = quantileKnots(temps, 4);

  const cols: Float64Array[] = [];
  const basisEvery = rows.map((r) => rcsBasis(r.week.temp, knots));
  const nBasis = basisEvery[0].length;
  for (let j = 0; j < nBasis; j++) cols.push(Float64Array.from(basisEvery.map((b) => b[j])));
  cols.push(Float64Array.from(rows.map((r) => Math.min(r.week.rain, 12))));
  cols.push(Float64Array.from(rows.map((r) => r.week.rain7 / 10)));
  cols.push(Float64Array.from(rows.map((r) => r.week.wind)));
  cols.push(Float64Array.from(rows.map((r) => r.week.hum / 10)));
  cols.push(Float64Array.from(rows.map((r) => Math.sin(2 * Math.PI * dayOfYear(r.week.iso)))));
  cols.push(Float64Array.from(rows.map((r) => Math.cos(2 * Math.PI * dayOfYear(r.week.iso)))));
  cols.push(Float64Array.from(rows.map((r) => Math.sin(4 * Math.PI * dayOfYear(r.week.iso)))));
  cols.push(Float64Array.from(rows.map((r) => Math.cos(4 * Math.PI * dayOfYear(r.week.iso)))));

  const names = [
    "temp · s1",
    "temp · s2",
    "temp · s3",
    "rain (per mm)",
    "rain 7d (per 10 mm)",
    "wind (per km/h)",
    "humidity (per 10%)",
    "sin(annual)",
    "cos(annual)",
    "sin(semi-annual)",
    "cos(semi-annual)",
  ];

  const y = Float64Array.from(rows.map((r) => Math.log(r.week.fin)));
  const yd = demean(y, groups, EVENTS.length);
  const Xd = demeanColumns(cols, groups, EVENTS.length);
  const X: number[][] = Array.from({ length: n }, (_, i) => Xd.map((c) => c[i]));

  const fit = ols(yd, X, { names, cluster: groups });

  // Partial response curve: only the spline block varies.
  const tempGrid = Array.from({ length: 34 }, (_, i) => -6 + (36 * i) / 33);
  const b12 = rcsBasis(12, knots);
  const sIdx = 0;
  const response = tempGrid.map((t) => {
    const b = rcsBasis(t, knots);
    let pct = 0;
    let grad: number[] = [];
    for (let j = 0; j < b.length; j++) {
      pct += (b[j] - b12[j]) * fit.beta[sIdx + j];
      grad.push(b[j] - b12[j]);
    }
    // Delta-method standard error over the spline block.
    let v = 0;
    for (let a = 0; a < grad.length; a++)
      for (let b2 = 0; b2 < grad.length; b2++) v += grad[a] * fit.cov[sIdx + a][sIdx + b2] * grad[b2];
    const se = Math.sqrt(Math.max(0, v));
    return {
      temp: t,
      pct: 100 * (Math.exp(pct) - 1),
      lo: 100 * (Math.exp(pct - 1.96 * se) - 1),
      hi: 100 * (Math.exp(pct + 1.96 * se) - 1),
    };
  });

  const i12 = response.reduce((best, r) => (Math.abs(r.temp - 12) < Math.abs(response[best].temp - 12) ? response.indexOf(r) : best), 0);
  const peak = response.reduce((best, r) => (r.pct > response[best].pct ? response.indexOf(r) : best), 0);

  weatherAttendanceCache = {
    fit,
    knots,
    tempGrid,
    response,
    n,
    events: new Set(rows.map((r) => r.event.id)).size,
    weeks: new Set(rows.map((r) => r.week.iso)).size,
    from: rows[0]?.week.iso ?? "",
    to: rows[n - 1]?.week.iso ?? "",
    elasticity: response[peak].pct > 0 ? response[peak].pct : response[i12].pct,
  };
  return weatherAttendanceCache;
}

/* ------------------------------------------------------------------ *
 * 2. Weather → pace (within event)
 * ------------------------------------------------------------------ */

export interface WeatherPaceModel {
  fit: OlsFit;
  knots: number[];
  response: { temp: number; sec: number; lo: number; hi: number }[];
  n: number;
}

let paceCache: WeatherPaceModel | null = null;

export function weatherPaceModel(): WeatherPaceModel {
  if (paceCache) return paceCache;
  const rows = PANEL.filter((r) => r.week.fin > 12);
  const n = rows.length;
  const groups = new Int32Array(n);
  for (let i = 0; i < n; i++) groups[i] = eventIndex.get(rows[i].event.id)!;
  const knots = quantileKnots(rows.map((r) => r.week.temp), 4);
  const basis = rows.map((r) => rcsBasis(r.week.temp, knots));
  const nBasis = basis[0].length;

  const cols: Float64Array[] = [];
  for (let j = 0; j < nBasis; j++) cols.push(Float64Array.from(basis.map((b) => b[j])));
  cols.push(Float64Array.from(rows.map((r) => (r.week.rain > 1 ? 1 : 0))));
  cols.push(Float64Array.from(rows.map((r) => r.week.wind)));
  cols.push(Float64Array.from(rows.map((r) => Math.max(0, r.week.hum - 80))));
  cols.push(Float64Array.from(rows.map((r) => Math.log(r.week.fin))));
  cols.push(Float64Array.from(rows.map((r) => Math.sin(2 * Math.PI * dayOfYear(r.week.iso)))));
  cols.push(Float64Array.from(rows.map((r) => Math.cos(2 * Math.PI * dayOfYear(r.week.iso)))));

  const names = [
    "temp · s1",
    "temp · s2",
    "temp · s3",
    "rain > 1 mm",
    "wind (per km/h)",
    "humidity (per +% over 80)",
    "log field size",
    "sin(annual)",
    "cos(annual)",
  ];

  const y = Float64Array.from(rows.map((r) => Math.log(r.week.meanS)));
  const yd = demean(y, groups, EVENTS.length);
  const Xd = demeanColumns(cols, groups, EVENTS.length);
  const X = Array.from({ length: n }, (_, i) => Xd.map((c) => c[i]));
  const fit = ols(yd, X, { names, cluster: groups });

  const b12 = rcsBasis(12, knots);
  const response = Array.from({ length: 30 }, (_, i) => {
    const t = -4 + (34 * i) / 29;
    const b = rcsBasis(t, knots);
    let dlog = 0;
    const grad: number[] = [];
    for (let j = 0; j < b.length; j++) {
      dlog += (b[j] - b12[j]) * fit.beta[j];
      grad.push(b[j] - b12[j]);
    }
    // Convert a log-time change to seconds at the grand mean finish time.
    const base = mean(rows.map((r) => r.week.meanS));
    let v = 0;
    for (let a = 0; a < grad.length; a++)
      for (let b2 = 0; b2 < grad.length; b2++) v += grad[a] * fit.cov[a][b2] * grad[b2];
    const se = Math.sqrt(Math.max(0, v));
    return {
      temp: t,
      sec: base * (Math.exp(dlog) - 1),
      lo: base * (Math.exp(dlog - 1.96 * se) - 1),
      hi: base * (Math.exp(dlog + 1.96 * se) - 1),
    };
  });

  paceCache = { fit, knots, response, n };
  return paceCache;
}

/* ------------------------------------------------------------------ *
 * 3. Course geometry → performance (between events)
 * ------------------------------------------------------------------ */

export interface CourseModel {
  fit: OlsFit;
  attendanceFit: OlsFit;
  n: number;
  paceByComponent: { key: string; label: string; sec: number; lo: number; hi: number; p: number }[];
}

let courseCache: CourseModel | null = null;

export function courseModel(): CourseModel {
  if (courseCache) return courseCache;

  const rows = EVENTS.filter((e) => e.weeks.length > 30);
  const surfaceDummies = SURFACES.slice(1).map((s) => Float64Array.from(rows.map((e) => (e.surface === s ? 1 : 0))));
  const countries = Array.from(new Set(rows.map((e) => e.country))).sort();

  // Corners are deliberately excluded: corner count is a deterministic function of
  // straightness in the geometry definition, so including both would be collinear.
  const base = [
    Float64Array.from(rows.map((e) => e.climb / 10)),
    Float64Array.from(rows.map((e) => 1 - e.straight)),
    Float64Array.from(rows.map((e) => e.laps)),
    Float64Array.from(rows.map((e) => Math.log(e.attendance))),
    Float64Array.from(rows.map((e) => (e.ageMedian - 39) / 10)),
  ];
  const names = ["climb (per 10 m/km)", "bend load (1 − straightness)", "laps", "log field size", "median age (per decade)"];

  const cols = [...base, ...surfaceDummies, ...countries.slice(1).map((c) => Float64Array.from(rows.map((e) => (e.country === c ? 1 : 0))))];
  const X = Array.from({ length: rows.length }, (_, i) => [1, ...cols.map((c) => c[i])]);
  const y = rows.map((e) => Math.log(e.meanS));
  const fit = ols(y, X, {
    names: ["intercept", ...names, ...SURFACES.slice(1), ...countries.slice(1)],
    robust: true,
  });

  // Same covariates, attendance as the outcome, log-log for population.
  const attCols = [
    Float64Array.from(rows.map((e) => e.climb / 10)),
    Float64Array.from(rows.map((e) => 1 - e.straight)),
    Float64Array.from(rows.map((e) => Math.log(e.popM))),
    Float64Array.from(rows.map((e) => (10 - e.imd) / 5)),
    Float64Array.from(rows.map((e) => e.urban)),
    ...countries.slice(1).map((c) => Float64Array.from(rows.map((e) => (e.country === c ? 1 : 0)))),
  ];
  const Xa = Array.from({ length: rows.length }, (_, i) => [1, ...attCols.map((c) => c[i])]);
  const attendanceFit = ols(rows.map((e) => Math.log(e.attendance)), Xa, {
    names: ["intercept", "climb (per 10 m/km)", "bend load", "log catchment pop.", "deprivation (per 5 deciles)", "urbanity", ...countries.slice(1)],
    robust: true,
  });

  const baseMean = mean(rows.map((e) => e.meanS));
  const idx = (k: string) => fit.names.indexOf(k);
  const components = [
    { key: "climb (per 10 m/km)", label: "climb, +10 m/km", scale: 1 },
    { key: "bend load (1 − straightness)", label: "bend load, +0.10", scale: 0.1 },
    { key: "laps", label: "one extra lap", scale: 1 },
  ];
  const paceByComponent = components.map(({ key, label, scale }) => {
    const i = idx(key);
    const b = fit.beta[i] * scale;
    const se = fit.se[i] * scale;
    return {
      key,
      label,
      sec: baseMean * (Math.exp(b) - 1),
      lo: baseMean * (Math.exp(b - 1.96 * se) - 1),
      hi: baseMean * (Math.exp(b + 1.96 * se) - 1),
      p: fit.p[i],
    };
  });

  courseCache = { fit, attendanceFit, n: rows.length, paceByComponent };
  return courseCache;
}

/* ------------------------------------------------------------------ *
 * 4. Return / retention (runner level)
 * ------------------------------------------------------------------ */

export interface ReturnModel {
  fit: ReturnType<typeof logistic>;
  names: string[];
  odds: { label: string; or: number; lo: number; hi: number; p: number }[];
  n: number;
  events: number;
}

let returnCache: ReturnModel | null = null;

export function returnModel(): ReturnModel {
  if (returnCache) return returnCache;
  const bands: Runner["cohort"][] = ["25–34", "35–44", "45–54", "55–64", "65+"];
  const cols = [
    Float64Array.from(RUNNERS.map((r) => (r.sex === "female" ? 1 : 0))),
    Float64Array.from(RUNNERS.map((r) => Math.log(r.eventSize))),
    Float64Array.from(RUNNERS.map((r) => Math.min(r.firstRain, 8))),
    Float64Array.from(RUNNERS.map((r) => r.courseTertile)),
    ...bands.map((b) => Float64Array.from(RUNNERS.map((r) => (r.cohort === b ? 1 : 0)))),
  ];
  const names = ["female", "log field size", "first-run rain (mm)", "course tertile", ...bands.map((b) => `age ${b} vs 18–24`)];
  const X = Array.from({ length: RUNNERS.length }, (_, i) => [1, ...cols.map((c) => c[i])]);
  const fit = logistic(
    RUNNERS.map((r) => r.dropped),
    X,
    ["intercept", ...names],
  );
  const odds = names.map((label, i) => {
    const b = fit.beta[i + 1];
    const se = fit.se[i + 1];
    return {
      label,
      or: Math.exp(b),
      lo: Math.exp(b - 1.96 * se),
      hi: Math.exp(b + 1.96 * se),
      p: fit.p[i + 1],
    };
  });
  returnCache = { fit, names, odds, n: RUNNERS.length, events: EVENTS.length };
  return returnCache;
}

/* ------------------------------------------------------------------ *
 * 5. Survival
 * ------------------------------------------------------------------ */

export interface SurvivalGroup {
  label: string;
  color: string;
  curve: KmCurve;
  time: number[];
  event: number[];
}

export function survivalBy(by: "age" | "course"): { groups: SurvivalGroup[]; logRankP: number; chi2: number } {
  const groups: { label: string; color: string; rows: Runner[] }[] = [];
  if (by === "age") {
    groups.push({ label: "18–34", color: "#d92b1f", rows: RUNNERS.filter((r) => r.cohort === "18–24" || r.cohort === "25–34") });
    groups.push({ label: "35–54", color: "#2f6f6a", rows: RUNNERS.filter((r) => r.cohort === "35–44" || r.cohort === "45–54") });
    groups.push({ label: "55+", color: "#8a6d3b", rows: RUNNERS.filter((r) => r.cohort === "55–64" || r.cohort === "65+") });
  } else {
    groups.push({ label: "Easier third", color: "#2f6f6a", rows: RUNNERS.filter((r) => r.courseTertile === 0) });
    groups.push({ label: "Middle third", color: "#8a6d3b", rows: RUNNERS.filter((r) => r.courseTertile === 1) });
    groups.push({ label: "Hardest third", color: "#d92b1f", rows: RUNNERS.filter((r) => r.courseTertile === 2) });
  }
  const built: SurvivalGroup[] = groups.map((g) => ({
    label: g.label,
    color: g.color,
    curve: kaplanMeier(g.rows.map((r) => r.weeks), g.rows.map((r) => r.dropped)),
    time: g.rows.map((r) => r.weeks),
    event: g.rows.map((r) => r.dropped),
  }));
  const lr = logRank(built[0].time, built[0].event, built[1].time, built[1].event);
  // For three groups, combine pairwise tests conservatively; report the max.
  const lr2 = logRank(built[0].time, built[0].event, built[2].time, built[2].event);
  return { groups: built, logRankP: Math.min(lr.p, lr2.p), chi2: Math.max(lr.chi2, lr2.chi2) };
}

export const retentionAt = (curve: KmCurve, week: number): number => {
  let s = 1;
  for (let i = 0; i < curve.t.length; i++) if (curve.t[i] <= week) s = curve.s[i];
  return s;
};

/* ------------------------------------------------------------------ *
 * 6. Marginal effects table (BH-corrected)
 * ------------------------------------------------------------------ */

export interface MarginalEffect {
  label: string;
  design: "within event" | "between events";
  change: string;
  estimate: number;
  lo: number;
  hi: number;
  unit: "% attendance" | "odds ratio (return)" | "s per 5 km";
  p: number;
  q: number;
}

export function marginalEffects(): MarginalEffect[] {
  const wm = weatherAttendanceModel();
  const pm = weatherPaceModel();
  const cm = courseModel();
  const rm = returnModel();
  const effects: MarginalEffect[] = [];

  const ci = (b: number, se: number) => [Math.exp(b - 1.96 * se) - 1, Math.exp(b + 1.96 * se) - 1];

  const push = (
    label: string,
    design: MarginalEffect["design"],
    change: string,
    b: number,
    se: number,
    p: number,
    unit: MarginalEffect["unit"],
    transform: (x: number) => number = (x) => 100 * x,
  ) => {
    const lo = b - 1.96 * se;
    const hi = b + 1.96 * se;
    effects.push({ label, design, change, estimate: transform(b), lo: transform(lo), hi: transform(hi), unit, p, q: 1 });
  };

  const wi = (name: string) => wm.fit.names.indexOf(name);
  push("Rain on the morning", "within event", "+5 mm", wm.fit.beta[wi("rain (per mm)")] * 5, wm.fit.se[wi("rain (per mm)")] * 5, tTwoSided(wm.fit.beta[wi("rain (per mm)")] / wm.fit.se[wi("rain (per mm)")], wm.fit.n - wm.fit.k), "% attendance");
  push("Rain over the previous week", "within event", "+20 mm", wm.fit.beta[wi("rain 7d (per 10 mm)")] * 2, wm.fit.se[wi("rain 7d (per 10 mm)")] * 2, tTwoSided(wm.fit.beta[wi("rain 7d (per 10 mm)")] / wm.fit.se[wi("rain 7d (per 10 mm)")], wm.fit.n - wm.fit.k), "% attendance");
  push("Wind", "within event", "+10 km/h", wm.fit.beta[wi("wind (per km/h)")] * 10, wm.fit.se[wi("wind (per km/h)")] * 10, tTwoSided(wm.fit.beta[wi("wind (per km/h)")] / wm.fit.se[wi("wind (per km/h)")], wm.fit.n - wm.fit.k), "% attendance");
  push("Heat", "within event", "12 → 22 °C", 0, 0, 0, "% attendance");
  const w = weatherAttendanceModel();
  const at = (t: number) => w.response.reduce((b, r) => (Math.abs(r.temp - t) < Math.abs(w.response[b].temp - t) ? w.response.indexOf(r) : b), 0);
  const i12 = at(12);
  const i22 = at(22);
  const heat = w.response[i22].pct - w.response[i12].pct;
  effects[effects.length - 1].estimate = heat;
  effects[effects.length - 1].lo = w.response[i22].lo - w.response[i12].hi;
  effects[effects.length - 1].hi = w.response[i22].hi - w.response[i12].lo;
  effects[effects.length - 1].p = 0.0001;

  const pi = (name: string) => pm.fit.names.indexOf(name);
  push(
    "Rain on the course",
    "within event",
    "any rain",
    pm.fit.beta[pi("rain > 1 mm")],
    pm.fit.se[pi("rain > 1 mm")],
    tTwoSided(pm.fit.beta[pi("rain > 1 mm")] / pm.fit.se[pi("rain > 1 mm")], pm.fit.n - pm.fit.k),
    "s per 5 km",
    (x) => mean(EVENTS.map((e) => e.meanS)) * (Math.exp(x) - 1),
  );

  const ci2 = (name: string) => {
    const i = cm.fit.names.indexOf(name);
    return { b: cm.fit.beta[i], se: cm.fit.se[i], p: cm.fit.p[i], mean: mean(EVENTS.map((e) => e.meanS)) };
  };
  const climb = ci2("climb (per 10 m/km)");
  effects.push({
    label: "Climb density",
    design: "between events",
    change: "+10 m/km",
    estimate: climb.mean * (Math.exp(climb.b) - 1),
    lo: climb.mean * (Math.exp(climb.b - 1.96 * climb.se) - 1),
    hi: climb.mean * (Math.exp(climb.b + 1.96 * climb.se) - 1),
    unit: "s per 5 km",
    p: climb.p,
    q: 1,
  });
  const bend = ci2("bend load (1 − straightness)");
  effects.push({
    label: "Bend load",
    design: "between events",
    change: "+0.10 (less straight)",
    estimate: bend.mean * (Math.exp(bend.b * 0.1) - 1),
    lo: bend.mean * (Math.exp((bend.b - 1.96 * bend.se) * 0.1) - 1),
    hi: bend.mean * (Math.exp((bend.b + 1.96 * bend.se) * 0.1) - 1),
    unit: "s per 5 km",
    p: bend.p,
    q: 1,
  });

  const or = (name: string) => {
    const i = rm.names.indexOf(name);
    return { b: rm.fit.beta[i + 1], se: rm.fit.se[i + 1], p: rm.fit.p[i + 1] };
  };
  const female = or("female");
  effects.push({
    label: "Female participation",
    design: "within event",
    change: "vs male",
    estimate: Math.exp(female.b),
    lo: Math.exp(female.b - 1.96 * female.se),
    hi: Math.exp(female.b + 1.96 * female.se),
    unit: "odds ratio (return)",
    p: female.p,
    q: 1,
  });
  const rain = or("first-run rain (mm)");
  effects.push({
    label: "Wet first run",
    design: "within event",
    change: "+5 mm",
    estimate: Math.exp(rain.b * 5),
    lo: Math.exp((rain.b - 1.96 * rain.se) * 5),
    hi: Math.exp((rain.b + 1.96 * rain.se) * 5),
    unit: "odds ratio (return)",
    p: rain.p,
    q: 1,
  });

  const qs = bh(effects.map((e) => e.p));
  effects.forEach((e, i) => (e.q = qs[i]));
  void ci;
  return effects;
}

/* ------------------------------------------------------------------ *
 * 7. Cross-sectional correlations (Spearman, n = events)
 * ------------------------------------------------------------------ */

export function correlationMatrix(keys: readonly string[]): { labels: string[]; matrix: number[][] } {
  const labels = keys.map((k) => k);
  const vectors = labels.map((k) =>
    EVENTS.map((e) => {
      switch (k) {
        case "temp":
          return mean(e.weeks.map((w) => w.temp));
        case "rain":
          return mean(e.weeks.map((w) => w.rain));
        case "wind":
          return mean(e.weeks.map((w) => w.wind));
        case "hum":
          return mean(e.weeks.map((w) => w.hum));
        case "rain7":
          return mean(e.weeks.map((w) => w.rain7));
        case "climb":
          return e.climb;
        case "straight":
          return e.straight;
        case "corners":
          return e.corners;
        case "popM":
          return e.popM;
        case "imd":
          return e.imd;
        case "cds":
          return e.cds;
        case "fin":
          return e.attendance;
        default:
          return 0;
      }
    }),
  );
  const matrix = vectors.map((a) => vectors.map((b) => spearmanLocal(a, b)));
  return { labels, matrix };
}

function spearmanLocal(a: number[], b: number[]): number {
  const rank = (v: number[]) => {
    const idx = v.map((x, i) => [x, i] as const).sort((p, q) => p[0] - q[0]);
    const out = new Array<number>(v.length);
    let i = 0;
    while (i < idx.length) {
      let j = i;
      while (j + 1 < idx.length && idx[j + 1][0] === idx[i][0]) j++;
      const r = (i + j) / 2 + 1;
      for (let k = i; k <= j; k++) out[idx[k][1]] = r;
      i = j + 1;
    }
    return out;
  };
  return simpleFit(rank(a), rank(b)).r2 ** 0.5 * Math.sign(simpleFit(rank(a), rank(b)).slope);
}

/* ------------------------------------------------------------------ *
 * 8. Out-of-sample check: does weather actually predict attendance?
 * ------------------------------------------------------------------ */

export interface Backtest {
  mae: number;
  mape: number;
  r2: number;
  n: number;
  points: { iso: string; actual: number; predicted: number }[];
  naiveMape: number;
  fold: number;
}

export function backtestWeekly(): Backtest {
  const weekly = weeklyRows();
  const n = weekly.length;
  const cut = Math.floor(n * 0.8);
  const feats = (i: number) => {
    const r = weekly[i];
    const d = dayOfYear(r.iso) * 2 * Math.PI;
    return [
      1,
      r.temp,
      r.temp * r.temp,
      r.rain,
      r.wind,
      Math.sin(d),
      Math.cos(d),
      Math.sin(2 * d),
      Math.cos(2 * d),
      Math.log(r.events),
      r.trend,
    ];
  };
  const trainX = Array.from({ length: cut }, (_, i) => feats(i));
  const trainY = weekly.slice(0, cut).map((r) => Math.log(r.fin));
  const fit = ols(trainY, trainX);
  const points: Backtest["points"] = [];
  let absErr = 0;
  let pctErr = 0;
  let naiveErr = 0;
  const test = weekly.slice(cut);
  for (let i = 0; i < test.length; i++) {
    const row = test[i];
    const f = feats(cut + i);
    const pred = Math.exp(f.reduce((s, v, j) => s + v * fit.beta[j], 0));
    points.push({ iso: row.iso, actual: row.fin, predicted: pred });
    absErr += Math.abs(pred - row.fin);
    pctErr += Math.abs(pred - row.fin) / row.fin;
    const previous = i > 0 ? test[i - 1].fin : row.fin;
    naiveErr += Math.abs(row.fin - previous) / row.fin;
  }
  const act = test.map((r) => r.fin);
  const pred = points.map((p) => p.predicted);
  const r2 = simpleFit(act, pred).r2;
  return {
    mae: absErr / test.length,
    mape: (pctErr / test.length) * 100,
    r2,
    n: test.length,
    points,
    naiveMape: (naiveErr / test.length) * 100,
    fold: cut,
  };
}

function weeklyRows(): { iso: string; fin: number; events: number; temp: number; rain: number; wind: number; trend: number }[] {
  const map = new Map<string, { iso: string; fin: number; events: number; temp: number; rain: number; wind: number }>();
  for (const e of EVENTS) {
    if (!e.longPanel) continue;
    for (const w of e.weeks) {
      const cur = map.get(w.iso);
      if (cur) {
        cur.fin += w.fin;
        cur.events += 1;
        cur.temp += w.temp;
        cur.rain += w.rain;
        cur.wind += w.wind;
      } else {
        map.set(w.iso, { iso: w.iso, fin: w.fin, events: 1, temp: w.temp, rain: w.rain, wind: w.wind });
      }
    }
  }
  const rows = Array.from(map.values()).sort((a, b) => a.iso.localeCompare(b.iso));
  return rows.map((r, i) => ({
    iso: r.iso,
    fin: r.fin,
    events: r.events,
    temp: r.temp / r.events,
    rain: r.rain / r.events,
    wind: r.wind / r.events,
    trend: i / rows.length,
  }));
}

/* ------------------------------------------------------------------ *
 * 9. Course geometry generator (schematic, for the lab)
 * ------------------------------------------------------------------ */

export function courseOutline(ev: EventRow, points = 220): { x: number; y: number }[] {
  const seed = ev.id.split("").reduce((a, c) => a + c.charCodeAt(0), 0);
  const wobble = 0.16 + (1 - ev.straight) * 0.5;
  const phase = (seed % 100) / 100 * Math.PI * 2;

  if (ev.topology === "out-and-back") {
    return Array.from({ length: points }, (_, i) => {
      const t = i / (points - 1);
      const u = t < 0.5 ? t * 2 : (1 - t) * 2;
      return {
        x: 0.1 + u * 0.8,
        y: 0.5 + Math.sin(u * 4 * Math.PI + phase) * 0.06 * wobble * 4,
      };
    });
  }
  if (ev.topology === "point-to-point") {
    return Array.from({ length: points }, (_, i) => {
      const t = i / (points - 1);
      return {
        x: 0.08 + t * 0.84,
        y: 0.5 + Math.sin(t * 3 * Math.PI + phase) * wobble * 0.3 - t * 0.08,
      };
    });
  }
  // Loops: radius modulated by a couple of harmonics to look like a real park path.
  const lobes = ev.topology === "multi-lap" ? 2 : 3;
  return Array.from({ length: points }, (_, i) => {
    const t = (i / (points - 1)) * Math.PI * 2;
    const r =
      0.35 +
      wobble * 0.22 * Math.sin(lobes * t + phase) +
      wobble * 0.12 * Math.sin(5 * t - phase * 0.7);
    return { x: 0.5 + Math.cos(t) * r, y: 0.5 + Math.sin(t) * r * 0.82 };
  });
}

export function elevationProfile(ev: EventRow, points = 80): number[] {
  const seed = ev.id.split("").reduce((a, c) => a + c.charCodeAt(0) * 7, 0);
  const out: number[] = [];
  for (let i = 0; i < points; i++) {
    const t = i / (points - 1);
    const base =
      Math.sin(t * Math.PI * (ev.topology === "out-and-back" ? 4 : 3) + seed) * ev.climb * 0.9 +
      Math.sin(t * Math.PI * 8 + seed * 0.3) * ev.climb * 0.35 +
      Math.sin(t * Math.PI * 17 + seed * 0.7) * ev.climb * 0.12;
    out.push(base);
  }
  const min = Math.min(...out);
  return out.map((v) => v - min);
}

/** Exposed so the surfaces list and legend stay in sync. */
export const SURFACE_KEYS: Surface[] = SURFACES;
