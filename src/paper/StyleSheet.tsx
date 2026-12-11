/**
 * The design sheet: palette, type scale, spacing, one example of each kind of
 * figure, one table, one interactive card. Content is the current build, so the
 * sheet can be reviewed before the final data arrives.
 */
import { useState, type ReactNode } from "react";
import { WORLD_PATH, WORLD_VIEWBOX } from "../data/world";
import { Dot, LineMark, PanelLetter, Plot, colour, diverging, numberOf, oneDecimal } from "../../figures/style";

type Month = {
  month: number;
  weeks: number;
  median_min: number | null;
  temperature_c: number | null;
};

type CensusPoint = {
  slug: string;
  country: string;
  field: number;
  median_age: number | null;
  weeks: number;
};

type MapPoint = {
  slug: string;
  country: string;
  lat: number;
  lon: number;
  weeks: number;
};

type Correlation = {
  variables: { key: string; label?: string }[];
  rho: (number | null)[][];
  q: (number | null)[][];
};

export type SheetFigures = {
  months: Month[];
  census_links: { points: CensusPoint[] };
  map: MapPoint[];
  correlations: Correlation;
};

const MONTH = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];

const FAMILIES = [
  { key: "weather", label: "Weather", use: "Temperature, rain, wind, humidity" },
  { key: "course", label: "Course", use: "Climb, turns, surface" },
  { key: "place", label: "Place", use: "Population, age, income" },
  { key: "light", label: "Light", use: "Daylight, sunrise gap, DST" },
  { key: "people", label: "People", use: "Field composition" },
  { key: "programme", label: "Programme", use: "Cancellations, new events" },
] as const;

const PALETTE = [
  { name: "Ground", token: "var(--p3-ground)", use: "Page" },
  { name: "Panel", token: "var(--p3-panel)", use: "Abstract, callout" },
  { name: "Ink", token: "var(--p3-ink)", use: "Body text" },
  { name: "Ink 2", token: "var(--p3-ink-2)", use: "Secondary text" },
  { name: "Rule", token: "var(--p3-rule)", use: "Rules, gridlines" },
  { name: "Accent", token: "var(--p3-accent)", use: "Marks, live control" },
  { name: "Delft", token: "var(--p3-deep)", use: "Accent text, footer" },
];

function FigureFrame({
  number,
  title,
  caption,
  foot,
  children,
}: {
  number: string;
  title: string;
  caption: string;
  foot: string;
  children: ReactNode;
}) {
  return (
    <figure className="p3-figure">
      <p className="p3-kicker">Figure {number}</p>
      <h3 className="p3-figure__title">{title}</h3>
      <div className="p3-figure__body">{children}</div>
      <figcaption className="p3-caption">
        {caption}
        <div className="p3-caption__foot">{foot}</div>
      </figcaption>
      <div className="p3-figure__links">
        <a href="#/style">Download SVG</a>
        <a href="#/style">Download PNG</a>
        <a href="#/style">Download data</a>
      </div>
    </figure>
  );
}

function MonthLine({ months, measure }: { months: Month[]; measure: "time" | "weeks" }) {
  const rows = months.filter((m) => m.median_min !== null);
  if (rows.length === 0) return <p className="p3-p">No monthly rows in this build.</p>;
  const isTime = measure === "time";
  const values = rows.map((m) => (isTime ? (m.median_min as number) : m.weeks));
  const low = Math.min(...values);
  const high = Math.max(...values);
  const pad = (high - low) * 0.15 || 1;
  return (
    <Plot
      x={[1, 12]}
      y={[low - pad, high + pad]}
      xLabel="Month"
      yLabel={isTime ? "Median finish time (minutes)" : "Weeks captured"}
      xTicks={6}
      yTicks={4}
      xFormat={(value) => MONTH[Math.round(value) - 1] ?? String(value)}
      yFormat={(value) => (isTime ? oneDecimal(value) : numberOf(value))}
      label={
        isTime
          ? "Median finish time by month, example line chart"
          : "Weeks captured by month, example line chart"
      }
    >
      {({ sx, sy }) => (
        <LineMark
          family={isTime ? "weather" : "programme"}
          points={rows.map((m) => [m.month, isTime ? (m.median_min as number) : m.weeks])}
          sx={sx}
          sy={sy}
        />
      )}
    </Plot>
  );
}

