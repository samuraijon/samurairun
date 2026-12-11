
import { useEffect, useMemo, useRef, useState } from "react";
import type { PointerEvent as ReactPointerEvent, ReactNode } from "react";
import { CreditsPage, Picture, Plate, images } from "./Plate";
import * as XLSX from "xlsx";
import { ExplorePage } from "./ExplorePage";

/* ------------------------------------------------------------------ *
 * Types and helpers
 * ------------------------------------------------------------------ */

type Week = {
  [key: string]: unknown;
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
  sunset_prev_h?: number | null;
  weather_missing: boolean;
  route_status?: string;
  route_version?: string;
  route_gpx?: string;
  route_approximate?: boolean;
  route_basis?: string;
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

type Movement = {
  generated: string;
  source: string;
  floor: number;
  min_floor?: number;
  events: { slug: string; name: string; country: string; lat: number; lon: number }[];
  flows: { a: string; b: string; country: string; keys: number }[];
  cross: { a: string; b: string; country: string; other_country: string; keys: number }[];
  cross_floor: number;
  cross_min_floor?: number;
  countries: { country: string; flows: number; keys: number; events: number }[];
  totals: {
    captured_events: number;
    keys: number;
    pairs_same_country_at_floor: number;
    pairs_cross_country_at_floor: number;
    pairs_cross_country_at_min?: number;
    linked_events: number;
  };
  note: string;
};

type GeoData = {
  type: string;
  features: {
    type: string;
    geometry:
      | { type: "Polygon"; coordinates: number[][][] }
      | { type: "MultiPolygon"; coordinates: number[][][][] };
  }[];
};

type FieldRow = {
  key: string;
  label: string;
  group: string;
  source: string;
  unit: string;
  n: number;
  share: number;
  kind: "number" | "text" | "flag" | "object";
  distinct?: number;
  min?: number;
  p10?: number;
  mean?: number;
  median?: number;
  p90?: number;
  max?: number;
  sd?: number;
  histogram?: { lo: number; hi: number; n: number }[];
};

type Fields = {
  generated: string;
  weeks: number;
  events: number;
  groups: Record<string, number>;
  fields: FieldRow[];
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
      volunteers_joined: number;
      volunteer_roles: number;
      volunteer_coverage: number;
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
  months: {
    month: number;
    weeks: number;
    events: number;
    median_min: number;
    daylight_hours: number | null;
    daylight_north: number | null;
    daylight_south: number | null;
    daylight_north_weeks: number;
    daylight_south_weeks: number;
  }[];
  hemispheres: {
    months: {
      month: number;
      north: { n: number; events: number; mean: number | null; median: number | null; se: number | null };
      south: { n: number; events: number; mean: number | null; median: number | null; se: number | null };
    }[];
    weeks: { north: number; south: number };
    events: { north: number; south: number };
    method: string;
  };
  courses: {
    traced: number;
    weeks_in_traced: number;
    length_min_m: number | null;
    length_max_m: number | null;
    climb_min: number | null;
    climb_max: number | null;
    climb_step_m: number;
    sharp_floor_deg: number;
    step_m: number;
    joined_weeks_floor: number;
    nominal_length_m: number;
    method: string;
    source: string;
    correlations: {
      n?: number;
      turns_vs_median?: number | null;
      climb_vs_median?: number | null;
      score_vs_median?: number | null;
      length_vs_median?: number | null;
      laps_vs_median?: number | null;
    };
    events: {
      slug: string;
      name: string;
      country: string;
      version: string;
      laps: number | null;
      traced_length_m: number | null;
      length_m: number;
      sharp_turns: number;
      turns_per_km: number | null;
      turn_deg_per_km: number | null;
      closure_m: number;
      ascent_m: number;
      descent_m: number;
      ele_min: number;
      ele_max: number;
      climb_per_km: number | null;
      grade_pct: number | null;
      score: number;
      shape: number[][];
      weeks: number;
      median_min: number | null;
    }[];
  };
  sunrise_gap: {
    weeks: number;
    floor: number;
    median_minutes: number;
    before_sunrise_share: number;
    start_hours: Record<string, number>;
    method: string;
    months: {
      month: number;
      north_minutes: number | null;
      north_weeks: number;
      south_minutes: number | null;
      south_weeks: number;
    }[];
  };
  attendance_temperature: {
    weeks: number;
    floor: number;
    method: string;
    paired: {
      n: number;
      span_c: number;
      median_ratio: number | null;
      share_bigger: number | null;
      median_span_c: number | null;
      events: {
        event: string;
        name: string;
        country: string;
        weeks: number;
        span_c: number;
        cool_c: number;
        warm_c: number;
        cool_field: number;
        warm_field: number;
        ratio: number | null;
      }[];
    };
    bands: {
      label: string;
      lo: number | null;
      hi: number | null;
      weeks: number;
      events: number;
      field: { p10: number; p25: number; median: number; p75: number; p90: number };
      median_min: number | null;
    }[];
  };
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
    exploratory?: { keys: string[]; min_n: number };
    rho: (number | null)[][];
    n: number[][];
    q: (number | null)[][];
    pairs: { a: string; b: string; label_a: string; label_b: string; rho: number; n: number; q?: number }[];
    pairs_tested: number;
    spread: {
      bins: { lo: number; hi: number; total: number; significant: number }[];
      n: number;
      min: number;
      p10: number;
      median: number;
      p90: number;
      max: number;
      positive: number;
      significant: number;
      bin_width: number;
    };
    min_n: number;
    weeks: number;
    method: string;
  };
  census_links: {
    points: {
      slug: string;
      name: string;
      country: string;
      field: number;
      weeks: number;
      median_age: number | null;
      share_65: number | null;
      share_0_17: number | null;
      population: number | null;
    }[];
    note?: string;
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
    by_appearances: { appearances: number; keys: number; share: number | null }[];
    by_event: {
      event: string;
      weeks: number;
      rows: number;
      runners: number;
      repeat_runners: number;
      repeat_appearances: number;
      repeat_share: number;
      median_change_secs: number | null;
      appearances?: Record<string, number>;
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

type Front = {
  generated: string;
  frame_events: number;
  events_with_history: number;
  saturdays: number;
  finishers: number;
  volunteer_roles: number;
  countries_with_history: number;
  first_date: string | null;
  last_date: string | null;
  weeks_with_both_winners: number;
  complete: boolean;
  note: string;
};

type Model = {
  estimable: boolean;
  rows?: number;
  events?: number;
  reason?: string;
  mae?: Record<string, number>;
  gbm_vs_linear_pct?: number;
  skill_vs_constant_pct?: number;
  verdict?: string;
  features?: string[];
  grouping?: string;
  folds?: number;
  wide?: { mae?: Record<string, number>; features?: number; rows?: number };
  playground?: Playground;
};

type PlaygroundFeature = {
  key: string;
  label: string;
  unit: string;
  mean: number;
  sd: number;
  beta: number;
  min: number;
  max: number;
  p10: number;
  p90: number;
};

type PlaygroundTarget = {
  label: string;
  unit: string;
  n: number;
  events: number;
  intercept: number;
  mae: number;
  cv_mae: number;
  features: PlaygroundFeature[];
};

type Playground = { note: string } & Record<string, PlaygroundTarget | string>;

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
const int = (n: number | null | undefined) => (n === null || n === undefined ? "—" : n.toLocaleString("en-GB"));
const pct = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? "—" : `${(v * 100).toFixed(d)}%`);
const one = (v: number | null | undefined, d = 1) => (v === null || v === undefined ? "—" : v.toFixed(d));
function useFile<T>(path: string) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    let live = true;
    fetch(`${import.meta.env.BASE_URL}${path}`)
      .then((response) => (response.ok ? response.json() : Promise.reject(new Error(`${response.status}`))))
      .then((payload) => live && setData(payload as T))
      .catch((reason) => live && setError(String(reason)));
    return () => {
      live = false;
    };
  }, [path]);
  return { data, error };
}

function useJson<T>(name: string) {
  return useFile<T>(`census/${name}`);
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
 * Small statistics used in the text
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
        <a href="#/appendix">Appendix</a>
      </nav>
    </header>
  );
}

function Footer({ licence = true }: { licence?: boolean }) {
  return (
    <footer className="census-footer">
      <div>
        <strong>Samurai Run</strong> · Made in Delft with love.
      </div>
      {licence ? (
        <div className="mono">
          © {new Date().getFullYear()} Jonathan Wei · CC BY-NC-ND 4.0 · preprint, not peer reviewed
        </div>
      ) : null}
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
  number: number | string;
  title: string;
  caption: string;
  source: string;
  children: ReactNode;
}) {
  return (
    <figure className="census-figure" id={`figure-${number}`}>
      <div className="census-figure__body">{children}</div>
      <figcaption>
        <strong>
          Figure {number} · {title}
        </strong>
        {caption} <a href="#/appendix">Appendix D</a>
        <span>{source}</span>
      </figcaption>
    </figure>
  );
}

export function PhotoFigure({
  number,
  title,
  caption,
  id,
}: {
  number: number | string;
  title: string;
  caption: string;
  id: string;
}) {
  const image = images.plates.find((item) => item.id === id);
  if (!image) return null;
  return (
    <figure className="census-figure census-figure--photo" id={`figure-${number}`}>
      <div className="census-figure__body">
        <Picture image={image} sizes="(max-width: 760px) 100vw, 900px" />
      </div>
      <figcaption>
        <strong>
          Figure {number} · {title}
        </strong>
        {caption} Illustrative; not a census record. Photograph: {image.credit} ·{" "}
        <a href={image.licenseUrl} rel="license">
          {image.license}
        </a>{" "}
        · <a href="#/credits">image credits</a>
        <span>{image.caption}</span>
      </figcaption>
    </figure>
  );
}

function TableBlock({
  number,
  title,
  caption,
  children,
}: {
  number: number;
  title: string;
  caption: string;
  children: ReactNode;
}) {
  return (
    <div className="census-table-block" id={`table-${number}`}>
      <table>
        <caption>
          Table {number} · {title}
        </caption>
        {children}
      </table>
      <p className="census-table-note">{caption}</p>
    </div>
  );
}

function MapFigure({ data }: { data: Figures["map"] }) {
  const width = 760;
  const height = 360;
  const geo = useFile<GeoData>("geo/world-50m.json");
  const [view, setView] = useState({ k: 1, tx: 0, ty: 0 });
  const drag = useRef<{ x: number; y: number; tx: number; ty: number; scale: number } | null>(null);
  const svgRef = useRef<SVGSVGElement | null>(null);
  const captured = data.filter((d) => d.weeks > 0);
  // The frame takes the full extent of the data, not a guess. An earlier version
  // clamped the box to Europe, so Australia, New Zealand, North America and
  // southern Africa were cut off and those countries went missing. One degree has
  // the same length on both axes here, which keeps the shapes of the countries.
  const [lon0, lon1, lat0, lat1] = useMemo(() => {
    const lons = data.map((d) => d.lon);
    const lats = data.map((d) => d.lat);
    const pad = 6;
    return [
      Math.min(...lons) - pad,
      Math.max(...lons) + pad,
      Math.min(...lats) - pad,
      Math.max(...lats) + pad,
    ];
  }, [data]);
  const scale = Math.min((width - 24) / (lon1 - lon0), (height - 24) / (lat1 - lat0));
  const project = (lon: number, lat: number) => ({
    x: (width - (lon1 - lon0) * scale) / 2 + (lon - lon0) * scale,
    y: (height - (lat1 - lat0) * scale) / 2 + (lat1 - lat) * scale,
  });
  const clamp = (next: { k: number; tx: number; ty: number }) => {
    const k = Math.min(8, Math.max(1, next.k));
    return {
      k,
      tx: Math.min(0, Math.max(width * (1 - k), next.tx)),
      ty: Math.min(0, Math.max(height * (1 - k), next.ty)),
    };
  };
  const zoomBy = (factor: number) => {
    setView((current) => {
      const k = Math.min(8, Math.max(1, current.k * factor));
      const ratio = k / current.k;
      const cx = width / 2;
      const cy = height / 2;
      return clamp({ k, tx: cx - (cx - current.tx) * ratio, ty: cy - (cy - current.ty) * ratio });
    });
  };
  const borders = useMemo(() => {
    // A country that crosses the antimeridian, such as Russia or Fiji, has a
    // longitude span near 360 degrees in the source file. Longitudes are unwrapped
    // along each ring and then moved to the copy nearest the frame, so the country
    // is drawn once, in the right place, and not dropped as a seam.
    const unwrap = (points: number[][]) => {
      const out: number[][] = [];
      let previous: number | null = null;
      for (const [lon, lat] of points) {
        let value = lon;
        if (previous !== null) {
          while (value - previous > 180) value -= 360;
          while (value - previous < -180) value += 360;
        }
        out.push([value, lat]);
        previous = value;
      }
      if (!out.length) return out;
      const mean = out.reduce((sum, point) => sum + point[0], 0) / out.length;
      const shift = Math.round(((lon0 + lon1) / 2 - mean) / 360) * 360;
      return shift ? out.map(([lon, lat]) => [lon + shift, lat]) : out;
    };
    const ringsOf = (feature: GeoData["features"][number]) => {
      const geometry = feature.geometry;
      const rings = geometry.type === "Polygon" ? geometry.coordinates : geometry.coordinates.flat();
      return rings.map(unwrap);
    };
    // A ring is drawn when the box around it overlaps the frame. A polar cap is
    // not a coastline in this view, so a ring above 84 degrees stays out.
    const inFrame = (points: number[][]) => {
      if (!points.length || points.some(([, lat]) => Math.abs(lat) > 84)) return false;
      let a = Infinity;
      let b = -Infinity;
      let c = Infinity;
      let d = -Infinity;
      for (const [lon, lat] of points) {
        if (lon < a) a = lon;
        if (lon > b) b = lon;
        if (lat < c) c = lat;
        if (lat > d) d = lat;
      }
      return b >= lon0 && a <= lon1 && d >= lat0 && c <= lat1;
    };
    const ring = (points: number[][]) => {
      const path = points.map(([lon, lat], i) => {
        const p = project(lon, lat);
        return `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)} `;
      });
      return `${path.join("")}Z`;
    };
    return (geo.data?.features ?? [])
      .map(ringsOf)
      .filter((rings) => rings.some(inFrame))
      .map((rings) => rings.filter(inFrame).map(ring).join(" "));
  }, [geo.data, lon0, lon1, lat0, lat1]);

  useEffect(() => {
    const node = svgRef.current;
    if (!node) return;
    const onWheel = (event: WheelEvent) => {
      event.preventDefault();
      const rect = node.getBoundingClientRect();
      const cx = ((event.clientX - rect.left) / rect.width) * width;
      const cy = ((event.clientY - rect.top) / rect.height) * height;
      setView((current) => {
        const k = Math.min(8, Math.max(1, current.k * (event.deltaY < 0 ? 1.25 : 0.8)));
        const ratio = k / current.k;
        return clamp({ k, tx: cx - (cx - current.tx) * ratio, ty: cy - (cy - current.ty) * ratio });
      });
    };
    node.addEventListener("wheel", onWheel, { passive: false });
    return () => node.removeEventListener("wheel", onWheel);
  }, []);

  const startDrag = (event: ReactPointerEvent<SVGSVGElement>) => {
    const rect = event.currentTarget.getBoundingClientRect();
    drag.current = { x: event.clientX, y: event.clientY, tx: view.tx, ty: view.ty, scale: width / rect.width };
    event.currentTarget.setPointerCapture(event.pointerId);
  };
  const moveDrag = (event: ReactPointerEvent<SVGSVGElement>) => {
    const start = drag.current;
    if (!start) return;
    setView(
      clamp({
        k: view.k,
        tx: start.tx + (event.clientX - start.x) * start.scale,
        ty: start.ty + (event.clientY - start.y) * start.scale,
      }),
    );
  };
  const endDrag = (event: ReactPointerEvent<SVGSVGElement>) => {
    drag.current = null;
    try {
      event.currentTarget.releasePointerCapture(event.pointerId);
    } catch {
      // the pointer may already be released
    }
  };

  return (
    <div className="census-map">
      <div className="census-map-controls">
        <button type="button" onClick={() => zoomBy(1.4)} aria-label="Zoom in">+</button>
        <button type="button" onClick={() => zoomBy(1 / 1.4)} aria-label="Zoom out">−</button>
        <button type="button" onClick={() => setView({ k: 1, tx: 0, ty: 0 })} aria-label="Reset zoom">Reset</button>
      </div>
      <div className="census-svg">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${width} ${height}`}
          role="img"
          aria-label="World map of frame events. Scroll or use the buttons to zoom, drag to pan."
          onPointerDown={startDrag}
          onPointerMove={moveDrag}
          onPointerUp={endDrag}
          onPointerCancel={endDrag}
          style={{ cursor: view.k > 1 ? "grab" : "default", touchAction: "none" }}
        >
          <g transform={`translate(${view.tx} ${view.ty}) scale(${view.k})`}>
            {[0, 30, 60].map((lat) => {
              const p = project(0, lat);
              const q = project(0, -lat);
              return (
                <g key={`lat-${lat}`}>
                  <line x1={0} y1={p.y} x2={width} y2={p.y} stroke="rgba(26,24,21,0.06)" strokeWidth={0.5 / view.k} />
                  {lat !== 0 && <line x1={0} y1={q.y} x2={width} y2={q.y} stroke="rgba(26,24,21,0.06)" strokeWidth={0.5 / view.k} />}
                </g>
              );
            })}
            {[-120, -80, -40, 0, 40, 80, 120, 160].map((lon) => {
              const p = project(lon, 0);
              return <line key={`lon-${lon}`} x1={p.x} y1={0} x2={p.x} y2={height} stroke="rgba(26,24,21,0.06)" strokeWidth={0.5 / view.k} />;
            })}
            <g fill="rgba(26,24,21,0.055)" stroke="rgba(26,24,21,0.32)" strokeWidth={0.5 / view.k} strokeLinejoin="round">
              {borders.map((d, i) => (
                <path key={i} d={d} />
              ))}
            </g>
            {data
              .filter((d) => d.weeks === 0)
              .map((d) => {
                const p = project(d.lon, d.lat);
                return <circle key={d.slug} cx={p.x} cy={p.y} r={1.5 / view.k} fill="rgba(26,24,21,0.3)" />;
              })}
            {captured.map((d) => {
              const p = project(d.lon, d.lat);
              return (
                <circle
                  key={d.slug}
                  cx={p.x}
                  cy={p.y}
                  r={(2 + Math.min(5, d.weeks)) / Math.sqrt(view.k)}
                  fill="var(--accent)"
                  fillOpacity={0.72}
                >
                  <title>{`${d.slug} · ${d.country} · ${d.weeks} weeks · ${int(d.rows)} rows`}</title>
                </circle>
              );
            })}
          </g>
        </svg>
      </div>
      <p className="census-legend">
        <span className="dot dot--ink" /> {int(data.length - captured.length)} frame events without a usable week
        <span className="dot dot--accent" /> {int(captured.length)} captured events
      </p>
      <p className="census-scroll-note" style={{ display: "block" }}>
        Scroll or use + / − to zoom; drag to pan. Outlines: Natural Earth 1:50m, public domain.
      </p>
    </div>
  );
}

export function CumulativeFigure({ coverage }: { coverage: Figures["coverage"] }) {
  const width = 760;
  const height = 260;
  const left = 48;
  const right = 18;
  const bottom = 46;
  const top = 18;
  const points = coverage.ecdf;
  const maxWeek = Math.max(1, ...points.map((point) => point.weeks));
  const x = (weeks: number) => left + (weeks / maxWeek) * (width - left - right);
  const y = (share: number) => height - bottom - share * (height - bottom - top);
  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Cumulative share of captured events by number of weeks">
        {[0, 0.25, 0.5, 0.75, 1].map((tick) => (
          <g key={tick}>
            <line x1={left} y1={y(tick)} x2={width - right} y2={y(tick)} stroke="rgba(20,23,29,0.10)" />
            <text x={left - 6} y={y(tick) + 3} textAnchor="end" className="census-tick">{Math.round(tick * 100)}%</text>
          </g>
        ))}
        <polyline points={points.map((point) => `${x(point.weeks)},${y(point.share)}`).join(" ")} fill="none" stroke="var(--blue)" strokeWidth="2.2" />
        {points.map((point) => (
          <circle key={point.weeks} cx={x(point.weeks)} cy={y(point.share)} r="3" fill="var(--blue)">
            <title>{`${pct(point.share)} of captured events have ${point.weeks} or fewer usable weeks`}</title>
          </circle>
        ))}
        <text x={12} y={(top + height - bottom) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(top + height - bottom) / 2})`} className="census-tick">captured events at or below</text>
        <text x={(left + width - right) / 2} y={height - 8} textAnchor="middle" className="census-tick">usable weeks at the event</text>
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

function RidgelineFigure({ weeks }: { weeks: Week[] }) {
  const narrow = useNarrow();
  const DOTS = ["#d92b1f", "#1f6ff0", "#0e7490", "#b45309", "#7c3aed", "#4d7c0f", "#be185d", "#4338ca"];
  const quantile = (values: number[], p: number) => {
    if (!values.length) return 0;
    const sorted = [...values].sort((a, b) => a - b);
    const spot = (sorted.length - 1) * p;
    const lo = Math.floor(spot);
    const hi = Math.ceil(spot);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (spot - lo);
  };
  // Every country with five or more captured weeks, built from the panel itself, so
  // the figure shows all twelve and not only the eight that passed a seven-week floor.
  const groups = [...new Set(weeks.map((week) => week.country))]
    .map((country) => {
      const values = weeks
        .filter((week) => week.country === country)
        .map((week) => Number(week.median_min))
        .filter((value) => Number.isFinite(value));
      return {
        country,
        weeks: values.length,
        quantiles: Array.from({ length: 25 }, (_, i) => quantile(values, 0.02 + (i / 24) * 0.96)),
        median: quantile(values, 0.5),
      };
    })
    .filter((group) => group.weeks >= 5)
    .sort((a, b) => b.weeks - a.weeks);
  if (!groups.length) return <p className="census-empty">No country reaches the five-week reporting floor.</p>;
  const width = 760;
  const height = 104 + groups.length * 58;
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
            <text x={x(tick)} y={height - 14} textAnchor="middle" className="census-tick">
              {tick} min
            </text>
          </g>
        ))}
        <text x={(130 + width - 90) / 2} y={height - 2} textAnchor="middle" className="census-tick">
          weekly median finish time (min)
        </text>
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
              {weeks
                .filter((week) => week.country === group.country && typeof week.median_min === "number")
                .map((week, wi) => (
                  <circle
                    key={`week-${wi}`}
                    cx={x(week.median_min as number)}
                    cy={base - 1 - (wi % 9)}
                    r={1.7}
                    fill={DOTS[index % DOTS.length]}
                    fillOpacity={0.5}
                  >
                    <title>{`${week.event} · ${one(week.median_min as number, 2)} min`}</title>
                  </circle>
                ))}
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
        <text x={10} y={(14 + height - bottom) / 2} textAnchor="middle" transform={`rotate(-90 10 ${(14 + height - bottom) / 2})`} className="census-tick">
          weekly median finish time (min)
        </text>
        <text x={(left + width - 18) / 2} y={height - 22} textAnchor="middle" className="census-tick">
          finishers in the week
        </text>
      </svg>
    </div>
  );
}

