import { useMemo, useState } from "react";
import { Chip, Note, Panel, PanelHead, Section, Stat, Toggle } from "../components/ui";
import { ACCENT, Forest, Legend, LineChart, Scatter, SAND, TEAL } from "../components/charts";
import { PANEL, weeklyAggregate } from "../lib/corpus";
import { marginalEffects, weatherAttendanceModel, weatherPaceModel } from "../lib/models";
import { fmtInt, fmtPct, fmtPctPlain, fmtP, fmtClock } from "../lib/format";

const START_DAY = Date.UTC(2018, 0, 6);
const dayOf = (y: number, m: number, d: number) => Math.round((Date.UTC(y, m - 1, d) - START_DAY) / 864e5);

function segments(points: [number, number][], maxGap: number): [number, number][][] {
  const out: [number, number][][] = [];
  let current: [number, number][] = [];
  for (const p of points) {
    if (current.length && p[0] - current[current.length - 1][0] > maxGap) {
      out.push(current);
      current = [];
    }
    current.push(p);
  }
  if (current.length) out.push(current);
  return out;
}

const RAIN_BUCKETS: { lo: number; hi: number; label: string }[] = [
  { lo: -0.01, hi: 0.2, label: "dry" },
  { lo: 0.2, hi: 1, label: "<1mm" },
  { lo: 1, hi: 3, label: "1–3" },
  { lo: 3, hi: 6, label: "3–6" },
  { lo: 6, hi: 12, label: "6–12" },
  { lo: 12, hi: 999, label: "12+" },
];

