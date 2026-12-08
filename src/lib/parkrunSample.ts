/**
 * The real-data sample: four parkrun events, one Saturday each.
 *
 * Built by pipeline/parkrun/build-sample.mjs from results rows extracted out of
 * Internet Archive captures of each event's own results page. Names, clubs and
 * PBs were dropped at ingestion; the artifacts keep position, sex, age band,
 * time and the derived summaries. Nothing here is simulated.
 */
import index from "../../data/parkrun/sample-index.json";
import weather from "../../data/parkrun/weather.json";
import { ACCENT, SLATE, SAND, TEAL } from "../components/charts";

export const SAMPLE = index;
export const SAMPLE_EVENTS = index.events;
export const SAMPLE_TOTALS = index.totals;

const COLORS = [ACCENT, TEAL, SAND, SLATE];

/** Cumulative share of each field finished by time t — one series per event. */
export const SAMPLE_ECDF_SERIES = index.events.map((e, i) => ({
  name: e.name.replace(" parkrun", ""),
  color: COLORS[i % COLORS.length],
  points: (e.ecdf as [number, number][]).map(([t, p]) => [t, p] as [number, number]),
}));

export const SAMPLE_LEGEND = index.events.map((e, i) => ({
  label: e.name.replace(" parkrun", ""),
  color: COLORS[i % COLORS.length],
}));

/* ---- historical weather, joined to the same four Saturdays ---- */

export const SAMPLE_WEATHER = weather;
const WEATHER_BY_SLUG = new Map(weather.events.map((e) => [e.slug, e]));
export const weatherFor = (slug: string) => WEATHER_BY_SLUG.get(slug);

function mapPoints() {
  const groups = new Map<string, { lon: number; lat: number; city: string; names: string[]; dates: string[]; temps: number[] }>();
  for (const e of weather.events) {
    const key = `${e.place.lat.toFixed(2)},${e.place.lon.toFixed(2)}`;
    const g = groups.get(key) ?? { lon: e.place.lon, lat: e.place.lat, city: e.city, names: [], dates: [], temps: [] };
    g.names.push(e.name);
    g.dates.push(e.date);
    g.temps.push(e.values.temperature);
    groups.set(key, g);
  }
  return [...groups.values()].map((g) => ({
    lon: g.lon,
    lat: g.lat,
    r: 6,
    count: g.names.length,
    color: g.city.startsWith("Delft") ? ACCENT : TEAL,
    label: g.names.length > 1 ? `${g.city.split(",")[0]} ×${g.names.length}` : g.names[0],
    meta:
      g.names.length > 1
        ? `${g.names.length} events at the city's coordinates · ${g.temps.join(", ")}°C`
        : `${g.dates[0]} · ${g.temps[0]}°C at the start`,
  }));
}

export const REAL_MAP_POINTS = mapPoints();

/** WMO weather code → short English description. */
export function sky(code: number): string {
  if (code === 0) return "clear";
  if (code <= 2) return "partly cloudy";
  if (code === 3) return "overcast";
  if (code === 45 || code === 48) return "fog";
  if (code >= 51 && code <= 57) return "drizzle";
  if (code >= 61 && code <= 67) return "rain";
  if (code >= 71 && code <= 77) return "snow";
  if (code >= 80 && code <= 82) return "showers";
  if (code >= 95) return "thunderstorm";
  return "mixed";
}