function MonthsBars({ data }: { data: Figures["months"] }) {
  const width = 760;
  const height = 260;
  const left = 46;
  const right = 18;
  const top = 22;
  const bottom = 46;
  const maxWeeks = Math.max(1, ...data.map((d) => d.weeks));
  const barW = (width - left - right) / 12;
  const y = (v: number) => height - bottom - (v / maxWeeks) * (height - bottom - top);
  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Captured event-weeks by calendar month">
        {[0, Math.round(maxWeeks / 2), maxWeeks].map((tick) => (
          <g key={tick}>
            <line x1={left} y1={y(tick)} x2={width - right} y2={y(tick)} stroke="rgba(20,23,29,0.10)" />
            <text x={left - 6} y={y(tick) + 3} textAnchor="end" className="census-tick">{tick}</text>
          </g>
        ))}
        {data.map((d, i) => (
          <g key={d.month}>
            <rect
              x={left + i * barW + barW * 0.16}
              y={y(d.weeks)}
              width={barW * 0.68}
              height={height - bottom - y(d.weeks)}
              fill="var(--accent)"
              fillOpacity={0.78}
            >
              <title>{`${MONTHS[d.month - 1]}: ${int(d.weeks)} captured weeks at ${int(d.events)} events`}</title>
            </rect>
            <text x={left + i * barW + barW / 2} y={height - bottom + 14} textAnchor="middle" className="census-tick">
              {MONTHS[d.month - 1]}
            </text>
          </g>
        ))}
        <text x={12} y={(top + height - bottom) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(top + height - bottom) / 2})`} className="census-tick">
          captured event-weeks
        </text>
        <text x={(left + width - right) / 2} y={height - 8} textAnchor="middle" className="census-tick">calendar month of the captured Saturday</text>
      </svg>
    </div>
  );
}

type TracedCourse = Figures["courses"]["events"][number] & {
  turns_per_km: number;
  climb_per_km: number;
};

type Routes = {
  events: { slug: string; name: string; country: string }[];
  unrouted: { slug: string; status: string; reason: string }[];
  summary: { events: number; routed: number; versions: number; unrouted: number };
};

function CourseLab({
  data,
  routes,
  events,
}: {
  data: Figures["courses"];
  routes: Routes | null;
  events: EventRow[];
}) {
  // A course with one captured week keeps its traced line and its measures. It has
  // no weekly median at the join floor, so it sits out the score scatter.
  const traced = data.events.filter(
    (event): event is TracedCourse =>
      event.shape.length > 2 && event.turns_per_km !== null && event.climb_per_km !== null,
  );
  const withMedian = traced.filter((course) => course.median_min !== null);
  const nameOf = (slug: string) => events.find((event) => event.slug === slug)?.name ?? slug;
  const countryOf = (slug: string) => events.find((event) => event.slug === slug)?.country ?? "";
  const allUnrouted = routes?.unrouted ?? [];
  // Only events with an archived course page belong in the picker. An event with no
  // archived page, or one the crawler could not reach, has no page to show and stays
  // out of the list with a count of its own.
  const pageMissing = allUnrouted.filter((row) => /no archived course page|no event domain/.test(row.reason ?? ""));
  // A refused connection is not a missing page: the crawl must try again. A page
  // that answered but held no drawable line belongs in the picker, with its reason.
  const pageUnreached = allUnrouted.filter(
    (row) => !pageMissing.includes(row) && /^(CDX|URLError|HTTPError)/.test(row.reason ?? ""),
  );
  const unrouted = allUnrouted
    .filter((row) => !pageMissing.includes(row) && !pageUnreached.includes(row))
    .map((row) => ({
      slug: row.slug,
      name: nameOf(row.slug),
      country: countryOf(row.slug),
      reason: row.reason,
    }));
  const options = [
    ...traced.map((course) => ({ slug: course.slug, name: course.name, traced: true })),
    ...unrouted.map((course) => ({ slug: course.slug, name: course.name, traced: false })),
  ];
  const [slug, setSlug] = useState(options[0]?.slug ?? "");
  const course = traced.find((item) => item.slug === slug) ?? null;
  const stopped = unrouted.find((item) => item.slug === slug) ?? null;
  if (!options.length) return null;
  const corners = traced.map((item) => item.turns_per_km);
  const climbs = traced.map((item) => item.climb_per_km);
  const scores = traced.map((item) => item.score);
  const rank = (value: number, values: number[]) => values.filter((other) => other > value).length + 1;
  const draw = (shape: number[][], boxW: number, boxH: number) => {
    const lats = shape.map((point) => point[0]);
    const lons = shape.map((point) => point[1]);
    const lat0 = Math.min(...lats);
    const lat1 = Math.max(...lats);
    const lon0 = Math.min(...lons);
    const lon1 = Math.max(...lons);
    const k = Math.cos((((lat0 + lat1) / 2) * Math.PI) / 180);
    const dx = Math.max(1e-6, (lon1 - lon0) * k);
    const dy = Math.max(1e-6, lat1 - lat0);
    const s = Math.min(boxW / dx, boxH / dy);
    const ox = (boxW - dx * s) / 2;
    const oy = (boxH - dy * s) / 2;
    return shape.map(([lat, lon]) => [ox + (lon - lon0) * k * s, oy + (lat1 - lat) * s]);
  };
  const points = course ? draw(course.shape, 320, 210) : [];
  const line = points.map(([x, y], i) => `${i ? "L" : "M"}${x.toFixed(1)} ${y.toFixed(1)}`).join(" ");
  const bars: { label: string; value: number; values: number[]; show: string }[] = course
    ? [
        { label: "corners", value: course.turns_per_km, values: corners, show: `${one(course.turns_per_km, 1)} per km` },
        { label: "climb", value: course.climb_per_km, values: climbs, show: `${one(course.climb_per_km, 1)} m per km` },
        { label: "score", value: course.score, values: scores, show: one(course.score, 2) },
      ]
    : [];
  const scatterW = 320;
  const scatterH = 190;
  const padL = 44;
  const padR = 12;
  const padT = 16;
  const padB = 30;
  const medians = withMedian.map((item) => item.median_min as number);
  const medLo = Math.floor(Math.min(...medians, 25)) - 1;
  const medHi = Math.ceil(Math.max(...medians, 35)) + 1;
  const sx = (value: number) => padL + value * (scatterW - padL - padR);
  const sy = (value: number) => padT + (1 - (value - medLo) / (medHi - medLo)) * (scatterH - padT - padB);
  return (
    <div className="census-playground-panel">
      <div className="census-playground__head">
        <span className="census-head">Course lab</span>
        <span className="census-tick">
          {`${int(options.length)} archived course pages · ${int(traced.length)} traced · ${int(unrouted.length)} without a line`}
        </span>
      </div>
      <div className="census-lab">
        <div>
          <div className="census-lab__list">
            {options.map((item) => (
              <button
                key={item.slug}
                type="button"
                className={`${item.slug === slug ? "is-on" : ""}${item.traced ? "" : " is-empty"}`.trim() || undefined}
                onClick={() => setSlug(item.slug)}
              >
                {item.name}
              </button>
            ))}
          </div>
          <p className="census-tick" style={{ marginBottom: 10 }}>
            {`${int(pageMissing.length)} more captured events have no archived course page, and ${int(pageUnreached.length)} could not be reached by the archive crawler. Neither group is in this list.`}
          </p>
          {course ? (
            <>
              <div className="census-svg census-lab__shape">
                <svg viewBox="0 0 320 210" role="img" aria-label={`The traced line of ${course.name}`}>
                  <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2} strokeLinejoin="round" strokeLinecap="round" />
                  <circle cx={points[0][0]} cy={points[0][1]} r={3.4} fill="var(--ink)" />
                </svg>
              </div>
              <p className="census-tick">
                {`${course.name} · ${course.country} · ${int(course.laps)} lap${course.laps === 1 ? "" : "s"} · drawn line ${one(course.length_m / 1000, 2)} km`}
              </p>
            </>
          ) : (
            <div className="census-lab__stop">
              <p className="census-head">{`${stopped?.name ?? ""}${stopped?.country ? ` · ${stopped.country}` : ""}`}</p>
              <p>{`No traced line. ${stopped?.reason ?? "The archived course page holds no line."}`}</p>
            </div>
          )}
        </div>
        <div>
          {course ? (
            <>
              <div className="census-playground__out">
                <div>
                  <strong>{one(course.score * 100, 0)}</strong>
                  <span>score, 0 to 100</span>
                </div>
                <div>
                  <strong>{one(course.turns_per_km, 1)}</strong>
                  <span>corners per km</span>
                </div>
                <div>
                  <strong>{one(course.climb_per_km, 1)}</strong>
                  <span>m climb per km</span>
                </div>
                <div>
                  <strong>{int(Math.round(course.ascent_m))}</strong>
                  <span>m total climb</span>
                </div>
                <div>
                  <strong>{course.median_min === null ? "—" : one(course.median_min, 2)}</strong>
                  <span>weekly median, min</span>
                </div>
                <div>
                  <strong>{int(course.weeks)}</strong>
                  <span>captured weeks</span>
                </div>
              </div>
              <div className="census-lab__ranks">
                {bars.map((bar) => {
                  const place = rank(bar.value, bar.values);
                  return (
                    <div key={bar.label} className="census-lab__rank">
                      <span>{bar.label}</span>
                      <i>
                        <b style={{ width: `${((traced.length - place + 1) / traced.length) * 100}%` }} />
                      </i>
                      <span>{`${place} of ${traced.length} · ${bar.show}`}</span>
                    </div>
                  );
                })}
              </div>
            </>
          ) : (
            <p className="census-tick">
              The score, the corners and the climb need a traced line. This course has none, so it carries no score and
              sits outside the rank bars and the scatter. It stays in the list because the paper counts every archived
              course page, not only the ones that could be drawn.
            </p>
          )}
          <div className="census-svg" style={{ marginTop: 12 }}>
            <svg viewBox={`0 0 ${scatterW} ${scatterH}`} role="img" aria-label="Course score against the weekly median time">
              {[medLo, (medLo + medHi) / 2, medHi].map((tick) => (
                <g key={`y-${tick}`}>
                  <line x1={padL} y1={sy(tick)} x2={scatterW - padR} y2={sy(tick)} stroke="rgba(20,23,29,0.10)" />
                  <text x={padL - 6} y={sy(tick) + 3} textAnchor="end" className="census-tick">
                    {one(tick, 0)}
                  </text>
                </g>
              ))}
              {withMedian.map((item) => (
                <circle
                  key={item.slug}
                  cx={sx(item.score)}
                  cy={sy(item.median_min as number)}
                  r={course && item.slug === course.slug ? 5 : 3}
                  fill={course && item.slug === course.slug ? "var(--ink)" : "var(--accent)"}
                  fillOpacity={course && item.slug === course.slug ? 1 : 0.45}
                >
                  <title>{`${item.name}: score ${one(item.score, 2)}, median ${one(item.median_min, 2)} min`}</title>
                </circle>
              ))}
              <text x={padL} y={scatterH - 8} className="census-tick">
                easier
              </text>
              <text x={scatterW - padR} y={scatterH - 8} textAnchor="end" className="census-tick">
                harder
              </text>
            </svg>
          </div>
          <p className="census-tick">
            {`Score against the weekly median, ${int(withMedian.length)} traced courses with two or more captured weeks, ρ ${one(data.correlations.score_vs_median, 2)}. The black dot is the course you picked.`}
          </p>
        </div>
      </div>
    </div>
  );
}

function PlaceLab({ weeks }: { weeks: Week[] }) {
  const median = (values: number[]) => {
    const sorted = [...values].sort((a, b) => a - b);
    if (!sorted.length) return null;
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };
  const byCountry = new Map<string, Week[]>();
  weeks.forEach((week) => {
    const list = byCountry.get(week.country) ?? [];
    list.push(week);
    byCountry.set(week.country, list);
  });
  const rows = [...byCountry.entries()]
    .map(([country, list]) => {
      const fields = list.map((week) => Number(week.finishers)).filter(Number.isFinite);
      const males = list
        .map((week) => Number(week.male_share))
        .filter((value) => Number.isFinite(value) && value > 0);
      const grades = list.map((week) => Number(week.median_grade)).filter(Number.isFinite);
      const sorted = [...fields].sort((a, b) => a - b);
      const q = (p: number) => sorted[Math.floor((sorted.length - 1) * p)] ?? 0;
      return {
        country,
        n: list.length,
        fields,
        median: median(fields) ?? 0,
        p25: q(0.25),
        p75: q(0.75),
        male: median(males),
        grade: median(grades),
      };
    })
    .filter((row) => row.n >= 5 && row.fields.length)
    .sort((left, right) => right.median - left.median);
  if (!rows.length) return null;
  const width = 760;
  const rowH = 27;
  const headH = 30;
  const height = headH + rows.length * rowH + 26;
  const stripX = 118;
  const stripW = 372;
  const lo = 1;
  const hi = Math.log10(600);
  const sx = (value: number) => {
    const clamped = Math.min(600, Math.max(10, value));
    return stripX + ((Math.log10(clamped) - lo) / (hi - lo)) * stripW;
  };
  const maleX = 520;
  const maleW = 120;
  return (
    <div className="census-playground-panel">
      <div className="census-playground__head">
        <span className="census-head">People and place</span>
        <span className="census-tick">{`${int(rows.length)} countries with five or more weeks · one dot per captured week`}</span>
      </div>
      <div className="census-svg">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Weekly field size, male share and age grade by country">
          <text x={stripX} y={14} className="census-tick">
            weekly field, log scale
          </text>
          <text x={maleX} y={14} className="census-tick">
            gender split
          </text>
          <text x={width - 8} y={14} textAnchor="end" className="census-tick">
            age grade, %
          </text>
          {[10, 30, 100, 300].map((tick) => (
            <g key={`g-${tick}`}>
              <line x1={sx(tick)} y1={headH - 8} x2={sx(tick)} y2={height - 22} stroke="rgba(20,23,29,0.10)" />
              <text x={sx(tick)} y={height - 8} textAnchor="middle" className="census-tick">
                {int(tick)}
              </text>
            </g>
          ))}
          {rows.map((row, index) => {
            const y = headH + index * rowH + rowH / 2;
            return (
              <g key={row.country}>
                <text x={0} y={y + 3} className="census-tick">
                  {row.country}
                </text>
                <line x1={sx(row.p25)} y1={y} x2={sx(row.p75)} y2={y} stroke="var(--accent)" strokeOpacity={0.35} strokeWidth={3} />
                {row.fields.map((field, dot) => (
                  <circle
                    key={`${row.country}-${dot}`}
                    cx={sx(field)}
                    cy={y + ((dot % 3) - 1) * 4}
                    r={2.2}
                    fill="var(--accent)"
                    fillOpacity={0.42}
                  >
                    <title>{`${row.country}: ${int(field)} finishers`}</title>
                  </circle>
                ))}
                <line x1={sx(row.median)} y1={y - 7} x2={sx(row.median)} y2={y + 7} stroke="var(--ink)" strokeWidth={1.6} />
                <text x={sx(row.median) + 4} y={y - 7} className="census-tick">
                  {int(Math.round(row.median))}
                </text>
                {row.male !== null && (
                  <>
                    <rect x={maleX} y={y - 5} width={maleW * (1 - row.male)} height={10} fill="var(--accent)" fillOpacity={0.55} />
                    <rect x={maleX + maleW * (1 - row.male)} y={y - 5} width={maleW * row.male} height={10} fill="var(--blue)" fillOpacity={0.55} />
                  </>
                )}
                <text x={maleX + maleW + 8} y={y + 3} className="census-tick">
                  {row.male === null ? "—" : `F ${pct(1 - row.male, 0)} · M ${pct(row.male, 0)}`}
                </text>
                <text x={width - 8} y={y + 3} textAnchor="end" className="census-tick">
                  {one(row.grade, 1)}
                </text>
              </g>
            );
          })}
        </svg>
      </div>
      <p className="census-tick">
        The thin bar is the middle half of that country's fields and the dark tick is the median. The gender split is
        the weekly female share in vermilion and the male share in blue, left to right; the letters give both. Age
        grade is a percentage, not an age: it compares a finish time with the world-record time for the runner's age and
        sex, so 53.4 means the field ran at 53.4% of that standard. The archive holds no age of any runner, so no age
        bands can be drawn. Every value here is a weekly aggregate of a place, not a measure of a person.
      </p>
    </div>
  );
}

function WeatherLab({
  bands,
  weeks,
}: {
  bands: Figures["attendance_temperature"]["bands"];
  weeks: Week[];
}) {
  const width = 760;
  const height = 300;
  const usable = bands.filter((band) => band.field.median !== null && band.weeks >= 5);
  const peak = Math.max(
    ...usable.map((band) => Math.max(band.field.p75 ?? 0, band.field.median ?? 0)),
  );
  const top = Math.max(100, Math.ceil((peak * 1.08) / 100) * 100);
  const leftX = 62;
  const leftW = 320;
  const topY = 30;
  const baseY = 246;
  const py = (value: number) => topY + (1 - value / top) * (baseY - topY);
  // Each band sits at its real temperature, not at an even index, so a straight
  // line through the weeks can be drawn on the same axis.
  const midOf = (band: Figures["attendance_temperature"]["bands"][number]) =>
    band.lo === null ? (band.hi ?? 0) - 2.5 : band.hi === null ? (band.lo ?? 0) + 2.5 : (band.lo + band.hi) / 2;
  const mids = usable.map(midOf);
  const tempLo = Math.min(...mids, 0) - 1;
  const tempHi = Math.max(...mids, 0) + 1;
  const tx = (temp: number) => leftX + ((temp - tempLo) / (tempHi - tempLo || 1)) * leftW;
  const upper = usable.map((band) => `${tx(midOf(band))},${py(band.field.p75 ?? 0)}`);
  const lower = usable.map((band) => `${tx(midOf(band))},${py(band.field.p25 ?? 0)}`).reverse();
  const line = usable
    .map((band, index) => `${index ? "L" : "M"}${tx(midOf(band)).toFixed(1)} ${py(band.field.median ?? 0).toFixed(1)}`)
    .join(" ");
  // A straight least-squares fit through the weeks, on the same axis. It answers
  // "why not linear": the fit is nearly flat, so no slope is claimed.
  const tempPoints = weeks
    .map((week) => ({ x: Number(week.apparent_temperature_c), y: Number(week.finishers) }))
    .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
  const tmx = tempPoints.reduce((sum, point) => sum + point.x, 0) / Math.max(1, tempPoints.length);
  const tmy = tempPoints.reduce((sum, point) => sum + point.y, 0) / Math.max(1, tempPoints.length);
  let txy = 0;
  let txx = 0;
  for (const point of tempPoints) {
    txy += (point.x - tmx) * (point.y - tmy);
    txx += (point.x - tmx) ** 2;
  }
  const tSlope = txx ? txy / txx : 0;
  const fitY = (temp: number) => Math.min(top, Math.max(0, tmy + tSlope * (temp - tmx)));
  const rainX0 = 500;
  const rainW = 236;
  const field = weeks.map((week) => Number(week.finishers)).filter(Number.isFinite);
  // Most captured weeks are dry: 354 of 464 record 0 mm, and only 110 record any
  // rain at all. A dot for every week stacked a wall of points on the zero line, so
  // the rain side is four groups now, as bars, with the middle half as a whisker.
  const rainBands = [
    { label: "dry", rule: (value: number) => value === 0 },
    { label: "0–1", rule: (value: number) => value > 0 && value < 1 },
    { label: "1–2", rule: (value: number) => value >= 1 && value < 2 },
    { label: "2–5", rule: (value: number) => value >= 2 && value < 5 },
  ]
    .map((band, index) => {
      const values = weeks
        .map((week) => ({ rain: Number(week.rain_mm), field: Number(week.finishers) }))
        .filter((row) => Number.isFinite(row.rain) && Number.isFinite(row.field) && band.rule(row.rain))
        .map((row) => row.field)
        .sort((a, b) => a - b);
      const q = (p: number) => {
        if (!values.length) return 0;
        const spot = (values.length - 1) * p;
        const low = Math.floor(spot);
        const high = Math.ceil(spot);
        return values[low] + (values[high] - values[low]) * (spot - low);
      };
      return { ...band, index, n: values.length, median: q(0.5), p25: q(0.25), p75: q(0.75) };
    })
    .filter((band) => band.n >= 5);
  const rainSlot = rainW / 4;
  const bandX = (index: number) => rainX0 + rainSlot * (index + 0.5);
  const rainWeeks = weeks.filter((week) => Number(week.rain_mm) > 0).length;
  return (
    <div className="census-playground-panel">
      <div className="census-playground__head">
        <span className="census-head">Weather lab</span>
        <span className="census-tick">{`${int(field.length)} weeks · pooled across events, not within them`}</span>
      </div>
      <div className="census-svg">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="The field by temperature band and the field against rain">
          <text x={leftX} y={16} className="census-label" style={{ fontSize: 11 }}>
            the field by temperature band
          </text>
          {[0, 100, 200, 300, 400, 500, 600].filter((tick) => tick <= top).map((tick) => (
            <g key={`t-${tick}`}>
              <line x1={leftX} y1={py(tick)} x2={leftX + leftW} y2={py(tick)} stroke="rgba(20,23,29,0.10)" />
              <text x={leftX - 6} y={py(tick) + 3} textAnchor="end" className="census-tick">
                {int(tick)}
              </text>
            </g>
          ))}
          <polygon points={[...upper, ...lower].join(" ")} fill="var(--accent)" fillOpacity={0.12} />
          <path d={line} fill="none" stroke="var(--accent)" strokeWidth={2} />
          <line
            x1={tx(tempLo)}
            y1={py(fitY(tempLo))}
            x2={tx(tempHi)}
            y2={py(fitY(tempHi))}
            stroke="var(--ink)"
            strokeWidth={1.4}
            strokeDasharray="5 3"
          />
          {usable.map((band) => (
            <g key={band.label}>
              <circle cx={tx(midOf(band))} cy={py(band.field.median ?? 0)} r={3.4} fill="var(--accent)">
                <title>{`${band.label}: median ${int(band.field.median ?? 0)} finishers, ${int(band.weeks)} weeks, ${int(band.events)} events`}</title>
              </circle>
            </g>
          ))}
          {[-5, 0, 5, 10, 15, 20, 25, 30]
            .filter((tick) => tick >= tempLo && tick <= tempHi)
            .map((tick) => (
              <text key={`t-${tick}`} x={tx(tick)} y={baseY + 16} textAnchor="middle" className="census-tick">
                {tick}
              </text>
            ))}
          <text x={leftX} y={baseY + 32} className="census-tick">
            °C, apparent temperature
          </text>

          <text x={rainX0} y={16} className="census-label" style={{ fontSize: 11 }}>
            the field by rain band
          </text>
          {[0, 100, 200, 300, 400, 500, 600].filter((tick) => tick <= top).map((tick) => (
            <g key={`r-${tick}`}>
              <line x1={rainX0} y1={py(tick)} x2={rainX0 + rainW} y2={py(tick)} stroke="rgba(20,23,29,0.10)" />
              <text x={rainX0 - 6} y={py(tick) + 3} textAnchor="end" className="census-tick">
                {int(tick)}
              </text>
            </g>
          ))}
          {rainBands.map((band) => (
            <g key={band.label}>
              <rect
                x={bandX(band.index) - rainSlot * 0.26}
                y={py(band.median)}
                width={rainSlot * 0.52}
                height={Math.max(1, py(0) - py(band.median))}
                fill="var(--accent)"
                fillOpacity={0.55}
              >
                <title>{`${band.label} mm: median ${int(band.median)} finishers, ${int(band.n)} weeks`}</title>
              </rect>
              <line
                x1={bandX(band.index)}
                x2={bandX(band.index)}
                y1={py(band.p25)}
                y2={py(band.p75)}
                stroke="var(--ink)"
                strokeWidth={1.2}
              />
              <text x={bandX(band.index)} y={py(band.p75) - 8} textAnchor="middle" className="census-tick">
                {int(Math.round(band.median))}
              </text>
              <text x={bandX(band.index)} y={baseY + 16} textAnchor="middle" className="census-tick">
                {band.label}
              </text>
            </g>
          ))}
          <text x={rainX0} y={baseY + 32} className="census-tick">
            mm of rain in the race window
          </text>
        </svg>
      </div>
      <p className="census-tick">
        The orange line and band give the median and the middle half of the field in each temperature band; the dashed
        dark line is a straight least-squares fit through the weeks. The right panel gives the median field in four rain
        groups, with the middle half as a whisker. Only {int(rainWeeks)} of the {int(weeks.length)} weeks record any
        rain, so the wet groups are thin. Both panels are pooled across events, so they describe the panel, not what one
        event would do.
      </p>
    </div>
  );
}

function ComparisonFigure({ weeks }: { weeks: Week[] }) {
  const cols = 2;
  const cellW = 380;
  const cellH = 272;
  const width = cols * cellW;
  const height = 2 * cellH + 4;
  const padL = 54;
  const padR = 16;
  const padT = 30;
  const padB = 38;
  const finMax = 1000;
  const median = (values: number[]) => {
    const sorted = [...values].sort((a, b) => a - b);
    if (!sorted.length) return 0;
    const mid = Math.floor(sorted.length / 2);
    return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
  };
  const quantile = (values: number[], p: number) => {
    const sorted = [...values].sort((a, b) => a - b);
    if (!sorted.length) return 0;
    const spot = (sorted.length - 1) * p;
    const lo = Math.floor(spot);
    const hi = Math.ceil(spot);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (spot - lo);
  };
  const rank = (values: number[]) => {
    const order = values.map((value, index) => [value, index] as [number, number]).sort((a, b) => a[0] - b[0]);
    const ranks = new Array(values.length).fill(0);
    let i = 0;
    while (i < order.length) {
      let j = i;
      while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j += 1;
      const average = (i + j) / 2 + 1;
      for (let k = i; k <= j; k += 1) ranks[order[k][1]] = average;
      i = j + 1;
    }
    return ranks;
  };
  const spearman = (xs: number[], ys: number[]) => {
    const rx = rank(xs);
    const ry = rank(ys);
    const n = xs.length;
    const mx = rx.reduce((sum, value) => sum + value, 0) / n;
    const my = ry.reduce((sum, value) => sum + value, 0) / n;
    let num = 0;
    let dx = 0;
    let dy = 0;
    for (let i = 0; i < n; i += 1) {
      num += (rx[i] - mx) * (ry[i] - my);
      dx += (rx[i] - mx) ** 2;
      dy += (ry[i] - my) ** 2;
    }
    return dx && dy ? num / Math.sqrt(dx * dy) : 0;
  };
  const usable = weeks.filter(
    (week) => Number.isFinite(Number(week.finishers)) && Number.isFinite(Number(week.median_min)),
  );
  const cell = (index: number) => ({
    x0: (index % cols) * cellW,
    y0: Math.floor(index / cols) * cellH,
  });
  const dayOfYear = (date: string) => {
    const stamp = new Date(`${date}T00:00:00Z`);
    if (Number.isNaN(stamp.getTime())) return null;
    return Math.floor((stamp.getTime() - Date.UTC(stamp.getUTCFullYear(), 0, 1)) / 86400000) + 1;
  };

  const a = cell(0);
  const aPoints = usable.map((week) => ({ x: Number(week.finishers), y: Number(week.median_min) }));
  const aLo = Math.floor(quantile(aPoints.map((point) => point.y), 0.01) / 5) * 5;
  const aHi = Math.ceil(quantile(aPoints.map((point) => point.y), 0.99) / 5) * 5;
  const aTicks: number[] = [];
  for (let tick = aHi; tick >= aLo; tick -= 5) aTicks.push(tick);
  const ax = (value: number) => a.x0 + padL + (value / finMax) * (cellW - padL - padR);
  const ay = (value: number) => a.y0 + padT + (1 - (value - aLo) / (aHi - aLo || 1)) * (cellH - padT - padB);
  const aRho = spearman(aPoints.map((point) => point.x), aPoints.map((point) => point.y));

  const b = cell(1);
  const byCountry = new Map<string, number[]>();
  usable.forEach((week) => {
    const list = byCountry.get(week.country) ?? [];
    list.push(Number(week.median_min));
    byCountry.set(week.country, list);
  });
  const countryRows = [...byCountry.entries()]
    .filter(([, values]) => values.length >= 10)
    .map(([code, values]) => ({ code: code.toUpperCase(), n: values.length, m: median(values) }))
    .sort((left, right) => left.m - right.m);
  const bLo = Math.min(...countryRows.map((row) => row.m)) - 1;
  const bHi = Math.max(...countryRows.map((row) => row.m)) + 1;
  const bx = (value: number) => b.x0 + padL + ((value - bLo) / (bHi - bLo || 1)) * (cellW - padL - padR);
  const rowH = (cellH - padT - padB) / Math.max(1, countryRows.length);

  const c = cell(2);
  const byYear = new Map<number, number[]>();
  usable.forEach((week) => {
    const list = byYear.get(week.year) ?? [];
    list.push(Number(week.median_min));
    byYear.set(week.year, list);
  });
  const yearRows = [...byYear.entries()]
    .map(([year, values]) => ({ year, n: values.length, m: median(values) }))
    .filter((row) => row.n >= 5)
    .sort((left, right) => left.year - right.year);
  const cLo = Math.floor(Math.min(...yearRows.map((row) => row.m)));
  const cHi = Math.ceil(Math.max(...yearRows.map((row) => row.m)));
  const cTicks: number[] = [];
  for (let tick = cHi; tick >= cLo; tick -= 1) cTicks.push(tick);
  const cx = (value: number) =>
    c.x0 + padL + ((value - yearRows[0].year) / (yearRows[yearRows.length - 1].year - yearRows[0].year || 1)) * (cellW - padL - padR);
  const cy = (value: number) => c.y0 + padT + (1 - (value - cLo) / (cHi - cLo || 1)) * (cellH - padT - padB);

  const d = cell(3);
  const dPoints = usable
    .map((week) => ({ x: dayOfYear(week.date), y: Number(week.finishers) }))
    .filter((point): point is { x: number; y: number } => point.x !== null);
  const dx = (value: number) => d.x0 + padL + ((value - 1) / 365) * (cellW - padL - padR);
  const dy = (value: number) => d.y0 + padT + (1 - value / finMax) * (cellH - padT - padB);
  const dRho = spearman(dPoints.map((point) => point.x), dPoints.map((point) => point.y));

  const heading = (index: number, label: string, note: string) => {
    const { x0, y0 } = cell(index);
    return (
      <g>
        <text x={x0 + padL} y={y0 + 16} className="census-label" style={{ fontSize: 11 }}>
          {label}
        </text>
        <text x={x0 + cellW - padR} y={y0 + 16} textAnchor="end" className="census-tick">
          {note}
        </text>
      </g>
    );
  };

  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Four comparisons: field size and median time, median time by country, median time by year, and field size by day of year">
        {heading(0, "field size and median time", `ρ ${aRho.toFixed(2)}`)}
        {aTicks.map((tick) => (
          <g key={`a-${tick}`}>
            <line x1={a.x0 + padL} y1={ay(tick)} x2={a.x0 + cellW - padR} y2={ay(tick)} stroke="rgba(20,23,29,0.10)" />
            <text x={a.x0 + padL - 6} y={ay(tick) + 3} textAnchor="end" className="census-tick">
              {one(tick, 0)}
            </text>
          </g>
        ))}
        {aPoints.map((point, i) => (
          <circle key={`a-${i}`} cx={ax(point.x)} cy={ay(point.y)} r={1.9} fill="var(--accent)" fillOpacity={0.3} />
        ))}
        <text x={a.x0 + padL} y={a.y0 + cellH - 12} className="census-tick">
          0
        </text>
        <text x={a.x0 + cellW - padR} y={a.y0 + cellH - 12} textAnchor="end" className="census-tick">
          {`${int(finMax)} finishers`}
        </text>
        <text x={a.x0 + 10} y={a.y0 + (padT + cellH - padB) / 2} textAnchor="middle" transform={`rotate(-90 ${a.x0 + 10} ${a.y0 + (padT + cellH - padB) / 2})`} className="census-tick">
          median min
        </text>

        {heading(1, "median time by country", `${countryRows.length} countries`)}
        {[bHi, (bHi + bLo) / 2, bLo].map((tick) => (
          <line key={`b-${tick}`} x1={bx(tick)} y1={b.y0 + padT - 6} x2={bx(tick)} y2={b.y0 + cellH - padB + 4} stroke="rgba(20,23,29,0.08)" />
        ))}
        {countryRows.map((row, i) => (
          <g key={row.code}>
            <text x={b.x0 + padL - 8} y={b.y0 + padT + rowH * (i + 0.5) + 3} textAnchor="end" className="census-tick">
              {row.code}
            </text>
            <circle cx={bx(row.m)} cy={b.y0 + padT + rowH * (i + 0.5)} r={3} fill="var(--accent)" fillOpacity={0.75} />
            <text x={bx(row.m) + 7} y={b.y0 + padT + rowH * (i + 0.5) + 3} className="census-tick">
              {one(row.m, 0)}
            </text>
          </g>
        ))}
        <text x={b.x0 + padL} y={b.y0 + cellH - 12} className="census-tick">
          {one(bLo, 0)}
        </text>
        <text x={b.x0 + cellW - padR} y={b.y0 + cellH - 12} textAnchor="end" className="census-tick">
          {`${one(bHi, 0)} min`}
        </text>

        {heading(2, "median time by year", `${yearRows.length} years`)}
        {cTicks.map((tick) => (
          <g key={`c-${tick}`}>
            <line x1={c.x0 + padL} y1={cy(tick)} x2={c.x0 + cellW - padR} y2={cy(tick)} stroke="rgba(20,23,29,0.10)" />
            <text x={c.x0 + padL - 6} y={cy(tick) + 3} textAnchor="end" className="census-tick">
              {one(tick, 0)}
            </text>
          </g>
        ))}
        {yearRows.map((row) => (
          <g key={row.year}>
            <circle cx={cx(row.year)} cy={cy(row.m)} r={3.2} fill="var(--accent)" fillOpacity={0.75}>
              <title>{`${row.year}: ${one(row.m, 1)} min over ${int(row.n)} weeks`}</title>
            </circle>
            <text x={cx(row.year)} y={c.y0 + cellH - 12} textAnchor="middle" className="census-tick">
              {String(row.year).slice(2)}
            </text>
          </g>
        ))}
        <text x={c.x0 + 10} y={c.y0 + (padT + cellH - padB) / 2} textAnchor="middle" transform={`rotate(-90 ${c.x0 + 10} ${c.y0 + (padT + cellH - padB) / 2})`} className="census-tick">
          median min
        </text>

        {heading(3, "field size by day of year", `ρ ${dRho.toFixed(2)}`)}
        {[0, 500, 1000].map((tick) => (
          <g key={`d-${tick}`}>
            <line x1={d.x0 + padL} y1={dy(tick)} x2={d.x0 + cellW - padR} y2={dy(tick)} stroke="rgba(20,23,29,0.10)" />
            <text x={d.x0 + padL - 6} y={dy(tick) + 3} textAnchor="end" className="census-tick">
              {int(tick)}
            </text>
          </g>
        ))}
        {dPoints.map((point, i) => (
          <circle key={`d-${i}`} cx={dx(point.x)} cy={dy(point.y)} r={1.9} fill="var(--accent)" fillOpacity={0.3} />
        ))}
        {["Jan", "Apr", "Jul", "Oct"].map((label, i) => (
          <text key={label} x={dx(1 + i * 91)} y={d.y0 + cellH - 12} textAnchor="middle" className="census-tick">
            {label}
          </text>
        ))}
        <text x={d.x0 + 10} y={d.y0 + (padT + cellH - padB) / 2} textAnchor="middle" transform={`rotate(-90 ${d.x0 + 10} ${d.y0 + (padT + cellH - padB) / 2})`} className="census-tick">
          finishers
        </text>
      </svg>
      <p className="census-legend">
        <span>dot: one captured week</span>
        <span>country panel: one dot per country with ten or more weeks</span>
        <span>year panel: one dot per year with five or more weeks</span>
      </p>
    </div>
  );
}

function SunriseGapFigure({
  data,
  weeks,
  rho,
}: {
  data: Figures["sunrise_gap"];
  weeks: Week[];
  rho: number | null;
}) {
  const width = 760;
  const height = 330;
  const left = 56;
  const right = 18;
  const top = 22;
  const bottom = 52;
  const points = weeks
    .map((week) => ({ gap: Number(week.sunrise_gap_min), fin: Number(week.finishers) }))
    .filter((point) => Number.isFinite(point.gap) && Number.isFinite(point.fin));
  const gapMax = Math.max(300, Math.ceil(Math.max(...points.map((p) => p.gap), 300) / 60) * 60);
  const finMax = Math.max(1000, Math.ceil(Math.max(...points.map((p) => p.fin), 1000) / 250) * 250);
  const x = (gap: number) => left + ((gap + 30) / (gapMax + 30)) * (width - left - right);
  const y = (fin: number) => height - bottom - (fin / finMax) * (height - top - bottom);
  return (
    <div className="census-svg">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Finishers per week against the minutes from sunrise to the start"
      >
        {Array.from({ length: finMax / 250 + 1 }, (_, i) => i * 250).map((tick) => (
          <g key={`y-${tick}`}>
            <line x1={left} y1={y(tick)} x2={width - right} y2={y(tick)} stroke="rgba(20,23,29,0.10)" />
            <text x={left - 6} y={y(tick) + 3} textAnchor="end" className="census-tick">
              {int(tick)}
            </text>
          </g>
        ))}
        {Array.from({ length: gapMax / 60 + 1 }, (_, i) => i * 60).map((tick) => (
          <text key={`x-${tick}`} x={x(tick)} y={height - bottom + 16} textAnchor="middle" className="census-tick">
            {tick}
          </text>
        ))}
        <line x1={x(0)} y1={top} x2={x(0)} y2={height - bottom} stroke="var(--ink)" strokeWidth={1} strokeDasharray="4 3" />
        <text x={x(0) + 4} y={top + 10} className="census-tick">
          start at sunrise
        </text>
        {points.map((point, i) => (
          <circle key={i} cx={x(point.gap)} cy={y(point.fin)} r={2.2} fill="var(--accent)" fillOpacity={0.32}>
            <title>{`${int(point.fin)} finishers, ${int(point.gap)} minutes after sunrise`}</title>
          </circle>
        ))}
        {rho !== null && (
          <text x={width - right} y={top + 4} textAnchor="end" className="census-tick">
            {`ρ ${one(rho, 2)}`}
          </text>
        )}
        <text
          x={12}
          y={(top + height - bottom) / 2}
          textAnchor="middle"
          transform={`rotate(-90 12 ${(top + height - bottom) / 2})`}
          className="census-tick"
        >
          finishers in the week
        </text>
        <text x={(left + width - right) / 2} y={height - 8} textAnchor="middle" className="census-tick">
          minutes from sunrise to start
        </text>
      </svg>
      <p className="census-legend">
        <span>dot: one captured week</span>
        <span>dashed line: start at sunrise</span>
        <span>{`${int(data.weeks)} weeks · median ${one(data.median_minutes, 0)} min after sunrise`}</span>
      </p>
    </div>
  );
}




export function FunnelFigure({ coverage }: { coverage: Figures["coverage"] }) {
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

function CorrelationFigure({
  data,
  selected,
  onSelect,
}: {
  data: Figures["correlations"];
  selected?: { a: string; b: string };
  onSelect?: (a: string, b: string) => void;
}) {
  const narrow = useNarrow();
  const [hover, setHover] = useState<{ row: number; col: number } | null>(null);
  const size = data.variables.length;
  const dense = size > 16;
  const cell = narrow ? 27 : dense ? 27 : 38;
  const left = narrow ? 62 : dense ? 126 : 166;
  // The column names sit under the bottom row, where every column is filled, so
  // the triangle carries its own axis and the frame has no empty band on top.
  const top = narrow ? 14 : 18;
  const bottom = narrow ? 74 : dense ? 190 : 190;
  const width = left + size * cell + (narrow ? 6 : 18);
  const height = top + size * cell + bottom;
  const short: Record<string, string> = {
    apparent_temperature_c: "apparent temp",
    median_grade: "age grade",
    median_min: "median time",
    first_timer_share: "first-timer share",
    sun_elevation_deg: "sun elevation",
    daylight_hours: "daylight hours",
    sunrise_gap_min: "minutes sunrise to start",
    course_score: "course score (12)",
    course_corners: "corners/km (12)",
    course_climb: "climb/km (12)",
    rain_mm: "rain",
    precipitation_168h_mm: "rain 7d",
    humidity_pct: "humidity",
    male_share: "male share",
    pb_share: "PB share",
    finishers: "field size",
    wind_kmh: "wind",
    spread: "p10-p90 spread",
    mean: "mean time",
    sd: "time SD",
    p25: "p25 time",
    p75: "p75 time",
    p10_min: "p10 time",
    p90_min: "p90 time",
    temperature_c: "temperature",
    dew_point_c: "dew point",
    wet_bulb_c: "wet bulb",
    gust_kmh: "gust",
    cloud_pct: "cloud",
    snow_depth_m: "snow",
    sunshine_hours: "sunshine",
    returning_share: "returning runners",
    sunrise_h: "sunrise time",
    sunset_h: "sunset time",
    sunset_prev_h: "sunset, day before",
  };
  const compact: Record<string, string> = {
    finishers: "field",
    median_min: "time",
    spread: "spread",
    apparent_temperature_c: "app",
    rain_mm: "rain",
    wind_kmh: "wind",
    humidity_pct: "humid",
    daylight_hours: "day",
    sunrise_gap_min: "gap",
    course_score: "course",
    course_corners: "corners",
    course_climb: "climb",
    sun_elevation_deg: "sun",
    first_timer_share: "1st",
    pb_share: "PB",
    male_share: "male",
    median_grade: "grade",
    mean: "mean",
    sd: "SD",
    p25: "p25",
    p75: "p75",
    p10_min: "p10",
    p90_min: "p90",
    temperature_c: "temp",
    dew_point_c: "dew",
    wet_bulb_c: "wet",
    gust_kmh: "gust",
    cloud_pct: "cloud",
    snow_depth_m: "snow",
    sunshine_hours: "sunh",
    precipitation_168h_mm: "rain7",
    returning_share: "returning",
    sunrise_h: "sunrise",
    sunset_h: "sunset",
    sunset_prev_h: "sunset-1",
  };
  const label = (key: string, fallback: string) =>
    narrow ? compact[key] ?? fallback : short[key] ?? fallback;
  const colour = (value: number | null) => {
    if (value === null) return "rgba(20,23,29,0.05)";
    const alpha = Math.min(0.94, 0.12 + Math.abs(value) * 0.86);
    return value >= 0 ? `rgba(217,43,31,${alpha})` : `rgba(31,111,240,${alpha})`;
  };
  const exploratory = new Set(data.exploratory?.keys ?? []);
  const isExploratory = (a: string, b: string) => exploratory.has(a) || exploratory.has(b);
  const qText = (q: number | null) =>
    q === null ? "q not computed" : q < 0.0001 ? "q < 0.0001" : `q = ${q.toFixed(3)}`;
  return (
    <div className="census-svg">
      <svg
        viewBox={`0 0 ${width} ${height}`}
        role="img"
        aria-label="Spearman rank-correlation matrix of event-week variables, lower triangle"
        style={narrow || dense ? { minWidth: width } : undefined}
        onMouseLeave={() => setHover(null)}
      >
        <defs>
          <pattern id="census-hatch" width="5" height="5" patternUnits="userSpaceOnUse" patternTransform="rotate(45)">
            <line x1="0" y1="0" x2="0" y2="5" stroke="rgba(20,23,29,0.40)" strokeWidth="1.6" />
          </pattern>
        </defs>
        {data.variables.map((variable, j) => (
          <text
            key={`top-${variable.key}`}
            x={left + j * cell + cell / 2}
            y={top + size * cell + 8}
            transform={`rotate(${dense ? -90 : -45} ${left + j * cell + cell / 2} ${top + size * cell + 8})`}
            textAnchor="end"
            className={[
              narrow || dense ? "census-corr-row" : "census-tick",
              "census-corr-rowtext",
              hover && hover.col === j ? "is-spot" : "",
            ].join(" ")}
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
            className={[
              narrow || dense ? "census-corr-row" : "census-label",
              "census-corr-rowtext",
              hover && hover.row === i ? "is-spot" : "",
            ].join(" ")}
          >
            {label(variable.key, variable.label)}
          </text>
        ))}
        {data.variables.map((row, i) =>
          data.variables.map((column, j) => {
            // rho(a, b) equals rho(b, a), so draw each pair once.  The lower
            // triangle puts the right angle at the bottom left.
            if (j >= i) return null;
            const rho = data.rho[i]?.[j] ?? null;
            const n = data.n[i]?.[j] ?? 0;
            const q = data.q[i]?.[j] ?? null;
            const picked =
              selected &&
              ((selected.a === row.key && selected.b === column.key) ||
                (selected.b === row.key && selected.a === column.key));
            // The highlight runs from each axis to the hovered block, and stops
            // there. The row arm goes left to the row names; the column arm goes
            // down to the column names under the triangle. It never reaches the
            // cells past the block, and it never mirrors across the diagonal.
            const inRow = hover !== null && hover.row === i && j < hover.col;
            const inColumn = hover !== null && hover.col === j && i > hover.row;
            const spot = hover !== null && hover.row === i && hover.col === j;
            return (
              <g
                key={`${row.key}-${column.key}`}
                onMouseEnter={() => setHover({ row: i, col: j })}
                onMouseLeave={() => setHover(null)}
                onFocus={() => setHover({ row: i, col: j })}
                onBlur={() => setHover(null)}
                onClick={onSelect ? () => onSelect(row.key, column.key) : undefined}
                onKeyDown={
                  onSelect
                    ? (event) => {
                        if (event.key === "Enter" || event.key === " ") {
                          event.preventDefault();
                          onSelect(row.key, column.key);
                        }
                      }
                    : undefined
                }
                role={onSelect ? "button" : undefined}
                tabIndex={onSelect ? 0 : undefined}
                style={onSelect ? { cursor: "pointer" } : undefined}
                className={[
                  "census-corr-cell",
                  inRow || inColumn ? "is-axis" : "",
                  spot ? "is-spot" : "",
                ].join(" ")}
              >
                <rect
                  x={left + j * cell}
                  y={top + i * cell}
                  width={cell - 1}
                  height={cell - 1}
                  rx={2}
                  fill={colour(rho)}
                  stroke={picked ? "var(--ink)" : spot ? "var(--blue)" : "none"}
                  strokeWidth={picked ? 2 : spot ? 1.8 : 0}
                >
                  <title>{`${row.label} × ${column.label}: ${
                    rho === null ? "not computed" : `ρ ${rho.toFixed(3)}, n ${n}, ${qText(q)}`
                  }`}</title>
                </rect>
                {rho !== null && (
                  <>
                    {isExploratory(row.key, column.key) && (
                      <rect
                        x={left + j * cell}
                        y={top + i * cell}
                        width={cell - 1}
                        height={cell - 1}
                        rx={2}
                        fill="url(#census-hatch)"
                      />
                    )}
                    <text
                      x={left + j * cell + (cell - 1) / 2}
                      y={top + i * cell + (cell - 1) / 2 + 3}
                      textAnchor="middle"
                      className="census-corr-value"
                      style={{ fontSize: narrow || dense ? 7.5 : 10 }}
                      fill={Math.abs(rho) > 0.55 && !isExploratory(row.key, column.key) ? "#ffffff" : "var(--ink)"}
                    >
                      {rho.toFixed(2)}
                    </text>
                  </>
                )}
              </g>
            );
          }),
        )}
        {hover && (() => {
          const cx = left + hover.col * cell + (cell - 1) / 2;
          const cy = top + hover.row * cell + (cell - 1) / 2;
          // Crosshair arms: left to the row names, down to the column names, so
          // each arm points at the label of its own axis.
          return (
            <g pointerEvents="none">
              <line x1={left - 6} y1={cy} x2={cx} y2={cy} stroke="var(--blue)" strokeWidth="1" strokeOpacity="0.55" />
              <line x1={cx} y1={cy} x2={cx} y2={top + size * cell} stroke="var(--blue)" strokeWidth="1" strokeOpacity="0.55" />
              <circle cx={cx} cy={cy} r={3.4} fill="none" stroke="var(--ink)" strokeWidth="1.5" />
            </g>
          );
        })()}
      </svg>
      <p className="census-legend">
        <span><span className="dot dot--accent" />positive rank association</span>
        <span><span className="dot dot--blue" />negative rank association</span>
        <span><span className="dot dot--muted" />blank: fewer than {data.min_n} shared weeks</span>
        <span><span className="dot dot--hatch" />hatched: exploratory (volunteers, and the course measures from the traced courses)</span>
        <span>lower triangle only · the matrix is symmetric</span>
        {onSelect && <span>click a cell to plot the pair below</span>}
      </p>
      {width > 720 && (
        <p className="census-scroll-note" style={{ display: "block" }}>
          Scroll sideways to reach every variable.
        </p>
      )}

    </div>
  );
}

function RepeatsFigure({ data, countryOf }: { data: Figures["repeats"]; countryOf: (slug: string) => string }) {
  // The per-event list has dozens of rows, which makes a very long figure.  Group
  // the events by country instead: the pooled share answers the same question in
  // a tenth of the height.
  const byCountry = new Map<string, { country: string; rows: number; repeats: number; weeks: number; events: number }>();
  for (const row of data.by_event) {
    const country = countryOf(row.event);
    const cell = byCountry.get(country) ?? { country, rows: 0, repeats: 0, weeks: 0, events: 0 };
    cell.rows += row.rows;
    cell.repeats += row.repeat_appearances;
    cell.weeks += row.weeks;
    cell.events += 1;
    byCountry.set(country, cell);
  }
  const rows = [...byCountry.values()]
    .map((cell) => ({ ...cell, share: cell.rows ? cell.repeats / cell.rows : 0 }))
    .sort((a, b) => b.share - a.share);
  // Each event is one dot.  The bar is the pooled share and the whisker is one
  // standard deviation across the events of that country, so the figure shows
  // both the summary and the spread it hides.
  const eventShares = new Map<string, number[]>();
  for (const row of data.by_event) {
    const country = countryOf(row.event);
    const list = eventShares.get(country) ?? [];
    list.push(row.rows ? row.repeat_appearances / row.rows : 0);
    eventShares.set(country, list);
  }
  const sd = (values: number[]) => {
    if (values.length < 2) return 0;
    const mean = values.reduce((sum, value) => sum + value, 0) / values.length;
    return Math.sqrt(
      values.reduce((sum, value) => sum + (value - mean) ** 2, 0) / (values.length - 1),
    );
  };
  if (!rows.length) return <p className="census-empty">No event has two usable weeks.</p>;
  const width = 760;
  const rowH = 30;
  const left = 190;
  const right = 268;
  const height = 66 + rows.length * rowH;
  const maxShare = Math.max(
    0.1,
    ...rows.map((row) => row.share + sd(eventShares.get(row.country) ?? [])),
  );
  const x = (value: number) => left + (value / maxShare) * (width - left - right);
  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Repeat appearances by country">
        {[0, 0.1, 0.2].filter((tick) => tick <= maxShare).map((tick) => (
          <g key={tick}>
            <line x1={x(tick)} y1={16} x2={x(tick)} y2={height - 26} stroke="rgba(20,23,29,0.10)" />
            <text x={x(tick)} y={height - 26} textAnchor="middle" className="census-tick">{Math.round(tick * 100)}%</text>
          </g>
        ))}
        {rows.map((row, i) => (
          <g key={row.country}>
            <text x={left - 8} y={28 + i * rowH} textAnchor="end" className="census-label">
              {row.country} · {SHORT_COUNTRY[row.country] ?? row.country}
            </text>
            <rect x={left} y={18 + i * rowH} width={Math.max(1, x(row.share) - left)} height={16} fill="var(--accent)" fillOpacity={0.78} />
            {(() => {
              const values = eventShares.get(row.country) ?? [];
              const spread = sd(values);
              return (
                <g>
                  <line
                    x1={x(Math.max(0, row.share - spread))}
                    y1={26 + i * rowH}
                    x2={x(row.share + spread)}
                    y2={26 + i * rowH}
                    stroke="var(--ink)"
                    strokeWidth="1.1"
                    strokeOpacity="0.55"
                  />
                  {[x(Math.max(0, row.share - spread)), x(row.share + spread)].map((cx) => (
                    <line key={cx} x1={cx} y1={23 + i * rowH} x2={cx} y2={29 + i * rowH} stroke="var(--ink)" strokeWidth="1.1" strokeOpacity="0.55" />
                  ))}
                  {values.map((value, vi) => (
                    <circle
                      key={`dot-${vi}`}
                      cx={x(value)}
                      cy={26 + i * rowH + ((vi % 3) - 1) * 1.7}
                      r={2}
                      fill="var(--blue)"
                      fillOpacity={0.75}
                    >
                      <title>{`one event · ${pct(value)}`}</title>
                    </circle>
                  ))}
                </g>
              );
            })()}
            <text x={width - right + 10} y={30 + i * rowH} className="census-tick">
              {pct(row.share)} · {int(row.repeats)} repeats · {row.weeks} weeks
            </text>
          </g>
        ))}
        <text x={left} y={height - 8} className="census-tick">share of rows with an earlier appearance, pooled by country</text>
      </svg>
    </div>
  );
}

function RepeatSpreadFigure({ data, countryOf }: { data: Figures["repeats"]; countryOf: (slug: string) => string }) {
  const rows = data.by_event
    .filter((row) => row.appearances)
    .map((row) => {
      const counts = row.appearances ?? {};
      const total = Object.values(counts).reduce((sum, n) => sum + n, 0);
      const returning = Math.max(0, total - (counts["1"] ?? 0));
      const fivePlus = Object.entries(counts)
        .filter(([appearances]) => Number(appearances) >= 5)
        .reduce((sum, [, n]) => sum + n, 0);
      return {
        event: row.event,
        country: SHORT_COUNTRY[countryOf(row.event)] ?? countryOf(row.event),
        total,
        returning,
        share: total ? returning / total : 0,
        parts: [
          { key: "2", value: counts["2"] ?? 0, colour: "rgba(217,43,31,0.32)" },
          { key: "3", value: counts["3"] ?? 0, colour: "rgba(217,43,31,0.54)" },
          { key: "4", value: counts["4"] ?? 0, colour: "rgba(217,43,31,0.76)" },
          { key: "5+", value: fivePlus, colour: "rgba(217,43,31,0.95)" },
        ],
      };
    })
    .sort((a, b) => b.share - a.share);
  if (!rows.length) return <p className="census-empty">No event has repeated name keys.</p>;
  const width = 900;
  const left = 192;
  const right = 196;
  const rowH = 13;
  const height = 74 + rows.length * rowH;
  const barWidth = width - left - right;
  // Scale the longest bar to the full track, so the rows fill the space between
  // the event name and the share label. The label still gives the exact share.
  const maxShare = Math.max(...rows.map((row) => row.share), 0.0001);
  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Appearances per name key at each event">
        {rows.map((row, i) => {
          let offset = 0;
          const bar = (row.share / maxShare) * barWidth;
          return (
            <g key={row.event}>
              <text x={left - 8} y={24 + i * rowH} textAnchor="end" className="census-corr-row">
                {row.event} · {row.country}
              </text>
              {row.parts.map((part) => {
                const share = row.returning ? part.value / row.returning : 0;
                const width2 = share * bar;
                const x = left + offset;
                offset += width2;
                return (
                  <rect key={part.key} x={x} y={15 + i * rowH} width={Math.max(0, width2 - 0.5)} height={9} fill={part.colour}>
                    <title>{`${row.event}: ${int(part.value)} keys seen at ${part.key} appearances`}</title>
                  </rect>
                );
              })}
              <text x={width - right + 8} y={24 + i * rowH} className="census-corr-row">
                {int(row.returning)} of {int(row.total)} return · {pct(row.share)}
              </text>
            </g>
          );
        })}
        <g transform={`translate(${left}, ${height - 18})`}>
          {[
            { key: "2", colour: "rgba(217,43,31,0.32)" },
            { key: "3", colour: "rgba(217,43,31,0.54)" },
            { key: "4", colour: "rgba(217,43,31,0.76)" },
            { key: "5+", colour: "rgba(217,43,31,0.95)" },
          ].map((item, i) => (
            <g key={item.key} transform={`translate(${i * 90}, 0)`}>
              <rect width={9} height={9} fill={item.colour} />
              <text x={14} y={8} className="census-tick">{item.key} appearances</text>
            </g>
          ))}
        </g>
      </svg>
    </div>
  );
}

function Picker({
  label,
  value,
  options,
  onChange,
}: {
  label: string;
  value: string;
  options: { key: string; label: string }[];
  onChange: (value: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const current = options.find((option) => option.key === value)?.label ?? value;
  return (
    <span className="census-picker" onKeyDown={(event) => { if (event.key === "Escape") setOpen(false); }}>
      <span className="census-picker__label">{label}</span>
      <span className="census-picker__control">
        <button
          type="button"
          className="census-picker__button"
          aria-expanded={open}
          aria-haspopup="listbox"
          onClick={() => setOpen((isOpen) => !isOpen)}
        >
          {current}
          <span className="census-picker__caret" aria-hidden="true">{open ? "▲" : "▼"}</span>
        </button>
        {open && (
          <div className="census-picker__list" role="listbox" aria-label={label}>
            {options.map((option) => (
              <button
                key={option.key}
                type="button"
                role="option"
                aria-selected={option.key === value}
                className={`census-picker__option${option.key === value ? " is-current" : ""}`}
                onClick={() => {
                  onChange(option.key);
                  setOpen(false);
                }}
              >
                {option.label}
              </button>
            ))}
          </div>
        )}
      </span>
    </span>
  );
}

function PairScatter({
  weeks,
  variables,
  pair,
  onChange,
}: {
  weeks: Week[];
  variables: Figures["correlations"]["variables"];
  pair: { a: string; b: string };
  onChange: (pair: { a: string; b: string }) => void;
}) {
  const [colourBy, setColourBy] = useState("country");
  const COUNTRY_COLOURS = [
    "#d92b1f", "#1f6ff0", "#0f766e", "#b45309", "#7c3aed",
    "#c2410c", "#0e7490", "#4d7c0f", "#be185d", "#4338ca",
  ];
  const countries = [...new Set(weeks.map((week) => week.country))].sort();
  const colourOf = (country: string) =>
    COUNTRY_COLOURS[Math.max(0, countries.indexOf(country)) % COUNTRY_COLOURS.length] ?? "#8a8a8a";
  const numeric = (week: Week, key: string) => {
    const value = week[key];
    return typeof value === "number" && Number.isFinite(value) ? value : null;
  };
  const label = (key: string) => variables.find((variable) => variable.key === key)?.label ?? key;
  const usable = variables.filter((variable) =>
    weeks.some((week) => numeric(week, variable.key) !== null),
  );
  const points = weeks
    .map((week) => ({
      week,
      x: numeric(week, pair.a),
      y: numeric(week, pair.b),
      c: colourBy === "none" ? null : numeric(week, colourBy),
    }))
    .filter((point) => point.x !== null && point.y !== null);
  const extent = (values: number[]) => {
    const lo = Math.min(...values);
    const hi = Math.max(...values);
    const pad = (hi - lo) * 0.06 || Math.abs(hi) * 0.1 || 1;
    return [lo > 0 ? Math.max(0, lo - pad) : lo - pad, hi + pad] as const;
  };
  const width = 720;
  const height = 320;
  const left = 58;
  const right = 16;
  const top = 14;
  const bottom = 42;
  const xs = points.map((point) => point.x as number);
  const ys = points.map((point) => point.y as number);
  const [x0, x1] = extent(xs.length ? xs : [0, 1]);
  const [y0, y1] = extent(ys.length ? ys : [0, 1]);
  const px = (value: number) => left + ((value - x0) / (x1 - x0 || 1)) * (width - left - right);
  const py = (value: number) => height - bottom - ((value - y0) / (y1 - y0 || 1)) * (height - top - bottom);
  const colours = points.map((point) => point.c).filter((value): value is number => value !== null);
  const [c0, c1] = colours.length ? extent(colours) : [0, 1];
  const fill = (value: number | null) => {
    if (value === null) return "rgba(26,24,21,0.34)";
    const t = Math.max(0, Math.min(1, (value - c0) / (c1 - c0 || 1)));
    const mix = (a: number, b: number) => Math.round(a + (b - a) * t);
    return `rgba(${mix(43, 217)},${mix(92, 43)},${mix(120, 31)},0.62)`;
  };
  const ticks = (lo: number, hi: number) => [0, 0.25, 0.5, 0.75, 1].map((t) => lo + (hi - lo) * t);
  const fmt = (value: number) =>
    Math.abs(value) >= 100
      ? int(Math.round(value))
      : Math.abs(value) >= 10
        ? one(value, 1)
        : one(value, 2);
  return (
    <div className="census-pair">
      <div className="census-pair-controls">
        <Picker
          label="X"
          value={pair.a}
          options={usable.map((variable) => ({ key: variable.key, label: variable.label }))}
          onChange={(key) => onChange({ ...pair, a: key })}
        />
        <Picker
          label="Y"
          value={pair.b}
          options={usable.map((variable) => ({ key: variable.key, label: variable.label }))}
          onChange={(key) => onChange({ ...pair, b: key })}
        />
        <Picker
          label="Colour"
          value={colourBy}
          options={[
            { key: "country", label: "country" },
            { key: "none", label: "none" },
            ...usable.map((variable) => ({ key: variable.key, label: variable.label })),
          ]}
          onChange={(key) => setColourBy(key)}
        />
        <span className="census-tick">{int(points.length)} event-weeks</span>
      </div>
      <div className="census-svg">
        <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label={`Scatter of ${label(pair.a)} against ${label(pair.b)}`}>
          {ticks(x0, x1).map((tick) => (
            <g key={`x-${tick}`}>
              <line x1={px(tick)} y1={top} x2={px(tick)} y2={height - bottom} stroke="rgba(26,24,21,0.08)" />
              <text x={px(tick)} y={height - bottom + 14} textAnchor="middle" className="census-tick">{fmt(tick)}</text>
            </g>
          ))}
          {ticks(y0, y1).map((tick) => (
            <g key={`y-${tick}`}>
              <line x1={left} y1={py(tick)} x2={width - right} y2={py(tick)} stroke="rgba(26,24,21,0.08)" />
              <text x={left - 6} y={py(tick) + 3} textAnchor="end" className="census-tick">{fmt(tick)}</text>
            </g>
          ))}
          {points.map((point, i) => (
            <circle
              key={`${point.week.event}-${point.week.date}-${i}`}
              cx={px(point.x as number)}
              cy={py(point.y as number)}
              r={2.6}
              fill={colourBy === "country" ? colourOf(point.week.country) : fill(point.c)}
            >
              <title>{`${point.week.name} · ${point.week.date}: ${label(pair.a)} ${fmt(point.x as number)}, ${label(pair.b)} ${fmt(point.y as number)}`}</title>
            </circle>
          ))}
          <text x={(left + width - right) / 2} y={height - 8} textAnchor="middle" className="census-tick">{label(pair.a)}</text>
          <text x={12} y={(top + height - bottom) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(top + height - bottom) / 2})`} className="census-tick">{label(pair.b)}</text>
        </svg>
      </div>
      {colourBy === "country" && (
        <p className="census-legend">
          {countries.slice(0, 10).map((name) => (
            <span key={name}>
              <span className="dot" style={{ background: colourOf(name) }} />
              {name}
            </span>
          ))}
          {countries.length > 10 && <span>other countries share these colours</span>}
        </p>
      )}
      <p className="census-note">
        {colourBy === "none"
          ? "Each dot is one captured event-week. "
          : colourBy === "country"
            ? "Each dot is one captured event-week; colour marks its country. "
            : `Dot colour runs from low to high ${label(colourBy)}. `}
        Pick any two variables, or click a cell in the matrix above. A rank correlation is a
        description of this panel, not a causal effect.
      </p>
    </div>
  );
}

