/**
 * The corpus.
 *
 * IMPORTANT — read before citing anything on the site.
 *
 * This module *simulates* an event-week panel. It is not parkrun data. parkrun
 * publishes per-event results but has no public API, states that it does not
 * condone scraping, and releases bulk participation data only through its
 * Research Board under a data-use agreement. Nothing here is redistributed
 * from parkrun.
 *
 * What is real: the geography (city coordinates), the published magnitudes the
 * generator is calibrated to (documented per parameter below), and the
 * estimators applied to the output (see `stats.ts` and `models.ts`).
 * What is synthetic: every event entity, every weekly observation, every
 * runner record.
 *
 * The generative model is written out explicitly so the demo is auditable and
 * byte-reproducible: same seed, same corpus, every load.
 */

import { mulberry32, gaussianFrom } from "./rng";

export type Country = "GB" | "AU" | "ZA" | "IE" | "US" | "NZ" | "JP" | "DE";
export type Surface = "tarmac" | "gravel" | "grass" | "mixed" | "trail";
export type Topology = "single loop" | "multi-lap" | "out-and-back" | "point-to-point";

export interface City {
  name: string;
  country: Country;
  lat: number;
  lon: number;
  /** Approximate metropolitan population, millions. Illustrative. */
  popM: number;
  /** Relative coastal exposure, 0–1, drives rainfall and wind. */
  coastal: number;
  /** Continentality: seasonal temperature amplitude multiplier. */
  inland: number;
}

export interface Week {
  /** Days since 2018-01-06, used for time-series plots. */
  day: number;
  iso: string;
  fin: number;
  vol: number;
  first: number;
  meanS: number;
  p10S: number;
  p90S: number;
  grade: number;
  temp: number;
  app: number;
  rain: number;
  wind: number;
  hum: number;
  rain7: number;
  anom7: number;
}

export interface EventRow {
  id: string;
  name: string;
  city: string;
  country: Country;
  lat: number;
  lon: number;
  popM: number;
  imd: number;
  urban: number;
  founded: number;
  surface: Surface;
  topology: Topology;
  laps: number;
  straight: number;
  sinuosity: number;
  climb: number;
  maxGrade: number;
  corners: number;
  areaHa: number;
  woodland: number;
  water: number;
  attendance: number;
  meanS: number;
  medianS: number;
  adherence: number;
  growth: number;
  volatility: number;
  firstShare: number;
  ageMedian: number;
  femaleShare: number;
  cds: number;
  /** Latent per-event pacing offset: course/field character the covariates do not capture. */
  latentTime: number;
  longPanel: boolean;
  weeks: Week[];
}

export interface Runner {
  cohort: "18–24" | "25–34" | "35–44" | "45–54" | "55–64" | "65+";
  sex: "female" | "male";
  weeks: number;
  dropped: 0 | 1;
  courseTertile: 0 | 1 | 2;
  firstRain: number;
  eventSize: number;
}

/* ------------------------------------------------------------------ *
 * Geography
 * ------------------------------------------------------------------ */

