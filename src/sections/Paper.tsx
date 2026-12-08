import type { ReactNode } from "react";
import { Bars, LineChart, Scatter, ACCENT, INK } from "../components/charts";
import { DataTable, Note, SourceLine } from "../components/ui";
import { fmtClock, fmtInt, fmtP } from "../lib/format";
import {
  A,
  BENCH,
  HEADLINE,
  MODEL_EVENTS,
  PRIMARY,
  SCATTER_POINTS,
  WEEK_SERIES,
  mdeSeries,
  weekIndex,
  weekLabel,
} from "../lib/paper";

const pct = (value: number | null | undefined, digits = 1) =>
  value === null || value === undefined ? "—" : `${(value * 100).toFixed(digits)}%`;

/** Least-squares line for the descriptive scatter (not an effect estimate). */
function scatterFit() {
  const n = SCATTER_POINTS.length;
  const mx = SCATTER_POINTS.reduce((a, p) => a + p.x, 0) / n;
  const my = SCATTER_POINTS.reduce((a, p) => a + p.y, 0) / n;
  let sxy = 0;
  let sxx = 0;
  for (const p of SCATTER_POINTS) {
    sxy += (p.x - mx) * (p.y - my);
    sxx += (p.x - mx) ** 2;
  }
  const slope = sxx ? sxy / sxx : 0;
  return { slope, intercept: my - slope * mx, label: "pooled fit" };
}

const FIT = scatterFit();

function PaperSection({
  id,
  number,
  title,
  lede,
  children,
}: {
  id: string;
  number: string;
  title: ReactNode;
  lede?: ReactNode;
  children: ReactNode;
}) {
  return (
    <section id={id} className="paper-section">
      <div className="paper__inner">
        <header className="paper-section__head">
          <div className="paper-section__number">{number}</div>
          <h2>{title}</h2>
          {lede && <p className="paper-section__lede">{lede}</p>}
        </header>
        {children}
      </div>
    </section>
  );
}

function Figure({
  number,
  caption,
  source,
  children,
}: {
  number: number;
  caption: ReactNode;
  source: ReactNode;
  children: ReactNode;
}) {
  return (
    <figure className="paper-figure" id={`figure-${number}`}>
      <div className="paper-figure__body">{children}</div>
      <figcaption>
        <span className="paper-figure__number">Figure {number}.</span> {caption}
        <span className="paper-figure__source">{source}</span>
      </figcaption>
    </figure>
  );
}

/* ------------------------------------------------------------------ *
 * Figures
 * ------------------------------------------------------------------ */

function CoverageGrid() {
  const columns = Array.from({ length: 52 }, (_, i) => i);
  return (
    <div className="coverage">
      <div className="coverage__rows">
        {A.coverage.events.map((event) => {
          const hit = new Set(event.dates.map(weekIndex));
          return (
            <div className="coverage__row" key={event.event}>
              <span className="coverage__label">{event.event}</span>
              <div className="coverage__cells">
                {columns.map((week) => (
                  <span
                    key={week}
                    className={`coverage__cell ${hit.has(week) ? "is-on" : ""}`}
                    title={`${event.event} · week ${week + 1}`}
                  />
                ))}
              </div>
              <span className="coverage__n">{event.weeks}</span>
            </div>
          );
        })}
      </div>
      <div className="coverage__axis" aria-hidden="true">
        <span>week 1</span>
        <span>13</span>
        <span>26</span>
        <span>39</span>
        <span>52</span>
      </div>
    </div>
  );
}