function Scatter({ points }: { points: CensusPoint[] }) {
  const rows = points.filter((p) => typeof p.median_age === "number" && p.field > 0);
  const ages = rows.map((p) => p.median_age as number);
  const fields = rows.map((p) => p.field);
  if (rows.length === 0) return <p className="p3-p">No linked points in this build.</p>;
  return (
    <Plot
      x={[Math.min(...ages) - 2, Math.max(...ages) + 2]}
      y={[0, Math.max(...fields) * 1.05]}
      xLabel="Median age of the local area (years)"
      yLabel="Mean field (finishers per Saturday)"
      xTicks={5}
      yTicks={4}
      label="Mean field against the median age of the local area, example scatter plot"
    >
      {({ sx, sy }) => (
        <>
          {rows.map((p) => (
            <Dot
              key={p.slug}
              cx={sx(p.median_age as number)}
              cy={sy(p.field)}
              family="place"
              opacity={0.55}
            />
          ))}
        </>
      )}
    </Plot>
  );
}

function Map({ points }: { points: MapPoint[] }) {
  const shown = points.filter((p) => Number.isFinite(p.lat) && Number.isFinite(p.lon)).slice(0, 900);
  return (
    <svg
      className="p3-plot"
      viewBox={WORLD_VIEWBOX}
      role="img"
      aria-label="World map of sampled parkrun events, example map figure"
    >
      <path d={WORLD_PATH} fill="var(--p3-panel)" stroke="var(--p3-rule)" strokeWidth={0.3} />
      {shown.map((p) => (
        <circle
          key={p.slug}
          cx={p.lon + 180}
          cy={80 - p.lat}
          r={0.35 + Math.min(1.4, Math.sqrt(p.weeks) * 0.12)}
          fill={colour("weather")}
          fillOpacity={0.55}
        />
      ))}
    </svg>
  );
}

function SmallMultiples({ months }: { months: Month[] }) {
  const rows = months.filter((m) => m.median_min !== null);
  const panels: { key: string; title: string; family: "weather" | "light" | "programme"; values: number[] }[] = [
    {
      key: "time",
      title: "Finish time",
      family: "weather",
      values: rows.map((m) => m.median_min as number),
    },
    {
      key: "temp",
      title: "Temperature",
      family: "weather",
      values: rows.map((m) => m.temperature_c ?? 0),
    },
    {
      key: "weeks",
      title: "Weeks",
      family: "programme",
      values: rows.map((m) => m.weeks),
    },
  ];
  return (
    <div style={{ display: "grid", gap: "var(--p3-4)" }}>
      {panels.map((panel, index) => {
        const low = Math.min(...panel.values);
        const high = Math.max(...panel.values);
        const pad = (high - low) * 0.15 || 1;
        return (
          <div key={panel.key} style={{ position: "relative" }}>
            <PanelLetter letter={String.fromCharCode(97 + index)} />
            <p className="p3-kicker">{panel.title}</p>
            <Plot
              x={[1, 12]}
              y={[low - pad, high + pad]}
              height={190}
              xLabel="Month"
              yLabel={panel.title}
              xTicks={6}
              yTicks={3}
              xFormat={(value) => MONTH[Math.round(value) - 1] ?? String(value)}
              yFormat={(value) => oneDecimal(value)}
              label={`${panel.title} by month, panel ${String.fromCharCode(97 + index)}`}
            >
              {({ sx, sy }) => (
                <LineMark
                  family={panel.family}
                  points={rows.map((m, i) => [m.month, panel.values[i]])}
                  sx={sx}
                  sy={sy}
                />
              )}
            </Plot>
          </div>
        );
      })}
    </div>
  );
}