const CITIES: City[] = [
  { name: "London", country: "GB", lat: 51.507, lon: -0.128, popM: 9.0, coastal: 0.35, inland: 0.9 },
  { name: "Birmingham", country: "GB", lat: 52.486, lon: -1.89, popM: 2.6, coastal: 0.1, inland: 1.0 },
  { name: "Manchester", country: "GB", lat: 53.48, lon: -2.242, popM: 2.8, coastal: 0.3, inland: 0.95 },
  { name: "Leeds", country: "GB", lat: 53.8, lon: -1.549, popM: 1.9, coastal: 0.15, inland: 1.0 },
  { name: "Liverpool", country: "GB", lat: 53.408, lon: -2.992, popM: 1.5, coastal: 0.7, inland: 0.85 },
  { name: "Sheffield", country: "GB", lat: 53.381, lon: -1.47, popM: 1.4, coastal: 0.1, inland: 1.05 },
  { name: "Bristol", country: "GB", lat: 51.455, lon: -2.588, popM: 1.1, coastal: 0.4, inland: 0.9 },
  { name: "Newcastle", country: "GB", lat: 54.978, lon: -1.617, popM: 1.1, coastal: 0.6, inland: 0.95 },
  { name: "Nottingham", country: "GB", lat: 52.954, lon: -1.15, popM: 0.8, coastal: 0.1, inland: 1.0 },
  { name: "Leicester", country: "GB", lat: 52.636, lon: -1.139, popM: 0.7, coastal: 0.1, inland: 1.0 },
  { name: "Southampton", country: "GB", lat: 50.91, lon: -1.404, popM: 0.6, coastal: 0.8, inland: 0.8 },
  { name: "Brighton", country: "GB", lat: 50.823, lon: -0.137, popM: 0.6, coastal: 0.9, inland: 0.75 },
  { name: "Cardiff", country: "GB", lat: 51.481, lon: -3.179, popM: 0.5, coastal: 0.6, inland: 0.85 },
  { name: "Edinburgh", country: "GB", lat: 55.953, lon: -3.188, popM: 0.5, coastal: 0.5, inland: 0.9 },
  { name: "Glasgow", country: "GB", lat: 55.861, lon: -4.25, popM: 1.7, coastal: 0.4, inland: 0.9 },
  { name: "Belfast", country: "GB", lat: 54.597, lon: -5.93, popM: 0.6, coastal: 0.55, inland: 0.85 },
  { name: "Norwich", country: "GB", lat: 52.63, lon: 1.297, popM: 0.4, coastal: 0.5, inland: 0.85 },
  { name: "Plymouth", country: "GB", lat: 50.375, lon: -4.143, popM: 0.3, coastal: 0.9, inland: 0.8 },
  { name: "York", country: "GB", lat: 53.96, lon: -1.087, popM: 0.2, coastal: 0.2, inland: 1.0 },
  { name: "Oxford", country: "GB", lat: 51.752, lon: -1.258, popM: 0.25, coastal: 0.15, inland: 0.95 },
  { name: "Cambridge", country: "GB", lat: 52.205, lon: 0.119, popM: 0.2, coastal: 0.2, inland: 0.9 },
  { name: "Exeter", country: "GB", lat: 50.718, lon: -3.533, popM: 0.2, coastal: 0.55, inland: 0.85 },
  { name: "Swansea", country: "GB", lat: 51.621, lon: -3.944, popM: 0.3, coastal: 0.85, inland: 0.8 },
  { name: "Aberdeen", country: "GB", lat: 57.15, lon: -2.094, popM: 0.3, coastal: 0.85, inland: 0.85 },
  { name: "Reading", country: "GB", lat: 51.454, lon: -0.978, popM: 0.35, coastal: 0.2, inland: 0.95 },
  { name: "Coventry", country: "GB", lat: 52.406, lon: -1.512, popM: 0.4, coastal: 0.05, inland: 1.05 },
  { name: "Hull", country: "GB", lat: 53.767, lon: -0.327, popM: 0.3, coastal: 0.6, inland: 0.95 },
  { name: "Stoke", country: "GB", lat: 53.003, lon: -2.182, popM: 0.4, coastal: 0.05, inland: 1.0 },
  { name: "Derby", country: "GB", lat: 52.921, lon: -1.476, popM: 0.3, coastal: 0.05, inland: 1.0 },
  { name: "Preston", country: "GB", lat: 53.763, lon: -2.703, popM: 0.2, coastal: 0.45, inland: 0.95 },
  { name: "Sunderland", country: "GB", lat: 54.906, lon: -1.381, popM: 0.3, coastal: 0.7, inland: 0.9 },
  { name: "Milton Keynes", country: "GB", lat: 52.04, lon: -0.76, popM: 0.3, coastal: 0.1, inland: 1.0 },
  { name: "Bournemouth", country: "GB", lat: 50.72, lon: -1.88, popM: 0.4, coastal: 0.85, inland: 0.75 },
  { name: "Ipswich", country: "GB", lat: 52.056, lon: 1.148, popM: 0.2, coastal: 0.55, inland: 0.85 },
  { name: "Bradford", country: "GB", lat: 53.796, lon: -1.759, popM: 0.5, coastal: 0.1, inland: 1.0 },
  { name: "Sydney", country: "AU", lat: -33.868, lon: 151.209, popM: 5.3, coastal: 0.9, inland: 0.7 },
  { name: "Melbourne", country: "AU", lat: -37.814, lon: 144.963, popM: 5.2, coastal: 0.7, inland: 0.75 },
  { name: "Brisbane", country: "AU", lat: -27.47, lon: 153.026, popM: 2.6, coastal: 0.6, inland: 0.8 },
  { name: "Perth", country: "AU", lat: -31.95, lon: 115.86, popM: 2.2, coastal: 0.85, inland: 0.85 },
  { name: "Adelaide", country: "AU", lat: -34.928, lon: 138.601, popM: 1.4, coastal: 0.7, inland: 0.85 },
  { name: "Canberra", country: "AU", lat: -35.28, lon: 149.13, popM: 0.5, coastal: 0.15, inland: 1.05 },
  { name: "Hobart", country: "AU", lat: -42.882, lon: 147.327, popM: 0.25, coastal: 0.8, inland: 0.8 },
  { name: "Gold Coast", country: "AU", lat: -28.017, lon: 153.4, popM: 0.7, coastal: 0.9, inland: 0.7 },
  { name: "Newcastle NSW", country: "AU", lat: -32.928, lon: 151.781, popM: 0.5, coastal: 0.9, inland: 0.75 },
  { name: "Cape Town", country: "ZA", lat: -33.925, lon: 18.424, popM: 4.6, coastal: 0.9, inland: 0.6 },
  { name: "Johannesburg", country: "ZA", lat: -26.204, lon: 28.047, popM: 6.0, coastal: 0.0, inland: 1.1 },
  { name: "Pretoria", country: "ZA", lat: -25.747, lon: 28.229, popM: 2.5, coastal: 0.0, inland: 1.1 },
  { name: "Durban", country: "ZA", lat: -29.858, lon: 31.021, popM: 3.7, coastal: 0.95, inland: 0.6 },
  { name: "Port Elizabeth", country: "ZA", lat: -33.96, lon: 25.602, popM: 1.3, coastal: 0.9, inland: 0.65 },
  { name: "Bloemfontein", country: "ZA", lat: -29.086, lon: 26.159, popM: 0.75, coastal: 0.0, inland: 1.1 },
  { name: "East London", country: "ZA", lat: -33.029, lon: 27.905, popM: 0.5, coastal: 0.9, inland: 0.65 },
  { name: "Dublin", country: "IE", lat: 53.35, lon: -6.26, popM: 1.4, coastal: 0.6, inland: 0.8 },
  { name: "Cork", country: "IE", lat: 51.898, lon: -8.475, popM: 0.4, coastal: 0.8, inland: 0.75 },
  { name: "Galway", country: "IE", lat: 53.27, lon: -9.057, popM: 0.1, coastal: 0.95, inland: 0.7 },
  { name: "Limerick", country: "IE", lat: 52.663, lon: -8.626, popM: 0.1, coastal: 0.6, inland: 0.8 },
  { name: "Waterford", country: "IE", lat: 52.259, lon: -7.11, popM: 0.06, coastal: 0.8, inland: 0.75 },
  { name: "New York", country: "US", lat: 40.713, lon: -74.006, popM: 8.5, coastal: 0.85, inland: 0.95 },
  { name: "Washington", country: "US", lat: 38.907, lon: -77.037, popM: 6.3, coastal: 0.5, inland: 1.0 },
  { name: "Boston", country: "US", lat: 42.36, lon: -71.059, popM: 4.9, coastal: 0.8, inland: 0.95 },
  { name: "Chicago", country: "US", lat: 41.878, lon: -87.63, popM: 9.5, coastal: 0.2, inland: 1.15 },
  { name: "Denver", country: "US", lat: 39.739, lon: -104.99, popM: 2.9, coastal: 0.0, inland: 1.1 },
  { name: "Seattle", country: "US", lat: 47.606, lon: -122.332, popM: 4.0, coastal: 0.75, inland: 0.9 },
  { name: "Austin", country: "US", lat: 30.267, lon: -97.743, popM: 2.3, coastal: 0.1, inland: 1.05 },
  { name: "San Francisco", country: "US", lat: 37.775, lon: -122.419, popM: 4.7, coastal: 0.9, inland: 0.75 },
  { name: "Minneapolis", country: "US", lat: 44.978, lon: -93.265, popM: 3.7, coastal: 0.0, inland: 1.2 },
  { name: "Atlanta", country: "US", lat: 33.749, lon: -84.388, popM: 6.1, coastal: 0.2, inland: 1.05 },
  { name: "Auckland", country: "NZ", lat: -36.848, lon: 174.763, popM: 1.7, coastal: 0.9, inland: 0.75 },
  { name: "Wellington", country: "NZ", lat: -41.287, lon: 174.776, popM: 0.4, coastal: 0.95, inland: 0.65 },
  { name: "Christchurch", country: "NZ", lat: -43.532, lon: 172.636, popM: 0.4, coastal: 0.6, inland: 0.8 },
  { name: "Dunedin", country: "NZ", lat: -45.878, lon: 170.502, popM: 0.13, coastal: 0.8, inland: 0.75 },
  { name: "Tokyo", country: "JP", lat: 35.676, lon: 139.65, popM: 14.0, coastal: 0.6, inland: 0.95 },
  { name: "Osaka", country: "JP", lat: 34.694, lon: 135.502, popM: 19.0, coastal: 0.7, inland: 0.95 },
  { name: "Berlin", country: "DE", lat: 52.52, lon: 13.405, popM: 3.7, coastal: 0.05, inland: 1.05 },
  { name: "Hamburg", country: "DE", lat: 53.551, lon: 9.993, popM: 1.9, coastal: 0.55, inland: 0.95 },
];

