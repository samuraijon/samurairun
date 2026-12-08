/**
 * Small, dependency-free statistical toolkit.
 *
 * Everything the site reports — coefficients, robust standard errors, spline
 * terms, survival curves, log-rank tests — is estimated here at runtime from
 * the corpus in `corpus.ts`. Nothing is a hard-coded "finding".
 */

/* ------------------------------------------------------------------ *
 * Linear algebra
 * ------------------------------------------------------------------ */

export type Matrix = number[][];

export function zeros(rows: number, cols: number): Matrix {
  return Array.from({ length: rows }, () => new Array<number>(cols).fill(0));
}

export function transpose(a: Matrix): Matrix {
  const out = zeros(a[0].length, a.length);
  for (let i = 0; i < a.length; i++) for (let j = 0; j < a[0].length; j++) out[j][i] = a[i][j];
  return out;
}

export function matmul(a: Matrix, b: Matrix): Matrix {
  const out = zeros(a.length, b[0].length);
  for (let i = 0; i < a.length; i++) {
    for (let k = 0; k < b.length; k++) {
      const aik = a[i][k];
      if (aik === 0) continue;
      for (let j = 0; j < b[0].length; j++) out[i][j] += aik * b[k][j];
    }
  }
  return out;
}

export function matvec(a: Matrix, v: ArrayLike<number>): number[] {
  const out = new Array<number>(a.length).fill(0);
  for (let i = 0; i < a.length; i++) {
    let s = 0;
    for (let j = 0; j < a[0].length; j++) s += a[i][j] * v[j];
    out[i] = s;
  }
  return out;
}

/** Gauss–Jordan inverse with partial pivoting. */
export function inverse(a: Matrix): Matrix {
  const n = a.length;
  const m = a.map((row, i) => [...row, ...Array.from({ length: n }, (_, j) => (i === j ? 1 : 0))]);
  for (let c = 0; c < n; c++) {
    let p = c;
    for (let r = c + 1; r < n; r++) if (Math.abs(m[r][c]) > Math.abs(m[p][c])) p = r;
    if (Math.abs(m[p][c]) < 1e-12) throw new Error("matrix is singular");
    [m[c], m[p]] = [m[p], m[c]];
    const piv = m[c][c];
    for (let j = c; j < 2 * n; j++) m[c][j] /= piv;
    for (let r = 0; r < n; r++) {
      if (r === c) continue;
      const f = m[r][c];
      if (f === 0) continue;
      for (let j = c; j < 2 * n; j++) m[r][j] -= f * m[c][j];
    }
  }
  return m.map((row) => row.slice(n));
}

/* ------------------------------------------------------------------ *
 * Special functions (Numerical Recipes style)
 * ------------------------------------------------------------------ */

function logGamma(x: number): number {
  const c = [
    76.18009172947146, -86.50532032941677, 24.01409824083091, -1.231739572450155,
    0.1208650973866179e-2, -0.5395239384953e-5,
  ];
  let y = x;
  const tmp = x + 5.5 - (x + 0.5) * Math.log(x + 5.5);
  let ser = 1.000000000190015;
  for (let j = 0; j < 6; j++) ser += c[j] / ++y;
  return -tmp + Math.log((2.5066282746310005 * ser) / x);
}