function EffectGrid({ correlations }: { correlations: Correlation }) {
  const wanted = ["temperature_c", "rain_mm", "wind_kmh", "median_min", "finishers", "male_share", "course_score", "area_median_age"];
  const index = wanted.map((key) => correlations.variables.findIndex((v) => v.key === key));
  if (index.some((i) => i < 0)) return <p className="p3-p">The effect grid needs all eight variables.</p>;
  const cell = 26;
  const gap = 4;
  const left = 96;
  const size = left + wanted.length * (cell + gap);
  const height = wanted.length * (cell + gap) + 28;
  const values = index.flatMap((i) => index.map((j) => correlations.rho[i][j] ?? 0));
  const limit = Math.max(...values.map(Math.abs), 0.1);
  return (
    <svg className="p3-plot" viewBox={`0 0 ${size} ${height}`} role="img" aria-label="Effect grid of correlations, example">
      {wanted.map((label, row) => (
        <text key={`r-${label}`} className="p3-tick" x={0} y={28 + row * (cell + gap) + cell / 2}>
          {label.replace(/_/g, " ")}
        </text>
      ))}
      {index.map((i, row) =>
        index.map((j, col) => {
          const value = correlations.rho[i][j] ?? 0;
          const q = correlations.q[i][j];
          const x = left + col * (cell + gap);
          const y = 18 + row * (cell + gap);
          return (
            <g key={`${i}-${j}`}>
              <rect
                x={x}
                y={y}
                width={cell}
                height={cell}
                rx={2}
                fill={row === col ? "var(--p3-rule)" : diverging(value, limit)}
              />
              {q !== null && q < 0.05 && row !== col ? (
                <rect
                  x={x}
                  y={y}
                  width={cell}
                  height={cell}
                  rx={2}
                  fill="none"
                  stroke="var(--p3-ink)"
                  strokeWidth={1.5}
                />
              ) : null}
              <text
                x={x + cell / 2}
                y={y + cell / 2 + 4}
                textAnchor="middle"
                className="p3-tick"
                fill={Math.abs(value) > limit * 0.55 ? "var(--p3-on-deep)" : "var(--p3-ink)"}
              >
                {value.toFixed(2)}
              </text>
            </g>
          );
        }),
      )}
    </svg>
  );
}

function Interactive({ months }: { months: Month[] }) {
  const [measure, setMeasure] = useState<"time" | "weeks">("time");
  return (
    <div className="p3-card">
      <p className="p3-kicker">Figure 5 · sample interactive</p>
      <h3 className="p3-figure__title">Does the field change with the month?</h3>
      <p className="p3-p" style={{ fontSize: "var(--p3-text-sm)" }}>
        Choose a measure. The same colours, axes and type as the printed figure.
      </p>
      <div className="p3-controls">
        <button
          type="button"
          className="p3-pill"
          aria-pressed={measure === "time"}
          onClick={() => setMeasure("time")}
        >
          Finish time
        </button>
        <button
          type="button"
          className="p3-pill"
          aria-pressed={measure === "weeks"}
          onClick={() => setMeasure("weeks")}
        >
          Weeks
        </button>
        <button type="button" className="p3-controls__reset" onClick={() => setMeasure("time")}>
          Reset
        </button>
      </div>
      <MonthLine months={months} measure={measure} />
    </div>
  );
}

