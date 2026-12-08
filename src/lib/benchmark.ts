/**
 * Reads the transcribed RunRepeat US 5K age-by-sex table.
 *
 * The numbers in data/benchmarks/runrepeat-us-5k-age-sex-2018.json are copied
 * from the printed table cells on the source page (2018 column), with the URL,
 * retrieval date, printed table titles and licence statement stored alongside
 * them. Nothing here computes, interpolates or rounds a published value: the
 * chart draws `seconds`, the table prints `printed`, and the two are checked
 * against each other by tools/qa-benchmark.mjs.
 */
import raw from "../../data/benchmarks/runrepeat-us-5k-age-sex-2018.json";
import parkrunRaw from "../../data/benchmarks/pedlar-2021-uk-parkrun-medians.json";
import { ACCENT, TEAL } from "../components/charts";

export type Cell = { band: string; printed: string; seconds: number };

export const BENCHMARK = raw;
export const BENCHMARK_BANDS = raw.bands;

export const BENCHMARK_TITLE = raw.label;
export const BENCHMARK_SCOPE = raw.scope;

export const BENCHMARK_CELLS: { band: string; label: string; female: Cell; male: Cell }[] =
  raw.bands.map((b) => ({
    band: b.key,
    label: b.label,
    female: raw.series.female.find((c) => c.band === b.key) as Cell,
    male: raw.series.male.find((c) => c.band === b.key) as Cell,
  }));

export const BENCHMARK_SERIES = [
  {
    name: "Women",
    color: ACCENT,
    points: raw.series.female.map((c, i) => [i, c.seconds] as [number, number]),
  },
  {
    name: "Men",
    color: TEAL,
    points: raw.series.male.map((c, i) => [i, c.seconds] as [number, number]),
  },
];

/** "38:38" → 2318. Used by the gate to prove the stored seconds match the print. */
export function parseClock(printed: string): number {
  const m = /^(\d{1,3}):([0-5]\d)$/.exec(printed.trim());
  if (!m) throw new Error(`not a mm:ss cell: ${printed}`);
  return Number(m[1]) * 60 + Number(m[2]);
}

/** 2318 → "38:38". Display only; never applied to a value the source printed. */
export function fmtClock(seconds: number): string {
  const s = Math.round(seconds);
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}

/** Axis tick → age band, or "" where a tick lands between bands. */
export function bandAt(i: number): string {
  const b = raw.bands[Math.round(i)];
  return Number.isInteger(i) && b ? b.label : "";
}

/* ---- parkrun medians (Pedlar et al. 2021, Table 1) ---- */

export const PARKRUN_BENCHMARK = parkrunRaw;
export const PARKRUN_STATS = parkrunRaw.population;
