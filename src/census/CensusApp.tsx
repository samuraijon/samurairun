import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { CreditsPage, Plate, SeasonStrip, images } from "./Plate";
import { ExplorePage } from "./ExplorePage";

/* ------------------------------------------------------------------ *
 * Types and helpers
 * ------------------------------------------------------------------ */

type Week = {
  event: string;
  name: string;
  country: string;
  lat: number;
  date: string;
  year: number;
  iso_week: number;
  month: number;
  finishers: number;
  volunteers: number | null;
  volunteer_ratio: number | null;
  median_min: number | null;
  p10_min: number | null;
  p90_min: number | null;
  apparent_temperature_c: number | null;
  wind_kmh: number | null;
  sunrise: string | null;
  daylight_hours: number | null;
  weather_missing: boolean;
  route_status?: string;
  route_version?: string;
  route_gpx?: string;
  route_approximate?: boolean;
  route_basis?: string;
};

type RouteVersion = {
  id: string;
  length_m: number;
  laps: number;
  points: number;
  first_seen: string;
  last_seen: string;
  gpx: string;
  observations: number;
};

type Routes = {
  generated: string;
  acceptance: string;
  source: string;
  events: {
    slug: string;
    name: string;
    country: string;
    lat: number;
    lon: number;
    course_page: string;
    versions: RouteVersion[];
  }[];
  unrouted: { slug: string; status: string; reason: string }[];
  summary: { events: number; routed: number; versions: number; unrouted: number };
};

type EventRow = {
  slug: string;
  name: string;
  country: string;
  lat: number;
  lon: number;
  weeks: number;
  rows: number;
  median_secs: number | null;
  volunteer_weeks: number;
  volunteers_total: number;
  volunteer_ratio: number | null;
  history_volunteer_roles: number;
  history_first_date: string | null;
  history_last_date: string | null;
  verdict: string;
  captures: number;
};

type VolunteerSummary = {
  published_weeks: number;
  weeks_with_volunteers: number;
  coverage: number;
  volunteer_roles_in_matched_weeks: number;
  median_volunteers: number | null;
  events_with_history_capture: number;
  events_with_published_weeks: number;
  history_volunteer_roles_all_events: number;
  note: string;
};

type Figures = {
  coverage: {
    ecdf: { weeks: number; share: number }[];
    lorenz: { events: number; rows: number }[];
    zero_week_events: number;
    weeks_histogram: Record<string, number>;
    totals: {
      events_frame: number;
      events_with_captures: number;
      cdx_captures: number;
      cdx_no_captures: number;
      cdx_unavailable: number;
      cdx_answered: number;
      cdx_not_reached: number;
      event_weeks: number;
      possible_event_weeks: number;
      share_of_possible: number;
      rows: number;
      weather_joined: number;
      median_week_rows: number;
      top_event: string;
      top_event_share: number;
      weeks_by_country: Record<string, number>;
    };
  };
  map: { slug: string; country: string; lat: number; lon: number; weeks: number; rows: number }[];
  ridgeline: {
    groups: { country: string; weeks: number; quantiles: number[]; median: number }[];
    floor: number;
  };
  hexbin: {
    cells: { x: number; y: number; n: number }[];
    slopes: { event: string; slope: number; weeks: number; field: number }[];
  };
  temperature: {
    estimable: boolean;
    weeks: number;
    events: number;
    curve?: { temp: number; effect: number; lo: number; hi: number }[];
    per_10c?: number;
    per_10c_lo?: number;
    per_10c_hi?: number;
    weeks_per_event_median?: number;
    slopes?: { event: string; slope_per_c: number; weeks: number }[];
    reason?: string;
  };
  coefficients: { estimable: boolean; weeks: number; events: number; reason?: string };
  variance: { events: number; weeks: number; event_share: number; week_share: number; within_share: number };
  selection: { by_country: { country: string; events: number; capture_rate: number }[] };
  months: { month: number; weeks: number; events: number; median_min: number; daylight_hours: number | null }[];
  environment: {
    weeks_joined: number;
    weeks_total: number;
    share: number;
    multi_week_events: number;
    multi_week_weeks: number;
    temperature_min: number | null;
    temperature_max: number | null;
    sunrise_min: string | null;
    sunrise_max: string | null;
  };
  correlations: {
    variables: { key: string; label: string }[];
    rho: (number | null)[][];
    n: number[][];
    q: (number | null)[][];
    pairs: { a: string; b: string; label_a: string; label_b: string; rho: number; n: number; q?: number }[];
    pairs_tested: number;
    min_n: number;
    weeks: number;
    method: string;
  };
  repeats: {
    events_with_multiple_weeks: number;
    events_in_panel: number;
    rows_multiweek: number;
    rows_all: number;
    runners_multiweek: number;
    repeat_runners: number;
    repeat_appearances: number;
    repeat_share_multiweek: number;
    repeat_share_all: number;
    paired_changes: number;
    median_change_secs: number | null;
    share_faster: number | null;
    by_event: {
      event: string;
      weeks: number;
      rows: number;
      runners: number;
      repeat_runners: number;
      repeat_appearances: number;
      repeat_share: number;
      median_change_secs: number | null;
    }[];
    floor_weeks: number;
    method: string;
  };
  activity: {
    rows: number;
    finisher_hours: number;
    finisher_km: number;
    mean_minutes: number | null;
    by_country: { country: string; finishers: number; hours: number; km: number }[];
    by_month: { month: number; finishers: number; hours: number }[];
    note: string;
  };
};

type Model = {
  estimable: boolean;
  rows?: number;
  events?: number;
  reason?: string;
  mae?: Record<string, number>;
  gbm_vs_linear_pct?: number;
};

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const int = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n.toLocaleString("en-GB"));
const pct = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? "—" : `${(v * 100).toFixed(d)}%`);
const one = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? "—" : v.toFixed(d));
const hhmm = (value: string | null | undefined) => {
  if (!value) return "—";
  const match = value.match(/(\d{2}:\d{2})/);
  return match ? match[1] : value;
};

