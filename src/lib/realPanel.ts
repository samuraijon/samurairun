/**
 * The 2025 archive panel, as computed by `pipeline/src/panel.py`.
 *
 * Everything here comes from `data/real/panel-2025.json` — event-week
 * aggregates built from Internet Archive captures of parkrun results pages,
 * suppressed at k >= 10. No row-level data reaches the browser bundle: the
 * harvest rows are git-ignored and never leave the analysis environment.
 */
import rawPanel from "../../data/real/panel-2025.json";
import bushyEnv from "../../data/environment/bushy-2025.json";
import chermsideEnv from "../../data/environment/chermside-2025.json";

export type ArchiveWeek = {
  event_date: string;
  number: number | null;
  capture: string | null;
  finishers_reported: number | null;
  rows_parsed: number;
  complete: boolean;
  finishers: number | null;
  median_secs: number | null;
  p10_secs: number | null;
  p90_secs: number | null;
  mean_secs: number | null;
  sd_secs: number | null;
  male_share: number | null;
  female_share: number | null;
  first_timer_share: number | null;
  pb_share: number | null;
  median_age_grade: number | null;
};

export type ArchiveEvent = {
  slug: string;
  domain: string;
  weeks_captured: number;
  weeks_usable: number;
  coverage: number;
  rows: number;
  median_field: number | null;
  max_field: number | null;
  median_time_secs: number | null;
  first_week: string | null;
  last_week: string | null;
  weeks: ArchiveWeek[];
};

export type ArchivePanel = {
  label: string;
  generated: string;
  method: string;
  source: { name: string; licence: string; attribution: string; openness: string; redistribution: boolean };
  release_rules: { minCell: number; aggregatesOnly: boolean; personLevel: boolean; coverageReported: boolean };
  coverage: { events: number; eventWeeks: number; rows: number; saturdaysInYear: number; shareOfYear: number };
  events: ArchiveEvent[];
};

export const ARCHIVE = rawPanel as unknown as ArchivePanel;

export const ARCHIVE_EVENTS: ArchiveEvent[] = ARCHIVE.events;

export const ARCHIVE_WEEKS = ARCHIVE_EVENTS.flatMap((e) =>
  e.weeks.map((w) => ({ ...w, slug: e.slug, domain: e.domain })),
);

export const ARCHIVE_TOTALS = {
  eventsAttempted: ARCHIVE.coverage.events,
  events: ARCHIVE_EVENTS.filter((e) => e.weeks_captured > 0).length,
  weeks: ARCHIVE.coverage.eventWeeks,
  rows: ARCHIVE.coverage.rows,
  shareOfSeason: ARCHIVE.coverage.shareOfYear,
  minCell: ARCHIVE.release_rules.minCell,
  busiest: ARCHIVE_WEEKS.filter((w) => w.finishers !== null).sort(
    (a, b) => (b.finishers ?? 0) - (a.finishers ?? 0),
  )[0],
};

/** One bar per captured Saturday, largest field first. */
export const FIELD_BARS = ARCHIVE_WEEKS.filter((w) => w.finishers !== null)
  .slice()
  .sort((a, b) => (b.finishers ?? 0) - (a.finishers ?? 0))
  .map((w) => ({
    label: `${w.slug} ${shortDate(w.event_date)}`,
    value: w.finishers ?? 0,
    note: w.complete ? "complete" : "incomplete capture",
  }));

/** p10 / median / p90 per event, for the range plot. */
export const RANGES = ARCHIVE_EVENTS.filter((e) => e.median_time_secs !== null)
  .slice()
  .sort((a, b) => (a.median_time_secs ?? 0) - (b.median_time_secs ?? 0))
  .map((e) => {
    const usable = e.weeks.filter((w) => w.complete && w.median_secs !== null);
    const p10 = usable.map((w) => w.p10_secs).filter((v): v is number => v !== null);
    const p90 = usable.map((w) => w.p90_secs).filter((v): v is number => v !== null);
    return {
      slug: e.slug,
      median: e.median_time_secs as number,
      p10: p10.length ? Math.min(...p10) : null,
      p90: p90.length ? Math.max(...p90) : null,
      weeks: usable.length,
    };
  });

/** First-timer and PB shares, pooled across each event's captured weeks. */
export const SHARES = ARCHIVE_EVENTS.filter((e) => e.weeks_usable > 0).map((e) => {
  const usable = e.weeks.filter((w) => w.complete);
  const mean = (key: "first_timer_share" | "pb_share" | "female_share" | "male_share") => {
    const vals = usable.map((w) => w[key]).filter((v): v is number => v !== null);
    return vals.length ? vals.reduce((a, b) => a + b, 0) / vals.length : null;
  };
  return {
    slug: e.slug,
    weeks: usable.length,
    firstTimer: mean("first_timer_share"),
    pb: mean("pb_share"),
    female: mean("female_share"),
    male: mean("male_share"),
    medianField: e.median_field,
  };
});

/* ------------------------------------------------------------------ *
 * Environment join — the six events with ERA5/Open-Meteo covariates
 * ------------------------------------------------------------------ */

type EnvWeek = {
  event_date: string;
  temperature_c: number | null;
  sun_elevation_deg: number | null;
  sunshine_hours: number | null;
  wind_kmh: number | null;
};

const ENV: { slug: string; weeks: EnvWeek[] }[] = [
  { slug: "bushy", weeks: (bushyEnv as { weeks: EnvWeek[] }).weeks },
  { slug: "chermside", weeks: (chermsideEnv as { weeks: EnvWeek[] }).weeks },
];

const dayOf = (iso: string) => Math.round(Date.parse(`${iso}T00:00:00Z`) / 864e5);
const START = dayOf("2025-01-01");

export const ENV_SERIES = ENV.map((e, i) => ({
  slug: e.slug,
  colour: i === 0 ? "#d92b1f" : "#2a6a63",
  weeks: e.weeks.length,
  temperature: e.weeks
    .filter((w) => w.temperature_c !== null)
    .map((w) => [dayOf(w.event_date) - START, w.temperature_c as number] as [number, number]),
  sun: e.weeks
    .filter((w) => w.sun_elevation_deg !== null)
    .map((w) => [dayOf(w.event_date) - START, w.sun_elevation_deg as number] as [number, number]),
  medianTemp: median(e.weeks.map((w) => w.temperature_c).filter((v): v is number => v !== null)),
  meanSun: mean(e.weeks.map((w) => w.sun_elevation_deg).filter((v): v is number => v !== null)),
}));

function shortDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return `${d.getUTCDate()} ${["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"][d.getUTCMonth()]}`;
}

function mean(values: number[]): number | null {
  return values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
}

function median(values: number[]): number | null {
  if (!values.length) return null;
  const s = [...values].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}