function betacf(a: number, b: number, x: number): number {
  const eps = 3e-12;
  const qab = a + b;
  const qap = a + 1;
  const qam = a - 1;
  let c = 1;
  let d = 1 - (qab * x) / qap;
  if (Math.abs(d) < 1e-30) d = 1e-30;
  d = 1 / d;
  let h = d;
  for (let m = 1; m <= 300; m++) {
    const m2 = 2 * m;
    let aa = (m * (b - m) * x) / ((qam + m2) * (a + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    c = 1 + aa / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    h *= d * c;
    aa = (-(a + m) * (qab + m) * x) / ((a + m2) * (qap + m2));
    d = 1 + aa * d;
    if (Math.abs(d) < 1e-30) d = 1e-30;
    c = 1 + aa / c;
    if (Math.abs(c) < 1e-30) c = 1e-30;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < eps) break;
  }
  return h;
}

/** Regularised incomplete beta I_x(a,b). */
function ibeta(a: number, b: number, x: number): number {
  if (x <= 0) return 0;
  if (x >= 1) return 1;
  const bt = Math.exp(logGamma(a + b) - logGamma(a) - logGamma(b) + a * Math.log(x) + b * Math.log(1 - x));
  if (x < (a + 1) / (a + b + 2)) return (bt * betacf(a, b, x)) / a;
  return 1 - (bt * betacf(b, a, 1 - x)) / b;
}

/** Upper regularised incomplete gamma Q(a,x). */
function gammaq(a: number, x: number): number {
  if (x <= 0) return 1;
  if (x < a + 1) {
    let ap = a;
    let sum = 1 / a;
    let del = sum;
    for (let n = 0; n < 500; n++) {
      ap += 1;
      del *= x / ap;
      sum += del;
      if (Math.abs(del) < Math.abs(sum) * 1e-14) break;
    }
    return 1 - sum * Math.exp(-x + a * Math.log(x) - logGamma(a));
  }
  let b = x + 1 - a;
  let c = 1 / 1e-300;
  let d = 1 / b;
  let h = d;
  for (let i = 1; i <= 500; i++) {
    const an = -i * (i - a);
    b += 2;
    d = an * d + b;
    if (Math.abs(d) < 1e-300) d = 1e-300;
    c = b + an / c;
    if (Math.abs(c) < 1e-300) c = 1e-300;
    d = 1 / d;
    const del = d * c;
    h *= del;
    if (Math.abs(del - 1) < 1e-14) break;
  }
  return Math.exp(-x + a * Math.log(x) - logGamma(a)) * h;
}

/** Two-sided p-value for a t statistic. */
export function tTwoSided(t: number, df: number): number {
  if (!Number.isFinite(t)) return 0;
  return ibeta(df / 2, 0.5, df / (df + t * t));
}

/** Chi-square upper tail. */
export function chi2SF(x: number, df: number): number {
  if (x <= 0) return 1;
  return gammaq(df / 2, x / 2);
}

export function erf(x: number): number {
  const s = Math.sign(x);
  const ax = Math.abs(x);
  const t = 1 / (1 + 0.3275911 * ax);
  const y =
    1 -
    ((((1.061405429 * t - 1.453152027) * t + 1.421413741) * t - 0.284496736) * t + 0.254829592) *
      t *
      Math.exp(-ax * ax);
  return s * y;
}

export function normalSF(z: number): number {
  return 0.5 * (1 - erf(z / Math.SQRT2));
}

/* ------------------------------------------------------------------ *
 * Descriptives
 * ------------------------------------------------------------------ */

export const mean = (v: ArrayLike<number>): number => {
  let s = 0;
  for (let i = 0; i < v.length; i++) s += v[i];
  return v.length ? s / v.length : NaN;
};

export const variance = (v: ArrayLike<number>): number => {
  const m = mean(v);
  let s = 0;
  for (let i = 0; i < v.length; i++) s += (v[i] - m) ** 2;
  return v.length > 1 ? s / (v.length - 1) : NaN;
};

export const sd = (v: ArrayLike<number>): number => Math.sqrt(variance(v));

export function quantile(values: ArrayLike<number>, p: number): number {
  const a = Array.from(values).sort((x, y) => x - y);
  if (!a.length) return NaN;
  const pos = (a.length - 1) * p;
  const lo = Math.floor(pos);
  const hi = Math.ceil(pos);
  return a[lo] + (a[hi] - a[lo]) * (pos - lo);
}

export function pearson(x: ArrayLike<number>, y: ArrayLike<number>): number {
  const n = Math.min(x.length, y.length);
  const mx = mean(x);
  const my = mean(y);
  let num = 0;
  let dx = 0;
  let dy = 0;
  for (let i = 0; i < n; i++) {
    const a = x[i] - mx;
    const b = y[i] - my;
    num += a * b;
    dx += a * a;
    dy += b * b;
  }
  return num / Math.sqrt(dx * dy);
}

export function ranks(v: ArrayLike<number>): number[] {
  const idx = Array.from({ length: v.length }, (_, i) => i).sort((a, b) => v[a] - v[b]);
  const out = new Array<number>(v.length);
  let i = 0;
  while (i < idx.length) {
    let j = i;
    while (j + 1 < idx.length && v[idx[j + 1]] === v[idx[i]]) j++;
    const r = (i + j) / 2 + 1;
    for (let k = i; k <= j; k++) out[idx[k]] = r;
    i = j + 1;
  }
  return out;
}

export const spearman = (x: ArrayLike<number>, y: ArrayLike<number>): number =>
  pearson(ranks(x), ranks(y));

/** Benjamini–Hochberg adjusted q-values. */
export function bh(p: number[]): number[] {
  const m = p.length;
  const order = p.map((v, i) => [v, i] as const).sort((a, b) => a[0] - b[0]);
  const q = new Array<number>(m).fill(1);
  let prev = 1;
  for (let k = m - 1; k >= 0; k--) {
    const [pv, idx] = order[k];
    prev = Math.min(prev, (pv * m) / (k + 1));
    q[idx] = prev;
  }
  return q;
}

/* ------------------------------------------------------------------ *
 * OLS with HC1 cluster-robust errors
 * ------------------------------------------------------------------ */

export interface OlsFit {
  names: string[];
  beta: number[];
  se: number[];
  t: number[];
  p: number[];
  n: number;
  k: number;
  r2: number;
  adjR2: number;
  sigma: number;
  fitted: Float64Array;
  resid: Float64Array;
  cov: Matrix;
}

export interface OlsOptions {
  names?: string[];
  /** Cluster identifiers, one per observation, for CR1 cluster-robust errors. */
  cluster?: Int32Array | number[];
  /** Robust (HC1) instead of cluster-robust. */
  robust?: boolean;
}

export function ols(y: ArrayLike<number>, X: Matrix, opts: OlsOptions = {}): OlsFit {
  const n = y.length;
  const k = X[0].length;
  const Xt = transpose(X);
  const XtXinv = inverse(matmul(Xt, X));
  const beta = matvec(XtXinv, matvec(Xt, y));

  const fitted = new Float64Array(n);
  const resid = new Float64Array(n);
  let rss = 0;
  let tss = 0;
  const ybar = mean(y);
  for (let i = 0; i < n; i++) {
    let f = 0;
    for (let j = 0; j < k; j++) f += X[i][j] * beta[j];
    fitted[i] = f;
    resid[i] = y[i] - f;
    rss += resid[i] * resid[i];
    tss += (y[i] - ybar) ** 2;
  }

  let cov: Matrix;
  if (opts.cluster) {
    const groups = new Map<number, number[]>();
    for (let i = 0; i < n; i++) {
      const g = opts.cluster[i];
      const bucket = groups.get(g);
      if (bucket) bucket.push(i);
      else groups.set(g, [i]);
    }
    const G = groups.size;
    // meat = sum_g (X_g' e_g)(X_g' e_g)'
    const meat = zeros(k, k);
    for (const rows of groups.values()) {
      const s = new Array<number>(k).fill(0);
      for (const i of rows) for (let j = 0; j < k; j++) s[j] += X[i][j] * resid[i];
      for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) meat[a][b] += s[a] * s[b];
    }
    const scale = (G / (G - 1)) * ((n - 1) / (n - k));
    cov = matmul(matmul(XtXinv, meat), XtXinv);
    for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) cov[a][b] *= scale;
  } else if (opts.robust) {
    const meat = zeros(k, k);
    for (let i = 0; i < n; i++) {
      const e2 = resid[i] * resid[i];
      for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) meat[a][b] += e2 * X[i][a] * X[i][b];
    }
    cov = matmul(matmul(XtXinv, meat), XtXinv);
    const scale = n / (n - k);
    for (let a = 0; a < k; a++) for (let b = 0; b < k; b++) cov[a][b] *= scale;
  } else {
    const s2 = rss / (n - k);
    cov = XtXinv.map((row) => row.map((v) => v * s2));
  }

  const se = cov.map((row, i) => Math.sqrt(Math.max(row[i], 0)));
  const t = beta.map((b, i) => b / se[i]);
  const p = t.map((v) => tTwoSided(v, n - k));
  const r2 = 1 - rss / tss;
  const names = opts.names ?? beta.map((_, i) => `x${i}`);

  return {
    names,
    beta,
    se,
    t,
    p,
    n,
    k,
    r2,
    adjR2: 1 - (1 - r2) * ((n - 1) / (n - k)),
    sigma: Math.sqrt(rss / (n - k)),
    fitted,
    resid,
    cov,
  };
}