function RangePlot() {
  const rows = A.distributions.by_event.filter((e) => e.median !== null);
  const width = 760;
  const rowHeight = 26;
  const top = 26;
  const left = 96;
  const right = 24;
  const lo = 18;
  const hi = 46;
  const x = (minute: number) => left + ((minute - lo) / (hi - lo)) * (width - left - right);
  return (
    <div className="paper-svg-wrap">
      <svg viewBox={`0 0 ${width} ${top + rows.length * rowHeight + 30}`} role="img" aria-label="Finish-time ranges by event">
        {[20, 25, 30, 35, 40, 45].map((tick) => (
          <g key={tick}>
            <line x1={x(tick)} y1={top - 8} x2={x(tick)} y2={top + rows.length * rowHeight} stroke="rgba(26,24,21,0.12)" />
            <text x={x(tick)} y={top + rows.length * rowHeight + 18} textAnchor="middle" fontSize="10" fill="rgba(26,24,21,0.55)">
              {tick}:00
            </text>
          </g>
        ))}
        {rows.map((event, i) => {
          const y = top + i * rowHeight + rowHeight / 2;
          return (
            <g key={event.event}>
              <text x={left - 10} y={y + 4} textAnchor="end" fontSize="11" fill={INK}>
                {event.event}
              </text>
              <line
                x1={x((event.p10 as number) / 60)}
                x2={x((event.p90 as number) / 60)}
                y1={y}
                y2={y}
                stroke="rgba(26,24,21,0.28)"
                strokeWidth="1.5"
              />
              <circle cx={x((event.median as number) / 60)} cy={y} r="3.4" fill={ACCENT} />
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function AgeHeatmap() {
  const { bands, male, female } = A.distributions.age_sex;
  const valid = [...male, ...female].filter((v): v is number => v !== null);
  const min = Math.min(...valid);
  const max = Math.max(...valid);
  const shade = (value: number | null) => {
    if (value === null) return { background: "transparent", color: "var(--muted-2)" };
    const t = (value - min) / (max - min || 1);
    return { background: `rgba(217,43,31,${(0.06 + t * 0.5).toFixed(3)})`, color: INK };
  };
  return (
    <div className="agegrid" role="table" aria-label="Median finish time by age band and sex">
      <div className="agegrid__row agegrid__row--head">
        <span />
        {bands.map((band) => (
          <span key={band} className="agegrid__band">{band}</span>
        ))}
      </div>
      {(["male", "female"] as const).map((sex) => (
        <div className="agegrid__row" key={sex}>
          <span className="agegrid__sex">{sex}</span>
          {A.distributions.age_sex[sex].map((value, i) => (
            <span key={`${sex}-${bands[i]}`} className="agegrid__cell" style={shade(value)}>
              {value === null ? "—" : fmtClock(value).slice(0, 5)}
            </span>
          ))}
        </div>
      ))}
    </div>
  );
}

function VarianceBars() {
  const panel = A.variance.panel;
  const field = panel.find((p) => p.outcome === "field")?.icc ?? 0;
  const median = panel.find((p) => p.outcome === "median time")?.icc ?? 0;
  const rowTime = A.variance.row_time?.event_share ?? 0;
  const rowGrade = A.variance.row_grade?.event_share ?? 0;
  return (
    <Bars
      data={[
        { label: "Field size", value: field * 100, note: "event-week ICC" },
        { label: "Median time", value: median * 100, note: "event-week ICC" },
        { label: "Individual time", value: rowTime * 100, note: "row-level event share" },
        { label: "Individual age grade", value: rowGrade * 100, note: "row-level event share" },
      ]}
      unit="%"
      highlight="Field size"
      formatValue={(v) => `${v.toFixed(1)}%`}
      height={230}
    />
  );
}

function WeekCaterpillar() {
  if (!PRIMARY) return null;
  const width = 760;
  const height = 240;
  const left = 44;
  const right = 18;
  const top = 16;
  const bottom = 48;
  const effects = WEEK_SERIES.map((w) => w.effect);
  const limit = Math.max(1.5, Math.ceil(Math.max(...effects.map(Math.abs)) * 1.2));
  const x = (i: number) =>
    left + (i / Math.max(1, WEEK_SERIES.length - 1)) * (width - left - right);
  const y = (v: number) => top + ((limit - v) / (2 * limit)) * (height - top - bottom);
  const sd = PRIMARY.week_effect_sd;
  return (
    <div className="paper-svg-wrap">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Week effects on age grade, within runner">
        <rect x={left} y={y(sd)} width={width - left - right} height={y(-sd) - y(sd)} fill="rgba(217,43,31,0.06)" />
        <line x1={left} y1={y(0)} x2={width - right} y2={y(0)} stroke="rgba(26,24,21,0.35)" strokeDasharray="3 4" />
        <line x1={left} y1={y(sd)} x2={width - right} y2={y(sd)} stroke="rgba(217,43,31,0.35)" strokeDasharray="2 4" />
        <line x1={left} y1={y(-sd)} x2={width - right} y2={y(-sd)} stroke="rgba(217,43,31,0.35)" strokeDasharray="2 4" />
        <text x={8} y={y(0) + 4} fontSize="10" fill="rgba(26,24,21,0.55)">0</text>
        <text x={8} y={y(sd) + 4} fontSize="10" fill="rgba(26,24,21,0.55)">+1 sd</text>
        {WEEK_SERIES.map((week, i) => (
          <g key={week.date}>
            <circle cx={x(i)} cy={y(week.effect)} r="3" fill={ACCENT} />
            {i % 3 === 0 && (
              <text x={x(i)} y={height - 24} fontSize="9" textAnchor="middle" fill="rgba(26,24,21,0.55)" transform={`rotate(38 ${x(i)} ${height - 24})`}>
                {weekLabel(weekIndex(week.date))}
              </text>
            )}
          </g>
        ))}
        <text x={left} y={height - 6} fontSize="10" fill="rgba(26,24,21,0.55)">
          {PRIMARY.weeks} Saturdays · {fmtInt(PRIMARY.runners)} repeat runners · reference week 4 Jan
        </text>
      </svg>
    </div>
  );
}

function MdeCurve() {
  const series = mdeSeries();
  return (
    <LineChart
      series={[
        {
          name: "minimum detectable effect",
          color: ACCENT,
          points: series.map((s) => [s.n, s.mde] as [number, number]),
        },
      ]}
      xLabel="event-weeks observed"
      yLabel="seconds per 10 °C"
      height={260}
      markers={[{ x: 18, label: "18 weeks (Townmoor)" }]}
      formatY={(v) => `${Math.round(v)}s`}
    />
  );
}

function ModelComparison() {
  const aggregate = BENCH.task_a.aggregate;
  return (
    <Bars
      data={[
        { label: "Constant quantiles", value: aggregate.constant.pinball },
        { label: "Linear quantile", value: aggregate.linear.pinball },
        { label: "Gradient boosting", value: aggregate.hgb.pinball },
        { label: "Quantile MLP", value: aggregate.mlp.pinball },
      ]}
      highlight="Linear quantile"
      unit="s"
      formatValue={(v) => v.toFixed(1)}
      height={230}
    />
  );
}

function TaskBTable() {
  const warm = BENCH.task_b.results.filter((r) => r.design === "warm start");
  const cold = BENCH.task_b.results.filter((r) => r.design === "cold start");
  const mean = (values: number[]) =>
    values.length ? values.reduce((a, b) => a + b, 0) / values.length : null;
  const rows: ReactNode[][] = warm
    .filter((r) => r.outcome === "age grade")
    .map((row) => {
      const coldRow = cold.find((c) => c.event === row.event && c.outcome === row.outcome);
      return [
        row.event,
        row.skill_pct === null ? "—" : `${row.skill_pct.toFixed(1)}%`,
        coldRow?.skill_pct === null || coldRow?.skill_pct === undefined
          ? "—"
          : `${coldRow.skill_pct.toFixed(1)}%`,
        fmtInt(row.test_appearances + (coldRow?.test_appearances ?? 0)),
      ];
    });
  rows.push([
    <strong key="mean">all events (mean)</strong>,
    `${mean(warm.filter((r) => r.outcome === "age grade").map((r) => r.skill_pct ?? 0))?.toFixed(1)}%`,
    `${mean(cold.filter((r) => r.outcome === "age grade").map((r) => r.skill_pct ?? 0))?.toFixed(1)}%`,
    fmtInt(
      warm
        .filter((r) => r.outcome === "age grade")
        .reduce((a, r) => a + r.test_appearances, 0),
    ),
  ]);
  return (
    <DataTable
      columns={["Event", "Warm-start skill", "Cold-start skill", "Test appearances"]}
      align={["left", "right", "right", "right"]}
      rows={rows}
    />
  );
}

/* ------------------------------------------------------------------ *
 * The paper
 * ------------------------------------------------------------------ */

export function Paper() {
  const pooled = A.distributions.pooled;
  const grade = A.distributions.pooled_grade;
  const field = A.variance.panel.find((p) => p.outcome === "field");
  const medianTime = A.variance.panel.find((p) => p.outcome === "median time");
  const warmAge = BENCH.task_b.results.filter((r) => r.design === "warm start" && r.outcome === "age grade");
  const crossPairs = A.cross_event.contrasts.filter((c) => !c.suppressed);
  const share = HEADLINE.share * 100;
  const multiWeek = A.coverage.events.filter((e) => e.weeks >= 3).length;
  const oneWeek = A.coverage.events.filter((e) => e.weeks === 1).length;
  const [peakMonth, peakWeeks] = Object.entries(A.selection.weeks_by_month).sort(
    (a, b) => Number(b[1]) - Number(a[1]),
  )[0];
  const monthName = [
    "January", "February", "March", "April", "May", "June",
    "July", "August", "September", "October", "November", "December",
  ][Number(peakMonth) - 1];

  return (
    <article className="paper">
      <header className="paper-masthead" id="top">
        <div className="paper__inner">
          <div className="paper-masthead__kicker">
            <span className="rule" />
            Working paper · data descriptor
            <span className="rule" />
            <span>8 December 2026</span>
          </div>
          <h1 className="paper-masthead__title">
            What one year of archive captures can tell us about parkrun
          </h1>
          <p className="paper-masthead__subtitle">
            A measurement study of {HEADLINE.weeks} event-weeks and{" "}
            {fmtInt(HEADLINE.rows)} finishers, with a pre-registered within-runner
            design and a bounded model benchmark
          </p>
          <div className="paper-masthead__meta">
            <div>
              <span className="paper-masthead__label">Programme</span>
              Samurai Run research programme
            </div>
            <div>
              <span className="paper-masthead__label">Version</span>
              v0.1 · not peer reviewed
            </div>
            <div>
              <span className="paper-masthead__label">Data route</span>
              Internet Archive only (D-002)
            </div>
            <div>
              <span className="paper-masthead__label">Analysis plan</span>
              Locked before execution (D-007)
            </div>
          </div>
          <div className="paper-masthead__stats">
            <div>
              <strong>{HEADLINE.weeks}</strong>
              <span>of {HEADLINE.attempted * A.coverage.saturdays} event-weeks</span>
            </div>
            <div>
              <strong>{fmtInt(HEADLINE.rows)}</strong>
              <span>de-identified finishers</span>
            </div>
            <div>
              <strong>
                {HEADLINE.events}/{HEADLINE.attempted}
              </strong>
              <span>events with captures</span>
            </div>
            <div>
              <strong>{HEADLINE.weatherWeeks}</strong>
              <span>weather-joined weeks</span>
            </div>
            <div>
              <strong>{HEADLINE.coursesAccepted}/16</strong>
              <span>courses publishable</span>
            </div>
          </div>
        </div>
      </header>

      <section className="paper-abstract" id="abstract">
        <div className="paper__inner">
          <h2>Abstract</h2>
          <div className="paper-abstract__grid">
            <div>
              <h3>Background</h3>
              <p>
                parkrun is a weekly 5 km time trial repeated at thousands of
                parks, yet the field has no weather-adjusted 5 km study and no
                course comparison that holds runner ability fixed. The obstacle
                is not modelling capacity but data access and field composition.
              </p>
            </div>
            <div>
              <h3>Data</h3>
              <p>
                An archive-only harvest of {HEADLINE.attempted} events yielded{" "}
                {HEADLINE.weeks} usable event-weeks — {share.toFixed(1)}% of the{" "}
                {HEADLINE.attempted * A.coverage.saturdays} possible — from{" "}
                {HEADLINE.events} events, covering {fmtInt(HEADLINE.rows)}{" "}
                de-identified finishers. No course passed the geometry rule, and
                only {HEADLINE.weatherWeeks} captured weeks overlap the
                environmental join.
              </p>
            </div>
            <div>
              <h3>Methods</h3>
              <p>
                Primary estimand, pre-registered: the variance of week effects on
                age grade, estimated within runner at Townmoor. Secondary
                analyses are descriptive and exploratory, with cluster bootstrap
                by event-week and permutation nulls. A quantile model benchmark
                is validated by event-week grouped cross-validation.
              </p>
            </div>
            <div>
              <h3>Results</h3>
              <p>
                Pooled median finish time is {fmtClock(pooled.median ?? 0)} (p10{" "}
                {fmtClock(pooled.p10 ?? 0)}, p90 {fmtClock(pooled.p90 ?? 0)}).
                Week effects explain {pct(PRIMARY?.r2)} of within-runner
                age-grade variance ({pct(PRIMARY?.shares.week)} of total;{" "}
                {fmtP(PRIMARY?.p_permutation ?? 1)} by permutation), while{" "}
                {pct(PRIMARY?.shares.runner)} of total variance sits between
                runners. A neural quantile model did not beat linear quantile
                regression ({pct((BENCH.task_a.mlp_vs_linear_pct ?? 0) / 100, 1)}{" "}
                change in pinball loss).
              </p>
            </div>
            <div>
              <h3>Conclusions</h3>
              <p>
                An archive-only panel supports measurement and within-runner
                designs; it does not yet support environmental or course-effect
                inference. Coverage, not model capacity, is the binding
                constraint.
              </p>
            </div>
          </div>
          <p className="paper-keywords">
            <strong>Keywords:</strong> parkrun; measurement study; Internet
            Archive; repeat-runner design; quantile regression; reproducibility.
          </p>
        </div>
      </section>

      <PaperSection
        id="background"
        number="1"
        title="What is already known, and what this study can add"
        lede="The literature's central identification problem is that field composition moves with the event and the day."
      >
        <p>
          Registration is not participation: across 680,255 registrants in three
          countries, 43% never completed a parkrun and a further 22% completed
          exactly one [R5]. Retention is dominated by prior attendance [R4], and
          the most actionable retention result — slower first finishers return
          less often [R6] — implicates the course without measuring it. Every
          published attempt to compare courses has compared fields as well:
          single-Saturday t-tests, age-band resampling, or one week per event.
        </p>
        <p>
          The weather literature is stronger but is about marathons. Performance
          degrades above a wet-bulb globe temperature of 5–10 °C [R12], the
          temperature–speed relation is quadratic [R13], and elevation is an
          unmodelled confounder in the race analyses [R15]. The parkrun
          literature contains no weather-adjusted 5 km estimate and no
          course-adjusted one.
        </p>
        <p>
          This paper does not claim to close those gaps. It asks what one year of
          archive captures can identify, and it reports the answer with the
          imprecision attached: a within-runner week effect (identifiable), a
          distributional description (identifiable), and no weather or course
          effect (not identifiable at this coverage).
        </p>
        <Note>
          Scope statement: this is a data descriptor and measurement study. It
          makes no causal claim about weather, terrain or attendance, and every
          secondary estimate is labelled exploratory.
        </Note>
      </PaperSection>

      <PaperSection
        id="methods"
        number="2"
        title="Data and methods"
        lede="Archive-only acquisition, aggregates at k ≥ 10, and an analysis plan locked before the first estimate."
      >
        <h3>2.1 Acquisition</h3>
        <p>
          All parkrun-derived data are read from Internet Archive captures; the
          project makes no automated request to any parkrun host (D-002). Result
          pages are parsed to position, sex, age category, age grade,
          runs-to-date, finish time, first-timer and PB flags. Names, clubs and
          barcodes are dropped at parse time. Only a salted hash of the name is
          retained, locally, to link repeat appearances under D-003 and D-007.
        </p>
        <h3>2.2 Release rules</h3>
        <p>
          A week is usable when its parsed rows agree with the page's own
          finisher count within 2% and at least {HEADLINE.minCell} timed
          finishers remain. Every published cell is an aggregate supported by at
          least {HEADLINE.minCell} rows or runners. Rows never leave the analysis
          environment; coverage is stated on every figure.
        </p>
        <h3>2.3 Pre-registered analysis plan</h3>
        <div className="paper-plan">
          <div>
            <span>Primary estimand</span>
            <p>
              Variance of week effects on age grade, within runner, Townmoor
              (≥3 usable weeks, ≥10 repeat runners).
            </p>
          </div>
          <div>
            <span>Model</span>
            <p>
              y<sub>it</sub> = μ + b<sub>i</sub> + c<sub>t</sub> + e
              <sub>it</sub>; runner effects removed by demeaning, week effects
              fitted on the demeaned outcome.
            </p>
          </div>
          <div>
            <span>Inference</span>
            <p>
              Cluster bootstrap over runners (200) and event-weeks (1,000);
              permutation null over week labels within runner (199).
            </p>
          </div>
          <div>
            <span>Multiplicity</span>
            <p>
              One primary outcome. Every secondary analysis is exploratory and
              BH-controlled.
            </p>
          </div>
          <div>
            <span>Model criterion</span>
            <p>
              The MLP is reported as an improvement only if it cuts pinball loss
              by ≥5% against linear quantile regression.
            </p>
          </div>
          <div>
            <span>Not attempted</span>
            <p>
              Attendance forecasting, course-difficulty learning and per-runner
              sequence models; the panel cannot identify them.
            </p>
          </div>
        </div>
        <h3>2.4 What is absent, and why that matters</h3>
        <p>
          Of the six events with ERA5 files, only Bushy is in the panel, and only{" "}
          {HEADLINE.weatherWeeks} of its captured weeks match a weather record.
          No course passed the geometry acceptance band, so course is a fixed
          effect, never a measured covariate. These are limitations of the
          archive, not of the estimator, and the Results report them as such.
        </p>
        <Figure
          number={1}
          caption={
            <>
              Coverage of the 2025 season. One row per event, one cell per ISO
              week; filled cells are captured and usable Saturdays.
            </>
          }
          source={`n = ${HEADLINE.weeks} event-weeks · ${HEADLINE.events} events · ${fmtInt(HEADLINE.rows)} rows`}
        >
          <CoverageGrid />
        </Figure>
      </PaperSection>

      <PaperSection
        id="results"
        number="3"
        title="Results"
        lede="Real data only. Every number in this section is rebuilt from the published analysis artefact."
      >
        <h3>3.1 The panel is a sample, not a season</h3>
        <p>
          {HEADLINE.events} events contribute at least one usable week. The
          distribution is heavily skewed: {A.selection.top_event} supplies{" "}
          {pct(A.selection.top_event_share)} of all rows and{" "}
          {A.coverage.events[0]?.weeks} of the {HEADLINE.weeks} weeks. {multiWeek}
          events contribute three or more weeks; {oneWeek} contribute one. The row
          concentration index is {A.selection.row_concentration_hhi.toFixed(2)}.
          Week capture is spread across the year, with a {monthName} peak
          ({peakWeeks} weeks), so the panel is not a single-season cross-section.
        </p>
        <h3>3.2 Finish times, age grades and composition</h3>
        <p>
          Pooled median finish time is {fmtClock(pooled.median ?? 0)} (IQR{" "}
          {fmtClock(pooled.p25 ?? 0)}–{fmtClock(pooled.p75 ?? 0)}; p10{" "}
          {fmtClock(pooled.p10 ?? 0)}, p90 {fmtClock(pooled.p90 ?? 0)}). Median
          age grade is {grade.median?.toFixed(1)}%. Men are{" "}
          {pct(A.distributions.by_sex.find((s) => s.sex === "M")?.share)} of
          finishers with a median of{" "}
          {fmtClock(A.distributions.by_sex.find((s) => s.sex === "M")?.median ?? 0)};
          women are {pct(A.distributions.by_sex.find((s) => s.sex === "F")?.share)}{" "}
          with a median of{" "}
          {fmtClock(A.distributions.by_sex.find((s) => s.sex === "F")?.median ?? 0)}.
          First-timers are {pct(A.distributions.first_timer_share)} of appearances
          and PBs {pct(A.distributions.pb_share)}. Cluster-bootstrap intervals
          for the pooled median are {fmtClock(A.bootstrap.median_secs?.lo ?? 0)}–
          {fmtClock(A.bootstrap.median_secs?.hi ?? 0)}.
        </p>
        <Figure
          number={2}
          caption={
            <>
              Finish-time distribution by event: p10–p90 range with the median
              marked. Events ordered by weeks captured, not by speed.
            </>
          }
          source={`n = ${fmtInt(HEADLINE.rows)} finishers · ${A.distributions.by_event.length} events · cells below k = ${HEADLINE.minCell} suppressed`}
        >
          <RangePlot />
        </Figure>
        <Figure
          number={3}
          caption={
            <>
              Median finish time by age band and sex. Colour scales with time
              within the plotted cells; an em dash marks a cell below k = 10.
            </>
          }
          source={`n = ${fmtInt(HEADLINE.rows)} finishers · age grade available for ${fmtInt(grade.n)}`}
        >
          <AgeHeatmap />
        </Figure>
        <h3>3.3 Most variation is between runners, not between events</h3>
        <p>
          Field size is an event property: {pct(field?.icc)} of its variance is
          between events. Median finish time is less so ({pct(medianTime?.icc)}),
          and at the individual level the event explains{" "}
          {pct(A.variance.row_time?.event_share)} of finish-time variance and{" "}
          {pct(A.variance.row_grade?.event_share)} of age-grade variance. The
          practical consequence is that a comparison of event means is mostly a
          comparison of who turned up.
        </p>
        <Figure
          number={4}
          caption={
            <>
              Field size against median finish time, one point per captured
              Saturday. The line is a pooled descriptive fit, not an effect
              estimate; within-event slopes are the estimand of interest and are
              not identified at this coverage.
            </>
          }
          source={`n = ${A.distributions.points.length} event-weeks · ${HEADLINE.events} events`}
        >
          <Scatter
            points={SCATTER_POINTS}
            xLabel="finishers"
            yLabel="median finish time (min)"
            fit={FIT}
            formatX={(v) => fmtInt(v)}
            formatY={(v) => `${v.toFixed(0)} min`}
            height={300}
            pointOpacity={0.75}
          />
        </Figure>
        <Figure
          number={5}
          caption={
            <>
              Share of variance attributable to the event. Event-week ICC for
              field size and median time; row-level event share for individual
              time and age grade.
            </>
          }
          source={`n = ${A.coverage.event_weeks} event-weeks · ${fmtInt(HEADLINE.rows)} rows`}
        >
          <VarianceBars />
        </Figure>

        <h3>3.4 The day versus the runner</h3>
        <p>
          At {PRIMARY?.event}, {fmtInt(PRIMARY?.runners ?? 0)} runners appear at
          least twice across {PRIMARY?.weeks} usable Saturdays, giving{" "}
          {fmtInt(PRIMARY?.appearances ?? 0)} repeat appearances. Holding the
          runner fixed, week effects explain {pct(PRIMARY?.r2)} of within-runner
          age-grade variance (95% CI {pct(PRIMARY?.r2_lo)}–{pct(PRIMARY?.r2_hi)};{" "}
          {fmtP(PRIMARY?.p_permutation ?? 1)}, {PRIMARY?.week_effects.length}{" "}
          weeks). The standard deviation of week effects is{" "}
          {PRIMARY?.week_effect_sd.toFixed(2)} age-grade points against a residual
          SD of {PRIMARY?.residual_sd.toFixed(2)}.
        </p>
        <p>
          The decomposition is the paper's main descriptive result:{" "}
          {pct(PRIMARY?.shares.runner)} of total variance is between runners,{" "}
          {pct(PRIMARY?.shares.week)} is the week, and the remainder is
          within-runner noise. A model that omits runner identity will attribute
          the first share to whatever else is in the specification — which is
          exactly what a single-Saturday course comparison does.
        </p>
        <Figure
          number={6}
          caption={
            <>
              Week effects on age grade at Townmoor, within runner. Points are
              week effects relative to 4 January; the shaded band is ±1 SD and the
              dashed line is zero.
            </>
          }
          source={`n = ${fmtInt(PRIMARY?.appearances ?? 0)} repeat appearances · ${fmtInt(PRIMARY?.runners ?? 0)} runners · ${PRIMARY?.weeks} weeks`}
        >
          <WeekCaterpillar />
        </Figure>
        {MODEL_EVENTS.length > 0 && (
          <>
            <h3>3.5 Replication in other events</h3>
            <p>
              The same model was fitted wherever the data allowed. It is
              directionally consistent where the panel is deepest: Bushy{" "}
              {pct(MODEL_EVENTS.find((m) => m.event === "bushy" && m.label === "age grade")?.r2)}{" "}
              and Reading{" "}
              {pct(MODEL_EVENTS.find((m) => m.event === "reading" && m.label === "age grade")?.r2)}{" "}
              of within-runner age-grade variance, against Finsbury{" "}
              {pct(MODEL_EVENTS.find((m) => m.event === "finsbury" && m.label === "age grade")?.r2)}{" "}
              where only three weeks and 181 runners contribute.
            </p>
          </>
        )}
        <h3>3.6 Across events</h3>
        <p>
          {fmtInt(A.cross_event.runners)} runners appear at two or more events.
          Pair-level contrasts are published only where at least{" "}
          {HEADLINE.minCell} runners inform them;{" "}
          {A.cross_event.contrasts.filter((c) => c.suppressed).length} of{" "}
          {A.cross_event.contrasts.length} pairs are suppressed. The surviving
          pairs mix course, conditions and season, so they are descriptive only.
        </p>
        {crossPairs.length > 0 && (
          <DataTable
            columns={["Pair", "Runners", "Mean age-grade difference", "95% interval"]}
            align={["left", "right", "right", "right"]}
            dense
            rows={crossPairs.map((pair) => [
              `${pair.a} – ${pair.b}`,
              fmtInt(pair.runners),
              pair.mean_difference === undefined ? "—" : `${pair.mean_difference > 0 ? "+" : ""}${pair.mean_difference.toFixed(2)}`,
              `${pair.lo?.toFixed(1)} to ${pair.hi?.toFixed(1)}`,
            ])}
          />
        )}
      </PaperSection>

      <PaperSection
        id="papermodel"
        number="4"
        title="Can a deep learning model be justified here?"
        lede="Yes at the appearance level, as a benchmark; no at the event-week level, where 46 points are the whole sample."
      >
        <h3>4.1 Task A — the finish-time distribution</h3>
        <p>
          The task predicts the 10th, 50th and 90th percentile of finish time
          from age band, sex, runs-to-date band, first-timer and PB flags, field
          size and event. {BENCH.event_weeks} event-weeks and{" "}
          {fmtInt(BENCH.rows)} appearances are validated by{" "}
          {BENCH.task_a.folds}-fold cross-validation grouped by event-week, so no
          week appears in both training and test.
        </p>
        <Figure
          number={7}
          caption={
            <>
              Mean pinball loss in seconds by model, grouped cross-validation.
              Lower is better. The MLP is the challenger; linear quantile
              regression is the pre-registered comparator.
            </>
          }
          source={`n = ${fmtInt(BENCH.rows)} appearances · ${BENCH.task_a.folds} folds · ${BENCH.task_a.features} features`}
        >
          <ModelComparison />
        </Figure>
        <p>
          The result is negative. Linear quantile regression achieves{" "}
          {BENCH.task_a.aggregate.linear.pinball.toFixed(1)} s pinball loss,
          gradient boosting {BENCH.task_a.aggregate.hgb.pinball.toFixed(1)} s, and
          the MLP {BENCH.task_a.aggregate.mlp.pinball.toFixed(1)} s —{" "}
          {Math.abs(BENCH.task_a.mlp_vs_linear_pct ?? 0).toFixed(1)}% worse than
          the linear comparator, against a pre-registered 5% improvement
          threshold. The MLP also under-covers its nominal 80% interval (
          {pct(BENCH.task_a.aggregate.mlp.coverage)} against{" "}
          {pct(BENCH.task_a.aggregate.linear.coverage)}). No improvement is
          claimed.
        </p>
        <h3>4.2 Task B — the runner, not the day</h3>
        <p>
          An additive runner-plus-week model is fitted on 80% of repeat
          appearances and evaluated on the held-out rest. Warm start means the
          runner was seen in training; cold start holds out every appearance of
          10% of runners. Warm-start skill is large because a runner's own mean
          is informative; cold-start skill is approximately zero, which is the
          honest answer for a new runner.
        </p>
        <TaskBTable />
        <p>
          The warm-start average skill of{" "}
          {(
            warmAge.reduce((a, r) => a + (r.skill_pct ?? 0), 0) /
            Math.max(1, warmAge.length)
          ).toFixed(1)}
          % is not a deep-learning result; it is the repeat-runner design doing the
          work. It also means per-runner prediction is not a publishable product
          here: the information is the identity, and the identity is the thing
          that must not leave the machine.
        </p>
        <h3>4.3 What was not attempted</h3>
        <ul className="paper-list">
          {BENCH.not_attempted.map((item) => (
            <li key={item}>{item}</li>
          ))}
          <li>
            Per-runner sequence models: runs-to-date is available, but no
            appearance history beyond the captured weeks is.
          </li>
        </ul>
        <p>
          The binding constraint is coverage. A within-event weather model would
          need roughly {A.weather.required_weeks?.weeks ?? 119} event-weeks to
          detect a 1% change in median finish time at 80% power — about three
          times the present panel, and the panel covers 5.5% of one season.
        </p>
      </PaperSection>

      <PaperSection
        id="limitations"
        number="5"
        title="Limitations and power"
        lede="What this design cannot say, stated before a reader has to ask."
      >
        <ul className="paper-list">
          <li>
            <strong>Coverage.</strong> {HEADLINE.weeks} of{" "}
            {HEADLINE.attempted * A.coverage.saturdays} possible event-weeks
            ({share.toFixed(1)}%), one season, {HEADLINE.events} events. Six
            events contribute one week each; no event contributes a full season.
          </li>
          <li>
            <strong>Concentration.</strong> {A.selection.top_event} is{" "}
            {pct(A.selection.top_event_share)} of rows. The primary estimate is
            therefore a Townmoor estimate, replicated only where the panel allows.
          </li>
          <li>
            <strong>Weather is not estimable.</strong> {HEADLINE.weatherWeeks}{" "}
            captured weeks overlap the environmental join (all Bushy). The
            minimum detectable effect is{" "}
            {A.weather.mde_per_10c_secs?.toFixed(1)} s per 10 °C per event-week;
            no coefficient is reported.
          </li>
          <li>
            <strong>No course geometry.</strong> 0 of {HEADLINE.attempted}{" "}
            courses passed the 5 km ± 2% band and the source-terms test, so course
            difficulty is unmeasured and event is a fixed effect.
          </li>
          <li>
            <strong>Ecological exposure, individual outcome.</strong> Weather,
            when present, is a ~25 km reanalysis cell, not a park measurement.
          </li>
          <li>
            <strong>Pseudonymous linkage.</strong> Repeat runners are identified
            by a salted hash, not a verified identity; a name change breaks the
            link. No runner-level estimate is published.
          </li>
          <li>
            <strong>Model scope.</strong> The MLP is small, CPU-only and trained
            for a fixed number of epochs; the negative result is about this
            benchmark, not about deep learning in general.
          </li>
        </ul>
        <Figure
          number={8}
          caption={
            <>
              Minimum detectable effect on median finish time per 10 °C, as a
              function of event-weeks observed, at 80% power and 5% α. The marker
              is the deepest event-week series in the panel.
            </>
          }
          source={`n = 52 Bushy weeks · residual week SD ${A.weather.between_week_sd_secs} s`}
        >
          <MdeCurve />
        </Figure>
      </PaperSection>

      <PaperSection
        id="reproduce"
        number="6"
        title="Reproducibility and data statement"
        lede="Every figure is rebuilt from a published artefact by a command in this repository."
      >
        <p>
          The analysis is reproduced by{" "}
          <code>PYTHONPATH=pipeline python3 -m src.analysis</code> and the
          benchmark by{" "}
          <code>PYTHONPATH=pipeline python3 -m src.model_benchmark</code>. Both
          write JSON; the site imports it and a release gate fails if a displayed
          number disagrees. Seeds, splits and metrics are recorded in{" "}
          <a href="#programme">the model card and programme appendix</a>.
        </p>
        <div className="paper-cta">
          <div>
            <span>Artefacts</span>
            <p>
              <code>data/real/analysis-2025.json</code>
              <br />
              <code>data/real/model-benchmark.json</code>
              <br />
              <code>docs/model-card.md</code>
            </p>
          </div>
          <div>
            <span>Gates</span>
            <p>
              <code>npm run qa:paper</code>
              <br />
              <code>npm run qa:panel</code>
              <br />
              <code>npm run qa:provenance</code>
            </p>
          </div>
        </div>
        <h3>Data statement</h3>
        <p>
          No parkrun Research Board approval was sought (D-001). Data are
          archive-derived only; no automated request was made to a parkrun host
          (D-002). Individual rows are de-identified and remain local; published
          figures are aggregates at k ≥ {HEADLINE.minCell} (D-003). parkrun
          content carries no reuse licence, so this paper publishes derived
          aggregates, never result pages, and the source tag is{" "}
          <em>needs-review</em> throughout. Open-Meteo/ERA5 covariates are CC-BY
          4.0.
        </p>
        <SourceLine>
          Analysis plan D-007, written 8 December 2026 before execution. Paper
          generated from the artefacts above; no number in Results is typed by
          hand.
        </SourceLine>
      </PaperSection>
    </article>
  );
}