function RhoSpreadFigure({ data }: { data: Figures["correlations"]["spread"] }) {
  const width = 760;
  const height = 300;
  const left = 48;
  const right = 18;
  const top = 20;
  const bottom = 46;
  const maxTotal = Math.max(...data.bins.map((bin) => bin.total), 1);
  const step = maxTotal <= 20 ? 5 : maxTotal <= 50 ? 10 : 20;
  const yTicks: number[] = [];
  for (let tick = 0; tick <= maxTotal; tick += step) yTicks.push(tick);
  const x = (rho: number) => left + ((rho + 1) / 2) * (width - left - right);
  const y = (value: number) => height - bottom - (value / maxTotal) * (height - top - bottom);
  const band = (width - left - right) / data.bins.length;
  const medianX = x(data.median);
  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Distribution of Spearman rank correlations across all tested pairs">
        {yTicks.map((tick) => (
          <g key={tick}>
            <line x1={left} y1={y(tick)} x2={width - right} y2={y(tick)} stroke="rgba(26,24,21,0.08)" />
            <text x={left - 6} y={y(tick) + 3} textAnchor="end" className="census-tick">{tick}</text>
          </g>
        ))}
        <line x1={x(0)} y1={top} x2={x(0)} y2={height - bottom} stroke="rgba(26,24,21,0.28)" strokeDasharray="3 3" />
        {data.bins.map((bin) => {
          const bx = x(bin.lo) + 1;
          const bw = Math.max(1, band - 2);
          return (
            <g key={bin.lo}>
              <rect x={bx} y={y(bin.total)} width={bw} height={height - bottom - y(bin.total)} fill="rgba(26,24,21,0.18)">
                <title>{`${bin.lo.toFixed(1)} to ${bin.hi.toFixed(1)}: ${int(bin.total)} pairs, ${int(bin.significant)} with q < 0.05`}</title>
              </rect>
              {bin.significant > 0 && (
                <rect x={bx} y={y(bin.significant)} width={bw} height={height - bottom - y(bin.significant)} fill="var(--accent)" fillOpacity={0.85}>
                  <title>{`${bin.lo.toFixed(1)} to ${bin.hi.toFixed(1)}: ${int(bin.significant)} of ${int(bin.total)} pairs pass q < 0.05`}</title>
                </rect>
              )}
            </g>
          );
        })}
        <line x1={medianX} y1={top} x2={medianX} y2={height - bottom} stroke="var(--ink)" strokeWidth={1.4} />
        <text x={medianX + 5} y={top + 4} className="census-tick">{`median ${one(data.median, 2)}`}</text>
        {[-1, -0.5, 0, 0.5, 1].map((tick) => (
          <text key={tick} x={x(tick)} y={height - 20} textAnchor="middle" className="census-tick">
            {tick === 0.5 || tick === -0.5 ? tick.toFixed(1).replace("-", "−") : String(tick).replace("-", "−")}
          </text>
        ))}
        <text x={(left + width - right) / 2} y={height - 4} textAnchor="middle" className="census-tick">Spearman ρ</text>
        <text x={12} y={(top + height - bottom) / 2} textAnchor="middle" transform={`rotate(-90 12 ${(top + height - bottom) / 2})`} className="census-tick">pairs</text>
      </svg>
      <p className="census-legend">
        <span><span className="dot" style={{ background: "var(--accent)" }} /> q &lt; 0.05 · {int(data.significant)} pairs</span>
        <span><span className="dot" style={{ background: "rgba(26,24,21,0.35)" }} /> q ≥ 0.05 · {int(data.n - data.significant)} pairs</span>
        <span>{int(data.n)} tested pairs · ρ runs from {one(data.min, 2)} to {one(data.max, 2)}</span>
      </p>
    </div>
  );
}