export function Weather() {
  const wm = weatherAttendanceModel();
  const pm = weatherPaceModel();
  const effects = useMemo(() => marginalEffects(), []);
  const [view, setView] = useState("attendance");

  const weekly = useMemo(() => weeklyAggregate(), []);

  const attendanceSeries = useMemo(() => {
    const pts = weekly.map((w) => [w.day, w.fin] as [number, number]);
    return segments(pts, 21).map((s, i) => ({
      name: i === 0 ? "Weekly finishers" : " ",
      color: ACCENT,
      points: s,
    }));
  }, [weekly]);

  const rainBars = useMemo(() => {
    const sums = RAIN_BUCKETS.map(() => ({ sum: 0, n: 0 }));
    for (const row of PANEL) {
      const r = row.week.rain;
      let i = 0;
      while (i < RAIN_BUCKETS.length - 1 && r > RAIN_BUCKETS[i].hi) i++;
      sums[i].sum += row.week.fin / row.event.attendance;
      sums[i].n += 1;
    }
    return RAIN_BUCKETS.map((b, j) => ({
      label: b.label,
      value: sums[j].n ? (sums[j].sum / sums[j].n) * 100 : 0,
      note: `${fmtInt(sums[j].n)} weeks`,
    }));
  }, []);

  const antecedent = useMemo(() => {
    const pts: { x: number; y: number; label: string; meta: string }[] = [];
    for (let i = 0; i < PANEL.length; i += 9) {
      const row = PANEL[i];
      pts.push({
        x: row.week.rain7,
        y: (row.week.fin / row.event.attendance) * 100,
        label: `${row.event.name} · ${row.week.iso}`,
        meta: `${row.week.rain.toFixed(1)} mm today`,
      });
    }
    return pts;
  }, []);

  const attResp = wm.response.map((r) => [r.temp, r.pct] as [number, number]);
  const attBand = {
    color: ACCENT,
    upper: wm.response.map((r) => [r.temp, r.hi] as [number, number]),
    lower: wm.response.map((r) => [r.temp, r.lo] as [number, number]),
  };
  const paceResp = pm.response.map((r) => [r.temp, r.sec] as [number, number]);
  const paceBand = {
    color: TEAL,
    upper: pm.response.map((r) => [r.temp, r.hi] as [number, number]),
    lower: pm.response.map((r) => [r.temp, r.lo] as [number, number]),
  };

  const at = (t: number) => wm.response.reduce((b, r) => (Math.abs(r.temp - t) < Math.abs(wm.response[b].temp - t) ? wm.response.indexOf(r) : b), 0);
  const hot = wm.response[at(24)];

  return (
    <Section
      id="weather"
      index="05"
      eyebrow="Weather"
      title={
        <>
          The one variable you cannot
          <br />
          randomise. <em>Until you can.</em>
        </>
      }
      lede="Weather is assigned to Saturdays by nobody. That is exactly what makes it useful: within an event, across eight years, it moves like an experiment."
    >
      <div className="kpi-strip" style={{ marginBottom: 22 }}>
        <Stat value={fmtInt(wm.n)} label="event-weeks in the panel" provenance="simulated" />
        <Stat value={fmtInt(wm.events)} label="events, fixed effects" provenance="simulated" />
        <Stat
          value={fmtPct(hot.pct, 0)}
          label={`attendance at 24°C vs 12°C`}
          provenance="derived"
        />
        <Stat value={`${wm.fit.r2.toFixed(2)}`} label="within-event R²" note="weather + season + shocks" provenance="derived" />
        <Stat value={fmtInt(Math.round(wm.fit.n / wm.events))} label="Saturdays per event" note="balanced panel" provenance="derived" />
      </div>

      <div className="grid grid--2">
        <Panel>
          <PanelHead
            title="Temperature response — attendance"
            sub="Restricted cubic spline, 4 knots, event fixed effects, annual harmonics. Reference 12 °C. Shaded band: 95% CI by delta method."
            right={<Chip kind="derived" />}
          />
          <LineChart
            series={[{ name: "Attendance vs 12 °C", color: ACCENT, points: attResp }]}
            band={attBand}
            height={300}
            yLabel="Attendance change"
            formatY={(v) => `${v > 0 ? "+" : ""}${v.toFixed(0)}%`}
            formatX={(v) => `${v.toFixed(0)}°`}
            zeroLine
            legend={false}
          />
          <p className="source">
            The optimum is broad — flat from roughly 5 °C to 13 °C — and losses are asymmetric:
            heat hurts far more than equivalent cold. The shape is estimated, not imposed.
          </p>
        </Panel>

        <Panel>
          <PanelHead
            title="Temperature response — pace"
            sub="Log mean finish time, same design. Converted to seconds at the grand mean finish time."
            right={<Chip kind="derived" />}
          />
          <LineChart
            series={[{ name: "Seconds vs 12 °C", color: TEAL, points: paceResp }]}
            band={paceBand}
            height={300}
            yLabel="Pace penalty"
            formatY={(v) => `${v > 0 ? "+" : ""}${v.toFixed(0)}s`}
            formatX={(v) => `${v.toFixed(0)}°`}
            zeroLine
            legend={false}
          />
          <p className="source">
            Below 10 °C the curve is nearly flat; above 18 °C it climbs. The field slows at roughly{" "}
            {Math.abs(
              (pm.response[pm.response.length - 1].sec - pm.response[0].sec) /
                (pm.response[pm.response.length - 1].temp - pm.response[0].temp),
            ).toFixed(1)}{" "}
            s per °C across the observed range.
          </p>
        </Panel>
      </div>

      <div className="grid grid--sidebar" style={{ marginTop: 18 }}>
        <Panel>
          <PanelHead
            title="Rain on the morning"
            sub="Descriptive: mean attendance as a percentage of each event's own average, by rainfall bucket."
            right={<Toggle
              ariaLabel="Rain view"
              value={view}
              onChange={setView}
              options={[
                { value: "attendance", label: "Attendance" },
                { value: "weeks", label: "Weeks" },
              ]}
            />}
          />
          <div style={{ display: "grid", gridTemplateColumns: `repeat(${rainBars.length}, 1fr)`, gap: 10, alignItems: "end", height: 230, marginTop: 10 }}>
            {rainBars.map((b) => {
              const height = Math.max(4, (b.value / 105) * 190);
              return (
                <div key={b.label} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6 }}>
                  <span className="mono" style={{ fontSize: 10.5 }}>{b.value.toFixed(0)}</span>
                  <div
                    style={{
                      width: "100%",
                      height,
                      background: b.value < 96 ? ACCENT : TEAL,
                      opacity: 0.82,
                      borderRadius: "2px 2px 0 0",
                    }}
                    title={`${b.note} · index ${b.value.toFixed(1)}`}
                  />
                  <span className="mono" style={{ fontSize: 9.5, color: "var(--muted)" }}>{b.label}</span>
                </div>
              );
            })}
          </div>
          <p className="source">
            Index 100 = the event's multi-year average. Bars below 100 mean a wetter-than-usual
            morning is a quieter-than-usual morning.
          </p>
        </Panel>

        <Panel>
          <PanelHead
            title="Marginal effects, with multiplicity control"
            sub="Benjamini–Hochberg q-values across the reported family."
            right={<Chip kind="derived" />}
          />
          <Forest
            rows={effects
              .filter((e) => e.unit === "% attendance")
              .map((e) => ({
                label: `${e.label} · ${e.change}`,
                estimate: e.estimate,
                lo: e.lo,
                hi: e.hi,
              }))}
            unit="% attendance vs baseline"
          />
          <div className="hr" />
          <Note>
            Weather effects are small on an ordinary Saturday and large at the tails. A 24 °C morning
            carries roughly {fmtPctPlain(Math.abs(hot.pct), 0)}% fewer finishers than a 12 °C one; a
            wet morning about 9% fewer. Both are smaller than the week-to-week noise, which is why
            single-event comparisons mislead.
          </Note>
        </Panel>
      </div>

      <Panel tone="dark" style={{ marginTop: 18 }}>
        <PanelHead
          title="Eight years of Saturdays"
          sub="Long-panel events only. The gap is the 2020–21 suspension; it is a gap in the data, not a zero."
          right={<Chip kind="simulated" />}
        />
        <LineChart
          series={attendanceSeries}
          height={300}
          yLabel="Finishers, all long-panel events"
          formatY={(v) => fmtInt(v)}
          formatX={(v) => `${Math.round(2018 + v / 365.25)}`}
          markers={[
            { x: dayOf(2020, 3, 21), label: "suspension" },
            { x: dayOf(2021, 7, 24), label: "return" },
          ]}
          dark
          legend={false}
        />
        <div className="grid grid--3" style={{ marginTop: 18 }}>
          <Stat value="−13m" label="finishes lost, 2020–23" note="published ITS estimate, UK" provenance="measured" />
          <Stat value="−8%" label="attendance, first winter back" note="simulated recovery path" provenance="simulated" />
          <Stat value={`${weekly.length}`} label="observed Saturdays" note="panel, excluding suspension" provenance="simulated" />
        </div>
        <p className="source">
          The interrupted time series replicates the published finding that participation did not
          return to trend after reopening, and that the shortfall was similar across deprivation
          quintiles. In this demo the magnitudes are generated, not measured.
        </p>
      </Panel>

      <div className="grid grid--sidebar-left" style={{ marginTop: 18 }}>
        <Panel>
          <PanelHead
            title="Antecedent rainfall"
            sub="Seven-day total against attendance index. Does wet ground keep people home, beyond the sky at 09:00?"
            right={<Chip kind="derived" />}
          />
          <Scatter
            points={antecedent}
            xLabel="Rain, previous 7 days (mm)"
            yLabel="Attendance index"
            formatX={(v) => v.toFixed(0)}
            formatY={(v) => `${v.toFixed(0)}`}
            height={280}
            color={SAND}
            pointOpacity={0.35}
          />
        </Panel>
        <Panel>
          <PanelHead title="What this design can and cannot say" />
          <ul className="stack" style={{ gap: 10, fontSize: 12.5, color: "var(--muted)" }}>
            <li>
              <strong style={{ color: "var(--ink)" }}>Can.</strong> Weather's effect on attendance and
              pace within an event, net of season, event trend and persistent event character.
            </li>
            <li>
              <strong style={{ color: "var(--ink)" }}>Cannot.</strong> Separate weather from anything
              else that varies week to week and is correlated with it — holidays, fixture clashes,
              local news. Annual harmonics help; they do not solve it.
            </li>
            <li>
              <strong style={{ color: "var(--ink)" }}>Will not.</strong> Claim a temperature effect on
              <em> who</em> attends without individual data. Compositional change is invisible in
              event-level counts.
            </li>
          </ul>
          <div className="hr" />
          <div className="grid grid--2">
            <Stat value={fmtClock(pm.response[0].sec + 1705)} label="cold-morning mean time" note="12 °C baseline" provenance="derived" />
            <Stat value={`${fmtP(wm.fit.p[3])}`} label="p, rain coefficient" note="cluster-robust" provenance="derived" />
          </div>
        </Panel>
      </div>

      <div className="row" style={{ marginTop: 14 }}>
        <Legend items={[{ label: "attendance", color: ACCENT }, { label: "pace", color: TEAL }]} />
        <span className="source" style={{ margin: 0 }}>
          Bands are 95% confidence intervals. Estimates use cluster-robust standard errors by event.
        </span>
      </div>
    </Section>
  );
}