const PLACES = [
  "Willow", "Alder", "Birch", "Hawthorn", "Fern", "Bramble", "Marsh", "Rush", "Reed", "Sedge",
  "Mill", "Ford", "Weir", "Lock", "Bridge", "Ferry", "Quay", "Harbour", "Cliffe", "Bourne",
  "Holt", "Shaw", "Vale", "Rise", "Grove", "Hollow", "Common", "Green", "Meadow", "Heath",
  "Lakeside", "Riverside", "Hillside", "Woodland", "Orchard", "Cedar", "Elm", "Oak", "Pine",
];
const SUFFIX = ["Park", "Common", "Green", "Fields", "Meadow", "Woods", "Downs", "Reserve"];

const COUNTRY_CODE: Record<Country, string> = {
  GB: "GB", AU: "AU", ZA: "ZA", IE: "IE", US: "US", NZ: "NZ", JP: "JP", DE: "DE",
};

/* ------------------------------------------------------------------ *
 * Course demand score
 * ------------------------------------------------------------------ */

export const CDS_WEIGHTS = [
  { key: "climb", label: "Climb density", weight: 0.3, unit: "m/km" },
  { key: "bend", label: "Bend load", weight: 0.22, unit: "1 − straightness" },
  { key: "corners", label: "Corner count", weight: 0.16, unit: "turns" },
  { key: "surface", label: "Surface resistance", weight: 0.14, unit: "factor" },
  { key: "grade", label: "Maximum grade", weight: 0.12, unit: "%" },
  { key: "laps", label: "Lap penalty", weight: 0.06, unit: "laps" },
] as const;

