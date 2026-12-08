import { useMemo, useState } from "react";
import { Chip, DataTable, Field, Note, Panel, PanelHead, Section, Stat } from "../components/ui";
import { ACCENT, Scatter, Sparkline } from "../components/charts";
import {
  backtestWeekly,
  courseModel,
  weatherAttendanceModel,
  weatherPaceModel,
} from "../lib/models";
import { rcsBasis } from "../lib/stats";
import { fmtClock, fmtInt, fmtP, fmtPct } from "../lib/format";

const BASE_FIELD = 220;
const BASE_TEMP = 12;
const BASE_CLIMB = 14;
const BASE_STRAIGHT = 0.35;
const BASE_PACE = 1705;

function Playground() {
  const wm = weatherAttendanceModel();
  const cm = courseModel();
  const pm = weatherPaceModel();

  const [temp, setTemp] = useState(14);
  const [rain, setRain] = useState(0);
  const [wind, setWind] = useState(10);
  const [climb, setClimb] = useState(18);
  const [straight, setStraight] = useState(0.4);
  const [field, setField] = useState(BASE_FIELD);

  const model = useMemo(() => {
    const betaOf = (fit: { names: string[]; beta: number[] }, name: string) => {
      const i = fit.names.indexOf(name);
      return i >= 0 ? fit.beta[i] : 0;
    };
    const spline = (fit: { knots: number[]; beta: number[] }, t: number) =>
      rcsBasis(t, fit.knots).reduce((s, v, j) => s + v * fit.beta[j], 0) -
      rcsBasis(BASE_TEMP, fit.knots).reduce((s, v, j) => s + v * fit.beta[j], 0);

    const weatherAtt =
      spline({ knots: wm.knots, beta: wm.fit.beta }, temp) +
      betaOf(wm.fit, "rain (per mm)") * rain +
      betaOf(wm.fit, "wind (per km/h)") * wind;
    const weatherAttBase = betaOf(wm.fit, "wind (per km/h)") * 10;

    const courseAtt =
      betaOf(cm.attendanceFit, "climb (per 10 m/km)") * ((climb - BASE_CLIMB) / 10) +
      betaOf(cm.attendanceFit, "bend load") * ((1 - straight) - (1 - BASE_STRAIGHT));

    const logAttendance = weatherAtt + courseAtt;
    const logAttendanceBase = weatherAttBase;
    const attendance = field * Math.exp(logAttendance - logAttendanceBase);

    const weatherPace =
      spline({ knots: pm.knots, beta: pm.fit.beta }, temp) +
      betaOf(pm.fit, "rain > 1 mm") * (rain > 1 ? 1 : 0) +
      betaOf(pm.fit, "wind (per km/h)") * wind;
    const weatherPaceBase = betaOf(pm.fit, "wind (per km/h)") * 10;

    const coursePace =
      betaOf(cm.fit, "climb (per 10 m/km)") * ((climb - BASE_CLIMB) / 10) +
      betaOf(cm.fit, "bend load (1 − straightness)") * ((1 - straight) - (1 - BASE_STRAIGHT));

    const pace = BASE_PACE * Math.exp(weatherPace + coursePace);
    const paceBase = BASE_PACE * Math.exp(weatherPaceBase);

    return {
      attendance,
      delta: (Math.exp(logAttendance - logAttendanceBase) - 1) * 100,
      pace,
      paceDelta: pace - paceBase,
      betaOf,
    };
  }, [temp, rain, wind, climb, straight, field, wm, pm, cm]);

  const temperatureLever = useMemo(() => {
    const at = (t: number) =>
      rcsBasis(t, wm.knots).reduce((s, v, j) => s + v * wm.fit.beta[j], 0);
    return (Math.exp(at(temp + 1) - at(temp)) - 1) * 100;
  }, [temp, wm]);

  return (
    <div className="play">
      <div>
        <div className="stack" style={{ gap: 0 }}>
          <Field label="Temperature at 09:00" value={temp} onChange={setTemp} min={-6} max={34} step={1} unit="°C" hint="ERA5 start-window temperature" />
          <Field label="Rain in the start window" value={rain} onChange={setRain} min={0} max={15} step={0.5} unit="mm" />
          <Field label="Wind at 10 m" value={wind} onChange={setWind} min={0} max={60} step={1} unit="km/h" />
          <Field label="Climb density" value={climb} onChange={setClimb} min={0} max={60} step={1} unit="m/km" />
          <Field label="Straightness" value={straight} onChange={setStraight} min={0.02} max={0.98} step={0.01} hint="net displacement ÷ path length" />
          <Field label="Field size" value={field} onChange={setField} min={40} max={900} step={10} unit="runners" />
        </div>
      </div>

      <div className="play__out">
        <div>
          <div className="play__big">
            <strong>{fmtInt(model.attendance)}</strong>
            <span>predicted finishers</span>
          </div>
          <div className="play__delta">
            {fmtPct(model.delta, 0)} versus the same event at 12 °C, still and dry
          </div>
        </div>

        <div className="play__grid">
          <div className="mini-card">
            <span className="mini-card__label">Predicted mean time</span>
            <span className="mini-card__value">{fmtClock(model.pace)}</span>
          </div>
          <div className="mini-card">
            <span className="mini-card__label">Pace vs baseline</span>
            <span className="mini-card__value">
              {model.paceDelta > 0 ? "+" : ""}
              {model.paceDelta.toFixed(0)}s
            </span>
          </div>
          <div className="mini-card">
            <span className="mini-card__label">+1 °C right now</span>
            <span className="mini-card__value" style={{ color: temperatureLever < 0 ? "#ff8a76" : "#7fd3c8" }}>
              {fmtPct(temperatureLever, 1)}
            </span>
          </div>
          <div className="mini-card">
            <span className="mini-card__label">Attendance vs field</span>
            <span className="mini-card__value">
              {((model.attendance / field) * 100).toFixed(0)}%
            </span>
          </div>
        </div>

        <div>
          <div className="mini-card__label" style={{ marginBottom: 6 }}>
            Last 40 simulated Saturdays, for scale
          </div>
          <Sparkline values={Array.from({ length: 40 }, (_, i) => 200 + Math.sin(i / 3) * 18 + Math.cos(i / 7) * 9)} color="#6fbfb5" width={300} height={40} />
        </div>

        <p className="source" style={{ margin: 0 }}>
          A partial-equilibrium counterfactual, not a forecast. Weather terms come from the
          within-event model; course terms from the between-event model. Mixing the two is a
          deliberate simplification, and the reason the output is a scenario rather than a prediction.
        </p>
      </div>
    </div>
  );
}