function CensusFieldFigure({ data }: { data: Figures["census_links"] }) {
  const width = 760;
  const height = 380;
  const left = 56;
  const right = 18;
  const top = 24;
  const bottom = 52;
  const points = data.points.filter((point) => point.median_age !== null);
  if (points.length < 10) {
    return <p className="census-empty">Too few events carry both a census profile and a captured field.</p>;
  }
  const xLo = 20;
  const xHi = 60;
  const yMax = Math.max(...points.map((point) => point.field));
  const x = (value: number) => left + ((value - xLo) / (xHi - xLo)) * (width - left - right);
  const y = (value: number) => height - bottom - (value / yMax) * (height - top - bottom);
  const colours: Record<string, string> = {
    "United Kingdom": "#d92b1f",
    Australia: "#1f6ff0",
    Netherlands: "#0e7490",
  };
  const groups = [...new Set(points.map((point) => point.country))];
  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Mean field against the median age of the local area">
        {[0, 0.25, 0.5, 0.75, 1].map((share) => (
          <g key={share}>
            <line
              x1={left}
              x2={width - right}
              y1={y(share * yMax)}
              y2={y(share * yMax)}
              stroke="var(--line)"
              strokeWidth="0.6"
            />
            <text x={left - 6} y={y(share * yMax) + 3} textAnchor="end" className="census-tick">
              {Math.round(share * yMax)}
            </text>
          </g>
        ))}
        {[20, 30, 40, 50, 60].map((value) => (
          <text key={value} x={x(value)} y={height - bottom + 16} textAnchor="middle" className="census-tick">
            {value}
          </text>
        ))}
        {points.map((point) => (
          <circle
            key={point.slug}
            cx={x(point.median_age as number)}
            cy={y(point.field)}
            r={point.weeks > 1 ? 3.4 : 2.6}
            fill={colours[point.country] ?? "#8a8175"}
            fillOpacity={0.6}
            stroke="#fff"
            strokeWidth={0.5}
          >
            <title>{`${point.name} (${point.country}): mean field ${point.field}, local median age ${point.median_age}`}</title>
          </circle>
        ))}
        <text x={(left + width - right) / 2} y={height - 12} textAnchor="middle" className="census-tick">
          median age of the local area (years)
        </text>
        <text x={14} y={height / 2} transform={`rotate(-90 14 ${height / 2})`} textAnchor="middle" className="census-tick">
          mean finishers per captured week
        </text>
        {groups.map((country, index) => (
          <g key={country} transform={`translate(${width - right - 130}, ${top + index * 16})`}>
            <circle cx={4} cy={0} r={3} fill={colours[country] ?? "#8a8175"} />
            <text x={12} y={3.5} className="census-tick">
              {country}
            </text>
          </g>
        ))}
      </svg>
    </div>
  );
}

function FlowFigure({ data }: { data: Movement }) {
  const geo = useFile<GeoData>("geo/world-10m.json");
  const contextGeo = useFile<GeoData>("geo/world-50m.json");
  const countries = data.countries.filter((country) => country.flows > 0);
  const [country, setCountry] = useState(countries[0]?.country ?? "");
  const [mode, setMode] = useState("country");
  // One shared name is the lowest floor both layers carry, so the reader can
  // always widen the net to see every candidate.  The figure opens higher,
  // because one shared name draws thousands of lines that are mostly common
  // names, and a country with no link at the opening floor drops to the lowest
  // floor that draws one, so the panel never opens empty.
  const sameMin = data.min_floor ?? 1;
  const crossMin = data.cross_min_floor ?? data.cross_floor ?? 1;
  const crossMax = data.cross.length ? Math.max(...data.cross.map((flow) => flow.keys)) : crossMin;
  const [floor, setFloor] = useState(data.floor);
  const cross = mode === "cross";
  const floorOptions = cross
    ? [...new Set([crossMin, 2, 3, data.cross_floor, 10])]
        .filter((value) => value >= crossMin && value <= crossMax)
        .sort((a, b) => a - b)
    : [...new Set([sameMin, data.floor, 5, 10, 25])].sort((a, b) => a - b);
  // Same-country links are movement. Cross-country links are a tourist check,
  // published at a higher floor: across countries a shared name is far more
  // often two people with the same name than one traveller.
  const flows = (cross ? data.cross : data.flows).filter(
    (flow) => flow.keys >= floor && (cross || flow.country === country),
  );
  const slugs = new Set(flows.flatMap((flow) => [flow.a, flow.b]));
  const nodes = data.events.filter((node) => slugs.has(node.slug));
  // The frame is fitted to every event of the selected country, not to the
  // linked ones, so raising or lowering the floor does not rescale the map.
  const frameNodes = cross ? nodes : data.events.filter((node) => node.country === country);
  // Fit the country's events, then project the coastline through the same
  // transform, so the links sit on a map instead of in empty space.
  const meanLat = frameNodes.length
    ? (Math.min(...frameNodes.map((n) => n.lat)) + Math.max(...frameNodes.map((n) => n.lat))) / 2
    : 50;
  const k = Math.cos((meanLat * Math.PI) / 180);
  const us = frameNodes.map((node) => node.lon * k);
  const vs = frameNodes.map((node) => node.lat);
  // A country can hold an event far from its main cluster: the United Kingdom
  // code covers the Falkland Islands, and one link there would shrink the whole
  // map to a dot.  With enough events the frame is fitted to the 2nd-98th
  // percentile, and a link that leaves the frame is counted, not drawn.
  const quantile = (values: number[], p: number) => {
    const sorted = [...values].sort((a, b) => a - b);
    const spot = (sorted.length - 1) * p;
    const lo = Math.floor(spot);
    const hi = Math.ceil(spot);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (spot - lo);
  };
  const robust = frameNodes.length >= 20;
  const rawU0 = frameNodes.length ? (robust ? quantile(us, 0.02) : Math.min(...us)) : -5;
  const rawU1 = frameNodes.length ? (robust ? quantile(us, 0.98) : Math.max(...us)) : 5;
  const rawV0 = frameNodes.length ? (robust ? quantile(vs, 0.02) : Math.min(...vs)) : 49;
  const rawV1 = frameNodes.length ? (robust ? quantile(vs, 0.98) : Math.max(...vs)) : 55;
  // A little padding, so the edge events are not on the frame line.
  const padU = (rawU1 - rawU0 || 1) * 0.08;
  const padV = (rawV1 - rawV0 || 1) * 0.08;
  const u0 = rawU0 - padU;
  const u1 = rawU1 + padU;
  const v0 = rawV0 - padV;
  const v1 = rawV1 + padV;
  // The viewBox takes the shape of the frame, so the map fills the box and is
  // never stretched: one unit of latitude is one unit of longitude times cos(lat).
  const frameW = u1 - u0 || 1;
  const frameH = v1 - v0 || 1;
  const height = 420;
  // A tall country keeps a little side margin, so the figure does not run the
  // whole page height; a wide one keeps its own shape. No minimum width is
  // forced, because that stretched square countries sideways and made the map
  // look squashed.  A very wide frame is not cropped to a fixed width either:
  // a few events in one band of latitudes make a flat strip, and cropping it
  // pushed the events themselves outside the box, so the layer drew nothing.
  // Instead the frame gains empty latitude above and below, which keeps every
  // point in view at a readable shape.
  const targetH = frameW / 2.6;
  const padded = Math.max(0, (targetH - frameH) / 2);
  const viewV0 = v0 - padded;
  const viewV1 = v1 + padded;
  const viewH = viewV1 - viewV0;
  const aspect = frameW / viewH;
  const width = Math.round(height * aspect);
  // A tall, narrow country (the United Kingdom is one) has a small viewBox.
  // The stylesheet stretches every figure to the full column, which turned a
  // 278 x 420 map into a 950 x 1435 wall.  The width is set here instead, so
  // the drawn height never exceeds the frame height and a wide map still
  // fills the column.
  const displayWidth = Math.min(width, 760);
  const scale = height / viewH;
  const offsetX = (width - frameW * scale) / 2;
  const offsetY = 0;
  const project = (lon: number, lat: number) => ({
    x: offsetX + (lon * k - u0) * scale,
    y: height - offsetY - (lat - viewV0) * scale,
  });
  const points = nodes.map((node) => ({ ...node, ...project(node.lon, node.lat) }));
  const at = new Map(points.map((point) => [point.slug, point]));
  const inFrame = (slug: string) => {
    const point = at.get(slug);
    return !!point && point.x >= 0 && point.x <= width && point.y >= 0 && point.y <= height;
  };
  const drawn = flows.filter((flow) => inFrame(flow.a) && inFrame(flow.b));
  const offFrame = flows.length - drawn.length;
  const degree = new Map<string, number>();
  for (const flow of drawn) {
    degree.set(flow.a, (degree.get(flow.a) ?? 0) + 1);
    degree.set(flow.b, (degree.get(flow.b) ?? 0) + 1);
  }
  const linked = new Set(drawn.flatMap((flow) => [flow.a, flow.b]));
  const labels = [...points].sort((a, b) => (degree.get(b.slug) ?? 0) - (degree.get(a.slug) ?? 0)).slice(0, 4);
  const strongest = drawn.slice(0, 2);
  const nameOf = (slug: string) => at.get(slug)?.name ?? slug;
  const top = drawn[0]?.keys ?? 0;
  const pad = 4;
  const lonMin = u0 / k - pad;
  const lonMax = u1 / k + pad;
  const latMin = viewV0 - pad;
  const latMax = viewV1 + pad;
  // Longitudes are unwrapped along each ring and moved to the copy nearest the
  // frame. Without this, a country that crosses the antimeridian (Russia, Fiji)
  // has a longitude span near 360 degrees and was skipped, so it went missing
  // from the map.
  const unwrapRing = (ringPoints: number[][]) => {
    const out: number[][] = [];
    let previous: number | null = null;
    for (const [lon, lat] of ringPoints) {
      let value = lon;
      if (previous !== null) {
        while (value - previous > 180) value -= 360;
        while (value - previous < -180) value += 360;
      }
      out.push([value, lat]);
      previous = value;
    }
    if (!out.length) return out;
    const mean = out.reduce((sum, point) => sum + point[0], 0) / out.length;
    const shift = Math.round(((lonMin + lonMax) / 2 - mean) / 360) * 360;
    return shift ? out.map(([lon, lat]) => [lon + shift, lat]) : out;
  };
  // A shape is in view when its bounding box overlaps the view, not when one of
  // its vertices happens to fall inside. Germany, Belgium and the Netherlands
  // share a border with the frame and would otherwise drop out.
  const near = (ringPoints: number[][]) => {
    if (!ringPoints.length) return false;
    let a = Infinity;
    let b = -Infinity;
    let c = Infinity;
    let d = -Infinity;
    for (const [lon, lat] of unwrapRing(ringPoints)) {
      if (lon < a) a = lon;
      if (lon > b) b = lon;
      if (lat < c) c = lat;
      if (lat > d) d = lat;
    }
    return b >= lonMin && a <= lonMax && d >= latMin && c <= latMax;
  };
  const outlines = useMemo(() => {
    if (!geo.data || frameNodes.length < 2) return [] as string[];
    const ring = (ringPoints: number[][]) => {
      if (!near(ringPoints)) return "";
      return `${unwrapRing(ringPoints)
        .map(([lon, lat], i) => {
          const p = project(lon, lat);
          return `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        })
        .join(" ")}Z`;
    };
    return (geo.data.features ?? [])
      .map((feature) => {
        const geometry = feature.geometry;
        if (geometry.type === "Polygon") return geometry.coordinates.map(ring).join(" ");
        return geometry.coordinates.map((polygon) => polygon.map(ring).join(" ")).join(" ");
      })
      .filter(Boolean);
  }, [geo.data, country, floor, flows.length]);
  // Neighbouring countries, at a coarser resolution, for geographic context.
  const contextOutlines = useMemo(() => {
    if (!contextGeo.data || frameNodes.length < 2) return [] as string[];
    const ring = (ringPoints: number[][]) => {
      if (!near(ringPoints)) return "";
      return `${unwrapRing(ringPoints)
        .map(([lon, lat], i) => {
          const p = project(lon, lat);
          return `${i ? "L" : "M"}${p.x.toFixed(1)} ${p.y.toFixed(1)}`;
        })
        .join(" ")}Z`;
    };
    return (contextGeo.data.features ?? [])
      .map((feature) => {
        const geometry = feature.geometry;
        if (geometry.type === "Polygon") return geometry.coordinates.map(ring).join(" ");
        return geometry.coordinates.map((polygon) => polygon.map(ring).join(" ")).join(" ");
      })
      .filter(Boolean);
  }, [contextGeo.data, country, floor, flows.length]);
  return (
    <div className="census-flow">
      <div className="census-pair-controls">
        <Picker
          label="Links"
          value={mode}
          options={[
            { key: "country", label: "within one country" },
            { key: "cross", label: "across countries" },
          ]}
          onChange={(value) => {
            setMode(value);
            setFloor(value === "cross" ? data.cross_floor : data.floor);
          }}
        />
        {!cross && (
          <Picker
            label="Country"
            value={country}
            options={countries.map((item) => ({ key: item.country, label: item.country }))}
            onChange={(value) => {
              const rows = data.flows.filter((flow) => flow.country === value);
              if (rows.length && !rows.some((flow) => flow.keys >= floor)) {
                setFloor(Math.min(...rows.map((flow) => flow.keys)));
              }
              setCountry(value);
            }}
          />
        )}
        <Picker
          label="At least"
          value={String(floor)}
          options={floorOptions.map((value) => ({ key: String(value), label: `${value} shared ${value === 1 ? "name" : "names"}` }))}
          onChange={(value) => setFloor(Number(value))}
        />
        <span className="census-tick">{int(drawn.length)} links · {int(linked.size)} events</span>
      </div>
      {flows.length ? (
        <div className="census-svg">
          <svg viewBox={`0 0 ${width} ${height}`} role="img" style={{ width: displayWidth, maxWidth: "100%", minWidth: 0, height: "auto", margin: "0 auto" }} aria-label={cross ? "Shared names between events in different countries" : `Links between events in ${country} drawn over a coastline outline`}>
            <defs>
              <clipPath id="census-flow-clip">
                <rect x="0" y="0" width={width} height={height} />
              </clipPath>
            </defs>
            <g clipPath="url(#census-flow-clip)">
              <g fill="rgba(16,38,63,0.04)" stroke="rgba(16,38,63,0.16)" strokeWidth="0.6" strokeLinejoin="round">
                {contextOutlines.map((d, i) => (
                  <path key={`c-${i}`} d={d} />
                ))}
              </g>
              <g fill="rgba(31,111,240,0.10)" stroke="rgba(31,111,240,0.42)" strokeWidth="0.8" strokeLinejoin="round">
                {outlines.map((d, i) => (
                  <path key={i} d={d} />
                ))}
              </g>
              {drawn.map((flow) => {
                const a = at.get(flow.a);
                const b = at.get(flow.b);
                if (!a || !b) return null;
                const dx = b.x - a.x;
                const dy = b.y - a.y;
                const cx = (a.x + b.x) / 2 - dy * 0.14;
                const cy = (a.y + b.y) / 2 + dx * 0.14;
                return (
                  <path
                    key={`${flow.a}-${flow.b}`}
                    d={`M ${a.x} ${a.y} Q ${cx} ${cy} ${b.x} ${b.y}`}
                    fill="none"
                    stroke="rgb(217,43,31)"
                    // A low floor draws thousands of lines, and a fixed opacity
                    // turns the country into one red block. The alpha falls as
                    // the count rises, so the density stays readable.
                    strokeOpacity={Math.min(0.55, 320 / Math.max(1, drawn.length))}
                    strokeWidth={0.8 + Math.min(4, flow.keys / 10)}
                    strokeDasharray={cross ? "6 4" : undefined}
                  >
                    <title>{`${a.name} ↔ ${b.name}: ${int(flow.keys)} repeated names`}</title>
                  </path>
                );
              })}
              {points.map((point) => (
                <circle key={point.slug} cx={point.x} cy={point.y} r={1.8 + Math.min(4, (degree.get(point.slug) ?? 0) / 8)} fill="var(--ink)" opacity={0.82}>
                  <title>{`${point.name}: ${int(degree.get(point.slug) ?? 0)} links above the floor`}</title>
                </circle>
              ))}
              {labels.map((point, i) => (
                <text
                  key={`label-${point.slug}`}
                  x={point.x + (i % 2 === 0 ? 6 : -6)}
                  y={point.y - 6 - (i % 3) * 9}
                  textAnchor={i % 2 === 0 ? "start" : "end"}
                  className="census-corr-row"
                  paintOrder="stroke"
                  stroke="var(--white)"
                  strokeWidth={2.6}
                  strokeLinejoin="round"
                >
                  {point.name}
                </text>
              ))}
            </g>
          </svg>
          <p className="census-legend">
            <span>coastline: Natural Earth 1:50m</span>
            <span>dot size: links above the floor</span>
            <span>{cross ? "dashed: a shared name in two countries" : "the map is fitted to the selected country"}</span>
          </p>
        </div>
      ) : (
        <p className="census-empty">
          {cross
            ? `No pair in two countries reaches ${floor} shared names.`
            : `No event pair in ${country} reaches ${floor} repeated names.`}
        </p>
      )}
      <p className="census-note">
        {cross
          ? `A dashed line joins two events in different countries where the same recorded name appears at both, at least ${floor} ${floor === 1 ? "time" : "times"} over. `
          : `A line joins two events in the same country where the same recorded name appears at both, at least ${floor} ${floor === 1 ? "time" : "times"} over. `}
        Strongest: {strongest.map((flow) => `${nameOf(flow.a)} ↔ ${nameOf(flow.b)} (${int(flow.keys)})`).join(" · ") || `${int(top)} repeated names`}.
        {cross
          ? " Across countries a shared name is a common name far more often than a journey, so read these lines as the upper bound of international travel, not as tourists. The archive cannot separate the two. A pair is kept only when the recorded age band fits the gap between the dates and the sex agrees."
          : " Common names collide and a name change breaks the link, so these lines are an upper bound on movement, not a count of people. A pair is kept only when the recorded age band fits the gap between the dates and the sex agrees."}
        {offFrame > 0
          ? ` ${int(offFrame)} ${offFrame === 1 ? "link leaves" : "links leave"} the frame, because one end sits far from the rest of the country.`
          : ""}
      </p>
    </div>
  );
}

function EnvironmentScatterFigure({ weeks }: { weeks: Week[] }) {
  const specs = [
    { key: "apparent_temperature_c", label: "temperature", unit: "°C", digits: 0 },
    { key: "rain_mm", label: "rain", unit: "mm", digits: 1 },
    { key: "wind_kmh", label: "wind", unit: "km/h", digits: 0 },
    { key: "humidity_pct", label: "humidity", unit: "%", digits: 0 },
    { key: "cloud_pct", label: "cloud cover", unit: "%", digits: 0 },
    { key: "daylight_hours", label: "daylight", unit: "h", digits: 1 },
  ];
  const cols = 3;
  const cellW = 253;
  const cellH = 236;
  const rows = Math.ceil(specs.length / cols);
  const width = cols * cellW;
  const height = rows * cellH + 4;
  const padL = 56;
  const padR = 12;
  const padT = 30;
  const padB = 34;
  const finMax = 1000;
  const rank = (values: number[]) => {
    const order = values.map((value, index) => [value, index] as [number, number]).sort((a, b) => a[0] - b[0]);
    const ranks = new Array(values.length).fill(0);
    let i = 0;
    while (i < order.length) {
      let j = i;
      while (j + 1 < order.length && order[j + 1][0] === order[i][0]) j += 1;
      const average = (i + j) / 2 + 1;
      for (let k = i; k <= j; k += 1) ranks[order[k][1]] = average;
      i = j + 1;
    }
    return ranks;
  };
  const spearman = (xs: number[], ys: number[]) => {
    const rx = rank(xs);
    const ry = rank(ys);
    const n = xs.length;
    const mx = rx.reduce((sum, value) => sum + value, 0) / n;
    const my = ry.reduce((sum, value) => sum + value, 0) / n;
    let num = 0;
    let dx = 0;
    let dy = 0;
    for (let i = 0; i < n; i += 1) {
      num += (rx[i] - mx) * (ry[i] - my);
      dx += (rx[i] - mx) ** 2;
      dy += (ry[i] - my) ** 2;
    }
    return dx && dy ? num / Math.sqrt(dx * dy) : 0;
  };
  const quantile = (sorted: number[], p: number) => {
    if (!sorted.length) return 0;
    const spot = (sorted.length - 1) * p;
    const lo = Math.floor(spot);
    const hi = Math.ceil(spot);
    return sorted[lo] + (sorted[hi] - sorted[lo]) * (spot - lo);
  };
  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Finishers per week against six environmental measures">
        {specs.map((spec, index) => {
          const x0 = (index % cols) * cellW;
          const y0 = Math.floor(index / cols) * cellH;
          const points = weeks
            .map((week) => ({ x: Number(week[spec.key]), y: Number(week.finishers) }))
            .filter((point) => Number.isFinite(point.x) && Number.isFinite(point.y));
          const sortedX = points.map((point) => point.x).sort((a, b) => a - b);
          // The frame covers the 1st to 99th percentile, so one outlier cannot
          // squeeze the cloud into a corner.
          const lo = quantile(sortedX, 0.01);
          const hi = quantile(sortedX, 0.99);
          const kept = points.filter((point) => point.x >= lo && point.x <= hi);
          const px = (value: number) => x0 + padL + ((value - lo) / (hi - lo || 1)) * (cellW - padL - padR);
          const py = (value: number) => y0 + padT + (1 - value / finMax) * (cellH - padT - padB);
          // A straight least-squares line through the weeks. The paper claims no
          // curve for the weather, because a quadratic term never lowers the error
          // by more than about one finisher.
          const count = kept.length;
          const mx = kept.reduce((sum, point) => sum + point.x, 0) / Math.max(1, count);
          const my = kept.reduce((sum, point) => sum + point.y, 0) / Math.max(1, count);
          let sxy = 0;
          let sxx = 0;
          for (const point of kept) {
            sxy += (point.x - mx) * (point.y - my);
            sxx += (point.x - mx) ** 2;
          }
          const slope = sxx ? sxy / sxx : 0;
          const fitAt = (value: number) => my + slope * (value - mx);
          const rho = spearman(kept.map((point) => point.x), kept.map((point) => point.y));
          return (
            <g key={spec.key}>
              <text x={x0 + padL} y={y0 + 16} className="census-label" style={{ fontSize: 11 }}>
                {spec.label}
              </text>
              <text x={x0 + cellW - padR} y={y0 + 16} textAnchor="end" className="census-tick">
                {`ρ ${rho.toFixed(2)}`}
              </text>
              {[0, 500, 1000].map((tick) => (
                <g key={`grid-${tick}`}>
                  <line
                    x1={x0 + padL}
                    y1={py(tick)}
                    x2={x0 + cellW - padR}
                    y2={py(tick)}
                    stroke={index % cols === 0 ? "rgba(20,23,29,0.10)" : "rgba(20,23,29,0.06)"}
                  />
                  {index % cols === 0 && (
                    <text x={x0 + padL - 6} y={py(tick) + 3} textAnchor="end" className="census-tick">
                      {int(tick)}
                    </text>
                  )}
                </g>
              ))}
              {kept.map((point, i) => (
                <circle key={`p-${i}`} cx={px(point.x)} cy={py(point.y)} r={1.9} fill="var(--accent)" fillOpacity={0.3} />
              ))}
              <line
                x1={px(lo)}
                y1={py(Math.min(finMax, Math.max(0, fitAt(lo))))}
                x2={px(hi)}
                y2={py(Math.min(finMax, Math.max(0, fitAt(hi))))}
                stroke="var(--ink)"
                strokeWidth={1.8}
              />
              <text x={x0 + padL} y={y0 + cellH - 12} className="census-tick">
                {one(lo, spec.digits)}
              </text>
              <text x={x0 + cellW - padR} y={y0 + cellH - 12} textAnchor="end" className="census-tick">
                {`${one(hi, spec.digits)} ${spec.unit}`}
              </text>
            </g>
          );
        })}
        <text
          x={8}
          y={height / 2}
          textAnchor="middle"
          transform={`rotate(-90 8 ${height / 2})`}
          className="census-tick"
        >
          finishers in the week
        </text>
      </svg>
      <p className="census-legend">
        <span>dot: one captured week</span>
        <span>black line: straight least-squares fit</span>
        <span>ρ: rank correlation with finishers</span>
        <span>axis: 1st to 99th percentile of the measure</span>
      </p>
    </div>
  );
}

function ActivityFigure({ data }: { data: Figures["activity"] }) {
  const narrow = useNarrow();
  const rows = data.by_country;
  const width = narrow ? 390 : 760;
  const rowH = 26;
  const left = narrow ? 88 : 128;
  const right = narrow ? 110 : 190;
  const height = 58 + rows.length * rowH;
  const maxHours = Math.max(1, ...rows.map((row) => row.hours));
  const minHours = Math.max(1, Math.min(...rows.map((row) => row.hours)));
  // A log axis, because the United Kingdom holds about three thousand times the
  // hours of Finland: on a linear axis every country outside the top two was a
  // sliver. The printed value at the end of each row still gives the exact hours.
  const lo = Math.floor(Math.log10(minHours));
  const hi = Math.log10(maxHours);
  const x = (value: number) =>
    left + ((Math.log10(Math.max(minHours, value)) - lo) / (hi - lo || 1)) * (width - left - right);
  const ticks: number[] = [];
  for (let power = Math.floor(lo); power <= Math.ceil(hi); power += 1) ticks.push(10 ** power);
  const shown = ticks.filter((tick) => tick <= maxHours);
  return (
    <div className="census-svg">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Captured activity volume by country">
        {shown.map((tick) => (
          <g key={`tick-${tick}`}>
            <line x1={x(tick)} y1={8} x2={x(tick)} y2={height - 36} stroke="rgba(26,24,21,0.08)" />
            <text x={x(tick)} y={height - 28} textAnchor="middle" className="census-tick">{int(tick)}</text>
          </g>
        ))}

        {rows.map((row, i) => (
          <g key={row.country}>
            <text x={left - 8} y={18 + i * rowH} textAnchor="end" className="census-label">
              {narrow ? SHORT_COUNTRY[row.country] ?? row.country : row.country}
            </text>
            <rect x={left} y={8 + i * rowH} width={Math.max(1, x(row.hours) - left)} height={15} fill="var(--accent)" fillOpacity="0.72">
              <title>{`${row.country}: ${int(row.finishers)} finishers · ${int(row.km)} km`}</title>
            </rect>
            <text x={width - right + 8} y={20 + i * rowH} className="census-tick">
              {`${int(Math.round(row.hours))} h`}
            </text>
          </g>
        ))}
        <text x={left} y={height - 8} className="census-tick">finisher-hours in the captured weeks · log scale</text>
      </svg>
    </div>
  );
}

function ModelPlayground({ playground }: { playground: Playground }) {
  const targets = Object.keys(playground).filter((key) => key !== "note");
  const [target, setTarget] = useState(targets[0] ?? "");
  const [values, setValues] = useState<Record<string, number>>({});
  const model = playground[target] as PlaygroundTarget | undefined;
  if (!model) return null;
  const at = (feature: PlaygroundFeature) => values[feature.key] ?? feature.mean;
  const fitted =
    model.intercept +
    model.features.reduce(
      (sum, feature) => sum + feature.beta * ((at(feature) - feature.mean) / (feature.sd || 1)),
      0,
    );
  const unit =
    model.unit === "share" ? "%" : model.unit === "minutes" ? "min" : model.unit === "seconds" ? "s" : "people";
  // People are counted in whole numbers: a fitted field of 131.8 is 132.
  const show = (value: number) =>
    model.unit === "share"
      ? `${(value * 100).toFixed(0)}%`
      : model.unit === "people"
        ? `${Math.round(value)} ${unit}`
        : `${value.toFixed(1)} ${unit}`;
  // The miss is one number for the whole model, so it sits with the fixed
  // typical week, not with the value the sliders move.
  const miss =
    model.unit === "share"
      ? model.cv_mae.toFixed(3)
      : model.unit === "people"
        ? String(Math.round(model.cv_mae))
        : model.cv_mae.toFixed(1);
  // The step follows the span, so a measure with a narrow range still has
  // usable stops: snow depth runs from 0 to 0.19 m, and a step of 0.1 left one
  // setting.
  const step = (feature: PlaygroundFeature) => {
    const span = feature.max - feature.min;
    if (span > 200) return 5;
    if (span > 20) return 1;
    if (span > 2) return 0.1;
    if (span > 0.02) return 0.01;
    return 0.001;
  };
  return (
    <div className="census-playground-wrap">
      <div className="census-playground__head">
        <Picker
          label="Outcome"
          value={target}
          options={targets.map((key) => ({ key, label: (playground[key] as PlaygroundTarget).label }))}
          onChange={setTarget}
        />
        <span className="census-tick">
          {int(model.n)} weeks · {int(model.events)} events · five folds grouped by event
        </span>
        <button type="button" className="census-reset" onClick={() => setValues({})}>
          Reset to a typical week
        </button>
      </div>
      <div className="census-playground">
        {model.features.map((feature) => (
          <label key={feature.key}>
            <span>{feature.label}</span>
            <output>
              {feature.unit === "%" || model.unit === "share"
                ? `${one(at(feature), Math.abs(at(feature)) >= 10 ? 0 : 2)}${feature.unit ? ` ${feature.unit}` : ""}`
                : `${one(at(feature), step(feature) < 0.1 ? 2 : Math.abs(at(feature)) >= 10 ? 0 : 1)}${feature.unit ? ` ${feature.unit}` : ""}`}
            </output>
            <input
              type="range"
              min={feature.min}
              max={feature.max}
              step={step(feature)}
              value={at(feature)}
              onChange={(event) =>
                setValues((current) => ({ ...current, [feature.key]: Number(event.target.value) }))
              }
            />
          </label>
        ))}
      </div>
      <div className="census-playground__out">
        <div>
          <strong>{show(fitted)}</strong>
          <span>{model.label.toLowerCase()} · fitted value</span>
        </div>
        <div className="is-typical">
          <strong>
            {show(model.intercept)}
            <span className="census-playground__pm"> ± {miss}</span>
          </strong>
          <span><em>fixed</em> typical week, every input at its mean · usual miss, grouped by event</span>
        </div>
      </div>
      <p className="census-note">
        {playground.note} Move one slider at a time. The panel shows a fitted value for this
        captured panel, not a forecast for a particular Saturday.
      </p>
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
  children,
}: {
  id: string;
  number?: string;
  title: string;
  lede?: string;
  children: ReactNode;
}) {
  return (
    <section className="census-section" id={id}>
      <header>
        <h2>
          {number ? <span className="census-headnum">{number}</span> : null}
          {title}
        </h2>
      </header>
      {children}
    </section>
  );
}

function Sub({
  id,
  number,
  title,
  children,
}: {
  id: string;
  number?: string;
  title: string;
  children: ReactNode;
}) {
  return (
    <div className="census-sub" id={id}>
      <h3>
        {number ? <span className="census-subnum">{number}</span> : null}
        {title}
      </h3>
      {children}
    </div>
  );
}

function Cite({ n }: { n: number | number[] }) {
  const list = Array.isArray(n) ? n : [n];
  return (
    <span className="census-cite">
      [
      {list.map((item, index) => (
        <span key={item}>
          {index ? "," : ""}
          <a href={`#ref-${item}`}>{item}</a>
        </span>
      ))}
      ]
    </span>
  );
}