/* ------------------------------------------------------------------ *
 * Generalised linear models (IRLS)
 * ------------------------------------------------------------------ */

export interface GlmFit {
  names: string[];
  beta: number[];
  se: number[];
  z: number[];
  p: number[];
  n: number;
  k: number;
  deviance: number;
  aic: number;
  dispersion: number;
  mu: Float64Array;
  cov: Matrix;
}

function irls(
  y: ArrayLike<number>,
  X: Matrix,
  offset: ArrayLike<number>,
  link: "log" | "logit",
  names: string[],
): GlmFit {
  const n = y.length;
  const k = X[0].length;
  let beta = new Array<number>(k).fill(0);
  let mu = new Float64Array(n);
  let finalCov: Matrix = zeros(k, k);

  for (let iter = 0; iter < 60; iter++) {
    const w = new Float64Array(n);
    const z = new Float64Array(n);
    for (let i = 0; i < n; i++) {
      let eta = offset[i];
      for (let j = 0; j < k; j++) eta += X[i][j] * beta[j];
      const m = link === "log" ? Math.exp(Math.min(eta, 30)) : 1 / (1 + Math.exp(-eta));
      mu[i] = m;
      if (link === "log") {
        w[i] = Math.max(m, 1e-8);
        z[i] = eta + (y[i] - m) / Math.max(m, 1e-8);
      } else {
        const p = Math.min(Math.max(m, 1e-8), 1 - 1e-8);
        w[i] = p * (1 - p);
        z[i] = eta + (y[i] - p) / w[i];
      }
    }
    // Weighted least squares: (X'WX)^-1 X'Wz
    const xtwx = zeros(k, k);
    const xtwz = new Array<number>(k).fill(0);
    for (let i = 0; i < n; i++) {
      const wi = w[i];
      for (let a = 0; a < k; a++) {
        const xa = X[i][a] * wi;
        xtwz[a] += xa * z[i];
        for (let b = 0; b < k; b++) xtwx[a][b] += xa * X[i][b];
      }
    }
    let cov: Matrix;
    try {
      cov = inverse(xtwx);
    } catch {
      break;
    }
    const next = matvec(cov, xtwz);
    let delta = 0;
    for (let j = 0; j < k; j++) delta += Math.abs(next[j] - beta[j]);
    beta = next;
    finalCov = cov;
    if (delta < 1e-9) break;
  }

  let deviance = 0;
  for (let i = 0; i < n; i++) {
    let eta = offset[i];
    for (let j = 0; j < k; j++) eta += X[i][j] * beta[j];
    const m = link === "log" ? Math.exp(Math.min(eta, 30)) : 1 / (1 + Math.exp(-eta));
    mu[i] = m;
    if (y[i] > 0) deviance += 2 * (y[i] * Math.log(y[i] / m) - (y[i] - m));
    else deviance += 2 * m;
  }

  const se = finalCov.map((row, i) => Math.sqrt(Math.max(row[i], 0)));
  const z = beta.map((b, i) => b / se[i]);

  return {
    names,
    beta,
    se,
    z,
    p: z.map((v) => 2 * normalSF(Math.abs(v))),
    n,
    k,
    deviance,
    aic: deviance + 2 * k,
    dispersion: deviance / (n - k),
    mu,
    cov: finalCov,
  };
}