const SURFACE_FACTOR: Record<Surface, number> = {
  tarmac: 0,
  gravel: 0.35,
  mixed: 0.5,
  grass: 0.75,
  trail: 1,
};

/** Seconds added to mean finish time by surface, calibrated to typical 5 km pace losses. */
const SURFACE_TIME_ADD: Record<Surface, number> = {
  tarmac: 0,
  gravel: 12,
  mixed: 18,
  grass: 30,
  trail: 46,
};

/* ------------------------------------------------------------------ *
 * Generator
 * ------------------------------------------------------------------ */

const START = Date.UTC(2018, 0, 6); // first Saturday of 2018
const LONG_WEEKS = 412; // ~7.9 years
const SHORT_WEEKS = 78; // 1.5 years

function saturdays(count: number): { day: number; iso: string; doy: number }[] {
  const out: { day: number; iso: string; doy: number }[] = [];
  for (let i = 0; i < count; i++) {
    const d = new Date(START + i * 7 * 864e5);
    const day = Math.round((d.getTime() - START) / 864e5);
    const doy = Math.floor((d.getTime() - Date.UTC(d.getUTCFullYear(), 0, 0)) / 864e5);
    out.push({ day, iso: d.toISOString().slice(0, 10), doy });
  }
  return out;
}

/** parkrun paused all events from March 2020; the panel mirrors that gap. */
const SUSPENDED = (iso: string) => iso >= "2020-03-21" && iso < "2021-07-24";