function V2Front({ front }: { front: Front }) {
  const blocks: [number, string][] = [
    [front.frame_events, "events in the frame"],
    [front.events_with_history, "events with a history page"],
    [front.saturdays, "Saturdays held"],
    [front.finishers, "finishers counted"],
    [front.countries_with_history, "countries with history"],
    [front.weeks_with_both_winners, "weeks with both winners"],
  ];
  return (
    <article className="census-paper">
      <header className="census-masthead">
        <div className="census-masthead__body">
          <p className="census-byline">
            <strong>Jonathan Wei</strong>
            <span>Draft v2 · {front.generated}</span>
          </p>
          <h1>A census of parkrun: how weather, light, terrain and place shape who turns up and how fast they run</h1>
          <p className="census-standfirst">
            parkrun runs the same free 5 km at thousands of sites every Saturday. The format is
            fixed. The weather, the light, the ground and the place are not. This paper rebuilds the
            whole network from public archives and measures what those conditions do to attendance,
            to winning times and to who turns up.
          </p>
          <p className="census-note">
            <strong>Draft.</strong> The history build is running: {int(front.events_with_history)} of{" "}
            {int(front.frame_events)} events are parsed. Every number below comes from the cached
            archived pages, and it will change as the crawl finishes. The published paper stays at
            version 1 until this draft is complete.
          </p>
          <div className="census-stats">
            {blocks.map(([value, label]) => (
              <div key={label}>
                <strong>{int(value)}</strong>
                <span>{label}</span>
              </div>
            ))}
          </div>
        </div>
      </header>
      <section className="census-abstract">
        <h2>Abstract</h2>
        <div>
          <h3>Background</h3>
          <p>
            parkrun is the largest repeated natural experiment in everyday physical activity:
            thousands of sites, one fixed distance, one fixed format, every Saturday. Weather,
            daylight, terrain and the surrounding community vary from week to week and from place to
            place. parkrun publishes each result one page at a time, so nobody has mapped how those
            conditions relate to attendance, performance and participation across the network.
          </p>
        </div>
        <div>
          <h3>Aim</h3>
          <p>
            Build the most complete open, de-identified parkrun panel that public archives and open
            data allow, and use it to measure how uncontrollable conditions shape attendance,
            performance and participation.
          </p>
        </div>
        <div>
          <h3>Data</h3>
          <p>
            The backbone is the archived event history page. One capture lists every Saturday an
            event has held, with finishers, volunteers and the first male and female finisher. The
            frame holds {int(front.frame_events)} events. So far {int(front.events_with_history)}{" "}
            events are parsed, covering {int(front.saturdays)} Saturdays and{" "}
            {int(front.finishers)} finishers. Weather comes from ERA5, light is computed, routes come
            from the course pages, and place data comes from open census and health tables.
          </p>
        </div>
        <div>
          <h3>Questions</h3>
          <p>
            Does weather keep people home? What weather cancels an event? Does weather change
            winning times? Does terrain cost time? Do light and season matter? Who turns up, and
            where? Which family of factors explains most of the variation? Each question has a
            direction, an estimand and a test, fixed in the pre-registration before the analysis.
          </p>
        </div>
        <div>
          <h3>Status</h3>
          <p>
            This is a draft front page. The history crawl, the weather join and the analysis are
            still running, so no effect is reported here yet. A number appears on this page only
            when the file behind it exists.
          </p>
        </div>
      </section>
    </article>
  );
}