export function poisson(y: ArrayLike<number>, X: Matrix, offset: ArrayLike<number>, names: string[]): GlmFit {
  return irls(y, X, offset, "log", names);
}

export function logistic(y: ArrayLike<number>, X: Matrix, names: string[]): GlmFit {
  return irls(y, X, new Array(y.length).fill(0), "logit", names);
}

/* ------------------------------------------------------------------ *
 * Restricted cubic spline basis (Harrell)
 * ------------------------------------------------------------------ */

export function rcsBasis(x: number, knots: number[]): number[] {
  const k = knots.length;
  const out = [x];
  const last = knots[k - 1];
  const first = knots[0];
  const denom = (last - first) ** 2;
  for (let j = 0; j < k - 2; j++) {
    const t = knots[j];
    const term =
      Math.max(x - t, 0) ** 3 -
      (Math.max(x - knots[k - 2], 0) ** 3 * (last - t)) / (last - knots[k - 2]) +
      (Math.max(x - last, 0) ** 3 * (knots[k - 2] - t)) / (last - knots[k - 2]);
    out.push(term / denom);
  }
  return out;
}

export const quantileKnots = (values: ArrayLike<number>, nKnots = 4): number[] => {
  const probs = nKnots === 4 ? [0.05, 0.35, 0.65, 0.95] : [0.05, 0.275, 0.5, 0.725, 0.95];
  return probs.map((p) => quantile(values, p));
};

/* ------------------------------------------------------------------ *
 * Survival analysis
 * ------------------------------------------------------------------ */

export interface KmCurve {
  t: number[];
  s: number[];
  lo: number[];
  hi: number[];
  atRisk: number[];
  events: number;
  total: number;
}