function useJson<T>(name: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`${import.meta.env.BASE_URL}census/${name}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`${response.status}`))))
      .then((payload) => live && setData(payload as T))
      .catch((reason) => live && setError(String(reason)));
    return () => {
      live = false;
    };
  }, [name]);
  return { data, error };
}

function useNarrow() {
  const [narrow, setNarrow] = useState(false);
  useEffect(() => {
    const read = () => setNarrow(window.innerWidth < 760);
    read();
    window.addEventListener("resize", read);
    return () => window.removeEventListener("resize", read);
  }, []);
  return narrow;
}

function useRoute() {
  const read = () => window.location.hash.replace(/^#\/?/, "").split("?")[0] || "paper";
  const [route, setRoute] = useState(read);
  useEffect(() => {
    const change = () => setRoute(read());
    window.addEventListener("hashchange", change);
    return () => window.removeEventListener("hashchange", change);
  }, []);
  return route;
}

/* ------------------------------------------------------------------ *
 * Shell
 * ------------------------------------------------------------------ */

function Header() {
  return (
    <header className="census-header">
      <a className="census-brand" href="#/">
        <span className="census-brand__mark" aria-hidden="true" />
        <span>Samurai Run</span>
      </a>
      <nav className="census-nav" aria-label="Sections">
        <a href="#/">Paper</a>
        <a href="#/data">Data</a>
        <a href="#/explore">Explore</a>
        <a href="#/methods">Methods</a>
        <a href="#/open">
          <span className="census-nav__long">Open data</span>
          <span className="census-nav__short">Open</span>
        </a>
      </nav>
      <span className="census-badge">multi-year archive census · D-008</span>
    </header>
  );
}

function Footer({ coverage }: { coverage: Figures["coverage"] }) {
  return (
    <footer className="census-footer">
      <div>
        <strong>Samurai Run</strong> is an independent research project about free, weekly,
        mass-participation running. It is not affiliated with parkrun. We never request a
        parkrun host: pages come from Internet Archive captures and are reduced to aggregates.
      </div>
      <div className="mono">
        {int(coverage.totals.event_weeks)} event-weeks · {int(coverage.totals.rows)} finishers ·{" "}
        {int(coverage.totals.events_with_captures)}/{int(coverage.totals.events_frame)} events
      </div>
      <div>
        Weather: ERA5 via Open-Meteo; not-held audit: NASA POWER. Photographs are illustrative and individually
        credited. <a href="#/credits">Image credits</a> · <a href="#/data">Data</a> ·{" "}
        <a href="#/explore">Explore</a> · <a href="#/methods">Methods</a> ·{" "}
        <a href="#/open">Open data</a>.
      </div>
    </footer>
  );
}

/* ------------------------------------------------------------------ *
 * Figure primitives
 * ------------------------------------------------------------------ */

function Figure({
  number,
  title,
  caption,
  source,
  children,
}: {
  number: number;
  title: string;
  caption: string;
  source: string;
  children: ReactNode;
}) {
  return (
    <figure className="census-figure" id={`figure-${number}`}>
      <div className="census-figure__head">
        <span>Figure {number}</span>
        <strong>{title}</strong>
      </div>
      <div className="census-figure__body">{children}</div>
      <figcaption>
        {caption} <a href="#/data">Data</a>
        <span>{source}</span>
      </figcaption>
    </figure>
  );
}

function MapFigure({ data }: { data: Figures["map"] }) {
  const width = 760;
  const height = 340;
  const project = (lon: number, lat: number) => ({
    x: 44 + ((lon + 180) / 360) * (width - 68),
    y: 16 + ((78 - lat) / 140) * (height - 42),
  });
  const captured = data.filter((d) => d.weeks > 0);
  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Events in the archive frame">
        {[-150, -100, -50, 0, 50, 100, 150].map((lon) => {
          const p = project(lon, 0);
          return (
            <g key={lon}>
              <line x1={p.x} y1={16} x2={p.x} y2={height - 26} stroke="rgba(26,24,21,0.06)" />
              <text x={p.x} y={height - 12} textAnchor="middle" className="census-tick">
                {lon}°
              </text>
            </g>
          );
        })}
        {[60, 40, 20, 0, -20, -40].map((lat) => {
          const p = project(0, lat);
          return (
            <g key={lat}>
              <line x1={44} y1={p.y} x2={width - 24} y2={p.y} stroke="rgba(26,24,21,0.06)" />
              <text x={40} y={p.y + 3} textAnchor="end" className="census-tick">
                {lat}°
              </text>
            </g>
          );
        })}
        {data
          .filter((d) => d.weeks === 0)
          .map((d) => {
            const p = project(d.lon, d.lat);
            return <circle key={d.slug} cx={p.x} cy={p.y} r={1.2} fill="rgba(26,24,21,0.18)" />;
          })}
        {captured.map((d) => {
          const p = project(d.lon, d.lat);
          return (
            <circle key={d.slug} cx={p.x} cy={p.y} r={2 + Math.min(5, d.weeks)} fill="var(--accent)" fillOpacity={0.72}>
              <title>{`${d.slug} · ${d.weeks} weeks · ${int(d.rows)} rows`}</title>
            </circle>
          );
        })}
      </svg>
      <p className="census-legend">
        <span className="dot dot--ink" /> {int(data.length - captured.length)} frame events without a usable week
        <span className="dot dot--accent" /> {int(captured.length)} captured events
      </p>
    </div>
  );
}

function CoverageFigure({ coverage }: { coverage: Figures["coverage"] }) {
  const width = 760;
  const height = 300;
  const left = 46;
  const bottom = 56;
  const hist = coverage.weeks_histogram;
  // Zero-week events are a separate count, not a bar: drawing 2,372 of them
  // compresses every captured event into a single pixel.
  const keys = Object.keys(hist)
    .map(Number)
    .filter((key) => key > 0)
    .sort((a, b) => a - b);
  const maxCount = Math.max(1, ...keys.map((key) => hist[String(key)] ?? 0));
  const barWidth = (width - left - 20) / Math.max(1, keys.length);
  const x = (i: number) => left + i * barWidth + barWidth / 2;
  const yShare = (v: number) => height - bottom - v * (height - bottom - 16) * 0.9;
  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Weeks per event and coverage ECDF">
        {keys.map((key, i) => (
          <g key={key}>
            <rect
              x={x(i) - barWidth * 0.36}
              y={height - bottom - (hist[String(key)] / maxCount) * 150}
              width={barWidth * 0.72}
              height={(hist[String(key)] / maxCount) * 150}
              fill="rgba(26,24,21,0.16)"
            />
            <text x={x(i)} y={height - 34} textAnchor="middle" className="census-tick">
              {key}
            </text>
          </g>
        ))}
        {coverage.ecdf.map((point, i) => {
          const px = x(Math.max(0, keys.indexOf(point.weeks)));
          return i === 0 ? null : (
            <line
              key={point.weeks}
              x1={x(Math.max(0, keys.indexOf(coverage.ecdf[i - 1].weeks)))}
              y1={yShare(coverage.ecdf[i - 1].share)}
              x2={px}
              y2={yShare(point.share)}
              stroke="var(--accent)"
              strokeWidth="2"
            />
          );
        })}
        {coverage.ecdf.map((point) => (
          <circle key={`p${point.weeks}`} cx={x(Math.max(0, keys.indexOf(point.weeks)))} cy={yShare(point.share)} r="2.6" fill="var(--accent)" />
        ))}
        <text x={left} y={height - 10} className="census-tick">
          usable weeks per event (bars) · share at or below (line)
        </text>
        <text x={width - 8} y={height - 10} textAnchor="end" className="census-tick">
          zero-week {int(coverage.zero_week_events)}
        </text>
      </svg>
    </div>
  );
}

const SHORT_COUNTRY: Record<string, string> = {
  "United Kingdom": "UK",
  Australia: "AUS",
  Netherlands: "NED",
  Poland: "POL",
  Denmark: "DEN",
  "United States": "USA",
  Singapore: "SGP",
  "South Africa": "RSA",
  Sweden: "SWE",
  Ireland: "IRL",
  Canada: "CAN",
  Germany: "GER",
  "New Zealand": "NZ",
  Austria: "AUT",
  Finland: "FIN",
  Italy: "ITA",
};

function RidgelineFigure({ data }: { data: Figures["ridgeline"] }) {
  const narrow = useNarrow();
  const groups = data.groups;
  if (!groups.length) return <p className="census-empty">No country reaches the 20-week reporting floor.</p>;
  const width = 760;
  const height = 90 + groups.length * 58;
  const values = groups.flatMap((g) => g.quantiles);
  const lo = Math.min(...values) - 1;
  const hi = Math.max(...values) + 1;
  const x = (v: number) => 130 + ((v - lo) / (hi - lo)) * (width - 220);
  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Distribution of weekly median finish time by country">
        {[20, 25, 30, 35, 40].filter((t) => t > lo && t < hi).map((tick) => (
          <g key={tick}>
            <line x1={x(tick)} y1={16} x2={x(tick)} y2={height - 24} stroke="rgba(26,24,21,0.08)" />
            <text x={x(tick)} y={height - 8} textAnchor="middle" className="census-tick">
              {tick} min
            </text>
          </g>
        ))}
        {groups.map((group, index) => {
          const base = 44 + index * 58;
          const points = group.quantiles.map((value, i) => {
            const px = x(value);
            const py = base - Math.sin((i / (group.quantiles.length - 1)) * Math.PI) * 20;
            return `${px},${py}`;
          });
          return (
            <g key={group.country}>
              <text x={118} y={base + 3} textAnchor="end" className="census-label">
                {narrow ? SHORT_COUNTRY[group.country] ?? group.country : group.country}
              </text>
              <polyline points={`${x(group.quantiles[0])},${base} ${points.join(" ")} ${x(group.quantiles[group.quantiles.length - 1])},${base}`} fill="rgba(217,43,31,0.14)" stroke="var(--accent)" strokeWidth="1.4" />
              <circle cx={x(group.median)} cy={base} r="2.8" fill="var(--ink)" />
              <text x={width - 40} y={base + 3} textAnchor="end" className="census-tick">
                {group.weeks} weeks
              </text>
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function HexbinFigure({ data }: { data: Figures["hexbin"] }) {
  const width = 760;
  const height = 300;
  const left = 48;
  const bottom = 38;
  const xLo = 0;
  const xHi = 1000;
  const yLo = 20;
  const yHi = 50;
  const x = (v: number) => left + ((v - xLo) / (xHi - xLo)) * (width - left - 18);
  const y = (v: number) => 14 + ((yHi - v) / (yHi - yLo)) * (height - 14 - bottom);
  const max = Math.max(1, ...data.cells.map((c) => c.n));
  const cellW = (width - left - 18) / 40 + 1;
  const cellH = (height - 14 - bottom) / 30 + 1;
  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Field size against median finish time">
        {[20, 25, 30, 35, 40, 45].map((tick) => (
          <g key={tick}>
            <line x1={left} y1={y(tick)} x2={width - 18} y2={y(tick)} stroke="rgba(26,24,21,0.08)" />
            <text x={left - 6} y={y(tick) + 3} textAnchor="end" className="census-tick">
              {tick}
            </text>
          </g>
        ))}
        {[0, 250, 500, 750, 1000].map((tick) => (
          <text key={tick} x={x(tick)} y={height - 10} textAnchor="middle" className="census-tick">
            {tick}
          </text>
        ))}
        {data.cells.map((cell) => (
          <rect
            key={`${cell.x}-${cell.y}`}
            x={x(cell.x) - cellW / 2}
            y={y(cell.y) - cellH / 2}
            width={cellW}
            height={cellH}
            fill="var(--accent)"
            fillOpacity={0.12 + (cell.n / max) * 0.78}
          >
            <title>{`${cell.n} event-weeks`}</title>
          </rect>
        ))}
        <text x={left} y={12} className="census-tick">
          weekly median (min)
        </text>
        <text x={width - 26} y={height - 30} textAnchor="end" className="census-tick">
          finishers →
        </text>
      </svg>
    </div>
  );
}

function VarianceFigure({ data }: { data: Figures["variance"] }) {
  const narrow = useNarrow();
  const width = 760;
  const height = narrow ? 214 : 150;
  const parts = [
    { key: "event", label: "between events", value: data.event_share, colour: "var(--accent)" },
    { key: "week", label: "between weeks within event", value: data.week_share, colour: "rgba(217,43,31,0.45)" },
    { key: "within", label: "within week", value: data.within_share, colour: "rgba(26,24,21,0.25)" },
  ];
  let offset = 0;
  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Variance decomposition of weekly median finish time">
        {parts.map((part) => {
          const x = 24 + offset * (width - 48);
          const w = part.value * (width - 48);
          offset += part.value;
          return (
            <g key={part.key}>
              <rect x={x} y={38} width={Math.max(0, w)} height={30} fill={part.colour} />
              {part.value > 0.08 && (
                <text x={x + w / 2} y={58} textAnchor="middle" className="census-bar-label">
                  {pct(part.value)}
                </text>
              )}
            </g>
          );
        })}
        {parts.map((part, i) => (
          <g key={`legend-${part.key}`}>
            <rect x={narrow ? 24 : 24 + i * 210} y={narrow ? 96 + i * 22 : 94} width={10} height={10} fill={part.colour} />
            <text x={narrow ? 40 : 40 + i * 210} y={narrow ? 105 + i * 22 : 103} className="census-tick">
              {part.label}
            </text>
          </g>
        ))}
        <text x={24} y={narrow ? 192 : 132} className="census-tick">
          {data.weeks} event-weeks · {data.events} events · weekly median finish time
        </text>
      </svg>
    </div>
  );
}

function MonthsFigure({ data }: { data: Figures["months"] }) {
  const width = 760;
  const height = 260;
  const left = 42;
  const bottom = 34;
  const maxWeeks = Math.max(1, ...data.map((d) => d.weeks));
  const maxDay = Math.max(1, ...data.map((d) => d.daylight_hours ?? 0));
  const barW = (width - left - 20) / 12;
  const y = (v: number) => height - bottom - (v / maxWeeks) * (height - bottom - 20);
  const yd = (v: number) => height - bottom - (v / maxDay) * (height - bottom - 20);
  const points = data
    .map((d, i) => `${left + i * barW + barW / 2},${yd(d.daylight_hours ?? 0)}`)
    .join(" ");
  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Captured weeks and daylight by month">
        {data.map((d, i) => (
          <g key={d.month}>
            <rect x={left + i * barW + barW * 0.18} y={y(d.weeks)} width={barW * 0.64} height={height - bottom - y(d.weeks)} fill="rgba(26,24,21,0.16)" />
            <text x={left + i * barW + barW / 2} y={height - 12} textAnchor="middle" className="census-tick">
              {MONTHS[d.month - 1]}
            </text>
          </g>
        ))}
        <polyline points={points} fill="none" stroke="var(--accent)" strokeWidth="2" />
        <text x={left} y={14} className="census-tick">
          bars: captured weeks · line: mean daylight at start
        </text>
      </svg>
    </div>
  );
}

function SelectionFigure({ data }: { data: Figures["selection"] }) {
  const narrow = useNarrow();
  const rows = data.by_country.slice(0, 10);
  const width = 760;
  const rowH = 24;
  const height = 30 + rows.length * rowH;
  // A 0-100% axis makes every observed rate a one-pixel bar.  Scale to the
  // observed maximum, rounded up to the next whole percent, with a 5% floor.
  const observed = Math.max(0, ...rows.map((row) => row.capture_rate));
  const xMax = Math.min(1, Math.max(0.05, Math.ceil(observed * 100) / 100));
  const x = (v: number) => 190 + (v / xMax) * (width - 240);
  const ticks = [0, xMax / 2, xMax];
  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Capture rate by country">
        {ticks.map((tick) => (
          <g key={tick}>
            <line x1={x(tick)} y1={16} x2={x(tick)} y2={height - 8} stroke="rgba(26,24,21,0.08)" />
            <text x={x(tick)} y={height - 6} textAnchor="middle" className="census-tick">
              {Number((tick * 100).toFixed(1))}%
            </text>
          </g>
        ))}
        {rows.map((row, i) => (
          <g key={row.country}>
            <text x={180} y={34 + i * rowH} textAnchor="end" className="census-label">
              {narrow ? `${SHORT_COUNTRY[row.country] ?? row.country} (${row.events})` : row.country}
            </text>
            <rect x={x(0)} y={22 + i * rowH} width={Math.max(1, x(row.capture_rate) - x(0))} height={14} fill="var(--accent)" fillOpacity="0.72" />
            <text x={x(row.capture_rate) + 5} y={34 + i * rowH} className="census-tick">
              {narrow ? pct(row.capture_rate, 0) : `${pct(row.capture_rate, 0)} of ${row.events}`}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function SlopesFigure({ data }: { data: Figures["temperature"] }) {
  const slopes = data.slopes ?? [];
  if (!slopes.length) return <p className="census-empty">No event has four weather-joined weeks, so no event slope is drawn.</p>;
  const width = 760;
  const height = 250;
  const lo = Math.min(-1, ...slopes.map((s) => s.slope_per_c));
  const hi = Math.max(1, ...slopes.map((s) => s.slope_per_c));
  const x = (v: number) => 60 + ((v - lo) / (hi - lo)) * (width - 90);
  const y = (i: number) => 24 + (i / Math.max(1, slopes.length - 1)) * (height - 60);
  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Within-event temperature slopes">
        <line x1={x(0)} y1={12} x2={x(0)} y2={height - 34} stroke="rgba(26,24,21,0.4)" strokeDasharray="3 4" />
        {slopes.map((s, i) => (
          <g key={s.event}>
            <circle cx={x(s.slope_per_c)} cy={y(i)} r={2 + Math.min(3, s.weeks / 2)} fill="var(--accent)" />
            <text x={width - 10} y={y(i) + 3} textAnchor="end" className="census-tick">
              {s.event} ({s.weeks})
            </text>
          </g>
        ))}
        <text x={x(0)} y={height - 12} textAnchor="middle" className="census-tick">
          0 · minutes per °C
        </text>
      </svg>
    </div>
  );
}

function FunnelFigure({ coverage }: { coverage: Figures["coverage"] }) {
  const rows = [
    { label: "frame events", value: coverage.totals.events_frame, colour: "rgba(26,24,21,0.22)" },
    { label: "captured events", value: coverage.totals.events_with_captures, colour: "var(--accent)" },
    { label: "event-weeks", value: coverage.totals.event_weeks, colour: "rgba(217,43,31,0.55)" },
    { label: "weather weeks", value: coverage.totals.weather_joined, colour: "rgba(217,43,31,0.3)" },
  ];
  const width = 760;
  const height = 170;
  const max = Math.max(...rows.map((r) => r.value), 1);
  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Census funnel">
        {rows.map((row, i) => {
          const w = (row.value / max) * 420;
          return (
            <g key={row.label}>
              <text x={170} y={28 + i * 34} textAnchor="end" className="census-label">
                {row.label}
              </text>
              <rect x={184} y={16 + i * 34} width={Math.max(2, w)} height={18} fill={row.colour} />
              <text x={184 + Math.max(2, w) + 6} y={29 + i * 34} className="census-tick">
                {int(row.value)}
              </text>
            </g>
          );
        })}
        <text x={184} y={height - 8} className="census-tick">
          {pct(coverage.totals.share_of_possible, 2)} of the {int(coverage.totals.possible_event_weeks)} possible event-weeks
        </text>
      </svg>
    </div>
  );
}

function CorrelationFigure({ data }: { data: Figures["correlations"] }) {
  const narrow = useNarrow();
  const size = data.variables.length;
  const cell = narrow ? 22 : 38;
  const left = narrow ? 48 : 166;
  const top = narrow ? 74 : 190;
  const width = left + size * cell + (narrow ? 6 : 18);
  const height = top + size * cell + (narrow ? 10 : 24);
  const short: Record<string, string> = {
    apparent_temperature_c: "apparent temp",
    median_grade: "age grade",
    median_min: "median time",
    first_timer_share: "first-timer share",
    sun_elevation_deg: "sun elevation",
    daylight_hours: "daylight",
    precipitation_mm: "rain",
    humidity_pct: "humidity",
    male_share: "male share",
    pb_share: "PB share",
    finishers: "field size",
    wind_kmh: "wind",
    spread: "p10-p90 spread",
  };
  const compact: Record<string, string> = {
    finishers: "field",
    median_min: "time",
    spread: "spread",
    apparent_temperature_c: "temp",
    precipitation_mm: "rain",
    wind_kmh: "wind",
    humidity_pct: "humid",
    daylight_hours: "day",
    sun_elevation_deg: "sun",
    first_timer_share: "1st",
    pb_share: "PB",
    male_share: "male",
    median_grade: "grade",
  };
  const label = (key: string, fallback: string) =>
    narrow ? compact[key] ?? fallback : short[key] ?? fallback;
  const colour = (value: number | null) => {
    if (value === null) return "rgba(26,24,21,0.05)";
    const alpha = Math.min(0.92, 0.1 + Math.abs(value) * 0.85);
    return value >= 0 ? `rgba(217,43,31,${alpha})` : `rgba(43,92,120,${alpha})`;
  };
  const qText = (q: number | null) =>
    q === null ? "q not computed" : q < 0.0001 ? "q < 0.0001" : `q = ${q.toFixed(3)}`;
  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Spearman rank-correlation matrix of event-week variables">
        {data.variables.map((variable, j) => (
          <text
            key={`top-${variable.key}`}
            x={left + j * cell + cell / 2}
            y={top - 6}
            transform={`rotate(-45 ${left + j * cell + cell / 2} ${top - 6})`}
            textAnchor="start"
            className={narrow ? "census-corr-row" : "census-tick"}
          >
            {label(variable.key, variable.label)}
          </text>
        ))}
        {data.variables.map((variable, i) => (
          <text
            key={`left-${variable.key}`}
            x={left - 5}
            y={top + i * cell + cell / 2 + 2}
            textAnchor="end"
            className={narrow ? "census-corr-row" : "census-label"}
          >
            {label(variable.key, variable.label)}
          </text>
        ))}
        {data.variables.map((row, i) =>
          data.variables.map((column, j) => {
            const rho = data.rho[i]?.[j] ?? null;
            const n = data.n[i]?.[j] ?? 0;
            const q = data.q[i]?.[j] ?? null;
            return (
              <g key={`${row.key}-${column.key}`}>
                <rect
                  x={left + j * cell}
                  y={top + i * cell}
                  width={cell - 1}
                  height={cell - 1}
                  rx={2}
                  fill={colour(rho)}
                >
                  <title>{`${row.label} × ${column.label}: ${
                    rho === null ? "not computed" : `rho ${rho.toFixed(3)}, n ${n}, ${qText(q)}`
                  }`}</title>
                </rect>
                {!narrow && rho !== null && i !== j && Math.abs(rho) >= 0.25 && (
                  <text
                    x={left + j * cell + (cell - 1) / 2}
                    y={top + i * cell + (cell - 1) / 2 + 3}
                    textAnchor="middle"
                    className="census-corr-value"
                    fill={Math.abs(rho) > 0.55 ? "#fff8f0" : "var(--ink)"}
                  >
                    {rho.toFixed(2)}
                  </text>
                )}
              </g>
            );
          }),
        )}
      </svg>
      <p className="census-legend">
        <span className="dot dot--accent" /> positive rank association
        <span className="dot dot--ink" /> negative rank association · blank: fewer than {data.min_n} shared weeks
      </p>
      {narrow && (
        <p className="census-scroll-note">Colour shows rank correlation; exact coefficients are in the table on the data page.</p>
      )}
    </div>
  );
}

function RepeatsFigure({ data }: { data: Figures["repeats"] }) {
  const rows = data.by_event;
  if (!rows.length) return <p className="census-empty">No event has two usable weeks.</p>;
  const width = 760;
  const rowH = 30;
  const left = 200;
  const right = 190;
  const height = 62 + rows.length * rowH;
  const maxShare = Math.max(0.5, ...rows.map((row) => row.repeat_share));
  const x = (value: number) => left + (value / maxShare) * (width - left - right);
  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Repeat appearances by event">
        {[0, 0.25, 0.5].filter((tick) => tick <= maxShare).map((tick) => (
          <g key={tick}>
            <line x1={x(tick)} y1={18} x2={x(tick)} y2={height - 30} stroke="rgba(26,24,21,0.08)" />
            <text x={x(tick)} y={height - 40} textAnchor="middle" className="census-tick">
              {Math.round(tick * 100)}%
            </text>
          </g>
        ))}
        {rows.map((row, i) => (
          <g key={row.event}>
            <text x={left - 8} y={30 + i * rowH} textAnchor="end" className="census-label">
              {row.event}
            </text>
            <rect x={left} y={19 + i * rowH} width={Math.max(1, x(row.repeat_share) - left)} height={16} fill="var(--accent)" fillOpacity="0.72" />
            <text x={Math.max(x(row.repeat_share), left) + 6} y={31 + i * rowH} className="census-tick">
              {int(row.repeat_appearances)} repeats · {row.weeks} w
            </text>
          </g>
        ))}
        <text x={left} y={height - 14} className="census-tick">
          share with an earlier appearance at the same event
        </text>
      </svg>
    </div>
  );
}

function ActivityFigure({ data }: { data: Figures["activity"] }) {
  const narrow = useNarrow();
  const rows = data.by_country;
  const width = narrow ? 390 : 760;
  const rowH = 26;
  const left = narrow ? 88 : 130;
  const right = narrow ? 110 : 210;
  const height = 24 + rows.length * rowH;
  const maxHours = Math.max(1, ...rows.map((row) => row.hours));
  const x = (value: number) => left + (value / maxHours) * (width - left - right);
  return (
    <div>
      <div className="census-readiness">
        <div><strong>{int(data.finisher_hours)}</strong><span>finisher-hours in captured weeks</span></div>
        <div><strong>{int(data.finisher_km)}</strong><span>finisher-kilometres at 5 km each</span></div>
        <div><strong>{one(data.mean_minutes, 1)}</strong><span>mean minutes per finisher</span></div>
        <div className="census-readiness__note">{data.note}.</div>
      </div>
      <div className="census-svg">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Captured activity volume by country">
          {rows.map((row, i) => (
            <g key={row.country}>
              <text x={left - 8} y={18 + i * rowH} textAnchor="end" className="census-label">
                {narrow ? SHORT_COUNTRY[row.country] ?? row.country : row.country}
              </text>
              <rect x={left} y={8 + i * rowH} width={Math.max(1, x(row.hours) - left)} height={15} fill="var(--accent)" fillOpacity="0.62" />
              <text x={x(row.hours) + 6} y={20 + i * rowH} className="census-tick">
                {narrow ? `${int(row.hours)} h` : `${int(row.hours)} h · ${int(row.km)} km`}
              </text>
            </g>
          ))}
          <text x={left} y={height - 4} className="census-tick">
            {narrow ? `${int(data.rows)} finishers` : `finisher-hours by country · ${int(data.rows)} finishers`}
          </text>
        </svg>
      </div>
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Paper
 * ------------------------------------------------------------------ */

function Section({
  id,
  number,
  title,
  lede,
  children,
}: {
  id: string;
  number: string;
  title: string;
  lede: string;
  children: ReactNode;
}) {
  return (
    <section className="census-section" id={id}>
      <header>
        <span>{number}</span>
        <div>
          <h2>{title}</h2>
          <p>{lede}</p>
        </div>
      </header>
      {children}
    </section>
  );
}

export function Paper({ figures, model }: { figures: Figures; model: Model | null }) {
  const c = figures.coverage.totals;
  const countries = Object.keys(c.weeks_by_country).length;
  const rowsPerWeek = c.event_weeks ? c.rows / c.event_weeks : 0;
  const multi = figures.environment.multi_week_events;
  const plate = (id: string) => images.plates.find((item) => item.id === id)!;
  const corr = (a: string, b: string) => {
    const i = figures.correlations.variables.findIndex((variable) => variable.key === a);
    const j = figures.correlations.variables.findIndex((variable) => variable.key === b);
    return {
      rho: i >= 0 && j >= 0 ? figures.correlations.rho[i][j] : null,
      q: i >= 0 && j >= 0 ? figures.correlations.q[i][j] : null,
      n: i >= 0 && j >= 0 ? figures.correlations.n[i][j] : 0,
    };
  };
  const qLabel = (q: number | null) =>
    q === null ? "q not computed" : q < 0.0001 ? "q < 0.0001" : `q = ${q.toFixed(3)}`;
  return (
    <article className="census-paper">
      <header className="census-masthead census-masthead--hero">
        <div className="census-hero">
          <Plate image={images.hero} variant="hero" />
          <div className="census-hero__scrim" />
          <div className="census-hero__content">
            <div className="census-kicker census-kicker--light">
              <span /> Working paper · data study <span /> 8 December 2026
            </div>
            <h1>What the parkrun archive holds</h1>
            <p className="census-subtitle">
              A careful census of the Saturdays the Internet Archive kept, and an honest account
              of what those records can support.
            </p>
            <p className="census-hero__credit">
              Photograph: {images.hero.credit} · {images.hero.license} ·{" "}
              <a href="#/credits">image credits</a>
            </p>
          </div>
        </div>
        <div className="census-masthead__body">
          <p className="census-standfirst">
            Every Saturday, thousands of people run, walk and volunteer at parkrun. This paper
            asks a narrower question: how much of those years did the public web archive
            preserve, and what can we responsibly learn from it?
          </p>
          <div className="census-stats">
            <div><strong>{int(c.events_with_captures)}</strong><span>of {int(c.events_frame)} events captured</span></div>
            <div><strong>{int(c.event_weeks)}</strong><span>usable event-weeks</span></div>
            <div><strong>{int(c.rows)}</strong><span>de-identified finishers</span></div>
            <div><strong>{countries}</strong><span>countries represented</span></div>
            <div><strong>{pct(c.share_of_possible, 2)}</strong><span>of possible event-weeks</span></div>
            <div><strong>{int(c.weather_joined)}</strong><span>weather-joined weeks</span></div>
          </div>
        </div>
      </header>

      <section className="census-abstract">
        <h2>Abstract</h2>
        <div>
          <h3>Background</h3>
          <p>
            Every Saturday, thousands of people run, walk and volunteer at parkrun. The results
            are published week by week, but no public archive keeps them together. Research has
            therefore tended to use a handful of events, or a short run of weeks, and to
            generalise carefully from there.
          </p>
        </div>
        <div>
          <h3>Data</h3>
          <p>
            We began with the archived parkrun event list: {int(c.events_frame)} senior events in{" "}
            {countries} countries. For each event we asked the Internet Archive what it held for
            across the captured years, replayed every usable page, and kept the weeks that passed the release rules.
            The result is {int(c.event_weeks)} usable event-weeks ({pct(c.share_of_possible, 2)} of
            the {int(c.possible_event_weeks)} possible) from {int(c.events_with_captures)} events,
            covering {int(c.rows)} finishers at k ≥ 10.
          </p>
        </div>
        <div>
          <h3>Methods</h3>
          <p>
            Each event receives a verdict. Pages are parsed to position, sex, age category, age
            grade and time; names, clubs and barcodes are removed. Weekly medians and quantiles
            are aggregated, and weather is joined only for the race window. The analysis plan was
            registered before execution (D-008), so the choices are visible before the results.
          </p>
        </div>
        <div>
          <h3>Results</h3>
          <p>
            The archive keeps a minority of events, and usually a single Saturday of each.{" "}
            {int(figures.coverage.zero_week_events)} events have no usable week; captured events
            contribute {one(c.event_weeks / Math.max(1, c.events_with_captures), 2)} weeks on
            average. {pct(figures.variance.event_share)} of the variance in weekly median finish
            time is between events, and {pct(figures.variance.week_share)} is between weeks within
            an event. Only {int(multi)} events have three or more weather-joined weeks, so the
            pre-registered within-event temperature model is not estimable. No environmental
            effect is reported. Where the panel is repeated, {pct(figures.repeats.repeat_share_multiweek)} of
            finisher rows are repeat name keys, and the field's age grade tracks median time more
            closely ({one(corr("median_min", "median_grade").rho, 2)}) than apparent temperature
            does ({one(corr("median_min", "apparent_temperature_c").rho, 2)}).
          </p>
        </div>
        <div>
          <h3>Conclusions</h3>
          <p>
            The limit is not the model. It is how much of the year the archive kept. A census of
            this archive can describe fields, times and capture selection, but it cannot yet
            separate a weather effect from the event and the week. We publish the funnel and the
            per-event verdicts so the claim can be checked, and extended, as coverage grows.
          </p>
        </div>
        <p className="census-keywords">
          <strong>Keywords:</strong> parkrun; Internet Archive; coverage census; measurement;
          missing data; reproducibility.
        </p>
      </section>

      <Section
        id="archive"
        number="1"
        title="What the archive preserved"
        lede="A census of what exists, not of what happened. Each event receives a verdict."
      >
        <p>
          The frame is the archived parkrun event list: {int(c.events_frame)} senior events with
          coordinates and a country domain. Junior events are excluded. For each event we asked
          the archive's CDX index for captures of its results pages across the frame's history. A
          capture is usable when the replayed page carries a date inside the census window and at
          least ten timed finishers; names are
          removed as the page is parsed. What remains is a set of Saturdays the archive actually
          kept. It is not the same as the set of Saturdays that were run.
        </p>
        <Plate image={plate("plate-archive")} variant="inset" />
        <p>
          Figure 1 maps that set. Grey points are events with no usable week; vermilion points are
          captured events, sized by the number of weeks. The map describes coverage, not
          attendance. Capture is concentrated in the United Kingdom, where the frame is densest
          and where the crawl began, and it is sparse in newer parkrun countries.
        </p>
        <Figure
          number={1}
          title="The frame, and which events the archive kept"
          caption="Every point is a frame event. Grey points yielded no usable week; vermilion points are captured, with the radius growing with the number of weeks."
          source={`${int(c.events_frame)} frame events · ${int(c.events_with_captures)} captured · ${int(c.event_weeks)} weeks`}
        >
          <MapFigure data={figures.map} />
        </Figure>
        <p>
          Figure 2 shows the same fact as a distribution. Most captured events contribute a
          single week, and a small number contribute more. The line is the share of captured
          events at or below each count. No event in this release has a full season, so the weeks
          are a set of cross-sections rather than a panel.
        </p>
        <Figure
          number={2}
          title="Weeks per event"
          caption="Bars count events by the number of usable weeks. The line is the cumulative share of captured events; zero-week events are counted separately rather than drawn."
          source={`${int(figures.coverage.zero_week_events)} frame events with no usable week · ${int(c.events_with_captures)} captured events`}
        >
          <CoverageFigure coverage={figures.coverage} />
        </Figure>
        <Figure
          number={3}
          title="The census funnel"
          caption="From frame events to weather-joined weeks. Each step is a measured count, not a target, and no stage is imputed."
          source={`${pct(c.share_of_possible, 2)} of ${int(c.possible_event_weeks)} possible event-weeks`}
        >
          <FunnelFigure coverage={figures.coverage} />
        </Figure>
      </Section>

      <Section
        id="saturdays"
        number="2"
        title="A Saturday in the record"
        lede="What one captured week can tell us about field size and finish time."
      >
        <Plate image={plate("plate-crowd")} variant="wide" />
        <p>
          A captured week holds {int(c.median_week_rows)} finishers at the median and{" "}
          {one(rowsPerWeek, 1)} on average. In the largest national group the pooled weekly median
          finish time is{" "}
          {one(
            figures.hexbin.cells.length
              ? figures.ridgeline.groups[0]?.median ?? null
              : null,
            2,
          )}{" "}
          minutes. Figure 4 plots every event-week: field size on the horizontal axis, weekly
          median on the vertical. Darker cells hold more weeks. The relation is weakly positive
          and heavily overlapped, so the figure is a description, not an estimate of a field-size
          effect.
        </p>
        <Figure
          number={4}
          title="Field size and weekly median time"
          caption="One cell per occupied bin of the event-week scatter. Darker cells hold more weeks. The figure is descriptive, and no fitted line is claimed."
          source={`${int(c.event_weeks)} event-weeks · ${int(c.rows)} finishers`}
        >
          <HexbinFigure data={figures.hexbin} />
        </Figure>
        <p>
          Figure 5 shows the distribution of weekly medians by country, for countries above the
          seven-week reporting floor. The strips are quantile profiles, not individual finish
          times. They describe how the typical Saturday differs between countries; they do not
          describe how runners differ within one.
        </p>
        <Figure
          number={5}
          title="Weekly median finish time by country"
          caption={`Quantile profile of weekly medians for countries with at least ${figures.ridgeline.floor} captured weeks. The dot marks the median of medians.`}
          source={`${figures.ridgeline.groups.length} countries above the floor · ${int(c.event_weeks)} weeks`}
        >
          <RidgelineFigure data={figures.ridgeline} />
        </Figure>
      </Section>

      <Section
        id="variance"
        number="3"
        title="Where the variation lies"
        lede="Most of the difference is between places, not between Saturdays."
      >
        <p>
          Decomposing weekly median finish time into event, week-within-event and within-week
          components gives {pct(figures.variance.event_share)} between events,{" "}
          {pct(figures.variance.week_share)} between weeks within an event, and{" "}
          {pct(figures.variance.within_share)} within a week. The last share is zero by
          construction because the unit is the weekly median; the useful contrast is the first
          two.
        </p>
        <p>
          The consequence is about identification, not description. An event fixed effect absorbs
          almost everything, and a weather coefficient would be identified only from events
          observed on several Saturdays. That is why the environmental model in Section 4 is
          registered on events with at least three usable weeks.
        </p>
        <Figure
          number={6}
          title="Variance decomposition"
          caption="Share of variance in weekly median finish time attributable to event, week within event and residual. The unit is the weekly median, not an individual time."
          source={`${figures.variance.weeks} weeks · ${figures.variance.events} events`}
        >
          <VarianceFigure data={figures.variance} />
        </Figure>
      </Section>

      <Section
        id="weather"
        number="4"
        title="What the weather data can and cannot tell us"
        lede="The records are here. The comparison they need is not yet."
      >
        <p>
          Race-window apparent temperature, wind, humidity, precipitation and solar geometry were
          fetched for every captured event and reduced to the race window at fetch time.{" "}
          {int(figures.environment.weeks_joined)} of {int(figures.environment.weeks_total)} weeks
          have a weather record ({pct(figures.environment.share)}). The joined range runs from{" "}
          {one(figures.environment.temperature_min, 1)} °C to{" "}
          {one(figures.environment.temperature_max, 1)} °C apparent temperature.
        </p>
        <Plate image={plate("plate-rain")} variant="inset" />
        <p>
          The pre-registered model requires events with at least three usable weeks, event and
          ISO-week fixed effects, and event-clustered standard errors. Only {int(multi)} events
          and {int(figures.environment.multi_week_weeks)} weeks meet the threshold, so the model
          is <strong>not estimable</strong>. No coefficient, curve or significance test is
          reported. This is a statement about coverage, not evidence that weather does not
          matter: the data cannot tell those two apart yet.
        </p>
        <Figure
          number={7}
          title="Weather readiness"
          caption="Weeks with a weather record, and the subset in events with three or more joined weeks. The threshold is the pre-registered identification rule, not a judgement made after seeing the data."
          source={`${int(figures.environment.weeks_joined)} joined weeks · ${int(multi)} multi-week events · ${int(figures.environment.multi_week_weeks)} qualifying weeks`}
        >
          <div className="census-readiness">
            <div>
              <strong>{pct(figures.environment.share)}</strong>
              <span>of weeks joined to weather</span>
            </div>
            <div>
              <strong>{int(figures.environment.multi_week_weeks)}</strong>
              <span>weeks in events with ≥3 joined weeks</span>
            </div>
            <div>
              <strong>{int(multi)}</strong>
              <span>events meeting the design threshold</span>
            </div>
            <div className="census-readiness__note">
              {figures.temperature.estimable
                ? `Estimated within-event effect: ${one(figures.temperature.per_10c, 1)} min per 10 °C.`
                : "The within-event temperature model is not estimable at this coverage; no environmental effect is reported."}
            </div>
          </div>
        </Figure>
        <p>
          {(figures.temperature.slopes ?? []).length === 0
            ? "No event in this release has four weather-joined weeks, so Figure 8 is empty. We keep the panel visible because it shows the check that would be made: separate slopes, unpooled, with no interval."
            : `Figure 8 shows the separate slope for each of the ${(figures.temperature.slopes ?? []).length} events with four weather-joined weeks. The slopes are unpooled and carry no interval; they are a check on what repeated captures would make possible, not a result.`}
        </p>
        <Figure
          number={8}
          title="Within-event slopes where they exist"
          caption="Separate least-squares slopes of weekly median time on apparent temperature, for events with at least four joined weeks. They are descriptive and are not pooled into one estimate."
          source={`${(figures.temperature.slopes ?? []).length} events with ≥4 joined weeks`}
        >
          <SlopesFigure data={figures.temperature} />
        </Figure>
      </Section>

      <Section
        id="together"
        number="5"
        title="What moves together"
        lede="A rank-correlation map of the captured weeks, and what it does not identify."
      >
        <p>
          Figure 11 arranges every pair of event-week variables by Spearman rank correlation,
          with pairwise complete weeks and Benjamini-Hochberg control across the{" "}
          {int(figures.correlations.pairs_tested)} tested pairs. Two blocks are close to
          mechanical: daylight and solar elevation describe the same season ({" "}
          {one(corr("daylight_hours", "sun_elevation_deg").rho, 2)}), and age grade is computed
          from finish time, age and sex, so its association with median time ({" "}
          {one(corr("median_min", "median_grade").rho, 2)}) is partly arithmetic.
        </p>
        <Figure
          number={11}
          title={`Rank correlations across ${int(figures.correlations.weeks)} event-weeks`}
          caption={`Spearman rho for every pair with at least ${figures.correlations.min_n} shared weeks. Blank cells fall below that floor; the matrix is descriptive and does not control for event identity.`}
          source={`${int(figures.correlations.weeks)} weeks · ${int(figures.correlations.pairs_tested)} pairs tested · BH q`}
        >
          <CorrelationFigure data={figures.correlations} />
        </Figure>
        <p>
          Setting those two blocks aside, the informative pattern is composition. Weeks whose
          fields have older age grades have faster medians and narrower p10-p90 spreads ({" "}
          {one(corr("spread", "median_grade").rho, 2)}); larger fields also have tighter spreads ({" "}
          {one(corr("finishers", "spread").rho, 2)}); a higher male share goes with a faster
          median ({one(corr("median_min", "male_share").rho, 2)}). Apparent temperature is only
          weakly associated with median time ({" "}
          {one(corr("median_min", "apparent_temperature_c").rho, 2)},{" "}
          {qLabel(corr("median_min", "apparent_temperature_c").q)}), and it is entangled with
          daylight ({one(corr("apparent_temperature_c", "daylight_hours").rho, 2)}). A rank
          correlation across event-weeks is not a runner-level effect and does not hold the event
          fixed; it narrows what is worth modelling, and it is why the next model is compositional
          rather than meteorological.
        </p>
      </Section>

      <Section
        id="runners"
        number="6"
        title="The same runners, week after week"
        lede="Where the archive repeats an event, the same name keys can be followed."
      >
        <p>
          {int(figures.repeats.events_with_multiple_weeks)} events have at least two usable weeks. Within those, {int(figures.repeats.rows_multiweek)}{" "}
          finisher rows reduce to {int(figures.repeats.runners_multiweek)} distinct name keys;{" "}
          {int(figures.repeats.repeat_runners)} keys appear more than once, giving{" "}
          {int(figures.repeats.repeat_appearances)} repeat appearances, or{" "}
          {pct(figures.repeats.repeat_share_multiweek)} of rows in multi-week events ({" "}
          {pct(figures.repeats.repeat_share_all)} of all rows). Brandon Country Park, with ten
          weeks, reaches {pct(figures.repeats.by_event.find((row) => row.event === "brandoncountrypark")?.repeat_share ?? null)}.
        </p>
        <Figure
          number={12}
          title="Repeat appearances where an event repeats"
          caption="Share of finisher rows whose salted name key appeared in an earlier captured week at the same event. A key is pseudonymous, not an identity: names can collide and name changes break the link. Aggregates only."
          source={`${int(figures.repeats.events_with_multiple_weeks)} multi-week events · ${int(figures.repeats.repeat_appearances)} repeat appearances`}
        >
          <RepeatsFigure data={figures.repeats} />
        </Figure>
        <p>
          Across {int(figures.repeats.paired_changes)} consecutive pairs the median change is{" "}
          {one(figures.repeats.median_change_secs, 0)} seconds, and{" "}
          {pct(figures.repeats.share_faster)} of pairs are faster on the later appearance. This is
          a description of returning runners, not a training effect. Faster runners are more
          likely to return, returning runners may improve, and the events that repeat are not a
          random set. The archive cannot separate those three, and we do not.
        </p>
      </Section>

      <Section
        id="calendar"
        number="7"
        title="The year the archive kept"
        lede="Coverage moves with the calendar, and so does daylight."
      >
        <p>
          Captured weeks are not spread evenly across the captured years. Figure 9 counts them by month and
          overlays mean daylight at the race start. The pattern belongs to archiving as much as
          to running: capture intensity, event density and the order of the crawl all contribute.
          The monthly bars are therefore not an attendance series.
        </p>
        <Plate image={plate("plate-sunrise")} variant="inset" />
        <Figure
          number={9}
          title="Captured weeks and daylight by month"
          caption="Bars are captured event-weeks by calendar month; the line is mean daylight hours at the start hour for those weeks."
          source={`${int(c.event_weeks)} weeks · ${int(c.weather_joined)} with solar geometry`}
        >
          <MonthsFigure data={figures.months} />
        </Figure>
        <SeasonStrip />
        <p className="census-season-note">
          A year of Saturdays is not one uniform condition. These four photographs are
          illustrative, not census records: they are here to keep the calendar in view while the
          figure above does the measuring.
        </p>
      </Section>

      <Section
        id="selection"
        number="8"
        title="Which events were preserved"
        lede="Capture is a selection process, and it can be measured."
      >
        <p>
          Figure 10 reports the share of frame events with at least one usable week, by country.
          The differences are large, and they are not a ranking of parkrun countries. They combine
          the density of the frame, the age of an event, the archive's crawl history and the order
          in which this census reached each domain. The figure is here so that selection is
          visible, not because it identifies the cause.
        </p>
        <Figure
          number={10}
          title="Capture rate by country"
          caption="Share of frame events with at least one usable week, for the ten countries with the most frame events. These are counts, not population rates."
          source={`${int(c.events_with_captures)} captured of ${int(c.events_frame)} frame events`}
        >
          <SelectionFigure data={figures.selection} />
        </Figure>
        <p>
          Within the captured set, rows are concentrated: the largest event supplies{" "}
          {pct(c.top_event_share)} of all finishers. The Lorenz curve on the data page makes the
          same point for every event. Any pooled statistic is therefore a weighted description of
          a few large events. The paper says so rather than weighting the problem away.
        </p>
      </Section>

      <Section
        id="activity"
        number="9"
        title="The activity dividend"
        lede="What the captured weeks contain, in hours and kilometres, and what that cannot be made to mean."
      >
        <p>
          The {int(c.rows)} finishers in this release cover {int(figures.activity.finisher_km)}{" "}
          kilometres and {int(figures.activity.finisher_hours)} finisher-hours, at a mean of{" "}
          {one(figures.activity.mean_minutes, 1)} minutes per finisher. The United Kingdom supplies{" "}
          {int(figures.activity.by_country[0]?.finishers ?? 0)} finishers and{" "}
          {int(figures.activity.by_country[0]?.hours ?? 0)} hours; Australia supplies{" "}
          {int(figures.activity.by_country[1]?.finishers ?? 0)} finishers and{" "}
          {int(figures.activity.by_country[1]?.hours ?? 0)} hours. Figure 13 shows the volume by
          country.
        </p>
        <Figure
          number={13}
          title="Captured activity volume"
          caption="Finisher-hours and finisher-kilometres at 5 km per finisher, for the captured weeks only. This is a lower bound on activity in the captured fields, not an annual or national estimate."
          source={`${int(figures.activity.rows)} finishers · ${int(figures.activity.finisher_hours)} hours · ${int(figures.activity.by_country.length)} countries`}
        >
          <ActivityFigure data={figures.activity} />
        </Figure>
        <p>
          The public-health reading is deliberately narrow. These are minutes of walking and
          running in the captured fields, not health outcomes, and the weeks are selected by what
          the archive kept. A defensible extension would link local participation to an existing
          activity survey or to area-level health indicators, with a pre-registered denominator and
          a data-protection basis. That linkage is not in this release.
        </p>
        <p>
          The economic reading is narrower still. We do not convert finisher-hours into a money
          value or a share of GDP. A credible valuation needs local participation denominators,
          travel and substitution behaviour, and an agreed protocol for what counts as additional
          activity; the archive supplies none of them. Results pages carry no postcode, no
          residence and no income, so this paper makes no postcode or deprivation claim. What it
          can say is that the captured weeks contain a measurable volume of free physical activity,
          and that the volume is concentrated in the countries the archive preserved.
        </p>
      </Section>

      <Section
        id="power"
        number="10"
        title="What it would take to answer the weather question"
        lede="More events is not the same as more Saturdays per event."
      >
        <p>
          The census adds events quickly and weeks slowly. To identify a within-event temperature
          effect, the archive needs repeated Saturdays at the same event, not another hundred
          one-week events. At the observed yield, a design with event and week fixed effects would
          need roughly an order of magnitude more qualifying weeks than this release contains.
          That is a statement about the archive, and it is why the paper publishes the funnel
          rather than a marginal estimate.
        </p>
        <p>
          {model?.estimable
            ? `The grouped benchmark is estimable, with a mean absolute error of ${one(model.mae?.gbm, 2)} minutes for the gradient-boosted model against ${one(model.mae?.linear, 2)} for the linear baseline. It is not used to claim a weather effect.`
            : `The model benchmark on weekly medians is not estimable at this size either. With ${int(model?.rows ?? 0)} weather-joined rows and ${int(c.events_with_captures)} events, grouped cross-validation would test event identity rather than transferable skill, so no model comparison is reported. The benchmark file records the same refusal.`}
        </p>
        <p>
          Three things would change the answer: a crawl that reaches every domain; repeated
          captures of the same event across a season; and a frame that separates event age from
          archive coverage. The first is engineering, the second is archive history, and the third
          is data we do not have. None of them is a modelling problem.
        </p>
      </Section>

      <Section
        id="open"
        number="11"
        title="What can be released"
        lede="A tiered boundary between public aggregates, controlled data and pages we do not redistribute."
      >
        <p>
          The paper is one half of the release; the data boundary is the other. Public aggregates
          at k ≥ 10 and the code that rebuilds them are open. De-identified row-level data stays
          controlled, because a name key is pseudonymous rather than anonymous and a small event
          is not a safe release unit. Result pages themselves are not redistributed: parkrun
          content has no reuse licence, and the archive is a source, not a grant.
        </p>
        <p>
          The open-data note sets out the tiers, the licence and provenance rules, the governance
          checks and the extensions we refuse to make from this archive, including postcode
          inference, record linkage without approval and a causal GDP claim. It is written to be
          usable by a reader who wants to rebuild the census or to challenge it.
        </p>
        <p>
          <a className="census-inline-link" href="#/open">Read the open-data note →</a>
        </p>
      </Section>

      <Section
        id="reproduce"
        number="12"
        title="How to check this work"
        lede="Every number is rebuilt from a published file, and every exclusion is counted."
      >
        <Plate image={plate("plate-library")} variant="inset" />
        <p>
          The census is staged and resumable: <code>src.census --stage cdx</code>,{" "}
          <code>--stage replay</code>, <code>--stage weather</code>; the table is built by{" "}
          <code>src.census_panel</code> and the figures by <code>src.census_analysis</code>. The
          per-event verdicts, request outcomes and frame are published, so a reader can see which
          events were reached, which were refused and which simply had no capture.
        </p>
        <div className="census-artefacts">
          <div>
            <span>Artefacts</span>
            <code>data/census/event-weeks.json</code>
            <code>data/census/events.json</code>
            <code>data/census/figures.json</code>
          </div>
          <div>
            <span>Release gates</span>
            <code>qa:paper</code>
            <code>qa:site</code>
            <code>qa:qms</code>
          </div>
        </div>
        <p>
          No parkrun host was requested. Pages come from Internet Archive captures; names, clubs
          and barcodes are removed at parse time; published cells are aggregates at k ≥ 10.
          Weather is ERA5 via Open-Meteo (CC-BY 4.0). parkrun content has no reuse licence, so
          this paper publishes derived aggregates and never result pages. The census is a
          measurement of the archive, and its limits are part of the result. Photographs are
          illustrative, freely licensed and listed on the <a href="#/credits">image credits</a>{" "}
          page.
        </p>
      </Section>
    </article>
  );
}

/* ------------------------------------------------------------------ *
 * Data route
 * ------------------------------------------------------------------ */

function toCsv(rows: Record<string, unknown>[], columns: string[]) {
  const escape = (value: unknown) => {
    const text = value === null || value === undefined ? "" : String(value);
    return /[",\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  };
  return [columns.join(","), ...rows.map((row) => columns.map((column) => escape(row[column])).join(","))].join("\n");
}

function download(name: string, text: string) {
  const blob = new Blob([text], { type: "text/csv;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = name;
  document.body.appendChild(anchor);
  anchor.click();
  window.setTimeout(() => {
    anchor.remove();
    URL.revokeObjectURL(url);
  }, 4000);
}

type OtherArchiveSummary = {
  queried: number;
  with_any_capture: number;
  with_other_archive_capture: number;
  captures_by_source: Record<string, number>;
  replay_usable: number;
  replay_blocked: number;
  recovered_weeks: number;
  recovered_finishers: number;
  note: string;
};

type NotHeld = {
  summary: {
    events: number;
    history_weeks: number;
    held_weeks: number;
    not_held_weeks: number;
    suspension_weeks: number;
    not_held_share: number;
    weather_joined_held: number;
    weather_joined_not_held: number;
    note: string;
  };
  means: {
    held: Record<string, number | null>;
    not_held: Record<string, number | null>;
  };
  conditions: { condition: string; held_n: number; held_rate: number | null; not_held_n: number; not_held_rate: number | null }[];
  by_month: Record<string, { held: number; not_held: number }>;
  weeks: { event: string; name: string; date: string; state: string; temperature_c: number | null; precipitation_mm: number | null; wind_kmh: number | null }[];
};

type Linkage = {
  rows: number;
  keys: number;
  keys_multi_event: number;
  share_multi_event: number;
  max_events_for_one_key: number;
  pairs: number;
  note: string;
};

type RecoveryWeek = {
  event: string;
  name: string;
  date: string;
  finishers: number;
  source: string;
  source_url: string;
  median_min: number;
};

export function DataPage({
  weeks,
  events,
  figures,
}: {
  weeks: Week[];
  events: EventRow[];
  figures: Figures;
}) {
  const [country, setCountry] = useState("all");
  const routes = useJson<Routes>("routes.json");
  const otherArchives = useJson<OtherArchiveSummary>("other-archives-summary.json");
  const recoveries = useJson<RecoveryWeek[]>("other-archive-weeks.json");
  const volunteerInfo = useJson<VolunteerSummary>("volunteers-summary.json");
  const notHeld = useJson<NotHeld>("not-held.json");
  const linkage = useJson<Linkage>("linkage.json");
  const countries = useMemo(() => ["all", ...Array.from(new Set(weeks.map((w) => w.country))).sort()], [weeks]);
  const filtered = country === "all" ? weeks : weeks.filter((w) => w.country === country);
  const columns = ["event", "country", "year", "date", "route_version", "finishers", "volunteers", "volunteer_ratio", "median_min", "p10_min", "p90_min", "apparent_temperature_c", "wind_kmh", "sunrise", "daylight_hours"];
  const routeRows = (routes.data?.events ?? []).flatMap((event) =>
    event.versions.map((version) => ({ ...version, event: event.slug, name: event.name, country: event.country })),
  );
  return (
    <main className="census-data">
      <header>
        <h1>Data</h1>
        <p>
          Every table behind the paper. The figures link here; the paper itself contains none.
          Each row is one usable event-week at k ≥ 10, de-identified and aggregated. The CSV
          downloads open in any spreadsheet, and the column names match the language used in the
          paper. On a narrow screen, tables scroll sideways; every column is still available.
        </p>
        <p>
          Every frame event has a terminal CDX outcome:{" "}
          {int(figures.coverage.totals.cdx_answered)} answered,{" "}
          {int(figures.coverage.totals.cdx_unavailable)} terminal-unavailable, and{" "}
          {int(figures.coverage.totals.cdx_not_reached)} not reached. Of the answered events,{" "}
          {int(figures.coverage.totals.cdx_captures)} have a capture manifest and{" "}
          {int(figures.coverage.totals.events_with_captures)} yield a usable week.
        </p>
        <div className="census-downloads">
          <button onClick={() => download("event-weeks.csv", toCsv(weeks as unknown as Record<string, unknown>[], columns))}>
            Download event-weeks CSV · {int(weeks.length)}
          </button>
          <button onClick={() => download("events.csv", toCsv(events as unknown as Record<string, unknown>[], ["slug", "name", "country", "lat", "lon", "weeks", "rows", "volunteer_weeks", "volunteers_total", "volunteer_ratio", "history_volunteer_roles", "history_first_date", "history_last_date", "median_secs", "verdict", "captures"]))}>
            Download all park runs CSV · {int(events.length)}
          </button>
          <label>
            Country{" "}
            <select value={country} onChange={(event) => setCountry(event.target.value)}>
              {countries.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
          </label>
        </div>
      </header>

      <section>
        <h2>Event-weeks</h2>
        <p>
          The archived results page does not list volunteers, so the count comes from the archived
          event-history page for the same event and date. It is shown only when the finisher total
          also agrees within 2%.{" "}
          {volunteerInfo.data ? (
            <>
              {int(volunteerInfo.data.weeks_with_volunteers)} of{" "}
              {int(volunteerInfo.data.published_weeks)} weeks ({
                (volunteerInfo.data.coverage * 100).toFixed(1)
              }%) have a volunteer count. The other weeks stay missing, not estimated. The same
              archived history pages give{" "}
              {int(volunteerInfo.data.history_volunteer_roles_all_events)} volunteer roles across{" "}
              {int(volunteerInfo.data.events_with_history_capture)} events, but most captures
              predate the 2025 census weeks.
            </>
          ) : (
            "Volunteer coverage has not been built in this release."
          )}
        </p>
        <div className="census-table-wrap">
          <table>
            <thead>
              <tr>{columns.map((column) => <th key={column}>{column.replace(/_/g, " ")}</th>)}</tr>
            </thead>
            <tbody>
              {filtered.map((week) => (
                <tr key={`${week.event}-${week.date}`}>
                  <td>{week.event}</td>
                  <td>{week.country}</td>
                  <td className="num">{week.year}</td>
                  <td>{week.date}</td>
                  <td>
                    {week.route_version ? (
                      <a href={`${import.meta.env.BASE_URL}${week.route_gpx}`} download>
                        {week.route_version}{week.route_approximate ? " ≈" : ""}
                      </a>
                    ) : (
                      <span title={week.route_status}>{week.route_status ?? "missing"}</span>
                    )}
                  </td>
                  <td className="num">{int(week.finishers)}</td>
                  <td className="num">{week.volunteers === null ? "—" : int(week.volunteers)}</td>
                  <td className="num">{week.volunteer_ratio === null ? "—" : week.volunteer_ratio.toFixed(3)}</td>
                  <td className="num">{one(week.median_min, 2)}</td>
                  <td className="num">{one(week.p10_min, 2)}</td>
                  <td className="num">{one(week.p90_min, 2)}</td>
                  <td className="num">{one(week.apparent_temperature_c, 1)}</td>
                  <td className="num">{one(week.wind_kmh, 1)}</td>
                  <td>{hhmm(week.sunrise)}</td>
                  <td className="num">{one(week.daylight_hours, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2>Volunteers</h2>
        <p>
          Volunteer roles are published only where an archived event-history page gives the same
          event and date. The count is roles filled, not unique people. Weeks without a matched
          history page stay blank; the census does not estimate them.
        </p>
        <div className="census-table-wrap">
          <table>
            <thead><tr><th>event</th><th>date</th><th>finishers</th><th>volunteers</th><th>volunteers per 100 finishers</th></tr></thead>
            <tbody>
              {weeks.filter((week) => week.volunteers !== null).map((week) => (
                <tr key={`volunteer-${week.event}-${week.date}`}>
                  <td>{week.name}</td>
                  <td>{week.date}</td>
                  <td className="num">{int(week.finishers)}</td>
                  <td className="num">{int(week.volunteers ?? 0)}</td>
                  <td className="num">{week.volunteer_ratio === null ? "—" : (week.volunteer_ratio * 100).toFixed(1)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <p className="census-note">
          {volunteerInfo.data
            ? `${int(volunteerInfo.data.weeks_with_volunteers)} of ${int(volunteerInfo.data.published_weeks)} published weeks; ${int(volunteerInfo.data.history_volunteer_roles_all_events)} roles across ${int(volunteerInfo.data.events_with_history_capture)} archived event histories.`
            : "Volunteer summary is not in this build."}
        </p>
      </section>

      <section>
        <h2>Cancellations and not-held weeks</h2>
        <p>
          A Saturday inside an archived event history with no row is a week when the event did
          not run. The page does not give the reason, so these are <strong>not-held</strong>{" "}
          weeks, not confirmed cancellations. They are not zero-attendance weeks.
        </p>
        {notHeld.data ? (
          <>
            <p>
              {int(notHeld.data.summary.not_held_weeks)} of{" "}
              {int(notHeld.data.summary.held_weeks + notHeld.data.summary.not_held_weeks)}{" "}
              Saturdays ({(notHeld.data.summary.not_held_share * 100).toFixed(1)}%) were not held
              across {int(notHeld.data.summary.events)} archived histories.{" "}
              {int(notHeld.data.summary.suspension_weeks)} further weeks are the global COVID-19
              suspension and are excluded from the comparison.
            </p>
            <div className="census-table-wrap">
              <table>
                <thead><tr><th>weather</th><th>held (weather-joined)</th><th>not-held Saturdays</th></tr></thead>
                <tbody>
                  <tr><td>mean temperature (°C)</td><td className="num">{one(notHeld.data.means.held.temperature_c, 1)}</td><td className="num">{one(notHeld.data.means.not_held.temperature_c, 1)}</td></tr>
                  <tr><td>mean precipitation (mm)</td><td className="num">{one(notHeld.data.means.held.precipitation_mm, 2)}</td><td className="num">{one(notHeld.data.means.not_held.precipitation_mm, 2)}</td></tr>
                  <tr><td>mean wind (km/h)</td><td className="num">{one(notHeld.data.means.held.wind_kmh, 1)}</td><td className="num">{one(notHeld.data.means.not_held.wind_kmh, 1)}</td></tr>
                </tbody>
              </table>
            </div>
            <div className="census-table-wrap">
              <table>
                <thead><tr><th>condition</th><th>held rate</th><th>not-held rate</th></tr></thead>
                <tbody>
                  {notHeld.data.conditions.map((row) => (
                    <tr key={row.condition}>
                      <td>{row.condition.replace(/_/g, " ")}</td>
                      <td className="num">{row.held_rate === null ? "—" : `${(row.held_rate * 100).toFixed(1)}%`}</td>
                      <td className="num">{row.not_held_rate === null ? "—" : `${(row.not_held_rate * 100).toFixed(1)}%`}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <button onClick={() => download("not-held-weeks.csv", toCsv(notHeld.data!.weeks as unknown as Record<string, unknown>[], ["event", "name", "date", "state", "temperature_c", "precipitation_mm", "wind_kmh"]))}>
              Download not-held weeks CSV · {int(notHeld.data.summary.not_held_weeks)}
            </button>
            <p className="census-note">
              Weather is daily NASA POWER reanalysis at the event coordinate. The pattern is
              descriptive, not causal: wetter, colder and windier Saturdays are more often
              not-held, and winter has more not-held weeks. The archive page gives no reason.
            </p>
          </>
        ) : notHeld.error ? (
          <p className="census-note">Not-held weeks are unavailable: {notHeld.error}</p>
        ) : (
          <p className="census-note">Loading not-held weeks…</p>
        )}
      </section>

      <section>
        <h2>Repeated names across events</h2>
        <p>
          The census keeps a salted hash of each recorded name, so it can count a name that
          appears again without publishing the name. That key is not a person identifier.
        </p>
        {linkage.data ? (
          <>
            <p>
              {int(linkage.data.keys_multi_event)} of {int(linkage.data.keys)} name keys ({" "}
              {(linkage.data.share_multi_event * 100).toFixed(1)}%) appear at two or more events,
              with a maximum of {int(linkage.data.max_events_for_one_key)} events for one key.{" "}
              These are {int(linkage.data.pairs)} event pairs. The same key can join a return or a
              visit, but a common name collides and a name change breaks the link. Treat the count
              as repeated recorded names, not as verified people or travel.
            </p>
            <p className="census-note">
              Source: {int(linkage.data.rows)} de-identified finisher rows. No key, pair or person
              trajectory is published.
            </p>
          </>
        ) : linkage.error ? (
          <p className="census-note">The linkage aggregate is unavailable: {linkage.error}</p>
        ) : (
          <p className="census-note">Loading the linkage aggregate…</p>
        )}
      </section>

      <section>
        <h2>Course routes</h2>
        <p>
          The route drawn on each event&apos;s own course page is a Google My Maps line. We read
          the archived course page, follow the map id, and take the map author&apos;s KML line as
          real coordinates. The result is a GPX per distinct observed shape. It is an{" "}
          <strong>approximate</strong> volunteer drawing, not an official survey. A route change
          creates a new version; each event-week links to the version observed closest before it,
          or to the earliest observation when no earlier one exists. The <code>≈</code> mark means
          approximate.
        </p>
        {routes.error ? <p className="census-note">Route index unavailable: {routes.error}</p> : null}
        {routes.data ? (
          <>
            <p>
              {int(routes.data.summary.routed)} of {int(routes.data.summary.events)} captured events
              have a published route, in {int(routes.data.summary.versions)} version(s).{" "}
              {int(routes.data.summary.unrouted)} have no usable drawn map, a classic map that no
              longer serves KML, or an archived line outside the 4.6–5.4 km band. File downloads
              are plain GPX at the event coordinates.
            </p>
            <div className="census-downloads">
              <button
                onClick={() =>
                  download(
                    "course-routes.csv",
                    toCsv(
                      routeRows as unknown as Record<string, unknown>[],
                      ["event", "name", "country", "id", "length_m", "laps", "points", "first_seen", "last_seen", "gpx"],
                    ),
                  )
                }
              >
                Download course-route index CSV · {int(routeRows.length)}
              </button>
            </div>
            <div className="census-table-wrap">
              <table>
                <thead>
                  <tr><th>event</th><th>country</th><th>version</th><th>length (m)</th><th>laps</th><th>observed</th><th>GPX</th></tr>
                </thead>
                <tbody>
                  {routeRows.map((route) => (
                    <tr key={`${route.event}-${route.id}`}>
                      <td>{route.event}</td>
                      <td>{route.country}</td>
                      <td>{route.id}</td>
                      <td className="num">{int(route.length_m)}</td>
                      <td className="num">{route.laps}</td>
                      <td>{route.first_seen.slice(0, 4)}–{route.last_seen.slice(0, 4)}</td>
                      <td><a href={`${import.meta.env.BASE_URL}${route.gpx}`} download>download</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <details>
              <summary>Events with no published route ({int(routes.data.unrouted.length)})</summary>
              <div className="census-table-wrap">
                <table>
                  <thead><tr><th>event</th><th>status</th><th>reason</th></tr></thead>
                  <tbody>
                    {routes.data.unrouted.map((row) => (
                      <tr key={row.slug}><td>{row.slug}</td><td>{row.status}</td><td>{row.reason}</td></tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </details>
          </>
        ) : null}
      </section>

      <section>
        <h2>Frame events and verdicts</h2>
        <p>
          One row per frame event. <em>Captures</em> means the CDX index exposed at least one
          results page; <em>no captures</em> is a real empty answer. <em>Unavailable</em> is a
          terminal archive refusal recorded after repeated backoff; it is not evidence that a
          week does not exist. There is no <em>not reached</em> verdict in this release.
        </p>
        <div className="census-table-wrap">
          <table>
            <thead>
              <tr><th>event</th><th>country</th><th>verdict</th><th>captures</th><th>weeks</th><th>volunteer weeks</th><th>rows</th><th>median (min)</th><th>history volunteer roles</th></tr>
            </thead>
            <tbody>
              {events.map((event) => (
                <tr key={event.slug}>
                  <td>{event.slug}</td>
                  <td>{event.country}</td>
                  <td>{event.verdict}</td>
                  <td className="num">{int(event.captures)}</td>
                  <td className="num">{int(event.weeks)}</td>
                  <td className="num">{int(event.volunteer_weeks)}</td>
                  <td className="num">{int(event.rows)}</td>
                  <td className="num">{one(event.median_secs === null ? null : event.median_secs / 60, 2)}</td>
                  <td className="num">{event.history_volunteer_roles ? int(event.history_volunteer_roles) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2>Other web archives</h2>
        <p>
          The {int(otherArchives.data?.queried ?? 0)} events with a terminal Internet Archive
          refusal were also asked of the other public Memento archives.{" "}
          {int(otherArchives.data?.with_other_archive_capture ?? 0)} have a copy outside the
          Internet Archive. Most are UK Web Archive captures that answer with HTTP 451, so they
          are counted but cannot be read. Only {int(otherArchives.data?.replay_usable ?? 0)} pages
          replayed with content; they are listed below and kept separate from the published{" "}
          {int(figures.coverage.totals.event_weeks)}-week census.
        </p>
        {otherArchives.data ? (
          <div className="census-table-wrap">
            <table>
              <thead><tr><th>source</th><th>captures</th></tr></thead>
              <tbody>
                {Object.entries(otherArchives.data.captures_by_source).map(([source, count]) => (
                  <tr key={source}><td>{source}</td><td className="num">{int(count)}</td></tr>
                ))}
              </tbody>
            </table>
          </div>
        ) : null}
        {recoveries.data?.length ? (
          <details open>
            <summary>Readable recovered weeks ({int(recoveries.data.length)}), not pooled</summary>
            <div className="census-table-wrap">
              <table>
                <thead><tr><th>event</th><th>date</th><th>finishers</th><th>median (min)</th><th>source</th></tr></thead>
                <tbody>
                  {recoveries.data.map((week) => (
                    <tr key={`${week.event}-${week.date}`}>
                      <td>{week.name}</td>
                      <td>{week.date}</td>
                      <td className="num">{int(week.finishers)}</td>
                      <td className="num">{one(week.median_min, 2)}</td>
                      <td><a href={week.source_url}>{week.source}</a></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </details>
        ) : null}
        <p className="census-note">
          {otherArchives.data?.note ?? "Other-archive scan has not run in this build."}
        </p>
      </section>

      <section>
        <h2>Strongest rank associations</h2>
        <p>
          The twelve largest absolute Spearman correlations among event-week variables, with
          pairwise complete weeks and Benjamini-Hochberg q values across all {int(figures.correlations.pairs_tested)}{" "}
          tested pairs. The figure in the paper draws the full matrix; this table gives the pairs
          worth inspecting.
        </p>
        <div className="census-downloads">
          <button
            onClick={() =>
              download(
                "correlations.csv",
                toCsv(
                  figures.correlations.pairs as unknown as Record<string, unknown>[],
                  ["label_a", "label_b", "rho", "n", "q"],
                ),
              )
            }
          >
            Download correlation pairs CSV · {int(figures.correlations.pairs.length)}
          </button>
        </div>
        <div className="census-table-wrap">
          <table>
            <thead>
              <tr><th>variable A</th><th>variable B</th><th>rho</th><th>n weeks</th><th>q</th></tr>
            </thead>
            <tbody>
              {figures.correlations.pairs.map((pair) => (
                <tr key={`${pair.a}-${pair.b}`}>
                  <td>{pair.label_a}</td>
                  <td>{pair.label_b}</td>
                  <td className="num">{one(pair.rho, 3)}</td>
                  <td className="num">{int(pair.n)}</td>
                  <td className="num">{pair.q === undefined ? "—" : pair.q < 0.0001 ? "<0.0001" : one(pair.q, 4)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2>Repeat appearances</h2>
        <p>
          Within-event repeat name keys for the {int(figures.repeats.events_with_multiple_weeks)}{" "}
          events with at least two usable weeks. A key is pseudonymous, not an identity; names can
          collide and name changes break the link. These are aggregates at k ≥ 10, and no key is
          published.
        </p>
        <div className="census-downloads">
          <button
            onClick={() =>
              download(
                "repeat-appearances.csv",
                toCsv(
                  figures.repeats.by_event as unknown as Record<string, unknown>[],
                  ["event", "weeks", "rows", "runners", "repeat_runners", "repeat_appearances", "repeat_share", "median_change_secs"],
                ),
              )
            }
          >
            Download repeat appearances CSV · {int(figures.repeats.by_event.length)}
          </button>
        </div>
        <div className="census-table-wrap">
          <table>
            <thead>
              <tr><th>event</th><th>weeks</th><th>rows</th><th>name keys</th><th>seen twice+</th><th>repeat appearances</th><th>repeat share</th><th>median change (s)</th></tr>
            </thead>
            <tbody>
              {figures.repeats.by_event.map((row) => (
                <tr key={row.event}>
                  <td>{row.event}</td>
                  <td className="num">{int(row.weeks)}</td>
                  <td className="num">{int(row.rows)}</td>
                  <td className="num">{int(row.runners)}</td>
                  <td className="num">{int(row.repeat_runners)}</td>
                  <td className="num">{int(row.repeat_appearances)}</td>
                  <td className="num">{pct(row.repeat_share)}</td>
                  <td className="num">{one(row.median_change_secs, 0)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>

      <section>
        <h2>Activity volume</h2>
        <p>
          Finisher-hours and finisher-kilometres for the published weeks, at 5 km per finisher.
          These are lower bounds on activity in the captured fields, not annual or national
          estimates, and they carry no monetary valuation.
        </p>
        <div className="census-downloads">
          <button
            onClick={() =>
              download(
                "activity-volume.csv",
                toCsv(
                  figures.activity.by_country as unknown as Record<string, unknown>[],
                  ["country", "finishers", "hours", "km"],
                ),
              )
            }
          >
            Download activity volume CSV · {int(figures.activity.by_country.length)}
          </button>
        </div>
        <div className="census-table-wrap">
          <table>
            <thead>
              <tr><th>country</th><th>finishers</th><th>finisher-hours</th><th>finisher-km</th></tr>
            </thead>
            <tbody>
              {figures.activity.by_country.map((row) => (
                <tr key={row.country}>
                  <td>{row.country}</td>
                  <td className="num">{int(row.finishers)}</td>
                  <td className="num">{one(row.hours, 1)}</td>
                  <td className="num">{int(row.km)}</td>
                </tr>
              ))}
              <tr>
                <td><strong>all captured weeks</strong></td>
                <td className="num"><strong>{int(figures.activity.rows)}</strong></td>
                <td className="num"><strong>{one(figures.activity.finisher_hours, 1)}</strong></td>
                <td className="num"><strong>{int(figures.activity.finisher_km)}</strong></td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </main>
  );
}

/* ------------------------------------------------------------------ *
 * Methods route
 * ------------------------------------------------------------------ */

export function MethodsPage({ coverage }: { coverage: Figures["coverage"] }) {
  const c = coverage.totals;
  return (
    <main className="census-methods">
      <h1>Methods</h1>
      <p className="census-lede">
        The census protocol, the release rules and the analysis plan. The plan was registered
        before execution (D-008) and widened under D-009, so the choices are visible before the
        results.
      </p>
      <h2>1. Frame</h2>
      <p>
        We began with the archived parkrun event list captured on 24 November 2026:{" "}
        {int(c.events_frame)} senior events with coordinates and a country domain. Events whose
        slug contains <code>junior</code> are excluded. Country labels use English names, with the
        parkrun country code retained in the data.
      </p>
      <h2>2. Acquisition</h2>
      <p>
        For each event, the CDX index is queried for captures of{" "}
        <code>domain/slug/results/*</code> with status 200 across the census window. Captures are
        deduplicated by result URL and replayed at their exact timestamp with the <code>id_</code>
        modifier. The replayed page's own date must fall inside that window; a capture timestamp
        alone is not enough. If the archive is busy, the query is requeued and recorded as
        unavailable rather than counted as an empty event.
      </p>
      <h2>3. Parsing and release rules</h2>
      <p>
        Pages are parsed to position, sex, age category, age grade, runs-to-date, finish time,
        first-timer and PB flags. Names, clubs and barcodes are dropped. The aim is to keep the
        shape of the field, not the identities in it. A week is usable when at least ten timed
        finishers remain and the parsed count agrees with the page's declared count within 2%.
        Published cells are aggregates at k ≥ 10; individual rows never leave the analysis
        environment.
      </p>
      <h2>4. Environment</h2>
      <p>
        Race-window apparent temperature, humidity, dew point, wet-bulb temperature,
        precipitation, wind, gusts, cloud, shortwave radiation, soil moisture, snow depth and
        solar position are fetched from Open-Meteo's ERA5 archive and reduced at fetch time to
        the race window plus 7- and 28-day antecedent rainfall. Sunrise, sunset, daylight and
        solar elevation are computed locally from coordinates and time zone. No hourly series is
        retained or published.
      </p>
      <p>
        A separate held/not-held audit reads archived event-history pages. A Saturday inside an
        event's archived history with no row is marked not-held, not cancellation: the page gives
        no reason. Its daily weather uses NASA POWER reanalysis at the event coordinate, not the
        race-window ERA5 panel. Held and not-held weeks are compared descriptively.
      </p>
      <h2>5. Analysis</h2>
      <p>
        The pre-registered primary estimand is the within-event association between apparent
        temperature and weekly median finish time, among events with at least three usable weeks,
        with event and ISO-week fixed effects, a four-degree-of-freedom spline and event-clustered
        standard errors. The model is reported only when the design matrix is estimable. Where it
        is not, the paper reports the qualifying week count and no coefficient. Descriptive
        figures are weighted by event-week, and no causal claim is made.
      </p>
      <h2>6. Secondary analyses</h2>
      <p>
        Four descriptive analyses are added without changing the primary estimand. Rank
        correlations are Spearman coefficients over pairwise complete event-weeks, with
        Benjamini-Hochberg control across every pair that clears 30 shared weeks. Repeat
        appearances use the salted name key within an event, publish only aggregate counts and
        paired changes, and are reported for events with at least two captured weeks. Activity
        volume sums published finisher times within the captured weeks and converts them to hours
        and 5 km finisher-kilometres. A cross-event count uses the same salted name key, but only
        as an aggregate of repeated recorded names: common names collide and a name change breaks
        the link. None of these is a causal estimate, and none replaces the refused primary model.
      </p>
      <p>
        A prediction benchmark was run and rejected. On the grouped finish-time task, gradient
        boosting was worse than a linear baseline, and the temperature model was not estimable.
        The release publishes no per-runner prediction, attendance forecast or extrapolated map.
        The negative result is kept in the model card and prediction note.
      </p>
      <h2>7. Gates</h2>
      <p>
        Release requires the census artefacts to exist, every published cell to clear k ≥ 10,
        every figure's source line to agree with the artefact, and every QMS decision to carry an
        approved status. The paper and data routes are checked separately. A missing artefact
        fails the build rather than rendering an empty figure, because a blank panel is not a
        neutral result.
      </p>
      <h2>8. What is deliberately absent</h2>
      <p>
        No individual-level data, no names, no clubs, no barcodes, no per-runner predictions.
        No course-difficulty estimate, no attendance forecast, no causal weather claim and no
        representativeness claim. The v1 pilot and simulated sandbox are removed from the public
        page and preserved only in git history under tag <code>site-v1</code>.
      </p>
    </main>
  );
}

/* ------------------------------------------------------------------ *
 * Open-data note
 * ------------------------------------------------------------------ */

export function OpenDataPage({ coverage }: { coverage: Figures["coverage"] }) {
  const c = coverage.totals;
  return (
    <main className="census-methods census-open">
      <h1>Open data</h1>
      <p className="census-lede">
        A short governance note for the {int(c.event_weeks)}-week release: what is open, what is
        controlled, what is not redistributed, and which extensions this archive cannot support.
      </p>

      <h2>1. What is open</h2>
      <p>
        The paper, the figures and the code that rebuilds them are open. So is the event-week
        table at k ≥ 10: {int(c.event_weeks)} rows, {int(c.events_with_captures)} captured events
        and {int(c.rows)} finishers, with no person-level field. The frame, the per-event verdicts
        and the coverage audit are published so a reader can see what was reached, what was
        refused and what simply had no capture. A separate not-held table records Saturdays with
        no held event in an archived event history. It is not a count of confirmed cancellations.
        An aggregate cross-event table counts repeated name keys; it contains no key or person
        trajectory.
      </p>

      <h2>2. The release tiers</h2>
      <ul className="census-tier-list">
        <li>
          <strong>T0 · open aggregates.</strong> Event-week and event tables at k ≥ 10, plot-ready
          series, coverage and verdicts, not-held weeks and aggregate name-key counts, paper text
          and code. This is the public release.
        </li>
        <li>
          <strong>T1 · controlled de-identified rows.</strong> The finisher-level table without
          names, clubs or barcodes. A salted name key is pseudonymous, not anonymous, so this tier
          is available only under an agreement with a stated purpose, a retention period and a
          re-identification prohibition.
        </li>
        <li>
          <strong>T2 · source pages.</strong> Internet Archive captures of public results pages.
          We do not redistribute them. A reader who needs a page requests it from the archive under
          the archive's terms.
        </li>
        <li>
          <strong>T3 · excluded.</strong> Names, clubs, barcodes, the salt and the raw capture
          bodies. These never leave the analysis environment and are not part of any tier.
        </li>
      </ul>

      <h2>3. Licence and provenance</h2>
      <p>
        Derived aggregates and the paper text are released under CC BY 4.0; code carries the
        repository's licence. Weather for the event-week panel is ERA5 via Open-Meteo, CC BY 4.0;
        the not-held audit uses daily NASA POWER / MERRA-2. Both are cited where used.
        Photographs are individually credited with their licence on the{" "}
        <a href="#/credits">credits page</a>. parkrun names and marks remain parkrun's; nothing
        here grants a right to reproduce parkrun content.
      </p>
      <p>
        Every published week traces to an archive capture timestamp and a page its parser accepted.
        No value is imputed. A week either joins weather or carries a missing flag, and a model
        either clears its identification rule or is reported as not estimable.
      </p>

      <h2>4. Governance</h2>
      <p>
        Release requires the census gates to pass, every cell to clear k ≥ 10, and every claimed
        number to be rebuilt from a published artefact. Access to T1 requires a named purpose, a
        lawful basis, a retention date and a commitment not to attempt re-identification. The
        salted key is held separately from the published tables, and no key is released. A
        re-identification attempt, or a request to link the data to another person-level source,
        is out of scope for this release.
      </p>

      <h2>5. What we refuse to infer</h2>
      <ul className="census-tier-list">
        <li>
          <strong>No postcode or deprivation inference.</strong> Results pages carry no postcode
          and no residence. Area-level claims would need a separate, approved linkage, not a guess
          from an event location.
        </li>
        <li>
          <strong>No causal weather claim.</strong> The within-event model is not estimable at this
          coverage, so the paper reports no environmental coefficient.
        </li>
        <li>
          <strong>No GDP or monetary claim.</strong> Finisher-hours are physical activity, not
          additional economic output. A valuation needs participation denominators, travel and
          substitution behaviour that this archive does not contain.
        </li>
        <li>
          <strong>No individual prediction or representativeness claim.</strong> The census is a
          measurement of what the archive kept, not a national sample of parkrun. Repeated name
          keys are aggregate evidence, not verified people.
        </li>
      </ul>

      <h2>6. Versioning and citation</h2>
      <p>
        This is release 2026-12-08 of the multi-year archive census. Cite the paper and the data
        release together, including the generated date in <code>coverage.json</code>. When
        coverage changes, the release ID changes and the previous tables remain available so a
        result can be checked against the version that produced it.
      </p>
    </main>
  );
}

/* ------------------------------------------------------------------ *
 * App
 * ------------------------------------------------------------------ */

export function CensusApp() {
  const route = useRoute();
  const figures = useJson<Figures>("figures.json");
  const events = useJson<EventRow[]>("events.json");
  const weeks = useJson<Week[]>("event-weeks.json");
  const model = useJson<Model>("model.json");

  if (figures.error) {
    return (
      <div className="census-loading">
        <Header />
        <p>The census artefact could not be loaded ({figures.error}).</p>
      </div>
    );
  }
  if (!figures.data) {
    return (
      <div className="census-loading">
        <Header />
        <p>Loading the archive census…</p>
      </div>
    );
  }

  return (
    <>
      <Header />
      {route === "data" ? (
        weeks.data && events.data ? (
          <DataPage weeks={weeks.data} events={events.data} figures={figures.data} />
        ) : (
          <p className="census-loading">Loading tables…</p>
        )
      ) : route === "explore" ? (
        weeks.data ? (
          <ExplorePage weeks={weeks.data} />
        ) : (
          <p className="census-loading">Loading the explorer…</p>
        )
      ) : route === "methods" ? (
        <MethodsPage coverage={figures.data.coverage} />
      ) : route === "open" ? (
        <OpenDataPage coverage={figures.data.coverage} />
      ) : route === "credits" ? (
        <CreditsPage />
      ) : (
        <Paper figures={figures.data} model={model.data} />
      )}
      <Footer coverage={figures.data.coverage} />
    </>
  );
}