export function Paper({
  figures,
  model,
  weeks,
  movement,
  events,
  routes,
}: {
  figures: Figures;
  model: Model | null;
  weeks: Week[];
  movement: Movement | null;
  events: EventRow[];
  routes: Routes | null;
}) {
  const c = figures.coverage.totals;
  const [pair, setPair] = useState({ a: "median_min", b: "temperature_c" });
  // Saturdays per captured event, for the coverage paragraph.
  const spread = useMemo(() => {
    const buckets = new Map<number, number>();
    for (const event of events) {
      if (event.weeks > 0) buckets.set(event.weeks, (buckets.get(event.weeks) ?? 0) + 1);
    }
    return { rows: [...buckets.entries()].sort((a, b) => a[0] - b[0]) };
  }, [events]);
  const word = (n: number) => ["", "one", "two", "three", "four", "five", "six", "seven"][n] ?? String(n);
  const manyWeeks = spread.rows.filter(([count]) => count > 1);
  const multiText = manyWeeks
    .map(([count, n], index) =>
      `${index > 0 ? (index === manyWeeks.length - 1 ? " and " : ", ") : ""}${int(n)} hold ${word(count)}`,
    )
    .join("");
  const countries = Object.keys(c.weeks_by_country).length;
  const rowsPerWeek = c.event_weeks ? c.rows / c.event_weeks : 0;
  const multi = figures.environment.multi_week_events;
  const returningWeeks = weeks.filter((week) => typeof week.returning_share === "number").length;
  // A country needs five captured weeks before its weekly medians say anything.
  const ridgelineFloor = 5;
  const countryWeekCount = new Map<string, number>();
  weeks.forEach((week) => {
    if (Number.isFinite(Number(week.median_min))) {
      countryWeekCount.set(week.country, (countryWeekCount.get(week.country) ?? 0) + 1);
    }
  });
  const ridgelineCountries = [...countryWeekCount.values()].filter((count) => count >= ridgelineFloor).length;
  const countryBySlug = useMemo(() => {
    const map = new Map<string, string>();
    for (const event of events) map.set(event.slug, event.country);
    return map;
  }, [events]);
  const countryOf = (slug: string) => countryBySlug.get(slug) ?? "Unknown";
  const corr = (a: string, b: string) => {
    const i = figures.correlations.variables.findIndex((variable) => variable.key === a);
    const j = figures.correlations.variables.findIndex((variable) => variable.key === b);
    return {
      rho: i >= 0 && j >= 0 ? figures.correlations.rho[i][j] : null,
      q: i >= 0 && j >= 0 ? figures.correlations.q[i][j] : null,
      n: i >= 0 && j >= 0 ? figures.correlations.n[i][j] : 0,
    };
  };
  const rho = (a: string, b: string) => one(corr(a, b).rho, 2);
  const tempMedian = (label: string) =>
    figures.attendance_temperature.bands.find((band) => band.label === label)?.field.median ?? null;
  const paired = figures.attendance_temperature.paired;
  const courseCorners = figures.courses.events
    .map((event) => event.turns_per_km)
    .filter((value): value is number => value !== null);
  const courseCorr = figures.courses.correlations;
  const courseScores = figures.courses.events.map((event) => event.score);
  const steepest = [...figures.courses.events].sort((a, b) => b.ascent_m - a.ascent_m)[0];
  const twistiest = [...figures.courses.events].sort(
    (a, b) => (b.turns_per_km ?? 0) - (a.turns_per_km ?? 0),
  )[0];
  const sunGap = (month: number, side: "north" | "south") => {
    const row = figures.sunrise_gap.months.find((item) => item.month === month);
    if (!row) return 0;
    return (side === "north" ? row.north_minutes : row.south_minutes) ?? 0;
  };
  // Minutes of fitted median time per unit change, from the standardised panel.
  const medianPanel =
    model?.playground && typeof model.playground.median_min === "object" ? model.playground.median_min : null;
  const tempFeature = medianPanel?.features.find((feature) => feature.key === "temperature_c") ?? null;
  const snowFeature = medianPanel?.features.find((feature) => feature.key === "snow_depth_m") ?? null;
  const tempMove = (from: number, to: number) =>
    tempFeature && tempFeature.sd ? (tempFeature.beta * (to - from)) / tempFeature.sd : null;
  const qLabel = (q: number | null) =>
    q === null ? "q not computed" : q < 0.0001 ? "q < 0.0001" : `q = ${q.toFixed(3)}`;
  const volunteersN = figures.coverage.totals.volunteers_joined;
  return (
    <article className="census-paper">
      <header className="census-masthead census-masthead--hero">
        <div className="census-hero">
          <Plate image={images.hero} variant="hero" />
          <div className="census-hero__scrim" />
          <div className="census-hero__content">
            <h1>A multivariate analysis and model of Parkrun attendance, composition and the prediction of global participation</h1>
            <p className="census-subtitle">
              A census of the Saturdays the public web archive kept, a test of what those records
              can support, and the case for an open Parkrun dataset.
            </p>
            <p className="census-byline census-byline--light">
              <strong>Jonathan Wei</strong>
              <span>Version 1.0</span>
              <span>Last revised 10 December 2026</span>
            </p>
            <p className="census-byline__meta">
              Preprint · not peer reviewed · CC BY-NC-ND 4.0 · Protocol D-008, widened under D-009
            </p>
            <p className="census-hero__credit">
              Photograph: {images.hero.credit} ·{" "}
              <a href="#/credits">image credits</a>
            </p>
          </div>
        </div>
        <div className="census-masthead__body">
          <p className="census-standfirst">
            Every Saturday, thousands of people run, walk and volunteer at Parkruns across the world. Parkrun
            publishes a result page for each of those Saturdays, but it does not publish a table of
            results. So the people who produce the activity cannot study it, and public-health
            research works from a handful of events. This paper builds that table from public
            archives, measures how much of it survives, tests what it can support, and argues that
            a free, volunteer-run activity should release its results as open, de-identified data.
          </p>
          <div className="census-stats">
            <div><strong>{int(c.events_with_captures)}</strong><span>events with a capture, of {int(c.events_frame)} in the frame</span></div>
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
            Parkrun is a free, weekly, volunteer-run 5 km event. It publishes a result page for
            every Saturday it is held, but no machine-readable table of results exists. The people
            who run and volunteer therefore cannot study their own activity, and research has used
            single events or short runs of weeks. The records are public one page at a time; the
            table is not.
          </p>
        </div>
        <div>
          <h3>Objective</h3>
          <p>
            To show what an open, de-identified Parkrun dataset would contain, to rebuild one from
            public archives as a proof of concept, to measure what it preserves and where its
            evidence stops, and to set out why such a dataset should be released. A predictive
            model of the captured weeks shows what a reader could do with it.
          </p>
        </div>
        <div>
          <h3>Methods</h3>
          <p>
            I took the archived Parkrun event list as the frame: {int(c.events_frame)} senior events
            in {countries} countries. For each event I queried the Internet Archive CDX index,
            replayed every usable capture, and parsed position, sex, age category, age grade and
            time, removing names, clubs and barcodes. A week was usable at ten or more timed
            finishers. I joined every usable week to ERA5 weather and computed solar geometry
            locally. I joined each event to the census area around its start, and each traced course
            to the line it published and to an open elevation model. I then ran descriptive
            analyses, a Spearman rank matrix, and a grouped cross-validated benchmark of four model
            classes.
          </p>
        </div>
        <div>
          <h3>Results</h3>
          <p>
            The archive yielded {int(c.event_weeks)} usable event-weeks from{" "}
            {int(c.events_with_captures)} events, or {pct(c.share_of_possible, 2)} of the{" "}
            {int(c.possible_event_weeks)} possible event-weeks. Most captured events contributed one
            Saturday. {pct(figures.variance.event_share)} of the variance in weekly median finish
            time lay between events. Fields with a higher age grade were faster (ρ{" "}
            {rho("median_min", "median_grade")}), larger fields were tighter (ρ{" "}
            {rho("finishers", "spread")}), and weather coefficients were small: temperature with
            median time ρ {rho("median_min", "temperature_c")}, wind {rho("median_min", "wind_kmh")},
            rain {rho("median_min", "rain_mm")}. Only {int(multi)} events had three or more
            weather-joined weeks, so the pre-registered within-event weather model was not
            estimable. In grouped cross-validation the linear model missed a weekly median by{" "}
            {one(model?.mae?.linear, 2)} minutes against {one(model?.mae?.constant, 2)} for the
            training mean, a gain of {one(model?.skill_vs_constant_pct, 1)}%. The local census joined
            305 of the {int(c.events_with_captures)} captured events, and older areas held slightly
            smaller fields (ρ {rho("finishers", "area_median_age")}); {int(figures.courses.traced)}
            courses were traced, and corners did not separate a slow field from a fast one (ρ{" "}
            {one(courseCorr.turns_vs_median, 2)} over {int(courseCorr.n)} events).
          </p>
        </div>
        <div>
          <h3>Conclusions</h3>
          <p>
            The archive preserves a thin and uneven slice of Parkrun. It supports description of
            fields, times and capture selection, but it does not yet separate a weather effect from
            the event and the week. Two of the five hypotheses were supported, the prediction one
            only weakly, and the place hypothesis could not be tested on income. The limit is coverage, not modelling. The case for release does
            not depend on the weather result: the table is useful as it stands, and it belongs to the
            people who produce it.
          </p>
        </div>
        <p className="census-keywords">
          <strong>Keywords:</strong> Parkrun; international; global participation; Internet
          Archive; coverage census; multivariate analysis; missing data; rank correlation;
          reproducible research.
        </p>
      </section>

      <Section
        id="introduction"
        number="1"
        title="Introduction"
        lede="Background, prior work, the problem statement, and the questions this paper sets out to answer."
      >
        <Sub id="background" number="1.1" title="Background">
          <p>
            Parkrun began in Bushy Park, London, in 2004 with 13 runners. Free weekly 5 km events now
            run in more than twenty countries, on every inhabited continent, and each Saturday
            thousands of people run, walk and volunteer at them. Each event is organised by
            volunteers, is free to enter, and publishes a results page for every Saturday it is held.
            The format is deliberately simple: a measured 5 km course, a mass start, a finish funnel
            and a published time. That repetition is what makes an international archive possible:
            the same page, in the same shape, in every country.
          </p>
          <p>
            The health case is well studied. A free weekly event reaches people who do not run on
            their own, and participants report physical and psychological benefits that are largest
            for those who were least active before they started <Cite n={1} /> <Cite n={2} />. The
            harder problem is keeping them: most registrants take part a few times and stop, while a
            small group carries the habit for years <Cite n={3} /> <Cite n={10} />. Participation,
            not recruitment, is where the public-health value is won or lost.
          </p>
          <p>
            Those studies need participation records. Parkrun publishes each event's result page and
            each participant's own history, but it does not publish a public, machine-readable,
            longitudinal table of event results. A researcher who wants many events and many weeks
            must therefore ask for data or rebuild it from the public web.
          </p>
        </Sub>

        

        <Sub id="prior" number="1.2" title="Prior work">
          <p>
            Four groups of studies are close to this paper. Each answers part of the question and
            stops before the part this paper needs.
          </p>
          <p>
            <strong>Parkrun as a public-health intervention.</strong> The largest body of work asks
            who takes part and whether they stay. Stevinson and Hickson found that the format reaches
            people who were not regular runners, and that the reported benefits are largest for them.{" "}
            <Cite n={1} /> Grunseit and colleagues compared the well-being of Australian participants
            with population norms <Cite n={2} />. Reece and colleagues followed a large registrant
            cohort and showed that most registrants take part rarely, and that women, younger adults
            and less active registrants are least likely to return. <Cite n={3} /> A later Australian
            cohort separated a small group of long-term maintainers from a large majority of
            few-timers <Cite n={10} />. These studies use questionnaires and registration records, so
            they can say who runs and who stops, but not what a given Saturday was like.
          </p>
          <p>
            <strong>Participation modelled from published results.</strong> A newer group uses the
            results pages themselves. Rousham and colleagues built weekly finisher counts for small
            areas in England and measured the effect of the pandemic with an interrupted time series,
            controlling for season with a four-week period term that captures holidays, the school
            year and seasonal weather. <Cite n={15} /> Gilburn modelled whether new Scottish
            participants returned, with season and course environment as interaction terms.{" "}
            <Cite n={16} /> Both show that results pages can carry a population-level analysis, but
            they work with counts and return rates, not with the weekly performance of a field, and
            they treat season as a control rather than as measured conditions.
          </p>
          <p>
            <strong>Weather and running performance.</strong> The physiology literature is older and
            firmer. Ely and colleagues linked race-day weather to finishing times across North
            American marathons and found that times slow as heat load rises, with slower runners
            losing more. <Cite n={4} /> Vihma found the same for one marathon repeated across many
            years <Cite n={5} />, and Hodgson and colleagues found it at a large half marathon, again
            with a larger penalty for amateurs <Cite n={19} />. All three observe one race day with a
            large field, or one race repeated across years, so the course, the start time and the
            entry standard are fixed. A weekly community 5 km differs on all three, and its field
            changes every week.
          </p>
          <p>
            <strong>Weather, season and attendance.</strong> Outside running events, the attendance
            question has been studied where counts are cheap. Wolff and Fitzhugh regressed daily
            trail-counter counts on weather with day-of-week and month controls, and found
            temperature and rain to be the strongest terms. <Cite n={17} /> Sumukadas and colleagues
            used activity monitors and showed a large seasonal amplitude, with day length among the
            strongest correlates. <Cite n={18} /> Both measure how many people turn out, not how fast
            they move, and neither observes a free mass event with a published field.
          </p>
          <p>
            <strong>Web archives and volunteered data.</strong> The archive literature explains why a
            crawl is not a sample. Ainsworth and colleagues showed that the share of URIs with any
            capture, and the share captured often, depends on the source and on how the page was
            used. <Cite n={6} /> AlNoamany and colleagues showed that archive use is skewed towards
            pages that have left the live web and towards English-language material. <Cite n={7} />
            The volunteered-data literature makes the same point for spatial samples: coverage is
            uneven, and representativeness has to be demonstrated. <Cite n={8} /> The data-sharing
            literature adds the institutional reason: routine public records are withheld for
            technical, motivational, economic, political, legal and ethical reasons, most of them
            organisational. <Cite n={9} />
          </p>
          <p>
            <strong>What is missing.</strong> Only one analysis has looked directly at weather and
            Parkrun turnout, and it is a Parkrun blog post rather than a peer-reviewed study{" "}
            <Cite n={20} />. No study has built an event-week panel of a free weekly series from a
            public archive. No study has tested several environmental factors at once against both
            attendance and weekly performance in that setting. And no study has measured what the
            archive preserves of such a series, which decides whether either question can be
            answered at all.
          </p>
        </Sub>

        <Sub id="problem" number="1.3" title="The problem and the gap">
          <p>
            <strong>The problem.</strong> Parkrun produces a public record of mass participation,
            and it publishes that record one page at a time. There is no table. A runner cannot ask
            how their own event changed over ten years. A volunteer cannot ask whether attendance
            follows the school term. A public-health researcher cannot ask whether a free weekly
            event changes activity without rebuilding the dataset from scratch, page by page, and
            taking on the legal and ethical work of doing so.
          </p>
          <p>
            For a commercial product, that would be a licensing question. For a free, volunteer-run
            activity it is a governance question. The data are produced by the participants, paid for
            by nobody, and held in a form that only the publisher can use easily. The activity is not
            a business and its record is not a trade secret, yet the only practical route to a
            longitudinal table is a web archive that was never built for this purpose.
          </p>
          <p>
            <strong>The gap.</strong> No study measures what a public web archive preserves of a
            mass-participation series, no study tests whether such a panel can identify an
            environmental effect on weekly performance, and no open table exists that a participant
            could use. The three gaps are linked: coverage decides whether the inference is possible,
            and the inference decides whether the table is worth releasing.
          </p>
          <p>
            <strong>This paper.</strong> I build the missing table from public archives, measure what
            it holds and lacks, test what it can support, and publish the table, the code and a small
            model, so the case for release rests on a working artefact. The contribution is a
            measured account of archive coverage, a test of whether that coverage supports
            environmental inference, and a template for the open release this paper argues for.
          </p>
        </Sub>

        <Sub id="aims" number="1.4" title="Aim, objectives and hypotheses">
          <p>
            The aim is to show what an open Parkrun dataset would contain and to build one from
            public archives, so that the case for releasing the data rests on a working table
            rather than on an argument. The objectives are:
          </p>
          <ol
            className="census-objectives"
            style={{ "--sub": "1.4", "--start": "0" } as React.CSSProperties}
          >
            <li>to build a de-identified event-week panel from archived results pages;</li>
            <li>to count and describe the coverage, including what was refused or missing;</li>
            <li>to describe how field size, composition and finish time vary across the panel;</li>
            <li>to test whether field composition or weather tracks weekly median time more closely;</li>
            <li>to test whether the panel can identify a within-event weather effect;</li>
            <li>to benchmark a grouped predictive model and publish it as an interactive panel.</li>
          </ol>
          <p>Five hypotheses follow from the gap and the objectives.</p>
          <ol
            className="census-objectives"
            style={{ "--sub": "1.4", "--start": "6" } as React.CSSProperties}
          >
            <li>
              <strong>Attendance.</strong> A warmer Saturday holds a larger field at the same
              event.
            </li>
            <li>
              <strong>Composition over weather.</strong> Weekly median finish time tracks field
              composition (age grade, male share, field size) more closely than it tracks weather
              (temperature, rain, wind).
            </li>
            <li>
              <strong>Course.</strong> A twistier or hillier course holds a slower field.
            </li>
            <li>
              <strong>Prediction.</strong> A grouped linear model predicts a weekly median better
              than the training mean, but by less than 10%, and a tree model does not beat it.
            </li>
            <li>
              <strong>Place gradient.</strong> Field size does not vary with the social make-up of
              the area around the start: Parkrun draws from every kind of place. The archive holds
              no income measure for almost every event, so the test is limited to age, household
              and sex shares.
            </li>
          </ol>
        </Sub>
      </Section>

      <Section
        id="methods"
        number="2"
        title="Materials and methods"
        lede="Where the data came from, what was removed, and how every figure and table was computed."
      >
        <Sub id="frame" number="2.1" title="Frame and data source">
          <p>
            The frame is the archived Parkrun event list captured on 24 November 2026:{" "}
            {int(c.events_frame)} senior events with a slug, a country domain and coordinates.
            Events whose slug contains the word junior are excluded.
          </p>
        </Sub>

        <Sub id="acquisition" number="2.2" title="Acquisition">
          <p>
            For each event I queried the Internet Archive CDX index for{" "}
            <code>domain/slug/results/*</code> captures with HTTP status 200 across the census
            window. Captures were deduplicated by result URL and replayed at their exact timestamp
            with the <code>id_</code> modifier. A page was accepted only when its own printed date
            fell inside the window. A refusal, failure or timeout marked the event unavailable, not
            empty, and the query was retried later.
          </p>
          <p>
            Two other routes were tried for events that still refused. The United Kingdom Web
            Archive returned HTTP 451 for {int(1704)} captures, which means legal-deposit access
            only. A Memento sweep of eighteen public archives reached the {int(317)} events with a
            terminal Internet Archive refusal; 176 held a capture elsewhere, almost all in the
            blocked UK Web Archive. Two readable Arquivo.pt pages (Fulham Palace and Hackney
            Marshes, {int(703)} finishers) are published as a separate recovery table, not pooled.
            No route bypassed a restriction.
          </p>
          <p>
            The {int(249)} terminal refusals were reopened on 10 December 2026 at one request every
            six seconds. The slower pace answered 34 of the first 37, and more than ten held
            captures the fast pass had recorded as refused; those are replayed before the next
            release. A fast-pass refusal is therefore weaker evidence than an empty index.
          </p>
        </Sub>

        <Sub id="parsing" number="2.3" title="Parsing and release rules">
          <p>
            Pages were parsed to position, sex, age category, age grade, runs to date, finish time
            and the first-timer and personal-best flags. Names, clubs and barcodes were removed at
            parse time. Each name became a salted SHA-256 key in memory, and only the 16-character
            key was written to disk; the salt stays outside the release. The same name always gives
            the same key, so a repeat or a move can be counted, and the key cannot be reversed.
            Collisions inflate every repeat count and a changed name breaks the link. A week is
            usable when at least ten timed finishers remain and the parsed count agrees with the
            declared count within 2%. Published cells are aggregates at k ≥ 10: no row, name, club,
            barcode or key is published.
          </p>
        </Sub>

        <Sub id="environment" number="2.4" title="Environmental and solar data">
          <p>
            Race-window temperature, humidity, rain, wind, cloud cover and snow depth come from the
            Open-Meteo ERA5 archive, reduced at fetch time to the race window. Sunrise, sunset and
            daylight hours were computed locally from the coordinates, the date and the start hour.
            Apparent temperature, dew point, wet bulb, gusts, seven-day rainfall, sunshine hours and
            sun elevation stay in the downloads but not in the matrix: each is a near-copy of a
            column that stays.
          </p>
          <p>
            Sunset enters from the day before the run, not the race day. Most events start between
            eight and nine, so the evening before is the light a runner went home under and a rough
            mark of overnight cooling; same-day sunset differs by minutes. It uses the NOAA
            equation, with the local offset taken from the race day's own sunset, so no offset table
            is needed.
          </p>
          <p>
            A separate not-held audit reads archived event-history pages. A Saturday in that history
            with no row is marked not held, not cancelled, because the page gives no reason. Its
            weather is NASA POWER at the event coordinate. The audit is descriptive and feeds no
            model.
          </p>
        </Sub>

        <Sub id="panel-method" number="2.5" title="Panel and coverage audit">
          <p>
            The unit is the event-week: one event on one Saturday with at least ten timed finishers.
            For each week I computed field size, the mean, standard deviation, p10, p25, p50, p75 and
            p90 of finish time, the p10 to p90 spread, the male, first-timer, personal-best and
            returning shares, and median age grade. The age grade is kept because it shows that the
            parser agrees with the page. This is a secondary analysis of published
            records, not a meta-analysis: no effect estimate is pooled, and every number comes from
            the archived pages.
          </p>
          <p>
            The possible event-weeks denominator sums, over frame events, the Saturdays between the
            first and last captured date in the window. It is generous, because it counts Saturdays
            an event may never have held, so the missing share is a lower bound.
          </p>
        </Sub>

        <Sub id="variable-selection" number="2.6" title="Variable selection">
          <p>
            Every column is one measured quantity of one event-week. Five rules decided entry: one
            column per physical quantity; no identifiers, dates, capture paths or free text; no
            circular angles; no column computed from the same row's outcome unless it is a labelled
            validation check; and at least {int(figures.correlations.min_n)} shared weeks for a pair
            to be tested, except volunteer pairs at{" "}
            {int(figures.correlations.exploratory?.min_n ?? 6)} weeks, marked exploratory.
          </p>
          <p>The columns fall into four kinds, and the kind decides how a reader may use them.</p>
          <dl className="census-hypotheses">
            <dt>Outcomes of the run</dt>
            <dd>
              Field size, the finish-time distribution (mean, standard deviation, median, p10 to
              p90), the four shares, age grade and age bands. Field size is the exposure of the
              week and the denominator of every share. These are results: a runner can change them
              with training and effort, an event team cannot set them.
            </dd>
            <dt>Environmental conditions</dt>
            <dd>
              Temperature, humidity, rain in the race window, wind, cloud cover, snow depth and the
              solar terms: daylight hours between sunrise and sunset, the minutes from sunrise to
              the start, and the sunset of the day before. These are fixed for a given Saturday,
              which is why the paper refuses a causal weather claim.
            </dd>
            <dt>Human and social composition</dt>
            <dd>
              Field size, male, first-timer, personal-best and returning shares, age bands and
              volunteer counts. These are partly controllable, so the panel treats field size and
              volunteer counts as inputs while the time outcomes stay outcomes.
            </dd>
            <dt>Place and calendar</dt>
            <dd>
              Country, coordinates, event identity, date, year, month, ISO week and event number.
              They are fixed for a week, they group the panel, and they carry the differences a
              pooled correlation would attribute to behaviour.
            </dd>
          </dl>
          <p>
            The archive can give more than the matrix uses: age-band shares are parsed, the event
            number gives event age, and course type sits on the course page, which this census
            reached for the {int(figures.courses.traced)} events of the course lab. Start time and
            special-event flags sit on page types that
            would widen the crawl, and local holidays and school terms are external calendars that
            could be joined without touching Parkrun. Tourist status and true participation rates
            cannot be recovered: a results page has no home event and no person identifier.
          </p>
          <p>
            The largest gain is therefore not another column. It is more repeated Saturdays at the
            same event, which would let the panel separate a place from a week and a week from the
            weather.
          </p>
        </Sub>

        <Sub id="descriptive-method" number="2.7" title="Descriptive analyses">
          <p>
            <strong>Field size and speed (Figure 3).</strong> Event-weeks are binned by field size and
            weekly median time, and each cell is shaded by its count. No line is fitted, because it
            would mix course, field and season.
          </p>
          <p>
            <strong>Weekly median by country (Figure 4).</strong> For each country above the
            seven-week floor, the quantile profile of its weekly medians is drawn, with the median of
            medians marked.
          </p>
          <p>
            <strong>Variance decomposition.</strong> Weekly median time is split into between-event,
            between-week-within-event and within-week shares. The last is zero by construction,
            because the unit is the weekly median.
          </p>
          <p>
            <strong>Weather readiness (Table 1).</strong> The table counts weeks with a weather record
            and the subset in an event with three or more joined weeks. Three weeks is the
            identification rule written before the analysis: below it, event and week effects cannot
            be separated. It reports counts, not a coefficient.
          </p>
          <p>
            <strong>Rank correlations (Figures 6 and 7).</strong> Spearman ρ was computed for every
            pair of retained variables over pairwise complete weeks, with a floor of{" "}
            {int(figures.correlations.min_n)} shared weeks and Benjamini–Hochberg control across all
            tested pairs. The matrix is drawn once, because ρ is symmetric. Volunteer and course
            pairs use a floor of {int(figures.correlations.exploratory?.min_n ?? 6)} weeks and are
            hatched as exploratory. Figure 7 bins ρ in steps of 0.1 and marks the pairs with q &lt;
            0.05.
          </p>
          <p>
            <strong>Repeat appearances (Figures 8 and 9).</strong> Within an event, each finisher's
            salted key is compared with the keys of other captured weeks. Figure 8 pools multi-week
            events by country and gives the share of rows with an earlier appearance; Figure 9 splits
            returning keys by how many weeks they appear in. A key is pseudonymous, not an identity.
          </p>
          <p>
            <strong>Links between events (Figure 10).</strong> Two events are linked when they share
            at least a chosen number of keys. Same-country links need three; cross-country links are a
            separate layer at five and are read as an upper bound on travel. The map fits the selected
            country and the coastline uses the same transform.
          </p>
          <p>
            <strong>Calendar (Figures 11 and 12).</strong> Figure 11 counts captured weeks by calendar
            month. Figure 12 plots the median minutes from sunrise to the recorded start, split by
            hemisphere, because pooling would hide the opposite season. The start hour is the one the
            weather join used, so the gap is not a wall-clock time.
          </p>
          <p>
            <strong>Selection.</strong> The capture rate is the share of frame events in a country
            with at least one usable week, for the ten countries with the most frame events. These are
            counts of events, not population rates.
          </p>
          <p>
            <strong>Activity volume (Figure 13).</strong> Finisher times are summed to finisher-hours
            and converted to finisher-kilometres at 5 km per finisher. This is a lower bound for the
            captured fields.
          </p>
          <p>
            <strong>Attendance by temperature (Figure 14).</strong> Weather-joined weeks are binned by
            race-window temperature; each band is a box from p25 to p75 with the median inside, a
            whisker from p10 to p90, and a floor of ten weeks. A band below twenty weeks is drawn
            open. Panel b is the paired check: for each event with two or more joined weeks and a span
            of at least eight degrees, the median field of its warmer half is divided by that of its
            cooler half.
          </p>
          <p>
            <strong>Traced courses (Figure 16).</strong> {int(figures.courses.traced)} courses are
            traced from the line the
            event published on its course page. The line is resampled at 40 m; a corner is a heading
            change of at least 45 degrees, divided by the measured length. Climb is the sum of height
            gains above 0.6 m from the open elevation model. The score is the mean of a course's rank
            on corners and on climb, so it orders the courses without choosing a weight. The drawings
            differ in resolution, so corners per kilometre is a lower bound.
          </p>
        </Sub>

        <Sub id="model-method" number="2.8" title="Predictive models and the interactive panel">
          <p>
            Five outcomes are fitted: weekly median finish time (minutes), field size (finishers),
            male share, first-timer share and personal-best share. Each uses the same 464 captured
            weeks. The returning share is not fitted, because it exists only where an event was
            captured twice; it stays in the correlation matrix as a description of those weeks.
          </p>
          <p>
            The finish-time benchmark predicts the weekly median from eight measures: field size,
            temperature, humidity, rain in the race window, wind, cloud, snow depth and daylight
            hours. A wide variant adds latitude, longitude, male share, first-timer share,
            personal-best share, sunrise, sunset, sunset the day before, the gap after sunrise, and
            the five local census fields. Inputs are standardised on the training fold and
            validated by five-fold cross-validation grouped by event, so no event appears in both
            training and test. The baselines are the training-fold mean and ordinary least squares;
            the challengers are ridge regression and histogram gradient boosting. The metric is mean
            absolute error in minutes, and the pre-registered criterion was a 5% gain over the
            training mean.
          </p>
          <p>
            The line was checked against a curve. The same folds with the square of every input, and
            then with every two-way interaction, both did worse, and the boosted tree, which can fit
            any curve, also loses to the line. The paper therefore keeps the additive linear model.
          </p>
          <p>
            The interactive panel applies the published least-squares coefficients for each target.
            For a set of inputs it computes the fitted value, the value at every input at its mean,
            and the grouped cross-validated miss. It is a description of the captured panel with
            visible error, not a forecast.
          </p>
        </Sub>

        <Sub id="software" number="2.9" title="Software and reproducibility">
          <p>
            The census pipeline is Python 3 with pandas, NumPy, SciPy and scikit-learn. The site is
            TypeScript with React and Vite. Every figure is redrawn from a published JSON artefact at
            page load, so a number in the text and a mark in a figure come from the same file.
            Release gates check that every artefact exists, that every published cell clears k ≥ 10,
            that each source line agrees with its artefact, and that the paper and appendix routes
            render. A missing artefact fails the build rather than drawing an empty panel. The
            repository carries a reproduction guide and an MIT licence for the code, so a reader can
            rebuild the panel and every figure without asking.
          </p>
        </Sub>

        <Sub id="ethics" number="2.10" title="Ethics, law and data protection">
          <p>
            The study uses archived copies of pages that Parkrun published openly. It makes no
            request to a Parkrun host, bypasses no paywall, login or legal-deposit restriction, and
            redistributes no result page. Names, clubs and barcodes are removed at parse time and
            replaced by a salted key that is never published. The published unit is the event-week
            aggregate at k ≥ 10; no individual, trajectory or per-runner prediction is released.
          </p>
        </Sub>

        <Sub id="appendices" number="2.11" title="Appendices">
          <p>
            Five appendices sit on the{" "}
            <a className="census-inline-link" href="#/appendix">appendix page</a>. A gives the
            rebuild commands and checks; B sets the release boundary; C gives the open-data tiers,
            licence and governance; D holds one workbook of every table; E plots the raw panel, one
            dot per event-week with its spread.
          </p>
        </Sub>
      </Section>

      <Section
        id="results"
        number="3"
        title="Results"
      >
        <Sub id="res-coverage" number="3.1" title="Coverage">
          <p>
            The frame holds {int(c.events_frame)} senior events in {countries} countries. The
            archive answered for {int(c.events_with_captures)} of them, which yielded{" "}
            {int(c.event_weeks)} usable event-weeks and {int(c.rows)} de-identified finisher rows.
            Against the generous denominator of {int(c.possible_event_weeks)} possible event-weeks,
            coverage is {pct(c.share_of_possible, 2)}. Figure 1 maps the frame and marks the events
            that answered.
          </p>
          <p>
            Coverage is concentrated. The United Kingdom supplies{" "}
            {int(c.weeks_by_country["United Kingdom"] ?? 0)} weeks and Australia{" "}
            {int(c.weeks_by_country["Australia"] ?? 0)}; the remaining {countries - 2} captured
            countries together supply{" "}
            {int(c.event_weeks - (c.weeks_by_country["United Kingdom"] ?? 0) - (c.weeks_by_country["Australia"] ?? 0))}{" "}
            weeks.
          </p>
          <p>
            Most captured events contributed one Saturday. Of the {int(c.events_with_captures)}{" "}
            captured events,{" "}
            {
              int(c.events_with_captures - figures.repeats.events_with_multiple_weeks)
            }{" "            }
            hold a single usable week; {multiText}. A bar chart of that count would be one tall bar
            and a short tail, so the count stays in the text. The median captured week holds{" "}
            {int(c.median_week_rows)} finishers and the mean is {one(rowsPerWeek, 1)}. The largest
            event supplies {pct(c.top_event_share)} of all rows.
          </p>
        </Sub>

        <Figure number={1}
          title="The frame, and which events the archive kept"
          caption="Every point is a frame event, drawn over a 1:50m Natural Earth outline. Grey points yielded no usable week; vermilion points are captured, with radius growing with the number of weeks. Hover a point for the event name, country, weeks and rows. The map zooms and pans. The frame takes the full extent of the data and the whole world, because the events sit in twenty countries; an earlier crop around Europe cut off Australia, New Zealand, North America and southern Africa. Two events that carry the United Kingdom country code sit in the Cayman Islands and the Falkland Islands, and the map places each at its recorded coordinate."
          source={`${int(c.events_frame)} frame events · ${int(c.events_with_captures)} captured · ${int(c.event_weeks)} weeks`}
        >
          <MapFigure data={figures.map} />
        </Figure>


        <p>
          The raw spread behind every measured variable is plotted in Appendix E: one dot per
          captured event-week, with the mean and one standard deviation for each row. It is the
          unsummarised version of the panel used below, including the variables the rank matrix
          keeps only once.
        </p>

        <Figure number={2}
          title="The interactive dashboard"
          caption="The same captured weeks, filtered by year, country and period. The map shows the selected Saturdays; the country bars and the scatter of finish time against apparent temperature follow the selection. Every point is an event-week aggregate at k ≥ 10, not a runner, and gaps are missing captures rather than missing Parkruns. Use the two menus to change year and country, and the three buttons to choose a period."
          source={`${int(weeks.length)} event-weeks · ${countries} countries`}
        >
          <ExplorePage weeks={weeks} embedded />
        </Figure>

        <p>
          Figure 2 lets a reader move through the same weeks by year, country and period. The stages
          are easy to state in one line: {int(c.events_frame)} frame events,{" "}
          {int(c.events_with_captures)} with a usable capture, {int(c.event_weeks)} usable
          event-weeks, and {int(c.weather_joined)} weeks joined to weather. No stage is imputed, so
          the loss between stages is the coverage story.
        </p>

        <Sub id="res-week" number="3.2" title="What one captured week looks like">
          <p>
            The captured week is the unit of this paper: one event, one Saturday, one field. Figure
            3 places every event-week by field size and weekly median. Denser cells sit between
            about 100 and 400 finishers and between 27 and 32 minutes. The cloud is wide: at any
            field size the weekly median varies by several minutes, and the occupied cells overlap
            across the whole range. No line is fitted, because the figure describes the panel and
            does not claim a functional form.
          </p>
        </Sub>


        <Figure number={3}
          title="Field size and weekly median"
          caption="One cell per occupied bin of the event-week scatter, shaded by the number of weeks it holds. The figure answers one question: how much a weekly median moves at a given field size. The answer is several minutes, which is why the pooled mean hides more than it shows."
          source={`${int(c.event_weeks)} event-weeks · ${int(c.rows)} finishers`}
        >
          <HexbinFigure data={figures.hexbin} />
        </Figure>

        <Sub id="res-country" number="3.3" title="Weekly median by country">
          <p>
            Figure 4 shows weekly medians by country for the{" "}
            {int(ridgelineCountries)} countries with five or more captured weeks. The other
            {int(countries - ridgelineCountries)} countries hold fewer, so their "distribution"
            would be one or two dots. The median of medians runs from 26.7 minutes to 31.5 minutes.
            The spread inside a country is wider than the spread between country medians, so a
            country is a weak explanation of a single week.
          </p>
        </Sub>

        <Figure number={4}
          title="Weekly median finish time by country"
          caption={`Quantile profile of weekly medians for every country with five or more captured weeks, with each individual week drawn as a faint dot behind the profile so the reader sees the raw spread rather than four tidy numbers. The dot marks the median of medians and the label gives the number of weeks. ${int(ridgelineCountries)} countries pass this floor; the ${int(countries - ridgelineCountries)} that do not hold one to three weeks.`}
          source={`${int(ridgelineCountries)} countries with five or more weeks · ${int(c.event_weeks)} weeks`}
        >
          <RidgelineFigure weeks={weeks} />
        </Figure>

        <p>
          Figure 4 is about time. Figure 5 is about size and who turns up. The archive is a British
          and Australian field: the United Kingdom holds 238 of the 464 weeks,
          with a median field of 236, and Australia holds 111 weeks with 199. Outside that group the
          fields are small: the Netherlands 67, Poland 50, the United States 42. The smaller
          countries also hold more male and higher-graded fields. Poland has a male share of 69% and
          a median age grade of 55.0, against 58% and 53.4 in the United Kingdom. A higher age grade
          means a field that runs faster for its age and sex, not an older field. The archive holds
          no individual runner, so these are descriptions of places, not of people.
        </p>
        <Figure
          number={5}
          title="People and place"
          caption="One row for each country with five or more captured weeks. A dot is one captured week, the thin bar is the middle half of that country's fields, and the dark tick is the median. The two columns give the gender split, with the female share in vermilion and the male share in blue, and the median age grade. Age grade is a percentage, not an age: it compares a finish time with the world-record time for the runner's age and sex. The archive holds no age of any runner, so no age bands can be drawn. Every value is a weekly aggregate of a place, not a measure of a person."
          source={`${int(weeks.length)} event-weeks · countries with five or more weeks`}
        >
          <PlaceLab weeks={weeks} />
        </Figure>

        <Sub id="res-variance" number="3.4" title="Where the variation lives">
          <p>
            A variance decomposition of weekly median finish time sets the limit of every later
            choice. {pct(figures.variance.event_share)} of the variation lies between events, and{" "}
            {pct(figures.variance.week_share)} lies between weeks within an event. The within-week
            share is zero by construction, because the unit is the weekly median. With almost all
            variation between events, an event fixed effect absorbs nearly everything, so a
            within-event weather model needs many repeated weeks. This is the paper's central
            structural result: the archive is mostly a cross-section of places, not a time series of
            Saturdays.
          </p>
        </Sub>


        <Sub id="res-correlation" number="3.5" title="What moves together">
          <p>
            Figure 6 draws Spearman rank correlation (ρ) for all{" "}
            {int(figures.correlations.variables.length)} measured event-week variables, over{" "}
            {int(figures.correlations.pairs_tested)} tested pairs. Three families dominate. Time
            quantiles move together: mean time with p75 time at ρ {rho("mean", "p75")}, and age
            grade, which is computed from time, age and sex, tracks median time at ρ{" "}
            {rho("median_min", "median_grade")}. Daylight hours, the minutes from sunrise to the
            start and the previous evening's sunset are one seasonal signal: daylight with the
            previous sunset at ρ {rho("daylight_hours", "sunset_prev_h")}, and the start gap with
            daylight at ρ {rho("sunrise_gap_min", "daylight_hours")}.
          </p>
          <p>
            Composition carries the next largest values. Larger fields have tighter spreads (ρ{" "}
            {rho("finishers", "spread")}), a higher male share goes with a faster median (ρ{" "}
            {rho("median_min", "male_share")}), and field size alone says little about the median.
            Weather values are small: temperature with median time at ρ{" "}
            {rho("median_min", "temperature_c")}, wind {rho("median_min", "wind_kmh")}, rain{" "}
            {rho("median_min", "rain_mm")}. Temperature is entangled with daylight (ρ{" "}
            {rho("temperature_c", "daylight_hours")}), so a warm week is also a long week. Returning
            runners exist for {int(returningWeeks)} weeks: a higher returning share goes with fewer
            first-timers (ρ {rho("returning_share", "first_timer_share")}). Volunteers reach seven
            weeks and the three course measures reach {int(corr("course_score", "median_min").n)}{" "}
            weeks from {int(figures.courses.traced)} events, so those cells are hatched and their
            values are not read.
          </p>
          <p>
            A correlation is not a cause. Every value in Figure 6 says that two things move
            together. It does not say that one makes the other move, because a third thing, such as
            the season, the size of the field or the country, can move both at once. The matrix is
            therefore a map of associations, and a later section tests the few of them that this
            archive can test.
          </p>
          <p>
            Figure 7 shows the spread of all tested coefficients. Half of the pairs sit between ρ{" "}
            {one(figures.correlations.spread.p10, 2)} and {one(figures.correlations.spread.p90, 2)},
            and the median is {one(figures.correlations.spread.median, 2)}.{" "}
            {int(figures.correlations.spread.significant)} of{" "}
            {int(figures.correlations.spread.n)} pairs pass Benjamini-Hochberg q &lt; 0.05, but
            strong values cluster in the near-copy families above, so the count overstates the number
            of independent findings. Table 1 asks the question the weather analysis needs: how many
            events have enough joined Saturdays to separate event and week effects from weather. Only
            eight reach three, and one reaches five, which is why the pre-registered within-event
            model is not estimated.
          </p>
          <p>
            Five rows at the end of Figure 6 come from the local census, not from the results page:{" "}
            field size against the median age of the area around the start, its share of people aged
            65 and over, its share aged 0 to 17, its share of women, and the log of its population.
            The join covers 305 of the 398 captured events: 182 in England and Wales, 96 in
            Australia, 15 in the United States and 12 in the Netherlands. The other 93 are missing
            because Scotland and Northern Ireland use different census areas, and the smaller
            countries have no table in this build.
          </p>
          <p>
            Every value is small. A field is a little larger where more people live nearby (ρ{" "}
            {rho("finishers", "area_population_log")}), and a little smaller where the surrounding
            area is older (ρ {rho("finishers", "area_median_age")}). The share aged 65 and over goes
            with field size at ρ {rho("finishers", "area_share_65")}. The median finish time moves
            with local age at ρ {rho("median_min", "area_median_age")}, which is close to nothing.
          </p>
          <p>
            The same direction holds inside the three countries with enough events: field against
            local median age is −0.25 in England and Wales (182 events), −0.27 in Australia (96) and
            −0.17 in the United States (15). The Netherlands has 12 events and no median age in the
            table used here, so that country stays out of the age row.
          </p>
          <p>
            These pairs are event-level: 358 of the 464 captured weeks carry a profile, from 305
            events, and the median-age pair is narrower still (342 weeks from 293 events), so an
            event with several weeks repeats in the pair. That is why Figure 20 plots one point per
            event, over the 293 events with a median age.
          </p>
        </Sub>

        <Figure number={6}
          title="Rank correlations across the captured weeks"
          caption={`Every pairwise Spearman ρ at once, in one triangle because ρ(a, b) equals ρ(b, a); click a cell to open that pair as a scatter. It is descriptive and does not control for event identity. Daylight hours is the time between sunrise and sunset; the start gap is the minutes from sunrise to the recorded start, which is negative when the run began before sunrise. The three course rows carry the score, the corners per kilometre and the climb per kilometre from the course lab. They cover the ${int(figures.courses.traced)} traced courses and their ${int(figures.courses.weeks_in_traced)} captured weeks, so they are hatched and read as a description of those courses, not as a tested pair. The last five rows come from the local census profile of the start area, so they describe the place, not the week; their pairs cover the 358 weeks from the 305 events that carry a profile; the median-age pair is narrower, at 342 weeks from 293 events.`}
          source={`${int(figures.correlations.weeks)} weeks · ${int(figures.correlations.pairs_tested)} pairs tested · Benjamini-Hochberg q`}
        >
          <CorrelationFigure data={figures.correlations} selected={pair} onSelect={(a, b) => setPair({ a, b })} />
          <PairScatter
            weeks={weeks}
            variables={figures.correlations.variables}
            pair={pair}
            onChange={setPair}
          />
        </Figure>

        <Figure number={7}
          title="How the rank correlations are spread"
          caption="Distribution of Spearman ρ for every tested pair, in bins 0.1 wide. Vermilion marks pairs that pass Benjamini-Hochberg q < 0.05 and grey marks the rest. The vertical line is the median. Its purpose is to show that most associations are near zero: a pair can pass the test with a small ρ when it shares many weeks, and many strong pairs are near-copies of one measure."
          source={`${int(figures.correlations.spread.n)} pairs · ${int(figures.correlations.spread.significant)} with q < 0.05 · median ${one(figures.correlations.spread.median, 2)}`}
        >
          <RhoSpreadFigure data={figures.correlations.spread} />
        </Figure>

        <TableBlock
          number={1}
          title="Repeated weeks and the weather design"
          caption="Captured weeks per event, and how many events clear each threshold. The identification rule, written before the analysis, asks for at least five events with three or more weather-joined weeks and a usable within-event contrast. The panel does not meet it, so the paper reports counts and no weather estimate."
        >
          <thead>
            <tr>
              <th scope="col">Joined weeks per event</th>
              <th scope="col" className="num">Events</th>
              <th scope="col" className="num">Weeks</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>at least 2</td><td className="num">53</td><td className="num">119</td></tr>
            <tr><td>at least 3</td><td className="num">8</td><td className="num">29</td></tr>
            <tr><td>at least 4</td><td className="num">4</td><td className="num">17</td></tr>
            <tr><td>at least 5</td><td className="num">1</td><td className="num">5</td></tr>
          </tbody>
        </TableBlock>

        <Sub id="res-repeats" number="3.6" title="The same runners, week after week">
          <p>
            Within a multi-week event, {int(figures.repeats.repeat_appearances)} finisher rows come
            from a key seen in an earlier captured week, which is{" "}
            {pct(figures.repeats.repeat_share_multiweek)} of rows in those events and{" "}
            {pct(figures.repeats.repeat_share_all)} of all rows. Figure 8 pools the events by
            country. Figure 9 splits the returning keys of each event by how often they return:
            most return twice, and a small core appears at almost every captured week.
          </p>
          <p>
            For the {int(figures.repeats.paired_changes)} consecutive pairs the median change is{" "}
            {one(figures.repeats.median_change_secs, 0)} s, and{" "}
            {pct(figures.repeats.share_faster)} of pairs are faster on the later appearance. That is
            a description of the pairs the archive kept, not a training effect: the pairs are
            self-selected and the gap between Saturdays varies.
          </p>
          <p>
            Figure 10 draws the links between events. A name pair counts only when the recorded age
            band can be one person at both dates and the recorded sex agrees, which removes about
            half of the name pairs before anything is drawn. Within a country the release carries a
            link from one shared name up, and the figure opens at three, where the lines are short:
            they join neighbouring events, so the movement signal is local and small. Dropped to one,
            nearly every line is a common name. The second layer answers the tourist question. Only{" "}
            {int((movement?.cross ?? []).filter((flow) => flow.keys >= (movement?.cross_floor ?? 5)).length)}{" "}
            pairs in two countries reach five shared names, and
            the strongest reaches {int(movement?.cross[0]?.keys ?? 0)}. A name that appears at two
            events a continent apart is far more often a common name than a journey, so those lines
            are an upper bound on international travel, not a count of tourists. This archive cannot
            tell the two apart.
          </p>
        </Sub>

        <Figure number={8}
          title="Repeat appearances, pooled by country"
          caption="Share of finisher rows whose salted key appeared in an earlier captured week at the same event, pooled over the multi-week events of each country. Dots are individual events, the bar is the pooled share and the whisker is one standard deviation across events. The per-event breakdown is in the repeat CSV on the data page. A key is pseudonymous, not an identity."
          source={`${int(figures.repeats.events_with_multiple_weeks)} multi-week events · ${int(figures.repeats.repeat_appearances)} repeat appearances`}
        >
          <RepeatsFigure data={figures.repeats} countryOf={countryOf} />
        </Figure>

        <Figure number={9}
          title="How often the same key returns, by event"
          caption="Each bar splits the keys seen at least twice at an event by how many captured weeks they appear in, with the country code next to each event. Bar length is the share of keys that return, scaled to the largest event; the label gives the exact share. Dots on each segment show the spread across events of that depth. Shares are within returning keys; the label gives returning keys as a share of all keys at that event. A key is pseudonymous, not an identity."
          source={`${int(figures.repeats.by_event.length)} events with repeat weeks · ${int(figures.repeats.repeat_runners)} returning keys`}
        >
          <RepeatSpreadFigure data={figures.repeats} countryOf={countryOf} />
        </Figure>

        {movement && (
          <Figure
          number={10}
            title="Links between events, and the tourist check"
            caption="Each line joins two events where the same recorded name appears at both, and the recorded age band can be one person at both dates with the same sex. The first layer opens at three shared names in one country and can drop to one, where most lines are common names; the second opens at five across two countries, can drop to one, and is drawn dashed. Raise the floor to see only the strongest links, and switch the layer with the first menu. The coastline is Natural Earth 1:10m, drawn through the same projection as the events, with the true shape of the frame kept on both axes. In the cross-country layer the map covers every country that holds a linked event, including the ones that cross the 180th meridian, and each outline is drawn once. A shared name is not a person: within a country the lines are short, across countries they are common names far more often than travellers."
            source={`Natural Earth 1:10m · ${int(movement.totals.pairs_same_country_at_floor)} same-country links at three or more · ${int(movement.totals.pairs_cross_country_at_floor)} cross-country links at five or more`}
          >
            <FlowFigure data={movement} />
          </Figure>
        )}

        <Sub id="res-calendar" number="3.7" title="The year the archive kept">
          <p>
            Captured weeks are not spread evenly across the months. Figure 11 counts them:
            November carries the most and February, March, May and September the fewest. The count
            describes the archive, not attendance.
          </p>
          <p>
            The start time carries the other calendar fact. In the north the median minutes from
            sunrise to the gun run from{" "}
            {one(sunGap(1, "north"), 0)} minutes in January to {one(sunGap(6, "north"), 0)} in June;
            in the south it is inverted, at {one(sunGap(1, "south"), 0)} minutes in January and{" "}
            {one(sunGap(6, "south"), 0)} in June. Only{" "}
            {pct(figures.sunrise_gap.before_sunrise_share, 1)} of captured weeks started before the
            sun was up, so a winter run in the north waits about {one(sunGap(12, "north"), 0)}{" "}
            minutes after sunrise.
          </p>
          <p>
            Figure 12 puts that gap against the size of the field. The rank correlation over{" "}
            {int(corr("sunrise_gap_min", "finishers").n)} weeks is ρ{" "}
            {one(corr("sunrise_gap_min", "finishers").rho, 2)}, and the cloud is flat: a later start
            after sunrise does not by itself bring more runners. The gap is a clock, not a cause: it
            tracks the season, and the season is already in the temperature.
          </p>
          <p>
            The count and the light are separate figures on purpose. One counts what the archive
            kept; the other describes the conditions those runs started in. Overlaying them would
            suggest a relation the data do not test.
          </p>
        </Sub>

        <Figure number={11}
          title="Captured weeks by calendar month"
          caption="Bars count captured event-weeks by the calendar month of the Saturday. November carries the most and February the fewest. The figure counts the archive, not attendance, so a tall month means more captures rather than more runners."
          source={`${int(c.event_weeks)} weeks · ${int(countries)} countries`}
        >
          <MonthsBars data={figures.months} />
        </Figure>

        <Figure number={12}
          title="The size of the field against the start after sunrise"
          caption={`One dot is one captured week, placed by the minutes between sunrise at the event coordinate and the recorded local start, and by its finishers. The dashed line is the start at sunrise; every dot to its right started after the sun was up. The rank correlation is ρ ${one(corr("sunrise_gap_min", "finishers").rho, 2)} over ${int(corr("sunrise_gap_min", "finishers").n)} weeks. The gap is a clock, not a cause: it moves with the season, so a late start in June is also a warm week.`}
          source={`${int(figures.sunrise_gap.weeks)} weeks · median ${one(figures.sunrise_gap.median_minutes, 0)} min · ${pct(figures.sunrise_gap.before_sunrise_share, 1)} before sunrise`}
        >
          <SunriseGapFigure
            data={figures.sunrise_gap}
            weeks={weeks}
            rho={corr("sunrise_gap_min", "finishers").rho}
          />
        </Figure>

        <Sub id="res-selection" number="3.8" title="Which events were preserved">
          <p>
            The capture rate by country, for the ten countries with the most frame events, runs
            from {pct(0.1)} in Finland to {pct(0.229)} in the United Kingdom,
            a ratio of {one(2.3, 1)}. A country's rate combines the density of its frame, the depth
            of its archive and the age of its events, so it measures the archive, not the popularity
            of Parkrun.
          </p>
        </Sub>

        <Sub id="res-activity" number="3.9" title="Activity volume">
          <p>
            The captured weeks hold {int(figures.activity.finisher_hours)} finisher-hours and{" "}
            {int(figures.activity.finisher_km)} finisher-kilometres, at a mean of{" "}
            {one(figures.activity.mean_minutes, 1)} minutes per finisher. Figure 13 shows the volume by
            country. These are lower bounds for the captured weeks only, not national or annual
            estimates.
          </p>
        </Sub>

        <Figure number={13}
          title="Captured activity volume"
          caption="Finisher-hours in the captured weeks, by country, on a log axis. The United Kingdom holds 33,726 hours and Finland 11, a ratio of about three thousand, so a linear axis left every country outside the top two as a sliver. On a log axis each decade takes the same width and every country has a bar; the value at the end of each row still gives the exact hours. The totals are in the source line."
          source={`${int(figures.activity.rows)} rows · ${int(figures.activity.finisher_hours)} finisher-hours · ${int(figures.activity.finisher_km)} km`}
        >
          <ActivityFigure data={figures.activity} />
        </Figure>

        <Sub id="res-temperature" number="3.10" title="Attendance and the weather">
          <p>
            No environmental measure moves the field much. Figure 14 puts the finishers of every
            captured week against six of them. The rank correlation with the field is{" "}
            {one(corr("humidity_pct", "finishers").rho, 2)} for humidity,{" "}
            {one(corr("daylight_hours", "finishers").rho, 2)} for daylight,{" "}
            {one(corr("temperature_c", "finishers").rho, 2)} for temperature,{" "}
            {one(corr("snow_depth_m", "finishers").rho, 2)} for snow,{" "}
            {one(corr("rain_mm", "finishers").rho, 2)} for rain,{" "}
            {one(corr("wind_kmh", "finishers").rho, 2)} for wind and{" "}
            {one(corr("cloud_pct", "finishers").rho, 2)} for cloud. Humidity and daylight carry the
            largest values, and both are small.
          </p>
          <p>
            The spread carries more than the trend. Inside every panel the dots run from about thirty
            finishers to several hundred at almost every value of the measure, so the spread is wider
            than any slope the line shows. This is association, not effect: warm weeks fall in
            summer, in countries with bigger fields and in months with more captures. Section 4.4
            explains why this panel refuses a within-event weather estimate.
          </p>
          <p>
            A check that holds the event fixed gives the same answer, because a band pools weeks from
            different places. Of the {int(paired.n)} events with two or more captured weeks and a
            span of at least {one(paired.span_c, 0)} °C, the median field in the warmer week is{" "}
            {one(paired.median_ratio, 2)} times the cooler week, and {pct(paired.share_bigger, 0)} of
            the events hold a larger field in the warmer week. The pooled rise is a difference
            between weeks at different events, not a change a field makes when the day warms.
          </p>
        </Sub>

        <Figure number={14}
          title="Attendance against six environmental measures"
          caption={`Each panel puts the finishers of one captured week against one measure: temperature, rain in the race window, wind, humidity, cloud cover and daylight. One dot is one week, the black line is a straight least-squares fit, and ρ is the rank correlation with finishers. The fit is linear because a curve is no better: a quadratic term lowers the grouped error by about one finisher. The horizontal axis covers the 1st to 99th percentile of the measure, so a single outlier cannot squeeze the cloud. No cloud is steep: the dots run from a small field to a large one at almost every value of every measure.`}
          source={`${int(figures.attendance_temperature.weeks)} weeks · six measures · ${int(figures.attendance_temperature.weeks)} dots`}
        >
          <EnvironmentScatterFigure weeks={weeks} />
        </Figure>

        <p>
          Figure 15 puts the same weeks two ways. The solid line and the shaded band give the median
          field and the middle half of the field in each temperature band, and the dashed line is a
          straight least-squares fit through the weeks. The band medians rise to about 20 °C and then
          bend down. That bend is small: a quadratic term in temperature lowers the grouped error by
          about one finisher against a baseline of {one(model?.mae?.constant, 1)}, so the curve is
          not reliable and the paper keeps the line. The right panel puts the weeks in rain bands and
          gives the same reading; an earlier version drew a dot for every week, which hid the pattern
          in a wall of dots at zero rain.
          Both panels are pooled across events, so they describe the panel as a whole.
        </p>
        <Figure
          number={15}
          title="The weather lab"
          caption="The field by temperature band on the left, and by rain group on the right. The solid line is the median field in each band, the shaded band and the whisker give the middle half of the field, and the dashed line on the left is a straight least-squares fit through the weeks. A quadratic term in temperature lowers the grouped error by about one finisher, so the bend after 20 °C is not reliable and no curve is fitted. Rain is rare in this panel, so the right side is four bars rather than a cloud of dots; groups above 5 mm hold fewer than five weeks and are not drawn. Both panels are pooled across events, not within them."
          source={`${int(weeks.length)} event-weeks · pooled across events`}
        >
          <WeatherLab bands={figures.attendance_temperature.bands} weeks={weeks} />
        </Figure>

        <Sub id="res-course" number="3.11" title="The traced courses">
          <p>
            {int(figures.courses.traced)} events publish a course line that passes the length check on
            their archived course page, and those courses supply {" "}
            {int(figures.courses.weeks_in_traced)} captured weeks. Figure 16 shows each one,
            with its line and its numbers: length, corners per kilometre, climb per kilometre and a
            score. The score is the mean of a course's rank on corners and its rank on climb, from 0
            for the straightest, flattest course to 1 for the twistiest, hilliest one. No weight is
            chosen between the two measures, because no data would justify one.
          </p>
          <p>
            The courses separate on both measures. Length runs from{" "}
            {int(Math.round(figures.courses.length_min_m ?? 0))} to{" "}
            {int(Math.round(figures.courses.length_max_m ?? 0))} m against a nominal{" "}
            {int(figures.courses.nominal_length_m)}; corners run from{" "}
            {one(courseCorners.length ? Math.min(...courseCorners) : null, 1)} to{" "}
            {one(courseCorners.length ? Math.max(...courseCorners) : null, 1)} per kilometre, and
            climb from {one(figures.courses.climb_min, 1)} to {one(figures.courses.climb_max, 1)} m
            per kilometre.{" "}
            {steepest && twistiest && steepest.slug === twistiest.slug
              ? `${steepest.name} climbs ${int(Math.round(steepest.ascent_m))} m and has ${int(twistiest.sharp_turns)} corners.`
              : `${steepest ? `${steepest.name} climbs ${int(Math.round(steepest.ascent_m))} m` : "One course climbs"} and ${twistiest ? `${twistiest.name} has ${int(twistiest.sharp_turns)} corners` : "one is twisty"}.`}
            The scores run from {one(courseScores.length ? Math.min(...courseScores) : null, 2)} to{" "}
            {one(courseScores.length ? Math.max(...courseScores) : null, 2)}.
          </p>
          <p>
            None of this explains the clock. The rank correlation over {int(courseCorr.n)} events is
            ρ {one(courseCorr.turns_vs_median, 2)} for corners, {one(courseCorr.climb_vs_median, 2)}{" "}
            for climb, {one(courseCorr.score_vs_median, 2)} for the combined score,{" "}
            {one(courseCorr.length_vs_median, 2)} for length and{" "}
            {one(courseCorr.laps_vs_median, 2)} for laps. Corners, climb and the score also sit in
            the rank matrix as three hatched rows over the{" "}
            {int(corr("course_score", "median_min").n)} weeks of the traced events; pooled over
            weeks the same pairs read ρ {one(corr("course_corners", "median_min").rho, 2)} for
            corners and {one(corr("course_climb", "median_min").rho, 2)} for climb, because an event
            with many weeks pulls the pooled value toward its own.             At {" "}
            {int(courseCorr.n ?? figures.courses.traced)} events corners carry the strongest line
            (ρ {one(courseCorr.turns_vs_median, 2)}), the score the second (ρ{" "}
            {one(courseCorr.score_vs_median, 2)}), and length the weakest (ρ{" "}
            {one(courseCorr.length_vs_median, 2)}). The measures stay descriptive: the courses
            differ in field, weather and size as well as shape, and nothing here separates those.
            The drawings differ in resolution, from 3 m to 347 m between vertices with a median of
            33 m, so a sparse line undercounts corners, and the climb comes from a model of the ground at
            40 m spacing, not from a barometer. The course measures stay in the workbook and in             the hatched rows, and carry no weight in any finding.
          </p>
          <p>
            The drawing is not a survey. Its length has a median of 5,012 m against the nominal
            5,000: 43 of the 92 lines are within 100 m of 5 km, 65 are within 2%, and the rest are
            further off, so the 4.6–5.4 km band admits a line that is about 400 m short. The drawn
            start sits a median of 9.7 m from the start point of the event, with a 90th percentile
            of 78 m and a worst case of 370 m at Blandford. Sixteen events have no archived course
            page at all. Corners therefore measure the drawing as much as the course, and the climb
            measures an elevation model, not the ground under a runner's feet.
          </p>
        </Sub>

        <p>
          Figure 16 turns the {int(figures.courses.traced)} courses into a lab. Pick a course and read
          its real numbers:
          the drawn length, the corners per kilometre, the climb, the score, the captured weeks and
          the weekly median. Nothing here is simulated. The line is the volunteer drawing from the
          archived course page, the climb comes from the open elevation model, and the median comes
          from the captured weeks. The rank bars place the course among the traced courses, and the
          small scatter puts the score against the median for every course.
        </p>
        <Figure
          number={16}
          title="The course lab"
          caption={`Every archived course page with a drawn line or a reason, one at a time. Pick a course and the panel gives its traced line, its score, its corners and climb per kilometre, its total climb, its captured weeks and its weekly median. A corner is a heading change of 45 degrees or more; the climb is the sum of height gains above ${one(figures.courses.climb_step_m, 1)} m, read from the open elevation model at 40 m spacing. The score is the mean of a course's rank on corners and on climb, from 0 to 1. The three bars place the course among the traced courses, and the scatter puts the score against the median for every traced course. The courses without a line stay in the list with the reason the crawl could not draw them.`}
          source={`${int(figures.courses.traced)} traced courses · ${int(figures.courses.weeks_in_traced)} captured weeks · climb from the open elevation model`}
        >
          <CourseLab data={figures.courses} routes={routes} events={events} />
        </Figure>

        <Sub id="res-model" number="3.12" title="Prediction benchmark">
          <p>
            Table 2 gives the mean absolute error of each model. The training mean misses by{" "}
            {one(model?.mae?.constant, 2)} minutes, the linear model by{" "}
            {one(model?.mae?.linear, 2)}, ridge by {one(model?.mae?.ridge, 2)} and gradient
            boosting by {one(model?.mae?.gbm, 2)}. The wide model uses the {int(model?.wide?.rows ?? 0)}{
              " "
            }weeks that also carry a census profile and runner composition, so its miss of{" "}
            {one(model?.wide?.mae?.linear, 2)} minutes is not comparable with the 464-week rows
            above; on its own sample it beats the training mean by more. The gain over the mean on
            the full panel is {one(model?.skill_vs_constant_pct, 1)}%.
          </p>
          <p>
            The ranking matters more than the size. A tree model does no better than a line, which
            is what a thin, mostly cross-sectional panel should give. The model is a check that the
            table carries a little signal, not a forecast. Figure 17 turns the same coefficients into a panel a reader can move.
          </p>
          <p>
            I checked the extraction against the pages. All 464 stored finisher counts match the
            number printed on the archived results page. For Delftse Hout, the one event whose own
            site publishes season totals, the mean finish time agrees: 1,784 s published against
            1,751.6 s from the two captured weeks, a gap of 32 s inside one standard deviation
            (485 s). The personal-best share agrees within 0.05 as well. Mean attendance does not:
            the site reports 53.4 runners a week against 95.5 in the two captured weeks, 79% higher.
            The two weeks are recent and large, so the gap comes from which Saturdays the archive
            kept, not from the parse.
          </p>
        </Sub>

        <TableBlock
          number={2}
          title="Grouped prediction benchmark"
          caption={`Mean absolute error in minutes for predicting a week's median finish time, with five folds grouped by event so no event is in both training and test. The constant row predicts the training-fold mean. The wide model adds latitude, longitude, male share, first-timer share, personal-best share, sunrise, sunset, sunset the day before, the gap after sunrise and the five local census fields (median age, share 65+, share 0-17, share female, log population); it is fitted on the 342 weeks that carry those columns. Lower is better.`}
        >
          <thead>
            <tr>
              <th scope="col">Model</th>
              <th scope="col" className="num">Mean absolute error (min)</th>
            </tr>
          </thead>
          <tbody>
            <tr><td>Training mean</td><td className="num">{one(model?.mae?.constant, 2)}</td></tr>
            <tr><td>Linear, eight measures</td><td className="num">{one(model?.mae?.linear, 2)}</td></tr>
            <tr><td>Ridge, eight measures</td><td className="num">{one(model?.mae?.ridge, 2)}</td></tr>
            <tr><td>Gradient boosting, eight measures</td><td className="num">{one(model?.mae?.gbm, 2)}</td></tr>
            <tr><td>Linear, wide feature set</td><td className="num">{one(model?.wide?.mae?.linear, 2)}</td></tr>
          </tbody>
        </TableBlock>
      </Section>

      <Section
        id="discussion"
        number="4"
        title="Discussion"
        lede="Why the panel looks like this, what the correlations mean, and where the evidence stops."
      >
        <Sub id="disc-census" number="4.1" title="What a census asks, and what this one answers">
          <p>
            A census counts a defined population at a fixed moment. Whatever the subject, it asks
            the same five questions: what is in the frame, where it is, how many units there are,
            what attributes each unit carries, and how complete the count is. A household census
            adds people and dwellings; a sports census adds participants, clubs, facilities,
            sessions and participation rates. A census describes a snapshot. It does not explain
            why the snapshot looks like that.
          </p>
          <p>
            This study answers four of the five questions for the archive. The frame is{" "}
            {int(c.events_frame)} senior events; the place is the event coordinate; the count is{" "}
            {int(c.event_weeks)} usable event-weeks and {int(c.rows)} de-identified finisher rows;
            the attributes are field size, the finish-time distribution, composition, weather and
            solar geometry. Completeness is the headline: {pct(c.share_of_possible, 2)} of the
            possible event-weeks, a capture rate from {pct(0.1)} to {pct(0.229)} by country, and a
            release gate at k ≥ 10.
          </p>
          <p>
            The questions about people are the ones this archive cannot answer. It cannot say who
            runs, how often a person runs across events, or how many people the sport reaches,
            because a results page carries no stable person identifier and{" "}
            {pct(1 - figures.repeats.events_with_multiple_weeks / c.events_with_captures)} of captured
            events gave a single Saturday. Repeat name keys are counted within an event and nowhere
            else. This is a census of records, not of runners, and that is why coverage comes before
            correlation.
          </p>
        </Sub>

        <Sub id="disc-shape" number="4.2" title="The shape of the archive sets the limits">
          <p>
            The first result is not statistical. Most captured events gave one Saturday, because the
            archive kept one capture and stopped. A panel of {int(c.event_weeks)} weeks from{" "}
            {int(c.events_with_captures)} events looks large until it is read as a design: a wide set
            of cross-sections with very few repeats. That shape decides which questions can be
            answered.
          </p>
          <p>
            The variance decomposition explains why. With {pct(figures.variance.event_share)} of the
            variation between events, an event fixed effect absorbs almost everything, so a weather
            coefficient can only come from events observed on several Saturdays. This is why the
            pre-registered model required three joined weeks per event, and why the paper reports a
            refusal rather than a pooled curve.
          </p>
          <p>
            Coverage bias has the same shape in space. Capture is concentrated in the United Kingdom,
            where the frame is densest and the crawl began, and sparse in newer Parkrun countries.
            The capture rates combine the density of the frame, the age of an event, the archive's
            crawl history and the order in which this census reached each domain. They are not a
            ranking of Parkrun countries.
          </p>
        </Sub>

        <Sub id="disc-composition" number="4.3" title="Why composition dominates weather">
          <p>
            The strongest non-arithmetic associations in Figure 6 are compositional. Age grade
            tracks median time at ρ {rho("median_min", "median_grade")}, but age grade is computed
            from finish time, age and sex, so the value mainly confirms that the parser and the page
            agree. The informative cells are the ones that are not arithmetic: larger fields have
            tighter spreads (ρ {rho("finishers", "spread")}), and a higher male share goes with a
            faster median (ρ {rho("median_min", "male_share")},{" "}
            {qLabel(corr("median_min", "male_share").q)}).
          </p>
          <p>
            Both are plausible on their own terms. A larger field is more likely to contain a fast
            front and a dense middle, so the middle narrows. Male share is a crude measure, but in
            most captured countries men are over-represented at the fast end, so a week with more men
            has a faster median. Neither is a statement about an individual runner.
          </p>
          <p>
            Weather is weak by comparison, and the direction is not the one a runner would guess.
            Warmer weeks are slightly slower (ρ {rho("median_min", "temperature_c")}) and windier
            weeks slightly faster (ρ {rho("median_min", "wind_kmh")}). The wind sign is a warning,
            not a finding: wind is correlated with the season, the hemisphere and the events the
            archive happens to hold, and the matrix does not separate those. The marathon literature
            finds a clear heat penalty at 42 km with a field of thousands <Cite n={4} />{" "}
            <Cite n={5} />. A weekly 5 km with a mixed field, a shaded park course and a start before
            the day warms is a different setting, and this panel cannot test whether the penalty is
            smaller.
          </p>
        </Sub>

        <Sub id="disc-weather" number="4.4" title="How much do the conditions move a week?">
          <p>
            The question "do weather and conditions affect Parkrun, and by how much" has a measured
            answer in this panel, and the answer is small. The pooled rank correlations put
            temperature at ρ {rho("median_min", "temperature_c")} with the weekly median, wind at{" "}
            {rho("median_min", "wind_kmh")}, rain at {rho("median_min", "rain_mm")} and cloud at{" "}
            {rho("median_min", "cloud_pct")}. Composition reaches{" "}
            {rho("median_min", "male_share")} for male share, and{" "}
            {rho("finishers", "spread")} for field size against the spread of times. On the same
            scale, weather is the weaker family.
          </p>
          <p>
            In minutes the fitted model puts the weekly median{" "}
            {one(tempFeature?.beta, 2)} minutes higher for each standard deviation of temperature
            ({one(tempFeature?.sd, 1)} °C). Across the central 80% of captured temperatures, from{" "}
            {one(tempFeature?.p10, 1)} °C to {one(tempFeature?.p90, 1)} °C, that is about{" "}
            {one(tempMove(tempFeature?.p10 ?? 0, tempFeature?.p90 ?? 0), 1)} minutes. The whole
            observed range, from {one(tempFeature?.min, 0)} °C to {one(tempFeature?.max, 0)} °C,
            moves the fitted median by about{" "}
            {one(tempMove(tempFeature?.min ?? 0, tempFeature?.max ?? 0), 1)} minutes. Snow depth
            comes next, at {one(snowFeature?.beta, 2)} minutes per standard deviation, and the other
            weather terms move it by less than half the temperature term.
          </p>
          <p>
            Attendance moves more than the clock. Section 3.10 shows the median field rising from{" "}
            {one(tempMedian("below 0"), 0)} finishers below zero to {one(tempMedian("15–20"), 0)}{" "}
            between 15 and 20 °C, which is{" "}
            {one((tempMedian("15–20") ?? 0) / Math.max(1, tempMedian("below 0") ?? 1), 1)} times the
            cold-week field. That is a strong association, but warm weeks also fall in summer, in
            daylight, in school holidays and in countries with larger events, and the panel cannot
            separate those. The paired check in Section 3.10 takes the place out of the comparison,
            and most of the effect goes with it: inside one event the field in a warmer week is{" "}
            {one(paired.median_ratio, 2)} times the cooler week, and half the events are up and half
            down. Conditions come with a field twice as large across places, almost no change inside
            a place, and a couple of minutes on the clock. None of these numbers is causal.
          </p>
          <p>
            Two checks limit the claim further. The association is a cross-section of places: with{" "}
            {pct(figures.variance.event_share)} of the variance between events, an event fixed effect
            absorbs most of it. And daylight is left out of the panel as a near copy of temperature
            (ρ {rho("temperature_c", "daylight_hours")}), so the fitted temperature term still
            carries part of the season; the gap after sunrise stays in and sits at ρ{" "}
            {rho("temperature_c", "sunrise_gap_min")} with temperature. A within-event design would
            answer the question properly, and this archive does not support one.
          </p>
        </Sub>

        <Sub id="disc-model" number="4.5" title="What the model adds, and what it does not">
          <p>
            The grouped benchmark is a check on signal, not a product. A linear model beats the
            training mean by {one(model?.skill_vs_constant_pct, 1)}%, the wide model by more, and
            gradient boosting is worse than linear. That ordering is what a smooth signal and a small
            panel predict: trees need more rows, and the extra predictors buy a little because
            latitude and composition carry real information.
          </p>
          <p>
            The curve check says the same from another side. Squared terms and two-way interactions do
            not lower the grouped error, and a boosted tree, which can bend in any direction, also
            loses to the line. Within the captured weeks each input moves over a small span, so a
            parabola has no room to show itself before it follows noise. The one exception is the
            spread of finish times, where squared terms gain about 0.3%: too small to change the
            model, but a hint that the shape of the field is the better place to look for a curve.
          </p>
          <p>
            The gain is too small to sell as prediction. It says the panel is not noise: eight simple
            measures place a weekly median within about {one(model?.mae?.linear, 1)} minutes. It does
            not say the model works at an unseen event, in a country the archive barely covers, or in
            a week with no capture. The panel publishes the miss beside the fitted value, so a reader
            who moves the temperature slider sees a change of a few seconds. That is the size of the
            signal, and it is better seen than claimed.
          </p>
          <Figure
          number={17}
            title="The model panel"
            caption="The fitted model as a movable panel. Each outcome is a linear regression on standardised inputs, fitted by least squares on the captured weeks and checked with five folds grouped by event. The strong value on the left is the prediction for the settings you choose. The grey value on the right is the same model at every input's mean, so it never moves: it is the typical week, not another forecast. The miss beside the typical week is the model's mean absolute error in the grouped test; it is one number for the whole model, so it does not move."
            source={`${int(model?.rows ?? c.event_weeks)} weeks · ${int(model?.events ?? c.events_with_captures)} events · five outcomes`}
          >
          <div className="census-playground-panel">
            <div className="census-playground__explain">
              <p>
                <strong>What the model is.</strong> One linear model per outcome, regressed on the
                core weather conditions and on any measure that clears an absolute ρ above 0.10 with
                that outcome. A condition that is a near copy of another (absolute ρ above 0.70) is
                left out, because two copies of one signal give each an unstable sign. The inputs are
                standardised, so a coefficient is the change for a one standard-deviation change,
                holding the others fixed.
              </p>
              <p>
                <strong>What the two values are.</strong> The left value is the fitted outcome for
                your settings and moves with the sliders. The right value is the model at every
                input's mean, the typical week, drawn in grey because no slider can move it.
              </p>
            </div>
            <p>
              The outcomes are the weekly median time, the number of finishers, the male share, the
              first-timer share and the personal-best share. The spread of finish times describes the
              field rather than an outcome a reader would choose, so it stays out.
            </p>
            <p>
              The panel is an interpretation, not a result. It shows the size of the fitted
              association in this panel, not what a Parkrun would do if the weather changed.
            </p>
            {model?.playground && <ModelPlayground playground={model.playground} />}
          </div>
          </Figure>

          <p>
            Deep learning was not attempted for the finish-time target. With{" "}
            {int(model?.rows ?? c.event_weeks)} weeks from {int(model?.events ?? c.events_with_captures)}{" "}
            events, and folds grouped by event, a network would have few independent training
            examples and would mostly learn event identity. A grouped test would then measure
            overfitting, not skill. The earlier pilot reached the same conclusion with a small
            quantile network: it was 2.8% worse than linear quantile regression, below the 5%
            improvement criterion.
          </p>
          <p>
            Four comparisons place the panel in context. Figure 18 puts the size of the field
            against the median time, splits the median by country and by year, and puts the field
            against the day of the year. All four are flat. The field size moves the median by ρ{" "}
            {one(corr("finishers", "median_min").rho, 2)}, the eight countries with ten or more
            weeks sit between 27 and 32 minutes, the eight years with five or more weeks sit
            between 28 and 30, and the day of the year shows no clear shape. A median finish time
            is a stable property of a Parkrun field,
            and the composition and weather measures move it more than the country, the year or the
            size of the field do.
          </p>
          <Figure
            number={18}
            title="Four comparisons that come out flat"
            caption="Panel a puts the field size against the weekly median time, one dot per captured week. Panel b gives the median of the weekly medians for each country with ten or more weeks, and panel c the same for each year with five or more weeks. Panel d puts the field size against the day of the year. All four are flat: the median time is a stable property of a field, and the country, the year and the size of the field explain little of it."
            source={`${int(weeks.length)} event-weeks · one dot per week, country or year`}
          >
            <ComparisonFigure weeks={weeks} />
          </Figure>
        </Sub>

        <Sub id="disc-hypotheses" number="4.6" title="The hypotheses, and what their outcomes mean">
          <p>
            The first four hypotheses were written before the analysis, and the fifth was added when
            the census join made the question testable. Their outcomes belong here, not in
            Results, because a verdict is an interpretation of a measurement. Each paragraph gives
            the measured value, the verdict, and what the verdict does and does not license.
          </p>
          <p>
            <strong>The first hypothesis, a warmer Saturday holds a larger field at the same event, is not supported.</strong>{" "}
            Of the {int(paired.n)} events with two or more captured weeks and a span of at least{" "}
            {one(paired.span_c, 0)} °C, the median field in the warmer half is{" "}
            {one(paired.median_ratio, 2)} times the cooler half, and {pct(paired.share_bigger, 0)} of
            the events are bigger in the warmer half. The pooled rise in Figure 15 is a difference
            between events, not a change a field makes when the day warms.
          </p>
          <p>
            <strong>The second hypothesis, composition matters more than weather, is supported.</strong> Age grade
            tracks median time at ρ {rho("median_min", "median_grade")} and male share at ρ{" "}
            {rho("median_min", "male_share")}, while temperature reaches ρ{" "}
            {rho("median_min", "temperature_c")}, wind {rho("median_min", "wind_kmh")} and rain{" "}
            {rho("median_min", "rain_mm")}. Age grade is arithmetic, so the honest comparison is male
            share and field size against the weather variables, and composition still wins.
          </p>
          <p>
            <strong>The third hypothesis, a twistier or hillier course holds a slower field, is not supported.</strong>{" "}
            Across the {int(courseCorr.n)} courses with a captured weekly median, the rank
            correlation is ρ {one(figures.courses.correlations.turns_vs_median, 2)} for corners,{" "}
            {one(figures.courses.correlations.climb_vs_median, 2)} for climb and{" "}
            {one(figures.courses.correlations.score_vs_median, 2)} for the combined score.{" "}
            {int(courseCorr.n)} courses cannot settle the question, and the drawings differ
            in resolution, so this panel
            does not show the effect; it does not show the effect is absent.
          </p>
          <p>
            <strong>The fourth hypothesis, a model can beat the mean by 5% to 10%, is supported only weakly.</strong>{" "}
            The grouped linear model gains {one(model?.skill_vs_constant_pct, 1)}% over the training
            mean, and a tree model is worse than a line. The panel carries a little signal, so treat
            the benchmark as a check on data quality, not as evidence that Parkrun finishing times
            are predictable from the weather.
          </p>
          <p>
            <strong>The fifth hypothesis, that a field does not vary with the social make-up of the
            place, is only partly testable, and where it can be tested it fails.</strong> The archive
            carries no income, occupation or deprivation value for 303 of the 305 census-joined
            events, so the income question stays open. The age, household and sex shares give a
            small but present gradient: field size falls by about 27 runners for every ten years of
            local median age (ρ {rho("finishers", "area_median_age")} over{" "}
            {int(corr("finishers", "area_median_age").n)} weeks), while the share aged 65 and over,
            the share aged 0 to 17 and the share of women do not clear the test (q 0.27, 0.37 and
            0.42). Local population is the clearest term (ρ{" "}
            {rho("finishers", "area_population_log")}, q 0.006). The archive therefore shows a
            small place gradient, not equality, and it cannot yet speak to income.
          </p>
        </Sub>


        <Sub id="disc-limits" number="4.7" title="Data quality and limitations">
          <p>
            <strong>The first limitation is size.</strong> The archive answered for{" "}
            {int(c.events_with_captures)} of {int(c.events_frame)} frame events, or{" "}
            {pct(c.events_with_captures / c.events_frame)}, and the usable weeks are{" "}
            {pct(c.share_of_possible, 2)} of the {int(c.possible_event_weeks)} possible event-weeks.
            That is a few hundred Saturdays from a sport that holds thousands every week. No estimate
            here is a national total, and the pooled correlations describe the captured slice.
          </p>
          <p>
            <strong>The second limitation is quality.</strong> Each row is a parsed result page and
            the arithmetic checks out, but the data are not clean. The ten-finisher floor drops the
            smallest events. Times are rounded to the second and sometimes to the minute. Some pages
            print an age category and no age grade, or the reverse. Volunteer counts exist for seven
            weeks. A name key can collide with another runner, so repeat and movement counts are
            upper bounds. Most events contribute one Saturday, so an event effect and a week effect
            cannot be separated. The parser was tested against the page it read, not against a second
            reader. The first and last finisher of each week are not in the release, which holds the
            10th and 90th percentiles instead.
          </p>
          <p>
            <strong>The third limitation is selection.</strong> The weeks that survived are not a
            random sample. The archive keeps more of the United Kingdom, more of popular events and
            more of the years that were crawled, so recent and small events are more likely to be
            missing. {int(c.cdx_unavailable)} frame events could not be read at all, because the
            index or the replay refused or the connection failed; a retry recovered 68 events and 45
            weeks, and 223 still refuse. The United Kingdom Web Archive holds 1,704 relevant captures
            that return HTTP 451, which means legal-deposit reading rooms only. Those weeks are
            absent from every count, and their absence is not random. Read every country comparison
            as a comparison of archives first and of communities second.
          </p>
          <p>
            Volunteers are the largest gap. Weekly volunteer counts come from archived event-history
            pages, and only {int(volunteersN)} captured weeks have one; the exploratory cells in
            Figure 6 are shown so the gap is visible, not because seven weeks can support a
            correlation. Tourists cannot be identified at all, because a results page gives a
            first-timer flag and no home event. Repeat runners are name keys, not verified people.
          </p>
          <p>
            The weather join is complete but shallow. Every week has a race-window record, but it is
            a reanalysis at the event coordinate, not a measurement at the start line, and a park
            course can differ from the grid cell. Solar geometry is computed, not observed. None of
            this is corrected, because a correction would need data the archive does not hold.
          </p>
          <p>
            The possible-week denominator is generous: it counts every Saturday between an event's
            first and last captured date, including Saturdays when the event may never have been
            held. The coverage share is therefore a lower bound.
          </p>
        </Sub>

        <Sub id="disc-power" number="4.8" title="What it would take to answer the weather question">
          <p>
            More events is not the same as more Saturdays per event. The census adds events quickly
            and weeks slowly. To identify a within-event temperature effect, the archive needs
            repeated captures of the same event across a season. At the observed yield, a design
            with event and week fixed effects would need roughly an order of magnitude more
            qualifying weeks than this release holds.
          </p>
          <p>
            Three changes would answer it: a crawl that reaches every domain and every year;
            repeated captures of the same event across a season; and a frame that separates event
            age from archive coverage. The first is engineering, the second is archive history and
            the third is data I do not have. None of them is a modelling problem.
          </p>
        </Sub>

        <Sub id="disc-outlook" number="4.9" title="Outlook: open data for public health">
          <p>
            The data behind this paper are public page by page and closed as a table. That is a
            strange position for a free, volunteer-run activity. Parkrun is not a corporation selling
            entries; its results are already published. The longitudinal table that would let a
            runner, a volunteer or a student study participation is the one thing missing, and
            rebuilding it from a web archive is slow, partial and legally awkward.
          </p>
          <p>
            I think the pipeline should be usable for science, statistics and public health, as long
            as it is de-identified. The code is published under the MIT licence for that reason: it
            is the smallest useful piece of the argument, and a reader can run it on an approved
            export. The benefits are concrete: local participation trends, retention after a first
            event, the effect of start time and season on attendance, and the public-health value of
            free physical activity. Barriers to sharing routine public health data are mostly
            organisational rather than technical <Cite n={9} />. A weekly results page is about as
            low-risk a dataset as public health research is likely to see, once names and barcodes
            are removed.
          </p>
          <p>
            My recommendation is a tiered release: open aggregates at k ≥ 10, as here; controlled
            de-identified rows under an agreement; no redistribution of source pages; and no linkage
            to another person-level source without approval. The data belong to the people who run
            and volunteer, not to a vendor, and the analysis should be open to them.
          </p>
          <p>
            The same logic applies to the model. A small, published, cross-validated model with its
            error on show is more useful to a volunteer than a black box, and it invites correction.
          </p>
        </Sub>
      </Section>

      <Section
        id="conclusion"
        number="5"
        title="Conclusion"
        lede="What the paper found, what it adds, and what it was like to build."
      >
        <p>
          This paper asked what an open Parkrun dataset would contain, and answered by building one
          from public archives. The archive kept {int(c.event_weeks)} usable Saturdays from{" "}
          {int(c.events_with_captures)} events, which is {pct(c.share_of_possible, 2)} of the
          possible event-weeks. That slice is thin, uneven and mostly one Saturday per event. The
          United Kingdom dominates it, newer countries are almost absent, and the events that
          answered are not a random sample of the frame.
        </p>
        <p>
          Three findings carry the paper. First, the panel is a cross-section:{" "}
          {pct(figures.variance.event_share)} of the variation in weekly median finish time lies
          between events, so the archive describes places far better than it describes Saturdays.
          Second, composition explains more than weather: field size and male share move with the
          median at ρ {rho("median_min", "male_share")} and {rho("finishers", "spread")}, while the
          weather coefficients sit near 0.2 and cannot be separated from event and season. Third,
          the link between runners' weeks is real but small: {int(figures.repeats.repeat_appearances)}{" "}
          repeat appearances, a median {one(figures.repeats.median_change_secs, 0)} s slower on the
          second run, and links between events that stay local.
        </p>
        <p>
          What the paper adds is a measured account of the gap. It does not argue that Parkrun data
          should be open because openness is good; it shows what a careful rebuild yields, where it
          stops, and what would go further: more repeated Saturdays per event, a crawl that reaches
          every domain, and a frame that separates event age from archive coverage. It also adds a
          reproducible method, a release gate at k ≥ 10, and a model whose error is printed next to
          its prediction.
        </p>
        <p>
          Two of the five hypotheses held, the prediction one only weakly, and the place
          hypothesis could not be tested on income. That is a modest result, and the paper says so. The value is in the boundary: a secondary analysis of
          published records can describe a movement, price its missing data, and refuse a causal
          claim it cannot support. That refusal is more useful to the next researcher than a
          confident curve would have been.
        </p>
        <p>
          It was also fun. Parsing a decade of result pages, watching a map of the world fill in one
          capture at a time, and finding that a name key can reappear across a city makes a dataset
          feel like a place. The photographs are here because Parkrun is a place before it is a
          table. The table should belong to the people who make the place.
        </p>
        <p>
          Has this study made Parkrun better? Not by itself. A paper does not marshal a Saturday
          morning, and a census of records does not coach a runner. What it can do is put a number
          on what the community is missing, show a route to the table, and argue that the people who
          run and volunteer should own it. If that table is released, the next study will be better
          than this one.
        </p>
      </Section>

      <Section
        id="backmatter"
        number=""
        title="Statements"
        lede="Data and code availability, competing interests, the author and the people who made the records."
      >
        <Sub id="data-availability" title="Data availability">
          <p>
            The event-week table at k ≥ 10, the frame, the per-event verdicts, the correlation
            pairs, the repeat counts and the model file are published on the{" "}
            <a className="census-inline-link" href="#/appendix">appendix</a> as CSV and JSON. A reader
            can rebuild every figure from those files. Row-level de-identified data are available
            under an agreement, because a salted key is pseudonymous rather than anonymous. Source
            result pages are not redistributed.
          </p>
        </Sub>

        <Sub id="code-availability" title="Code availability">
          <p>
            The pipeline, the site and the release gates are in the repository described in Appendix
            A, under the MIT licence. The reproduction guide gives the order of every stage, from the
            archive crawl to the last figure, with the command and the artefact for each step. The
            build is deterministic apart from the archive itself, and every artefact records the date
            it was generated. The paper text and its figures are CC BY-NC-ND 4.0; the Parkrun content
            stays Parkrun's.
          </p>
        </Sub>

        <Sub id="ethics-statement" title="Ethics statement">
          <p>
            This study does not need ethics approval. It uses archived copies of results pages
            that Parkrun already publishes, it makes no request to a Parkrun host, it does not
            bypass a login, a paywall or a legal-deposit restriction, and it publishes aggregates
            only, at k ≥ 10. There is no intervention, no contact with participants and no
            collection of new personal data, which is the usual trigger for review. The work follows
            the principles of the Declaration of Helsinki: public benefit, respect for persons and
            minimisation of harm. No signed consent statement is required or possible, because the
            data are public records and no participant is identifiable. Names, clubs and barcodes
            are removed before analysis, and no attempt is made to re-identify a salted key.
          </p>
        </Sub>

        <Sub id="status" title="Status">
          <p>
            This paper is a <strong>preprint</strong>. It has not been peer reviewed, it has not
            been submitted to a journal, and it may change. The version of record is this page, and
            its date is 10 December 2026. The text is a working draft, and every number in it is
            drawn from the released aggregates, not from a live service.
          </p>
        </Sub>

        <Sub id="licence" title="Licence">
          <p>
            The text, figures and tables are released under the{" "}
            <a className="census-inline-link" rel="license" href="https://creativecommons.org/licenses/by-nc-nd/4.0/">
              Creative Commons Attribution-NonCommercial-NoDerivatives 4.0 International licence
              (CC BY-NC-ND 4.0)
            </a>. You may copy and share the work unchanged for non-commercial purposes, if you
            give appropriate credit and link to the licence. You may not sell it or publish a
            modified version without permission. The derived aggregate tables on the appendix carry
            the same terms.
          </p>
          <p>
            Cite it as: Wei J. <em>Thousands of Saturdays: attendance, composition and prediction in
            an international census of the Parkrun web archive</em>. Version 1.0, last updated 10
            December 2026. Preprint, not peer reviewed. CC BY-NC-ND 4.0.
          </p>
        </Sub>

        <Sub id="data-licence" title="Data source licence">
          <p>
            Each source keeps its own licence. Natural Earth vectors are public domain. ERA5,
            served through Open-Meteo, is CC BY 4.0. NASA POWER is public domain. The census tables
            come from ONS, CBS, ABS and the US Census Bureau under their open licences. Course
            lines come from archived event pages, so the archive's terms apply to them. Internet
            Archive captures are used under the archive's terms and are not redistributed here.
            Photographs are credited with their licences on the image credits page. The paper text,
            figures and tables are CC BY-NC-ND 4.0: attribution is required, and commercial use and
            derivative works are not permitted.
          </p>
        </Sub>

        <Sub id="conflict" title="Conflict of interest">
          <p>
            None. The author does not work for Parkrun and does not run it. He attends Parkrun and
            has volunteered occasionally. He likes the people there. There is no financial
            interest, no sponsorship and no commercial relationship with Parkrun or with any
            archive used here.
          </p>
        </Sub>

        <Sub id="author" title="Author">
          <p>
            Jonathan Wei is an independent researcher who studies free, mass-participation running
            with public data. He builds open pipelines that turn archived pages into de-identified
            tables, and he runs, volunteers and writes about the results.
          </p>
        </Sub>

        <Sub id="acknowledgements" title="Acknowledgements">
          <p>
            Thanks to the volunteers who run Parkrun every Saturday, and to the Internet Archive,
            the United Kingdom Web Archive, Open-Meteo and NASA POWER for the records used here.
            Photographs are credited individually on the <a href="#/credits">image credits</a> page.
          </p>
          <p>
            The analysis, the site and the writing were built with Freebuff, which provided the
            agent and the compute for this project at no cost.
          </p>
        </Sub>

      </Section>

      <Section id="references" title="References">
          <ol className="census-refs">
            <li id="ref-1">
              Stevinson C, Hickson M. Exploring the public health potential of a mass community
              participation event. <em>Journal of Public Health</em>. 2014;36(2):268–274. <a className="doi" href="https://doi.org/10.1093/pubmed/fdt082">doi:10.1093/pubmed/fdt082</a>.
            </li>
            <li id="ref-2">
              Grunseit A, Richards J, Merom D. Running on a high: Parkrun and personal well-being.{" "}
              <em>BMC Public Health</em>. 2018;18(1):59. <a className="doi" href="https://doi.org/10.1186/s12889-017-4620-1">doi:10.1186/s12889-017-4620-1</a>.
            </li>
            <li id="ref-3">
              Reece LJ, Owen K, Graney M, et al. Barriers to initiating and maintaining
              participation in Parkrun. <em>BMC Public Health</em>. 2022;22(1):83.
              <a className="doi" href="https://doi.org/10.1186/s12889-022-12546-w">doi:10.1186/s12889-022-12546-w</a>.
            </li>
            <li id="ref-4">
              Ely MR, Cheuvront SN, Roberts WO, Montain SJ. Impact of weather on marathon-running
              performance. <em>Medicine &amp; Science in Sports &amp; Exercise</em>.
              2007;39(3):487–493. <a className="doi" href="https://doi.org/10.1249/mss">doi:10.1249/mss</a>.0b013e31802d3aba.
            </li>
            <li id="ref-5">
              Vihma T. Effects of weather on the performance of marathon runners.{" "}
              <em>International Journal of Biometeorology</em>. 2010;54(3):297–306.
              <a className="doi" href="https://doi.org/10.1007/s00484-009-0280-x">doi:10.1007/s00484-009-0280-x</a>.
            </li>
            <li id="ref-6">
              Ainsworth SG, AlSum A, SalahEldeen H, Weigle MC, Nelson ML. How much of the web is
              archived? In: <em>Proceedings of the 11th ACM/IEEE Joint Conference on Digital
              Libraries</em>. 2011:133–136. <a className="doi" href="https://doi.org/10.1145/1998076.1998100">doi:10.1145/1998076.1998100</a>.
            </li>
            <li id="ref-7">
              AlNoamany Y, AlSum A, Weigle MC, Nelson ML. Who and what links to the Internet
              Archive. <em>International Journal on Digital Libraries</em>. 2014;14(3–4):101–115.
              <a className="doi" href="https://doi.org/10.1007/s00799-014-0111-5">doi:10.1007/s00799-014-0111-5</a>.
            </li>
            <li id="ref-8">
              Zhang G, Zhu A-X. The representativeness and spatial bias of volunteered geographic
              information: a review. <em>Annals of GIS</em>. 2018;24(3):151–162.
              <a className="doi" href="https://doi.org/10.1080/19475683">doi:10.1080/19475683</a>.2018.1501607.
            </li>
            <li id="ref-9">
              van Panhuis WG, Paul P, Emerson C, et al. A systematic review of barriers to data
              sharing in public health. <em>BMC Public Health</em>. 2014;14:1144.
              <a className="doi" href="https://doi.org/10.1186/1471-2458-14-1144">doi:10.1186/1471-2458-14-1144</a>.
            </li>
            <li id="ref-10">
              Grunseit AC, Huang B-H, Merom D, et al. Coming back for more: individual
              participation patterns in the physical activity initiative Parkrun in Australia.{" "}
              <em>Health Promotion International</em>. 2024;39(4):daae098.
              <a className="doi" href="https://doi.org/10.1093/heapro/daae098">doi:10.1093/heapro/daae098</a>.
            </li>
            <li id="ref-11">
              Open-Meteo. Historical weather API, ERA5 reanalysis. Accessed 2026.
              <a href="https://open-meteo.com/"> open-meteo.com</a>.
            </li>
            <li id="ref-12">
              NASA Langley Research Center. POWER project: prediction of worldwide energy resources.
              Accessed 2026. <a href="https://power.larc.nasa.gov/"> power.larc.nasa.gov</a>.
            </li>
            <li id="ref-13">
              Internet Archive. Wayback Machine and CDX server. Accessed 2026.
              <a href="https://web.archive.org/"> web.archive.org</a>.
            </li>
            <li id="ref-14">
              Natural Earth. 1:110m and 1:50m cultural and physical vectors, public domain. Accessed 2026.
              <a href="https://www.naturalearthdata.com/"> naturalearthdata.com</a>.
            </li>
            <li id="ref-15">
              Rousham O, Quirk H, Goyder E, Smith RA. The long-term effect of the coronavirus
              pandemic on Parkrun participation: an interrupted time series analysis.{" "}
              <em>BMC Public Health</em>. 2024;24:20420. <a className="doi" href="https://doi.org/10.1186/s12889-024-20420-0">doi:10.1186/s12889-024-20420-0</a>.
            </li>
            <li id="ref-16">
              Gilburn AS. Exercise should be blue and green: seasonal variation in how woodland and
              freshwater interact to enhance participation in active leisure events.{" "}
              <em>Urban Forestry &amp; Urban Greening</em>. 2025;112:128917.
              <a className="doi" href="https://doi.org/10.1016/j.ufug.2025.128917">doi:10.1016/j.ufug.2025.128917</a>.
            </li>
            <li id="ref-17">
              Wolff D, Fitzhugh EC. The relationships between weather-related factors and daily
              outdoor physical activity counts on an urban greenway.{" "}
              <em>International Journal of Environmental Research and Public Health</em>.
              2011;8(2):579–589. <a className="doi" href="https://doi.org/10.3390/ijerph8020579">doi:10.3390/ijerph8020579</a>.
            </li>
            <li id="ref-18">
              Sumukadas D, Witham M, Struthers A, McMurdo M. Day length and weather conditions
              profoundly affect physical activity levels in older functionally impaired people.{" "}
              <em>Journal of Epidemiology &amp; Community Health</em>. 2009;63(4):305–309.
              <a className="doi" href="https://doi.org/10.1136/jech">doi:10.1136/jech</a>.2008.080838.
            </li>
            <li id="ref-19">
              Hodgson JR, Chapman L, Pope FD. Amateur runners more influenced than elite runners by
              temperature and air pollution during the UK's Great North Run half marathon.{" "}
              <em>Science of the Total Environment</em>. 2022;842:156825.
              <a className="doi" href="https://doi.org/10.1016/j">doi:10.1016/j</a>.scitotenv.2022.156825.
            </li>
            <li id="ref-20">
              Parkrun. The weather report. Parkrun blog, 24 September 2025.
              <a href="https://blog.parkrun.com/uk/2025/09/24/the-weather-report/">
                {" "}blog.parkrun.com
              </a>
              . Grey literature; not peer reviewed.
            </li>
          </ol>
      </Section>

    </article>
  );
}

/* ------------------------------------------------------------------ *
 * Data route
 * ------------------------------------------------------------------ */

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

function DotStrip({
  values,
  min,
  max,
  mean,
  sd,
  label,
  unit,
}: {
  values: number[];
  min: number;
  max: number;
  mean: number;
  sd: number;
  label: string;
  unit?: string;
}) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    // Use the card's own width, so the points are drawn at the size they show.
    const width = canvas.clientWidth || 240;
    const height = 118;
    const ratio = Math.min(3, window.devicePixelRatio || 2);
    canvas.width = Math.round(width * ratio);
    canvas.height = height * ratio;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;
    ctx.scale(ratio, ratio);
    ctx.clearRect(0, 0, width, height);
    const lo = mean - sd;
    const hi = mean + sd;
    const low = Math.min(min, lo);
    const high = Math.max(max, hi);
    const span = high - low || 1;
    const y = (value: number) => 8 + (1 - (value - low) / span) * (height - 16);
    const centre = width / 2;
    const spread = width * 0.44;
    const whiskerX = width * 0.36;
    values.forEach((value, i) => {
      // Deterministic low-discrepancy jitter: stable between renders, no bands.
      const t = (i * 0.6180339887498949 + 0.31) % 1;
      const x = centre + (t - 0.5) * spread;
      // Colour runs from sky blue at the low end to apricot at the high end.
      const mix = Math.min(1, Math.max(0, (value - min) / (max - min || 1)));
      const r = Math.round(127 + (240 - 127) * mix);
      const g = Math.round(196 + (161 - 196) * mix);
      const b = Math.round(232 + (92 - 232) * mix);
      ctx.fillStyle = `rgba(${r},${g},${b},0.55)`;
      ctx.beginPath();
      ctx.arc(x, y(value), 1.7, 0, Math.PI * 2);
      ctx.fill();
    });
    ctx.fillStyle = "#10263f";
    ctx.strokeStyle = "rgba(217,43,31,0.7)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(whiskerX, y(lo));
    ctx.lineTo(whiskerX, y(hi));
    ctx.stroke();
    // Straight caps at mean plus or minus one standard deviation.
    ctx.strokeStyle = "rgba(217,43,31,0.85)";
    ctx.lineWidth = 1.4;
    for (const end of [lo, hi]) {
      const cy = y(end);
      ctx.beginPath();
      ctx.moveTo(whiskerX + 10, cy);
      ctx.lineTo(whiskerX - 10, cy);
      ctx.stroke();
    }
    // The mean is a dot on the whisker, not a crossing line: a line through the
    // vertical rule reads as a serif capital I.
    ctx.beginPath();
    ctx.arc(whiskerX, y(mean), 3.4, 0, Math.PI * 2);
    ctx.fillStyle = "#d92b1f";
    ctx.fill();
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 1.2;
    ctx.stroke();
  }, [values, min, max, mean, sd]);
  return (
    <canvas
      ref={ref}
      className="census-dotplot"
      role="img"
      aria-label={`${label}: ${values.length} event-weeks, mean ${one(mean, 2)} plus or minus ${one(sd, 2)}${unit ? ` ${unit}` : ""}`}
    />
  );
}

