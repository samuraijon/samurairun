import { useMemo, useState } from "react";
import { Chip, DataTable, Note, Panel, PanelHead, Section, Stat } from "../components/ui";
import { Elevation, Forest, Legend, Scatter, TEAL, WorldMap, ACCENT } from "../components/charts";
import { CDS_WEIGHTS, EVENTS, type EventRow } from "../lib/corpus";
import { courseModel, courseOutline, elevationProfile } from "../lib/models";
import { WORLD_PATH } from "../data/world";
import { fmtClock, fmtInt, fmtP, fmtPct } from "../lib/format";

function mix(a: string, b: string, t: number): string {
  const pa = [1, 3, 5].map((i) => parseInt(a.slice(i, i + 2), 16));
  const pb = [1, 3, 5].map((i) => parseInt(b.slice(i, i + 2), 16));
  const c = pa.map((v, i) => Math.round(v + (pb[i] - v) * Math.max(0, Math.min(1, t))));
  return `rgb(${c[0]},${c[1]},${c[2]})`;
}

export function Terrain() {
  const [selected, setSelected] = useState(0);
  const event = EVENTS[selected];
  const outline = useMemo(() => courseOutline(event), [event]);
  const profile = useMemo(() => elevationProfile(event), [event]);
  const course = courseModel();

  const path = useMemo(
    () =>
      outline
        .map((p, i) => `${i === 0 ? "M" : "L"}${(p.x * 260).toFixed(1)} ${(p.y * 190).toFixed(1)}`)
        .join(""),
    [outline],
  );

  const hardest = useMemo(() => [...EVENTS].sort((a, b) => b.cds - a.cds).slice(0, 8), []);

  const points = useMemo(
    () =>
      EVENTS.map((e: EventRow) => ({
        x: e.cds,
        y: e.meanS / 60,
        label: `${e.name}, ${e.city}`,
        meta: `${e.climb.toFixed(1)} m/km · ${e.topology} · ${e.surface}`,
        color: mix("#2a6a63", "#d92b1f", e.cds / 100),
        r: 2.4 + Math.min(3.4, Math.sqrt(e.attendance) / 14),
      })),
    [],
  );

  const xs = EVENTS.map((e) => e.cds);
  const ys = EVENTS.map((e) => e.meanS / 60);
  const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
  const my = ys.reduce((a, b) => a + b, 0) / ys.length;
  let sxy = 0;
  let sxx = 0;
  let syy = 0;
  for (let i = 0; i < xs.length; i++) {
    sxy += (xs[i] - mx) * (ys[i] - my);
    sxx += (xs[i] - mx) ** 2;
    syy += (ys[i] - my) ** 2;
  }
  const slope = sxy / sxx;
  const r2 = (sxy * sxy) / (sxx * syy);

  const mapPoints = useMemo(
    () =>
      EVENTS.map((e) => ({
        lon: e.lon,
        lat: e.lat,
        r: 1.6 + Math.min(5.4, Math.sqrt(e.attendance) / 9),
        color: mix("#2a6a63", "#d92b1f", e.cds / 100),
        label: `${e.name}, ${e.city}`,
        meta: `${fmtInt(e.attendance)} median field · score ${e.cds.toFixed(0)}`,
      })),
    [],
  );

  return (
    <Section
      id="terrain"
      index="04"
      eyebrow="Terrain"
      title={
        <>
          A course is a physical
          <br />
          argument. <em>Score it.</em>
        </>
      }
      lede="Distance is fixed at five kilometres. Everything else — gradient, bends, surface, laps — varies, and none of it is recorded in the results. So we measure it."
    >
      <div className="grid grid--3-2">
        <Panel tone="dark" className="course-card">
          <PanelHead
            title={
              <span className="row" style={{ gap: 10 }}>
                Course lab
                <select
                  value={selected}
                  onChange={(e) => setSelected(Number(e.target.value))}
                  aria-label="Select event"
                  style={{
                    fontFamily: "var(--mono)",
                    fontSize: 10.5,
                    background: "rgba(242,241,238,0.06)",
                    color: "var(--deep-text)",
                    border: "1px solid var(--deep-line)",
                    borderRadius: 6,
                    padding: "4px 6px",
                    maxWidth: 260,
                  }}
                >
                  {EVENTS.map((e, i) => (
                    <option key={e.id} value={i} style={{ color: "#1a1815" }}>
                      {e.name} · {e.city}
                    </option>
                  ))}
                </select>
              </span>
            }
            sub={`${event.id} · ${event.topology} · ${event.laps} ${event.laps > 1 ? "laps" : "lap"} · ${event.surface}`}
            right={<Chip kind="simulated" />}
          />

          <div className="grid grid--2" style={{ gap: 20, alignItems: "center" }}>
            <div>
              <svg viewBox="0 0 260 190" width="100%" role="img" aria-label="Schematic course outline">
                <defs>
                  <pattern id="gridpat" width="13" height="13" patternUnits="userSpaceOnUse">
                    <path d="M13 0H0V13" fill="none" stroke="rgba(242,241,238,0.07)" strokeWidth="0.5" />
                  </pattern>
                </defs>
                <rect width="260" height="190" fill="url(#gridpat)" />
                <path d={path} fill="none" stroke="rgba(242,241,238,0.12)" strokeWidth="10" strokeLinejoin="round" />
                <path d={path} fill="none" stroke={ACCENT} strokeWidth="2" strokeLinejoin="round" />
                <circle cx={outline[0].x * 260} cy={outline[0].y * 190} r="4" fill="#f2f1ee" />
                <circle cx={outline[0].x * 260} cy={outline[0].y * 190} r="8" fill="none" stroke={ACCENT} strokeWidth="1" />
                <text x="8" y="14" fontSize="8" fill="rgba(242,241,238,0.5)" fontFamily="ui-monospace, monospace">
                  start / finish
                </text>
              </svg>
              <p className="source" style={{ marginTop: 4 }}>
                Schematic geometry generated from the course's measured class — not a surveyed map.
              </p>
            </div>
            <div className="stack" style={{ gap: 12 }}>
              <div className="scorebar">
                <div className="scorebar__row">
                  <span>Course Demand Score</span>
                  <span>{event.cds.toFixed(1)} / 100</span>
                </div>
                <div className="scorebar__track">
                  <div className="scorebar__fill" style={{ width: `${event.cds}%` }} />
                </div>
              </div>
              <dl className="course-meta">
                <div>
                  <dt>Climb</dt>
                  <dd>{event.climb.toFixed(1)} m/km</dd>
                </div>
                <div>
                  <dt>Max grade</dt>
                  <dd>{event.maxGrade.toFixed(1)}%</dd>
                </div>
                <div>
                  <dt>Straightness</dt>
                  <dd>{event.straight.toFixed(2)}</dd>
                </div>
                <div>
                  <dt>Sinuosity</dt>
                  <dd>{event.sinuosity.toFixed(2)}</dd>
                </div>
                <div>
                  <dt>Bends</dt>
                  <dd>{event.corners}</dd>
                </div>
                <div>
                  <dt>Field</dt>
                  <dd>{fmtInt(event.attendance)}</dd>
                </div>
                <div>
                  <dt>Mean time</dt>
                  <dd>{fmtClock(event.meanS)}</dd>
                </div>
                <div>
                  <dt>Park</dt>
                  <dd>{event.areaHa.toFixed(0)} ha</dd>
                </div>
              </dl>
            </div>
          </div>

          <div>
            <div className="scorebar__row" style={{ marginBottom: 4 }}>
              <span>Elevation profile</span>
              <span>+{Math.round(Math.max(...profile))} m</span>
            </div>
            <Elevation values={profile} dark color={ACCENT} height={112} />
          </div>
        </Panel>

          <Panel>
            <PanelHead
              title="The composite"
              sub="Pre-registered weights, not fitted ones. Fitted weights would make the score unfalsifiable."
              right={<Chip kind="derived" />}
            />
            <div className="formula">
              CDS = 100 · Σ w<sub>i</sub> z<sub>i</sub>
            </div>
            <DataTable
              dense
              columns={["Component", "w", "Unit"]}
              align={["left", "right", "right"]}
              rows={CDS_WEIGHTS.map((w) => [
                w.label,
                <span className="mono">{w.weight.toFixed(2)}</span>,
                <span className="muted">{w.unit}</span>,
              ])}
            />
            <Note>
              z-scores are taken across the network. Weights are perturbed by ±0.05 in a Dirichlet
              sensitivity analysis; rank order of the top quintile is reported as the robustness
              check, not the absolute score.
            </Note>

            <Note>
              The shapes are modelled, not traced. parkrun publishes no machine-readable route geometry
              and its course pages are not open to automated access, so the four sampled events cannot
              have their real bends, laps and climbs reconstructed from open sources; the geometry panel
              and its scores therefore run on the labelled corpus.
            </Note>
          </Panel>



        <div className="stack" style={{ gridColumn: "1 / -1" }}>
          <Panel>
            <PanelHead
              title="Does geometry buy you time?"
              sub={`Between-event OLS, n = ${course.n}, HC1 errors, country fixed effects.`}
              right={<Chip kind="derived" />}
            />
            <Forest
              rows={course.paceByComponent.map((c) => ({
                label: c.label,
                estimate: c.sec,
                lo: c.lo,
                hi: c.hi,
                note: `p = ${fmtP(c.p)}`,
              }))}
              unit="seconds per 5 km, vs flat & straight"
            />
            <p className="source">
              Reading: a course 10 m/km hillier than another finishes roughly{" "}
              {Math.abs(course.paceByComponent[0].sec).toFixed(0)} s slower for the same field. Bend
              load is collinear with hilliness, so the two split the credit — the point estimate is a
              decomposition, not a causal claim.
            </p>
          </Panel>
        </div>
      </div>

      <div className="grid grid--3-2" style={{ marginTop: 18 }}>
        <Panel>
          <PanelHead
            title="Course demand against finish time"
            sub={`${EVENTS.length} events · slope ${slope.toFixed(3)} min per score point · R² = ${r2.toFixed(2)}`}
            right={<Chip kind="derived" />}
          />
          <Scatter
            points={points}
            xLabel="Course Demand Score"
            yLabel="Mean finish time"
            formatX={(v) => v.toFixed(0)}
            formatY={(v) => fmtClock(v * 60)}
            fit={{ slope, intercept: my - slope * mx }}
            height={330}
          />
          <div className="row" style={{ marginTop: 10 }}>
            <Legend items={[
              { label: "easier", color: TEAL },
              { label: "harder", color: ACCENT },
            ]} />
            <span className="source" style={{ margin: 0 }}>
              Point size = median field. Hover for the event.
            </span>
          </div>
        </Panel>

        <Panel>
          <PanelHead title="Hardest eight" sub="By composite score." />
          <DataTable
            dense
            columns={["Event", "Climb", "Score", "Mean"]}
            align={["left", "right", "right", "right"]}
            rows={hardest.map((e) => [
              <span>
                {e.name}
                <br />
                <span className="muted mono" style={{ fontSize: 9.5 }}>
                  {e.city}
                </span>
              </span>,
              <span className="mono">{e.climb.toFixed(0)}</span>,
              <span className="mono">{e.cds.toFixed(0)}</span>,
              <span className="mono">{fmtClock(e.meanS)}</span>,
            ])}
          />
          <Note>
            Hard courses are slower <em>and</em> quieter in this corpus: the same events sit low on
            attendance. That is an association in a simulated cross-section, not evidence that a
            brutal course selects its field.
          </Note>
        </Panel>
      </div>

      <Panel tone="dark" style={{ marginTop: 18 }}>
        <PanelHead
          title="Where the network sits"
          sub="Every composite event placed at its real city coordinates. Colour = Course Demand Score; size = median field."
          right={<Chip kind="simulated" />}
        />
        <WorldMap points={mapPoints} path={WORLD_PATH} height={400} />
        <div className="row" style={{ justifyContent: "space-between", marginTop: 12 }}>
          <Legend
            items={[
              { label: "score 0–33", color: "#2a6a63" },
              { label: "34–66", color: "#8a6a4a" },
              { label: "67–100", color: "#d92b1f" },
            ]}
          />
          <p className="source" style={{ margin: 0 }}>
            {EVENTS.filter((e) => e.country === "GB").length} of {EVENTS.length} events fall in
            Britain; Australia and South Africa carry most of the rest.
          </p>
        </div>
      </Panel>

      <div className="grid grid--3" style={{ marginTop: 18 }}>
        <Stat value={fmtPct((Math.exp(course.fit.beta[1]) - 1) * 100, 0)} label="pace change per 10 m/km of climb" note="between events, p < 0.001" provenance="derived" />
        <Stat value={`${course.fit.r2.toFixed(2)}`} label="R², course model" note="geometry + field + country" provenance="derived" />
        <Stat value={`${(Math.exp(course.attendanceFit.beta[4]) - 1) * 100 < 0 ? "" : "+"}${((Math.exp(course.attendanceFit.beta[4]) - 1) * 100).toFixed(0)}%`} label="attendance per 5 deprivation deciles" note="catchment level, ecological" provenance="derived" />
      </div>
    </Section>
  );
}
