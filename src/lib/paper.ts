/**
 * The paper's numbers, read from the published artefacts.
 *
 * `analysis-2025.json` is written by `pipeline/src/analysis.py` and
 * `model-benchmark.json` by `pipeline/src/model_benchmark.py`.  Nothing in the
 * Results section is typed by hand: the page imports these objects so the
 * text, figures and tables cannot drift from the data (D-007).
 */
import analysisRaw from "../../data/real/analysis-2025.json";
import benchmarkRaw from "../../data/real/model-benchmark.json";

export type Distribution = {
  n: number;
  suppressed: boolean;
  p10?: number | null;
  p25?: number | null;
  median?: number | null;
  p75?: number | null;
  p90?: number | null;
  mean?: number | null;
  sd?: number | null;
  share?: number | null;
};

export type CoverageEvent = {
  event: string;
  weeks: number;
  rows: number;
  coverage: number;
  median_field: number;
  max_field: number;
  first_week: string;
  last_week: string;
  median_secs: number;
  dates: string[];
};

export type EventRange = {
  event: string;
  weeks: number;
  rows: number;
  p10: number | null;
  median: number | null;
  p90: number | null;
  median_field: number;
};

export type WeekPoint = {
  event: string;
  date: string;
  field: number;
  median_secs: number | null;
};

export type RepeatModel = {
  event: string;
  label: string;
  outcome: string;
  runners: number;
  appearances: number;
  weeks: number;
  r2: number;
  r2_lo: number | null;
  r2_hi: number | null;
  week_effect_sd: number;
  residual_sd: number;
  p_permutation: number;
  shares: { runner: number | null; week: number | null; residual: number | null };
  week_effects: { date: string; effect: number; runners: number }[];
};

export type Analysis = {
  coverage: {
    events_attempted: number;
    events_with_captures: number;
    event_weeks: number;
    rows: number;
    saturdays: number;
    share_of_possible: number;
    first_week: string;
    last_week: string;
    events: CoverageEvent[];
  };
  distributions: {
    pooled: Distribution;
    pooled_grade: Distribution;
    first_timer_share: number;
    pb_share: number;
    by_sex: ({ sex: string } & Distribution)[];
    age_sex: { bands: string[]; male: (number | null)[]; female: (number | null)[] };
    by_event: EventRange[];
    points: WeekPoint[];
  };
  bootstrap: Record<
    string,
    { lo: number; hi: number; replicates: number }
  >;
  variance: {
    row_time: { event_share: number; week_share: number; row_share: number } | null;
    row_grade: { event_share: number; week_share: number; row_share: number } | null;
    panel: { outcome: string; icc?: number; between_sd?: number; within_sd?: number }[];
  };
  repeat: {
    primary: RepeatModel | null;
    events: RepeatModel[];
    method: string;
  };
  cross_event: {
    runners: number;
    pairs: number;
    suppressed: boolean;
    contrasts: {
      a: string;
      b: string;
      runners: number;
      suppressed?: boolean;
      mean_difference?: number;
      lo?: number;
      hi?: number;
    }[];
  };
  weather: {
    overlap_weeks: number;
    joined: {
      event: string;
      date: string;
      temperature_c: number | null;
      field: number;
      median_secs: number | null;
    }[];
    mde_per_10c_secs: number | null;
    between_week_sd_secs: number | null;
    temperature_var_per_10c: number | null;
    required_weeks: { effect: number; weeks: number } | null;
    estimable: boolean;
  };
  selection: {
    row_concentration_hhi: number;
    top_event_share: number;
    top_event: string;
    weeks_by_month: Record<string, number>;
  };
  release_rules: { minCell: number; aggregatesOnly: boolean; personLevel: boolean };
};

type ModelMetrics = {
  pinball: number;
  pinball_p10: number;
  pinball_p50: number;
  pinball_p90: number;
  coverage: number;
  width: number;
  mae_median: number;
};

export type Benchmark = {
  rows: number;
  event_weeks: number;
  task_a: {
    aggregate: Record<"constant" | "linear" | "hgb" | "mlp", ModelMetrics>;
    mlp_vs_linear_pct: number | null;
    criterion_pct: number;
    mlp_improvement_claimed: boolean;
    folds: number;
    features: number;
  };
  task_b: {
    results: {
      event: string;
      outcome: string;
      design: "warm start" | "cold start";
      test_appearances: number;
      mae: number;
      baseline_mae: number;
      skill_pct: number | null;
    }[];
  };
  not_attempted: string[];
};

export const A = analysisRaw as unknown as Analysis;
export const BENCH = benchmarkRaw as unknown as Benchmark;

export const HEADLINE = {
  events: A.coverage.events_with_captures,
  attempted: A.coverage.events_attempted,
  weeks: A.coverage.event_weeks,
  rows: A.coverage.rows,
  share: A.coverage.share_of_possible,
  weatherWeeks: A.weather.overlap_weeks,
  coursesAccepted: 0,
  minCell: A.release_rules.minCell,
};

export const PRIMARY = A.repeat.primary;
export const MODEL_EVENTS = A.repeat.events.filter(
  (m) => !(m.event === PRIMARY?.event && m.label === PRIMARY?.label),
);

/** Field size vs median finish time, minutes, one point per captured Saturday. */
export const SCATTER_POINTS = A.distributions.points
  .filter((p) => p.median_secs !== null)
  .map((p) => ({
    x: p.field,
    y: (p.median_secs as number) / 60,
    label: `${p.event} ${p.date}`,
  }));

/** Covariance coverage grid: 52 columns, one row per event. */
export function weekIndex(iso: string): number {
  const date = new Date(`${iso}T00:00:00Z`);
  const start = Date.UTC(date.getUTCFullYear(), 0, 1);
  const day = Math.floor((date.getTime() - start) / 864e5);
  return Math.min(51, Math.max(0, Math.floor(day / 7)));
}

export function weekLabel(index: number): string {
  const day = new Date(Date.UTC(2025, 0, 1 + index * 7));
  return `${day.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][day.getUTCMonth()]}`;
}

/** Week-effect series, zero line and ±1 SD band. */
export const WEEK_SERIES = PRIMARY
  ? PRIMARY.week_effects.map((w, i) => ({ ...w, index: i }))
  : [];

/** Minimum detectable effect per 10 °C as a function of weeks observed. */
export function mdeSeries(): { n: number; mde: number }[] {
  const sigma = A.weather.between_week_sd_secs;
  const variance = A.weather.temperature_var_per_10c;
  if (!sigma || !variance) return [];
  return Array.from({ length: 48 }, (_, i) => {
    const n = (i + 1) * 4;
    return { n, mde: (2.802 * sigma) / Math.sqrt(n * variance) };
  });
}