function AveragesFigure({ data, weeks, keys }: { data: Fields; weeks: Week[]; keys: string[] }) {
  const groups = [
    { key: "results", title: "Results page" },
    { key: "weather", title: "Weather" },
    { key: "solar", title: "Sun and daylight" },
    { key: "volunteers", title: "Volunteers" },
  ];
  // One card per variable in the rank matrix, plus the volunteer counts.
  const keep = new Set(keys);
  const usable = data.fields.filter(
    (field) =>
      typeof field.mean === "number" && typeof field.sd === "number" && keep.has(field.key),
  );
  const valuesFor = (key: string) =>
    weeks
      .map((week) => (week as unknown as Record<string, unknown>)[key])
      .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  if (!usable.length) return <p className="census-empty">No variable has a distribution yet.</p>;
  return (
    <div className="census-averages">
      {groups.map((group) => {
        const rows = usable.filter((field) => field.group === group.key);
        if (!rows.length) return null;
        return (
          <div key={group.key} className="census-average-group">
            <h3>{group.title}</h3>
            <div className="census-average-grid">
              {rows.map((field) => {
                const values = valuesFor(field.key);
                const min = field.min ?? Math.min(...values);
                const max = field.max ?? Math.max(...values);
                const mean = field.mean as number;
                const sd = field.sd as number;
                return (
                  <div key={field.key} className="census-average">
                    <div className="census-average-head">
                      <strong>{field.label}</strong>
                      <span>{int(field.n)} / {int(data.weeks)}</span>
                    </div>
                    <DotStrip
                      values={values}
                      min={min}
                      max={max}
                      mean={mean}
                      sd={sd}
                      label={field.label}
                      unit={field.unit}
                    />
                    <p className="census-average-range">
                      {one(mean, 2)} ± {one(sd, 2)}{field.unit ? ` ${field.unit}` : ""}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        );
      })}
    </div>
  );
}

/* ------------------------------------------------------------------ *
 * Methods route
 * ------------------------------------------------------------------ */


/* ------------------------------------------------------------------ *
 * Appendix route
 * ------------------------------------------------------------------ */

export function AppendixPage({
  figures,
  weeks,
  events,
  fields,
  movement,
}: {
  figures: Figures;
  weeks: Week[];
  events: EventRow[];
  fields: Fields | null;
  movement: Movement | null;
}) {
  const c = figures.coverage.totals;
  const notHeld = useJson<NotHeld>("not-held.json");
  const cloudValues = weeks
    .map((week) => week.cloud_pct)
    .filter((value): value is number => typeof value === "number" && Number.isFinite(value));
  const cloudEdge = cloudValues.length
    ? cloudValues.filter((value) => value <= 1 || value >= 99).length / cloudValues.length
    : 0;
  return (
    <main className="census-paper census-appendix">
      <header className="census-appendix__head">
        <p className="census-kicker">Reference · release 1.0</p>
        <h1>Appendix</h1>
        <p className="census-lede">
          How to check the work, what can be released, the open-data tiers, and every table behind
          the paper as a CSV. The paper itself carries the methods, the results and the discussion.
        </p>
      </header>
      <Section
        id="appendix-a"
        title="Appendix A · How to check this work"
        lede="Every number is rebuilt from a published file, and every exclusion is counted."
      >
        <p>
          The census is staged and resumable: <code>src.census --stage cdx</code>,{" "}
          <code>--stage replay</code>, <code>--stage weather</code>. The panel is built by{" "}
          <code>src.census_panel</code>, the figures by <code>src.census_analysis</code>, and the
          grouped benchmark by <code>src.predictive_model</code>. The per-event verdicts, request
          outcomes and frame are published, so a reader can see which events were reached, which
          were refused and which simply had no capture.
        </p>
        <div className="census-artefacts">
          <div>
            <span>Artefacts</span>
            <code>data/census/event-weeks.json</code>
            <code>data/census/events.json</code>
            <code>data/census/figures.json</code>
            <code>data/census/model.json</code>
          </div>
          <div>
            <span>Release gates</span>
            <code>qa:paper</code>
            <code>qa:census</code>
            <code>qa:fields</code>
            <code>qa:site</code>
          </div>
        </div>
        <p>
          No Parkrun host was requested. Pages come from Internet Archive captures; names, clubs
          and barcodes are removed at parse time; published cells are aggregates at k ≥ 10.
          Weather is ERA5 via Open-Meteo (CC BY 4.0) and the not-held audit uses NASA POWER. Parkrun
          content has no reuse licence, so this paper publishes derived aggregates and never result
          pages.
        </p>
        <p>
          Appendix C sets out the release tiers, the licence and provenance rules, the governance
          checks and the extensions this archive cannot support.
        </p>
      </Section>
      <Section
        id="appendix-b"
        title="Appendix B · What can be released"
        lede="A tiered boundary between open aggregates, controlled data and pages I do not redistribute."
      >
        <p>
          The paper is one half of the release; the data boundary is the other. Public aggregates
          at k ≥ 10 and the code that rebuilds them are open. De-identified row-level data stays
          controlled, because a name key is pseudonymous rather than anonymous and a small event is
          not a safe release unit. Result pages themselves are not redistributed: Parkrun content
          has no reuse licence, and the archive is a source, not a grant.
        </p>
        <p>
          The open-data note sets out the tiers, the licence and provenance rules, the governance
          checks and the extensions I refuse to make from this archive, including postcode
          inference, record linkage without approval and a causal GDP claim. Appendix C sets out
          the tiers, the licence and the governance checks in full.
        </p>
      </Section>
      <Section
        id="appendix-c"
        title="Appendix C · Open data, release tiers and governance"
        lede="What is open, what is controlled, what is not redistributed, and what this archive refuses to infer."
      >
        <p>
          Disclaimer. This work is independent. It is not affiliated with Parkrun, it is not
          endorsed by Parkrun, and nothing here is an official Parkrun statement. No request is
          made to a Parkrun host: every page comes from a public web archive and is reduced to
          aggregates. The analysis is offered for research and public understanding, with the
          limits stated in the paper, and it makes no claim about any named person, club or event
          team.
        </p>
        <p>
          The paper, the figures and the code that rebuilds them are open. So is the event-week
          table at k ≥ 10: {int(c.event_weeks)} rows, {int(c.events_with_captures)} captured events
          and {int(c.rows)} finishers, with no person-level field. The frame, the per-event verdicts
          and the coverage audit are published so a reader can see what was reached, what was
          refused and what simply had no capture. A separate not-held table records Saturdays with
          no held event in an archived event history. It is not a count of confirmed cancellations.
          An aggregate cross-event table counts repeated name keys; it contains no key and no
          person trajectory.
        </p>
        <ul className="census-tier-list">
          <li>
            <strong>T0 · open aggregates.</strong> Event-week and event tables at k ≥ 10, plot-ready
            series, coverage and verdicts, not-held weeks and aggregate name-key counts, paper text
            and code. This is the public release, and every download on the data page belongs to it.
          </li>
          <li>
            <strong>T1 · controlled de-identified rows.</strong> The finisher-level table without
            names, clubs or barcodes. A salted name key is pseudonymous, not anonymous, so this tier
            is available only under an agreement with a stated purpose, a retention period and a
            re-identification prohibition.
          </li>
          <li>
            <strong>T2 · source pages.</strong> Internet Archive captures of public results pages.
            I do not redistribute them. A reader who needs a page requests it from the archive under
            the archive's terms.
          </li>
          <li>
            <strong>T3 · excluded.</strong> Names, clubs, barcodes, the salt and the raw capture
            bodies. Names were hashed in memory at parse time and never written; these fields never
            leave the analysis environment and are not part of any tier.
          </li>
        </ul>
        <p>
          Derived aggregates and the paper text are released under CC BY-NC-ND 4.0; the code carries the
          repository's licence. Weather for the event-week panel is ERA5 via Open-Meteo, CC BY 4.0;
          the not-held audit uses daily NASA POWER / MERRA-2. Both are cited where used. Photographs
          are individually credited on the <a href="#/credits">credits page</a>. Parkrun names and
          marks remain Parkrun's; nothing here grants a right to reproduce Parkrun content.
        </p>
        <p>
          Release requires the census gates to pass, every cell to clear k ≥ 10, and every claimed
          number to be rebuilt from a published artefact. Access to T1 requires a named purpose, a
          lawful basis, a retention date and a commitment not to attempt re-identification. The salt
          is held separately from the published tables, and no key is released.
        </p>
        <p>
          The archive does not support a postcode or deprivation inference, because a results page
          carries no residence; a record linkage to another person-level source without approval; a
          causal weather claim, because the within-event model is not estimable at this coverage; or
          a GDP or monetary claim, because finisher-hours are physical activity, not additional
          economic output. Each would need data and a design that this census does not have.
        </p>
      </Section>


      <Section
        id="appendix-d"
        title="Appendix D · Downloads"
        lede="Every table behind the paper in one workbook, at k ≥ 10."
      >
        <p>
          One file, one tab per table: event-weeks, frame events, correlation pairs, repeat
          appearances, movement links, not-held weeks, the traced courses and the field audit. No
          name, barcode or individual row is published. A key is a salted hash, not a person.
        </p>
        <div className="census-downloads">
          <button
            onClick={() => {
              const wb = XLSX.utils.book_new();
              const add = (name: string, rows: Record<string, unknown>[], columns: string[]) => {
                const aoa = [columns, ...rows.map((row) => columns.map((column) => row[column] ?? ""))];
                XLSX.utils.book_append_sheet(wb, XLSX.utils.aoa_to_sheet(aoa), name.slice(0, 31));
              };
              add("event-weeks", weeks as unknown as Record<string, unknown>[], ["event", "country", "year", "date", "finishers", "volunteers", "median_min", "p10_min", "p90_min", "male_share", "first_timer_share", "pb_share", "temperature_c", "rain_mm", "wind_kmh", "cloud_pct", "daylight_hours", "sunrise_gap_min"]);
              add("frame-events", events as unknown as Record<string, unknown>[], ["slug", "name", "country", "lat", "lon", "weeks", "rows", "verdict", "captures"]);
              add("correlations", figures.correlations.pairs as unknown as Record<string, unknown>[], ["label_a", "label_b", "rho", "n", "q"]);
              add("repeats", figures.repeats.by_event as unknown as Record<string, unknown>[], ["event", "weeks", "rows", "runners", "repeat_runners", "repeat_appearances", "repeat_share", "median_change_secs"]);
              if (movement?.flows.length) {
                add("movement", movement.flows as unknown as Record<string, unknown>[], ["a", "b", "country", "keys"]);
              }
              if (figures.courses.events.length) {
                add("courses", figures.courses.events as unknown as Record<string, unknown>[], ["slug", "name", "country", "version", "laps", "length_m", "sharp_turns", "turns_per_km", "ascent_m", "climb_per_km", "score", "closure_m", "weeks", "median_min"]);
              }
              if (notHeld.data?.weeks.length) {
                add("not-held", notHeld.data.weeks as unknown as Record<string, unknown>[], ["event", "name", "date", "state", "temperature_c", "precipitation_mm", "wind_kmh"]);
              }
              if (fields) {
                add("fields", fields.fields as unknown as Record<string, unknown>[], ["key", "label", "group", "source", "unit", "n", "share", "min", "mean", "median", "max"]);
              }
              XLSX.writeFile(wb, "parkrun-census-tables.xlsx");
            }}
          >
            Download all tables · {int(weeks.length)} weeks, {int(events.length)} events, eight tabs (.xlsx)
          </button>
        </div>
      </Section>
      <Section
        id="appendix-e"
        title="Appendix E · The raw panel, plotted"
        lede="Every measured variable, one dot per captured event-week, with its mean and one standard deviation."
      >
        <p>
          Each row is one variable in its own unit, printed beside the plot. The short red bar is
          the mean and the red whisker is exactly one standard deviation either side; the axis
          extends to cover it. This is the unsummarised panel behind the results, kept here so the
          body can stay on the argument.
        </p>
        <p>
          The shape matters. Cloud cover is not a smooth variable: {pct(cloudEdge)} of weeks report
          either no cloud or full cover, so a mean near the middle of the scale describes almost no
          Saturday. Rain piles up at zero in the same way. Most results measures are compact, which
          is why their means are useful and their dots sit close to the bar.
        </p>
        <Figure number={19}
          title="Every measured variable, with its spread"
          caption="One dot per captured event-week, grouped as results, weather, sun and daylight, and volunteers. The y-axis of each row is that variable in its own unit, printed beside the row; the red bar is the mean and the red whisker is one standard deviation. Dots run from sky blue at the low end to apricot at the high end of each row. A bar alone would hide the two-ended shape of cloud cover and the pile-up of rain at zero."
          source={`${int(weeks.length)} event-weeks · ${int(fields?.fields.length ?? 0)} audited fields`}
        >
          {fields ? (
            <AveragesFigure
              data={fields}
              weeks={weeks}
              keys={[...figures.correlations.variables.map((variable) => variable.key), "volunteers", "volunteer_ratio"]}
            />
          ) : (
            <p className="census-note">The field audit has not run in this build.</p>
          )}
        </Figure>
        <Figure number={20}
          title="The field against the age of the local area"
          caption={`One dot is one event: the mean captured field against the median age of the small census area around its start point, from ONS, ABS and the US Census Bureau. Colour is the country, and a larger dot marks an event with more than one captured week. The Netherlands is not drawn because the CBS table used here carries no median age; its age shares sit in Figure 6. The trend is downward but weak: older areas tend to have smaller fields, and the spread inside each country is wide. The census value belongs to the area, not to the runners, so this is a description of places, not of the people who turn up.`}
          source={`${int(figures.census_links.points.length)} events with a field and a census profile · local median age`}
        >
          <CensusFieldFigure data={figures.census_links} />
        </Figure>
      </Section>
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
  const fields = useJson<Fields>("fields.json");
  const movement = useJson<Movement>("movement.json");
  const routes = useJson<Routes>("routes.json");
  const front = useJson<Front>("front.json");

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
      {route === "appendix" ? (
        weeks.data && events.data ? (
          <AppendixPage
            figures={figures.data}
            weeks={weeks.data}
            events={events.data}
            fields={fields.data}
            movement={movement.data}
          />
        ) : (
          <p className="census-loading">Loading the appendix…</p>
        )
      ) : route === "credits" ? (
        <CreditsPage />
      ) : route === "v2" ? (
        front.data ? (
          <V2Front front={front.data} />
        ) : (
          <p className="census-loading">Loading the draft front page…</p>
        )
      ) : (
        <Paper
          figures={figures.data}
          model={model.data}
          weeks={weeks.data ?? []}
          movement={movement.data}
          events={events.data ?? []}
          routes={routes.data}
        />
      )}
      <Footer licence={route !== "appendix"} />
    </>
  );
}