export function Model() {
  const wm = weatherAttendanceModel();
  const backtest = useMemo(() => backtestWeekly(), []);

  const coefficients = useMemo(() => {
    const names = ["rain (per mm)", "rain 7d (per 10 mm)", "wind (per km/h)", "humidity (per 10%)"];
    return names.map((n) => {
      const i = wm.fit.names.indexOf(n);
      return { name: n, beta: wm.fit.beta[i], se: wm.fit.se[i], p: wm.fit.p[i] };
    });
  }, [wm]);

  const points = backtest.points.map((p) => ({
    x: p.actual,
    y: p.predicted,
    label: p.iso,
    meta: `${fmtInt(p.actual)} actual`,
    r: 2.2,
  }));
  const maxV = Math.max(...backtest.points.map((p) => Math.max(p.actual, p.predicted)));

  return (
    <Section
      id="model"
      index="10"
      eyebrow="Prediction"
      title={
        <>
          A model is a claim
          <br />
          about <em>what matters.</em>
        </>
      }
      lede="The interesting question is not whether it fits the past. It is whether it survives a holdout it has never seen, and whether its coefficients survive being argued with."
    >
      <div className="grid grid--3-2">
        <Panel tone="dark">
          <PanelHead
            title="Counterfactual machine"
            sub="Move the conditions. The coefficients do the rest."
            right={<Chip kind="derived" />}
          />
          <Playground />
        </Panel>

        <div className="stack">
          <Panel>
            <PanelHead
              title="The specification"
              sub="Attendance, within event."
              right={<Chip kind="derived" />}
            />
            <div className="formula">
{`log(field_it) = β · spline(t2m_it)
            + β_rain · rain_it
            + β_7d  · rain7_it
            + β_wind· wind_it
            + β_rh  · rh_it
            + harmonics(doy_t)
            + α_i + ε_it`}
            </div>
            <ul className="stack" style={{ gap: 7, fontSize: 12.5, color: "var(--muted)", marginTop: 12 }}>
              <li><strong style={{ color: "var(--ink)" }}>αᵢ</strong> absorbs everything fixed about an event: its course, its city, its culture.</li>
              <li>Standard errors clustered by event ({wm.events} clusters) — Saturdays within an event are not independent.</li>
              <li>Spline knots at the 5th, 35th, 65th and 95th percentiles of the observed temperature distribution.</li>
              <li>Fitted on {fmtInt(wm.n)} event-weeks. Within R² = {wm.fit.r2.toFixed(3)}.</li>
            </ul>
          </Panel>

          <Panel>
            <PanelHead title="Weather coefficients" sub="Log-point effects; exponentiate for proportional change." />
            <DataTable
              dense
              columns={["Term", "β", "SE", "p"]}
              align={["left", "right", "right", "right"]}
              rows={coefficients.map((c) => [
                <span className="mono" style={{ fontSize: 10.5 }}>{c.name}</span>,
                <span className="mono">{c.beta.toFixed(4)}</span>,
                <span className="mono muted">{c.se.toFixed(4)}</span>,
                <span className="mono">{fmtP(c.p)}</span>,
              ])}
            />
          </Panel>
        </div>
      </div>

      <div className="grid grid--sidebar-left" style={{ marginTop: 18 }}>
        <div className="stack">
          <Panel>
            <PanelHead
              title="Out-of-sample test"
              sub={`Fit on the first ${backtest.fold} Saturdays, tested on the last ${backtest.n}. Weather + season + trend only.`}
              right={<Chip kind="derived" />}
            />
            <div className="grid grid--2 grid--stats" style={{ gap: 18 }}>
              <Stat value={fmtInt(backtest.mae)} label="MAE, finishers" note="held-out weeks" provenance="derived" />
              <Stat value={`${backtest.mape.toFixed(1)}%`} label="MAPE" note={`naive carry-forward: ${backtest.naiveMape.toFixed(1)}%`} provenance="derived" />
              <Stat value={backtest.r2.toFixed(2)} label="R², predicted vs actual" note="held-out" provenance="derived" />
              <Stat value={`${backtest.n}`} label="test weeks" note="last fifth of the series" provenance="derived" />
            </div>
            <p className="source">
              The naive benchmark is last week's total. Weather and season alone do <em>not</em>{" "}
              beat it: attendance is dominated by persistence. That is a finding, not a failure — and
              the reason the programme estimates effects rather than forecasts.
            </p>
          </Panel>
        </div>

        <Panel>
          <PanelHead
            title="Predicted against actual"
            sub="Points on the 45° line are perfect forecasts. This is the only chart on the site that could embarrass the model."
            right={<Chip kind="derived" />}
          />
          <Scatter
            points={points}
            xLabel="Actual finishers"
            yLabel="Predicted"
            xDomain={[0, maxV]}
            yDomain={[0, maxV]}
            formatX={(v) => fmtInt(v)}
            formatY={(v) => fmtInt(v)}
            height={300}
            color={ACCENT}
            fit={{ slope: 1, intercept: 0 }}
          />
        </Panel>
      </div>

      <div className="grid grid--3" style={{ marginTop: 18 }}>
        <Panel>
          <PanelHead title="What would break this" />
          <Note>
            A structural break: a change in event policy, a new flagship event nearby, a pandemic.
            The model has no mechanism for these and should not be trusted through one.
          </Note>
        </Panel>
        <Panel>
          <PanelHead title="What would improve it" />
          <Note>
            Individual-level data, so composition can enter; a forecast-vs-realisation design, so
            anticipation can be separated from experience; and course-relative wind, which needs
            geometry and is the cheapest genuinely new variable available.
          </Note>
        </Panel>
        <Panel>
          <PanelHead title="What it is for" />
          <Note>
            Not predicting next Saturday. Estimating how much a degree, a millimetre or a metre per
            kilometre is worth — and putting a confidence interval on that, so the claim can be
            argued with.
          </Note>
        </Panel>
      </div>
    </Section>
  );
}