function buildEvents(seed: number): EventRow[] {
  const rand = mulberry32(seed);
  const gauss = gaussianFrom(rand);
  const rows: EventRow[] = [];

  // Grow the network: more events in larger cities, weighted by population.
  const total = 168;
  const weights = CITIES.map((c) => Math.pow(c.popM, 0.55) * (0.7 + rand() * 0.6));
  const weightSum = weights.reduce((a, b) => a + b, 0);
  const allocation = CITIES.map((_, i) => Math.max(1, Math.round((weights[i] / weightSum) * total)));

  const used = new Set<string>();
  let counter = 0;

  for (let ci = 0; ci < CITIES.length; ci++) {
    const city = CITIES[ci];
    for (let k = 0; k < allocation[ci]; k++) {
      counter++;
      let name = `${PLACES[Math.floor(rand() * PLACES.length)]} ${SUFFIX[Math.floor(rand() * SUFFIX.length)]}`;
      let guard = 0;
      while (used.has(name) && guard++ < 40) {
        name = `${PLACES[Math.floor(rand() * PLACES.length)]} ${SUFFIX[Math.floor(rand() * SUFFIX.length)]}`;
      }
      used.add(name);

      const topologyRoll = rand();
      const topology: Topology =
        topologyRoll < 0.54 ? "single loop" : topologyRoll < 0.74 ? "multi-lap" : topologyRoll < 0.92 ? "out-and-back" : "point-to-point";
      const laps = topology === "multi-lap" ? 2 + (rand() < 0.35 ? 1 : 0) : 1;

      const straight =
        topology === "point-to-point"
          ? 0.62 + rand() * 0.3
          : topology === "single loop"
            ? 0.1 + rand() * 0.22
            : topology === "out-and-back"
              ? 0.03 + rand() * 0.1
              : 0.05 + rand() * 0.12;

      const surfaceRoll = rand();
      const surface: Surface =
        surfaceRoll < 0.3 ? "tarmac" : surfaceRoll < 0.55 ? "gravel" : surfaceRoll < 0.75 ? "grass" : surfaceRoll < 0.94 ? "mixed" : "trail";

      // Hilly cities get hillier courses; a few outliers are genuinely brutal.
      const hillyCity = /Sheffield|Edinburgh|Glasgow|Bristol|Bradford|Wellington|Dunedin|Cape Town|Seattle|San Francisco/.test(city.name);
      const climb = Math.max(1.5, Math.exp(Math.log(hillyCity ? 26 : 11) + gauss() * 0.55));
      const maxGrade = 1.2 + climb * (0.18 + rand() * 0.22);

      const corners = Math.round(4 + (1 - straight) * 46 + rand() * 6);
      const areaHa = 8 + Math.pow(rand(), 1.6) * 260;
      const woodland = Math.min(1, Math.max(0, rand() * 0.7 + (areaHa > 80 ? 0.15 : 0)));
      const water = Math.min(1, Math.max(0, rand() * 0.5 + (areaHa > 60 ? 0.1 : 0)));

      const founded = 2008 + Math.floor(rand() * 17);
      const imd = Math.min(10, Math.max(1, Math.round(1 + rand() * 9)));
      const urban = Math.min(1, Math.max(0.15, 0.35 + rand() * 0.65));

      const cdsRaw =
        CDS_WEIGHTS[0].weight * Math.log(climb) +
        CDS_WEIGHTS[1].weight * (1 - straight) * 2.6 +
        CDS_WEIGHTS[2].weight * (corners / 40) +
        CDS_WEIGHTS[3].weight * SURFACE_FACTOR[surface] +
        CDS_WEIGHTS[4].weight * (maxGrade / 14) +
        CDS_WEIGHTS[5].weight * (laps / 3);

      const longPanel = rand() < 0.26;
      const latentTime = gauss() * 54;

      const femaleShare = Math.min(0.62, Math.max(0.44, 0.535 + gauss() * 0.035));
      const ageMedian = Math.round(38 + gauss() * 7 + (city.country === "GB" ? 0 : 2));

      rows.push({
        id: `${COUNTRY_CODE[city.country]}-${String(counter).padStart(3, "0")}`,
        name,
        city: city.name,
        country: city.country,
        // Jitter events within ~8 km of the city centroid.
        lat: city.lat + gauss() * 0.05,
        lon: city.lon + gauss() * 0.07,
        popM: city.popM,
        imd,
        urban,
        founded,
        surface,
        topology,
        laps,
        straight,
        sinuosity: 1 / Math.max(straight, 0.04),
        climb,
        maxGrade,
        corners,
        areaHa,
        woodland,
        water,
        attendance: 0,
        meanS: 0,
        medianS: 0,
        adherence: 0,
        growth: 0,
        volatility: 0,
        firstShare: 0,
        ageMedian,
        femaleShare,
        cds: cdsRaw,
        latentTime,
        longPanel,
        weeks: [],
      });
    }
  }

  // Rescale CDS to a 0–100 index across the network.
  const raws = rows.map((r) => r.cds);
  const lo = Math.min(...raws);
  const hi = Math.max(...raws);
  for (const r of rows) r.cds = Math.round(((r.cds - lo) / (hi - lo)) * 1000) / 10;

  // --- weekly panel -------------------------------------------------
  const cal = saturdays(LONG_WEEKS);

  for (const ev of rows) {
    const city = CITIES.find((c) => c.name === ev.city)!;
    const hemis = city.lat < 0 ? 182 : 0;
    const annualMean = 27 - 0.31 * Math.abs(city.lat) + (city.country === "GB" ? 0.4 : 0);
    const amp = (7 + 0.16 * Math.abs(city.lat)) * (0.75 + 0.45 * city.inland);
    const startIdx = ev.longPanel ? 0 : LONG_WEEKS - SHORT_WEEKS;

    let ar = 0;
    let tempAr = 0;
    let wetAr = 0;
    const history: Week[] = [];
    const rainWindow: number[] = [];

    for (let i = startIdx; i < LONG_WEEKS; i++) {
      const c = cal[i];
      if (SUSPENDED(c.iso)) continue;
      const age = (2018 + i / 52.18) - ev.founded;
      if (age < 0) continue;

      // AR(1) weather anomalies.
      tempAr = 0.78 * tempAr + gauss() * 2.3;
      wetAr = 0.55 * wetAr + gauss() * 0.9;

      const seasonal = -Math.cos((2 * Math.PI * (c.doy - 15 - hemis)) / 365.25);
      const temp = annualMean + 0.5 * amp * seasonal + tempAr;
      const app = temp + (city.coastal > 0.6 ? -0.8 : 0) + (temp > 18 ? (temp - 18) * 0.35 : 0);

      const wetProb = 0.24 + 0.16 * city.coastal + 0.05 * Math.max(0, wetAr);
      const wet = rand() < wetProb;
      const rain = wet ? Math.min(30, Math.exp(Math.log(1.6) + gauss() * 0.75)) : 0;
      const wind = Math.max(2, 9 + 7 * city.coastal + 3 * Math.max(0, -seasonal) + gauss() * 3.5 + Math.max(0, wetAr) * 2);
      const hum = Math.min(98, Math.max(35, 68 + 16 * city.coastal + 14 * (wet ? 1 : 0) + gauss() * 6 - (temp > 20 ? 8 : 0)));

      rainWindow.push(rain);
      if (rainWindow.length > 7) rainWindow.shift();
      const rain7 = rainWindow.reduce((a, b) => a + b, 0);

      // --- attendance ------------------------------------------------
      ar = 0.72 * ar + gauss() * 0.075;
      const years = Math.max(0, age);
      const ramp = 0.34 + 0.66 / (1 + Math.exp(-(years - 1.4) * 0.85));
      const january = Math.exp(-0.5 * ((c.doy - 8) / 11) ** 2) * 0.17;
      const december = Math.exp(-0.5 * ((c.doy - 356) / 9) ** 2) * -0.11;
      const august = Math.exp(-0.5 * ((c.doy - 219) / 16) ** 2) * (city.country === "GB" ? -0.06 : -0.02);

      const heat = temp > 12 ? -0.0015 * (temp - 12) ** 2 : 0;
      const cold = temp < 5 ? -0.01 * (5 - temp) : 0;
      const rainEffect = -0.018 * Math.min(rain, 12);
      const windEffect = -0.0042 * Math.max(0, wind - 12);
      const ground = -0.004 * Math.min(rain7, 55);
      const hill = -0.0016 * ev.climb;
      const deprivation = -0.019 * (10 - ev.imd);

      const mu =
        Math.log(baseFieldFor(ev)) +
        Math.log(ramp) +
        january +
        december +
        august +
        heat +
        cold +
        rainEffect +
        windEffect +
        ground +
        hill +
        deprivation +
        ar;
      const fin = Math.max(6, Math.round(Math.exp(mu + 0.055 * gauss())));

      // --- times -----------------------------------------------------
      const surfaceAdd = SURFACE_TIME_ADD[ev.surface];
      const weatherSlow =
        0.95 * Math.max(0, temp - 14) ** 1.25 +
        7 * (rain > 1 ? 1 : 0) +
        0.3 * Math.max(0, wind - 14) +
        0.5 * Math.max(0, hum - 85);
      const meanS =
        1592 +
        2.35 * ev.climb +
        64 * (1 - ev.straight) +
        7 * ev.laps +
        surfaceAdd +
        weatherSlow +
        16 * Math.log(fin / 180) +
        (ev.ageMedian - 39) * 3.1 +
        ev.latentTime +
        17 * gauss();

      const vol = Math.max(8, Math.round(fin * (0.07 + rand() * 0.035) + 4));
      const first = Math.max(0, Math.round(fin * (0.055 + rand() * 0.05 + (years < 1.2 ? 0.08 : 0))));

      history.push({
        day: c.day,
        iso: c.iso,
        fin,
        vol,
        first,
        meanS,
        p10S: meanS * (0.69 + rand() * 0.05),
        p90S: meanS * (1.36 + rand() * 0.08),
        grade: Math.min(88, Math.max(38, 59 - (ev.cds - 40) * 0.09 + (ev.ageMedian - 39) * 0.4 + gauss() * 4)),
        temp,
        app,
        rain,
        wind,
        hum,
        rain7,
        anom7: temp - (annualMean + 0.5 * amp * seasonal),
      });
    }

    ev.weeks = history;
    const fins = history.map((w) => w.fin);
    const times = history.map((w) => w.meanS);
    ev.attendance = Math.round(fins.reduce((a, b) => a + b, 0) / Math.max(1, fins.length));
    ev.meanS = Math.round(times.reduce((a, b) => a + b, 0) / Math.max(1, times.length));
    ev.medianS = Math.round(times.slice().sort((a, b) => a - b)[Math.floor(times.length / 2)] ?? 0);
    ev.firstShare = history.reduce((a, w) => a + w.first, 0) / Math.max(1, fins.reduce((a, b) => a + b, 0));
    const half = Math.floor(fins.length / 2);
    const g = fins.length > 8 ? (avg(fins.slice(half)) - avg(fins.slice(0, half))) / Math.max(1, avg(fins.slice(0, half))) : 0;
    ev.growth = g;
    const pct = fins.map((f) => f / Math.max(1, ev.attendance) - 1);
    ev.volatility = pct.length > 2 ? Math.sqrt(pct.reduce((a, b) => a + b * b, 0) / (pct.length - 1)) : 0;
    ev.adherence = 0;
  }

  return rows;
}