/** Kaplan–Meier with Greenwood variance and log–log confidence limits. */
export function kaplanMeier(time: ArrayLike<number>, event: ArrayLike<number>): KmCurve {
  const obs = Array.from({ length: time.length }, (_, i) => ({ t: time[i], e: event[i] })).sort(
    (a, b) => a.t - b.t,
  );
  const t: number[] = [0];
  const s: number[] = [1];
  const lo: number[] = [1];
  const hi: number[] = [1];
  const atRisk: number[] = [obs.length];
  let surv = 1;
  let greenwood = 0;
  let n = obs.length;
  let events = 0;
  let i = 0;
  while (i < obs.length) {
    const at = obs[i].t;
    let d = 0;
    let removed = 0;
    while (i < obs.length && obs[i].t === at) {
      if (obs[i].e === 1) d++;
      removed++;
      i++;
    }
    if (d > 0) {
      const r = n;
      surv *= 1 - d / r;
      greenwood += d / (r * (r - d || 1));
      const se = Math.sqrt(greenwood);
      const loglog = Math.max(se / Math.abs(Math.log(surv) || 1e-9), 1e-6);
      const f = Math.exp(1.96 * loglog);
      t.push(at);
      s.push(surv);
      lo.push(surv ** f);
      hi.push(surv ** (1 / f));
      atRisk.push(r);
      events += d;
    }
    n -= removed;
  }
  return { t, s, lo, hi, atRisk, events, total: obs.length };
}

/** Two-group log-rank test. */
export function logRank(
  timeA: ArrayLike<number>,
  eventA: ArrayLike<number>,
  timeB: ArrayLike<number>,
  eventB: ArrayLike<number>,
): { chi2: number; p: number; observedA: number; expectedA: number } {
  const rows: { t: number; e: number; g: 0 | 1 }[] = [];
  for (let i = 0; i < timeA.length; i++) rows.push({ t: timeA[i], e: eventA[i], g: 0 });
  for (let i = 0; i < timeB.length; i++) rows.push({ t: timeB[i], e: eventB[i], g: 1 });
  rows.sort((a, b) => a.t - b.t);
  let oA = 0;
  let eA = 0;
  let vA = 0;
  let nA = timeA.length;
  let nB = timeB.length;
  let i = 0;
  while (i < rows.length) {
    const at = rows[i].t;
    let dA = 0;
    let dB = 0;
    let removedA = 0;
    let removedB = 0;
    while (i < rows.length && rows[i].t === at) {
      if (rows[i].g === 0) {
        removedA++;
        if (rows[i].e === 1) dA++;
      } else {
        removedB++;
        if (rows[i].e === 1) dB++;
      }
      i++;
    }
    const d = dA + dB;
    const n = nA + nB;
    if (d > 0 && n > 1) {
      const exp = (d * nA) / n;
      oA += dA;
      eA += exp;
      vA += (d * (nA / n) * (1 - nA / n) * (n - d)) / (n - 1);
    }
    nA -= removedA;
    nB -= removedB;
  }
  const chi2 = vA > 0 ? (oA - eA) ** 2 / vA : 0;
  return { chi2, p: chi2SF(chi2, 1), observedA: oA, expectedA: eA };
}

/* ------------------------------------------------------------------ *
 * Density estimation
 * ------------------------------------------------------------------ */

export function kde(values: ArrayLike<number>, grid: number[], bandwidth?: number): number[] {
  const n = values.length;
  const m = mean(values);
  const s = sd(values);
  const h = bandwidth ?? 1.06 * s * Math.pow(n, -0.2);
  return grid.map((x) => {
    let acc = 0;
    for (let i = 0; i < n; i++) acc += Math.exp(-0.5 * ((x - values[i]) / h) ** 2);
    return acc / (n * h * Math.sqrt(2 * Math.PI)) + 0 * m;
  });
}

/* ------------------------------------------------------------------ *
 * Misc
 * ------------------------------------------------------------------ */

export function linspace(a: number, b: number, n: number): number[] {
  return Array.from({ length: n }, (_, i) => a + ((b - a) * i) / (n - 1));
}

export function zscores(values: number[]): number[] {
  const m = mean(values);
  const s = sd(values);
  return values.map((v) => (v - m) / (s || 1));
}

/** Ordinary least squares slope/intercept for a two-variable fit. */
export function simpleFit(x: number[], y: number[]): { slope: number; intercept: number; r2: number } {
  const mx = mean(x);
  const my = mean(y);
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < x.length; i++) {
    sxy += (x[i] - mx) * (y[i] - my);
    sxx += (x[i] - mx) ** 2;
    syy += (y[i] - my) ** 2;
  }
  const slope = sxy / sxx;
  return { slope, intercept: my - slope * mx, r2: (sxy * sxy) / (sxx * syy) };
}