export function StyleSheet({ figures }: { figures: SheetFigures }) {
  const months = figures.months ?? [];
  const points = figures.census_links?.points ?? [];
  return (
    <div className="p3">
      <header className="p3-masthead">
        <div className="p3-grid">
          <div className="p3-main">
            <p className="p3-kicker">Design sheet · for sign-off</p>
            <h1 className="p3-title">One page for the look of the paper</h1>
            <p className="p3-standfirst">
              Palette, type, spacing, one example of each kind of figure, one table and one
              interactive card. Colours and type come from the house style; the spacing, grid and
              figure rules come from the design brief.
            </p>
          </div>
        </div>
      </header>

      <div className="p3-grid">
        <article className="p3-main">
          <section className="p3-section">
            <h2 className="p3-h2">
              <span>1</span>Palette
            </h2>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(4, minmax(0, 1fr))", gap: "var(--p3-3)" }}>
              {PALETTE.map((swatch) => (
                <div className="p3-swatch" key={swatch.name}>
                  <div className="p3-swatch__chip" style={{ background: swatch.token }} />
                  <strong style={{ color: "var(--p3-ink)" }}>{swatch.name}</strong>
                  <span>
                    {swatch.token.replace("var(", "").replace(")", "")} · {swatch.use}
                  </span>
                </div>
              ))}
            </div>
            <h3 className="p3-h3">Variable families, fixed order</h3>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(3, minmax(0, 1fr))", gap: "var(--p3-3)" }}>
              {FAMILIES.map((family) => (
                <div className="p3-swatch" key={family.key}>
                  <div className="p3-swatch__chip" style={{ background: colour(family.key) }} />
                  <strong style={{ color: "var(--p3-ink)" }}>{family.label}</strong>
                  <span>{family.use}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="p3-section">
            <h2 className="p3-h2">
              <span>2</span>Type and spacing
            </h2>
            <div className="p3-scale">
              <div>
                <em>48 / 800</em>
                <span className="p3-specimen">Title</span>
              </div>
              <div>
                <em>36 / 700</em>
                <span style={{ fontSize: "var(--p3-text-h1)", fontWeight: 700 }}>Section heading</span>
              </div>
              <div>
                <em>28 / 700</em>
                <span style={{ fontSize: "var(--p3-text-h2)", fontWeight: 700 }}>Subsection</span>
              </div>
              <div>
                <em>18 / 300</em>
                <span>Body text sits at 18 px on a 1.6 line, 65 to 75 characters wide.</span>
              </div>
              <div>
                <em>14 / 400</em>
                <span style={{ fontSize: "var(--p3-text-xs)" }}>Captions, labels and footer sit at 14 px.</span>
              </div>
            </div>
            <p className="p3-p" style={{ marginTop: "var(--p3-4)" }}>
              Spacing uses one scale only: 4, 8, 16, 24, 32, 48, 64 and 96 px. Paragraphs take 16 px
              below, headings 48 above and 16 below, figures 48 above and below.
            </p>
          </section>

          <section className="p3-section">
            <h2 className="p3-h2">
              <span>3</span>Figures
            </h2>
            <FigureFrame
              number="1"
              title="Monthly median finish time"
              caption="Monthly median finish time from the current build. Sample figure: it shows the look, not a result. The line is 2 px, the gridlines sit on the value axis only, and the axis titles carry the units."
              foot={`n = ${months.length} months · level: within-event · source: v1 build, ${dateStamp()}`}
            >
              <MonthLine months={months} measure="time" />
            </FigureFrame>

            <FigureFrame
              number="2"
              title="Field against the age of the local area"
              caption="One dot is one event, coloured by the place family. Sample scatter for the design, not a claim."
              foot={`n = ${points.length} events · level: between-event · source: ONS, ABS and US Census tables`}
            >
              <Scatter points={points} />
            </FigureFrame>

            <FigureFrame
              number="3"
              title="The network on a world map"
              caption="Equal Earth is the house projection; this sample uses the existing equirectangular outline. Points are sized by area, not radius."
              foot={`n = ${figures.map?.length ?? 0} events in the frame · level: between-event · source: event index`}
            >
              <Map points={figures.map ?? []} />
            </FigureFrame>

            <FigureFrame
              number="4"
              title="Three measures by month"
              caption="The same twelve months, three measures, shared axis. Panels share a gutter of 24 px and use one colour key."
              foot={`n = ${months.length} months · level: within-event · source: v1 build`}
            >
              <SmallMultiples months={months} />
            </FigureFrame>

            <FigureFrame
              number="5"
              title="Eight variables on one grid"
              caption="Diverging colour centred exactly on zero, symmetric limits. A ring marks a Benjamini-Hochberg significant cell."
              foot={`n = ${figures.correlations?.variables.length ?? 0} variables · level: mixed, labelled in the paper · source: v1 build`}
            >
              <EffectGrid correlations={figures.correlations} />
            </FigureFrame>

            <Interactive months={months} />
          </section>

          <section className="p3-section">
            <h2 className="p3-h2">
              <span>4</span>Tables
            </h2>
            <div className="p3-table__wrap">
              <table className="p3-table">
                <caption>Booktabs rules only: top, below the header, bottom.</caption>
                <thead>
                  <tr>
                    <th scope="col">Family</th>
                    <th scope="col">Example variable</th>
                    <th scope="col">Level</th>
                    <th scope="col" className="p3-num">
                      Coverage
                    </th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td>Weather</td>
                    <td>Mean temperature</td>
                    <td>Within-event</td>
                    <td className="p3-num">—</td>
                  </tr>
                  <tr>
                    <td>Course</td>
                    <td>Ascent per lap</td>
                    <td>Between-event</td>
                    <td className="p3-num">—</td>
                  </tr>
                  <tr>
                    <td>Place</td>
                    <td>Median age of the area</td>
                    <td>Between-event</td>
                    <td className="p3-num">—</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p className="p3-caption">
              Numbers are right-aligned with tabular figures, units sit in the header, and no cell is
              coloured.
            </p>
          </section>
        </article>
      </div>
      <footer className="p3-footer">
        <div className="p3-grid">
          <div className="p3-main">
            <p>
              <strong>Design sheet</strong> · draft v3 · DINish (SIL OFL), self-hosted ·{" "}
              <a href="#/v2">Return to the draft paper</a>
            </p>
          </div>
        </div>
      </footer>
    </div>
  );
}

function dateStamp() {
  return new Date().toISOString().slice(0, 10);
}