/** Per-event baseline field size, before weather and seasonality. */
function baseFieldFor(ev: EventRow): number {
  const h = hashString(ev.id);
  const jitter = ((h % 1000) / 1000 - 0.5) * 0.55;
  // A small flagship tail: a handful of events draw fields several times the median.
  const flagship = hashString(ev.id + "f") % 100 < 8 ? 2.2 : 1;
  return (
    flagship *
    Math.exp(4.55 + 0.5 * Math.log(ev.popM) + 0.3 * ev.urban - 0.03 * (10 - ev.imd) + jitter)
  );
}

function hashString(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

const avg = (v: number[]) => (v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0);

/* ------------------------------------------------------------------ *
 * Runner survival cohort
 * ------------------------------------------------------------------ */

function buildRunners(events: EventRow[], seed: number): Runner[] {
  const rand = mulberry32(seed ^ 0x9e3779b9);
  const gauss = gaussianFrom(rand);
  const bands: Runner["cohort"][] = ["18–24", "25–34", "35–44", "45–54", "55–64", "65+"];
  const bandWeight = [0.09, 0.24, 0.28, 0.22, 0.12, 0.05];
  const sorted = events.slice().sort((a, b) => a.cds - b.cds);
  const runners: Runner[] = [];

  for (let i = 0; i < 7200; i++) {
    let r = rand();
    let b = 0;
    while (b < bandWeight.length - 1 && r > bandWeight[b]) {
      r -= bandWeight[b];
      b++;
    }
    const cohort = bands[b];
    const sex: Runner["sex"] = rand() < 0.545 ? "female" : "male";
    const courseTertile = Math.floor(rand() * 3) as 0 | 1 | 2;
    const firstRain = Math.max(0, rand() < 0.32 ? Math.exp(Math.log(2) + gauss() * 0.8) : 0);
    const eventSize = 80 + rand() * 620;

    // Two latent classes: habit-formers and transients. Calibrated so that
    // ~62% are still active at 52 weeks, in line with Stevinson & Hickson.
    const habit = rand() < 0.66;
    const baseHazard = habit ? 0.0034 : 0.03;
    const ageEffect = bandFactor(cohort);
    const sexEffect = sex === "female" ? 1.1 : 1;
    const courseEffect = 1 + courseTertile * 0.16;
    const rainEffect = 1 + Math.min(firstRain, 8) * 0.02;
    const sizeEffect = Math.exp(-0.00055 * (eventSize - 200) * 0.02) * (eventSize > 500 ? 1.12 : 1);
    const multiplier = ageEffect * sexEffect * courseEffect * rainEffect * sizeEffect;

    let weeksActive = 0;
    let dropped: 0 | 1 = 0;
    for (let w = 1; w <= 104; w++) {
      // Hazard declines after the first month, then rises slowly (life gets in the way).
      const shape = 1.5 * Math.exp(-w / 6) + 0.55 + 0.006 * w;
      const hazard = Math.min(0.5, baseHazard * multiplier * shape);
      weeksActive = w;
      if (rand() < hazard) {
        dropped = 1;
        break;
      }
    }

    runners.push({
      cohort,
      sex,
      weeks: weeksActive,
      dropped,
      courseTertile,
      firstRain,
      eventSize,
    });
  }

  // Course tertile assignment is independent but bounded by the observed CDS spread.
  void sorted;
  return runners;
}

function bandFactor(band: Runner["cohort"]): number {
  switch (band) {
    case "18–24":
      return 1.55;
    case "25–34":
      return 1.3;
    case "35–44":
      return 1.0;
    case "45–54":
      return 0.86;
    case "55–64":
      return 0.76;
    default:
      return 0.7;
  }
}

/* ------------------------------------------------------------------ *
 * Public corpus
 * ------------------------------------------------------------------ */

export const SEED = 20260812;

const EVENTS_INTERNAL = buildEvents(SEED);
export const EVENTS: EventRow[] = EVENTS_INTERNAL;
export const RUNNERS: Runner[] = buildRunners(EVENTS_INTERNAL, SEED);
export const CITIES_LIST = CITIES;

/** Counts used in the methods and corpus panels. */
export const CORPUS_STATS = (() => {
  const weeks = EVENTS.reduce((a, e) => a + e.weeks.length, 0);
  const dates = EVENTS.flatMap((e) => e.weeks.map((w) => w.iso)).sort();
  const finishers = EVENTS.reduce((a, e) => a + e.weeks.reduce((b, w) => b + w.fin, 0), 0);
  const vols = EVENTS.reduce((a, e) => a + e.weeks.reduce((b, w) => b + w.vol, 0), 0);
  const fields = EVENTS.map((e) => e.attendance).sort((a, b) => a - b);
  return {
    events: EVENTS.length,
    weeks,
    finishers,
    vols,
    from: dates[0],
    to: dates[dates.length - 1],
    countries: new Set(EVENTS.map((e) => e.country)).size,
    runners: RUNNERS.length,
    meanField: Math.round(finishers / Math.max(1, weeks)),
    medianField: fields[Math.floor(fields.length / 2)] ?? 0,
  };
})();

export const COUNTRY_LABEL: Record<Country, string> = {
  GB: "United Kingdom",
  AU: "Australia",
  ZA: "South Africa",
  IE: "Ireland",
  US: "United States",
  NZ: "New Zealand",
  JP: "Japan",
  DE: "Germany",
};

export const SURFACES: Surface[] = ["tarmac", "gravel", "grass", "mixed", "trail"];
export const TOPOLOGIES: Topology[] = ["single loop", "multi-lap", "out-and-back", "point-to-point"];

export const allWeeks = (): Week[] => EVENTS.flatMap((e) => e.weeks);

/** Week-level rows for models: one row per event-week, with event metadata attached. */
export interface PanelRow {
  event: EventRow;
  week: Week;
}

export const PANEL: PanelRow[] = EVENTS.flatMap((event) => event.weeks.map((week) => ({ event, week })));

/** Aggregate weekly totals across the long panel, for time-series charts. */
export function weeklyAggregate(): { iso: string; day: number; fin: number; vol: number; events: number; meanS: number; temp: number }[] {
  const map = new Map<string, { iso: string; day: number; fin: number; vol: number; events: number; meanSum: number; tempSum: number }>();
  for (const e of EVENTS) {
    if (!e.longPanel) continue;
    for (const w of e.weeks) {
      const cur = map.get(w.iso);
      if (cur) {
        cur.fin += w.fin;
        cur.vol += w.vol;
        cur.events += 1;
        cur.meanSum += w.meanS;
        cur.tempSum += w.temp;
      } else {
        map.set(w.iso, { iso: w.iso, day: w.day, fin: w.fin, vol: w.vol, events: 1, meanSum: w.meanS, tempSum: w.temp });
      }
    }
  }
  return Array.from(map.values())
    .sort((a, b) => a.day - b.day)
    .map((r) => ({
      iso: r.iso,
      day: r.day,
      fin: r.fin,
      vol: r.vol,
      events: r.events,
      meanS: r.meanSum / r.events,
      temp: r.tempSum / r.events,
    }));
}

/** Correlations between the covariates we actually model. */
export const MODEL_VARS = [
  { key: "temp", label: "Temperature" },
  { key: "rain", label: "Rain" },
  { key: "wind", label: "Wind" },
  { key: "hum", label: "Humidity" },
  { key: "rain7", label: "7-day rain" },
  { key: "climb", label: "Climb / km" },
  { key: "straight", label: "Straightness" },
  { key: "corners", label: "Corners" },
  { key: "popM", label: "Catchment pop." },
  { key: "imd", label: "Deprivation" },
  { key: "cds", label: "Course score" },
  { key: "fin", label: "Attendance" },
] as const;
