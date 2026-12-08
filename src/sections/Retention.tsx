import { useMemo, useState } from "react";
import { Chip, DataTable, Note, Panel, PanelHead, Section, Stat, Toggle } from "../components/ui";
import { ACCENT, Candles, LineChart, SAND, Survival, TEAL } from "../components/charts";
import { weeklyAggregate } from "../lib/corpus";
import { retentionAt, returnModel, survivalBy } from "../lib/models";
import { fmtP, fmtPctPlain } from "../lib/format";

export function Retention() {
  const [by, setBy] = useState<"age" | "course">("age");
  const survival = useMemo(() => survivalBy(by), [by]);
  const rm = returnModel();
  const weekly = useMemo(() => weeklyAggregate(), []);

  const monthly = useMemo(() => {
    const map = new Map<string, number[]>();
    for (const w of weekly) {
      const key = w.iso.slice(0, 7);
      const arr = map.get(key) ?? [];
      arr.push(w.fin);
      map.set(key, arr);
    }
    const months = Array.from(map.entries()).sort((a, b) => a[0].localeCompare(b[0]));
    if (!months.length)
      return {
        candles: [],
        index: [],
        ma: [],
        drawdown: [],
        vol: [],
        fan: { central: [], upper: [], lower: [], horizon: 0 },
      };
    const base = months[0][1].reduce((a, b) => a + b, 0);
    const candles = months.map(([key, vals]) => {
      const idx = vals.map((v) => (v / base) * 100);
      return {
        label: key.slice(2).replace("-", "/"),
        open: idx[0],
        close: idx[idx.length - 1],
        high: Math.max(...idx),
        low: Math.min(...idx),
      };
    });
    const index = candles.map((c, i) => [i, c.close] as [number, number]);
    const ma = candles.map((_c, i) => {
      const from = Math.max(0, i - 11);
      const slice = candles.slice(from, i + 1);
      return [i, slice.reduce((a, b) => a + b.close, 0) / slice.length] as [number, number];
    });
    let peak = -Infinity;
    const drawdown = candles.map((c, i) => {
      peak = Math.max(peak, c.close);
      return [i, (c.close / peak - 1) * 100] as [number, number];
    });

    // Volatility: 12-month rolling spread of monthly index returns, in percent.
    const returns = candles.map((c, i) =>
      i === 0 ? 0 : (c.close / candles[i - 1].close - 1) * 100,
    );
    const vol = candles.map((_c, i) => {
      const from = Math.max(0, i - 11);
      const slice = returns.slice(from, i + 1);
      const mean = slice.reduce((a, b) => a + b, 0) / slice.length;
      const sd = Math.sqrt(slice.reduce((a, b) => a + (b - mean) ** 2, 0) / slice.length);
      return [i, sd] as [number, number];
    });

    // Six-month fan: drift from the last twelve months, band from the current
    // volatility. A mechanical extrapolation of the simulated corpus, not a
    // forecast for parkrun.
    const lastIdx = candles.length - 1;
    const last = candles[lastIdx].close;
    const lookback = Math.min(11, lastIdx);
    const drift = lookback > 0 ? (last / candles[lastIdx - lookback].close) ** (1 / lookback) - 1 : 0;
    const sigma = vol[lastIdx]?.[1] ?? 0;
    const horizon = 6;
    const central: [number, number][] = [];
    const upper: [number, number][] = [];
    const lower: [number, number][] = [];
    for (let t = 1; t <= horizon; t += 1) {
      const mid = last * (1 + drift) ** t;
      const band = (1.28 * sigma * Math.sqrt(t) * last) / 100;
      central.push([lastIdx + t, mid]);
      upper.push([lastIdx + t, mid + band]);
      lower.push([lastIdx + t, mid - band]);
    }

    return { candles, index, ma, drawdown, vol, fan: { central, upper, lower, horizon } };
  }, [weekly]);

  const weeks = [13, 26, 52, 104];

  return (
    <Section
      id="retention"
      index="08"
      eyebrow="Persistence"
      tone="dark"
      title={
        <>
          Attendance is a flow.
          <br />
          <em>Persistence is the stock.</em>
        </>
      }
      lede="For public health, the interesting question is not how many people turned up on Saturday. It is who is still turning up a year later — and what the course did to their chances."
    >
      <div className="grid grid--sidebar">
        <Panel tone="dark">
          <PanelHead
            title="Time to disengagement"
            sub="Kaplan–Meier, weeks since first appearance, censored at 104 weeks. Dashed lines: 95% CI."
            right={
              <Toggle
                ariaLabel="Stratify survival"
                value={by}
                onChange={(v) => setBy(v as "age" | "course")}
                options={[
                  { value: "age", label: "Age band" },
                  { value: "course", label: "Course tertile" },
                ]}
              />
            }
          />
          <Survival groups={survival.groups} dark height={330} />
          <div className="row" style={{ justifyContent: "space-between", marginTop: 10 }}>
            <span className="mono" style={{ fontSize: 10, color: "var(--deep-muted)" }}>
              log-rank p = {fmtP(survival.logRankP)}
            </span>
            <Chip kind="simulated" />
          </div>
        </Panel>

        <div className="stack">
          <Panel tone="dark">
            <PanelHead title="Retention at fixed horizons" sub="Share still participating, with 95% CI half-widths implied by Greenwood variance." />
            <DataTable
              dense
              columns={["Group", "13w", "26w", "52w", "104w"]}
              align={["left", "right", "right", "right", "right"]}
              rows={survival.groups.map((g) => [
                g.label,
                ...weeks.map((w) => (
                  <span className="mono" style={{ color: g.color }}>
                    {fmtPctPlain(retentionAt(g.curve, w) * 100, 0)}
                  </span>
                )),
              ])}
            />
            <p className="source">
              The 52-week figures bracket the published 63% twelve-month retention, which is the
              calibration target rather than a result. Disengagement is defined as no appearance in 52
              consecutive weeks; a runner who returns after a year is, correctly, not counted as
              retained.
            </p>
          </Panel>

          <Panel tone="dark">
            <PanelHead title="What predicts dropping out" sub="Logistic model, odds ratios with 95% CI, n = 7,200." />
            <DataTable
              dense
              columns={["Covariate", "OR", "95% CI", "p"]}
              align={["left", "right", "right", "right"]}
              rows={rm.odds.map((o) => [
                o.label,
                <span className="mono">{o.or.toFixed(2)}</span>,
                <span className="mono muted">
                  {o.lo.toFixed(2)}–{o.hi.toFixed(2)}
                </span>,
                <span className="mono">{fmtP(o.p)}</span>,
              ])}
            />
            <Note>
              Odds above one mean <em>more</em> likely to disengage. The age gradient is the cleanest
              signal: under-35s leave fastest, over-65s slowest. Course tertile matters less than
              people assume once field size and first-run weather are in the model.
            </Note>
          </Panel>
        </div>
      </div>

      <div className="grid grid--3-2" style={{ marginTop: 18 }}>
        <Panel tone="dark">
          <PanelHead
            title="The participation index"
            sub="Monthly open-high-low-close of total weekly finishers, indexed to 100 at the first month. Finance conventions, because they force you to look at volatility and drawdown rather than a smooth line."
            right={<Chip kind="simulated" />}
          />
          <Candles data={monthly.candles} dark height={300} yLabel="Participation index" />
          <div className="row" style={{ justifyContent: "space-between", marginTop: 8 }}>
            <span className="mono" style={{ fontSize: 9.5, color: "var(--deep-muted)" }}>
              green = month closed above open
            </span>
            <span className="mono" style={{ fontSize: 9.5, color: "var(--deep-muted)" }}>
              {monthly.candles.length} months
            </span>
          </div>
        </Panel>

        <div className="stack">
          <Panel tone="dark">
            <PanelHead title="Index and 12-month mean" />
            <LineChart
              series={[
                { name: "Index", color: ACCENT, points: monthly.index },
                { name: "12-month mean", color: SAND, points: monthly.ma, dash: true },
              ]}
              height={190}
              yLabel="Index"
              formatY={(v) => v.toFixed(0)}
              formatX={(v) => monthly.candles[Math.round(v)]?.label ?? ""}
              dark
            />
          </Panel>
          <Panel tone="dark">
            <PanelHead title="Drawdown from peak" />
            <LineChart
              series={[{ name: "Drawdown", color: TEAL, points: monthly.drawdown }]}
              height={150}
              yLabel="% from peak"
              formatY={(v) => `${v.toFixed(0)}%`}
              formatX={(v) => monthly.candles[Math.round(v)]?.label ?? ""}
              dark
              legend={false}
              zeroLine
            />
          </Panel>
        </div>
      </div>

      <Panel tone="dark" style={{ marginTop: 18 }}>
        <PanelHead
          title="Volatility and a six-month fan"
          sub="Twelve-month rolling spread of monthly index returns, then a mechanical six-month extrapolation using the last year's drift and today's volatility. It describes the simulated corpus; it is not a forecast for parkrun."
          right={<Chip kind="simulated" />}
        />
        <LineChart
          series={[
            { name: "Central path", color: ACCENT, points: monthly.fan.central },
            { name: "Upper band", color: SAND, points: monthly.fan.upper, dash: true },
            { name: "Lower band", color: SAND, points: monthly.fan.lower, dash: true },
          ]}
          height={220}
          yLabel="Index"
          formatY={(v) => v.toFixed(0)}
          formatX={(v) => {
            const i = Math.round(v);
            const label = monthly.candles[i]?.label;
            return label ?? `+${i - monthly.candles.length + 1}m`;
          }}
          dark
        />
        <div className="grid grid--3 grid--stats" style={{ marginTop: 14 }}>
          <Stat
            value={`${(monthly.vol.at(-1)?.[1] ?? 0).toFixed(2)}%`}
            label="monthly volatility"
            note="12-month rolling"
            provenance="derived"
          />
          <Stat
            value={`${monthly.fan.horizon} months`}
            label="fan horizon"
            note="80% band"
            provenance="derived"
          />
          <Stat value="6" label="market panels" note="index · mean · drawdown · vol · fan" provenance="derived" />
        </div>
      </Panel>

      <div className="grid grid--4 grid--stats" style={{ marginTop: 20 }}>
        <Stat value={`${Math.max(...weekly.map((w) => w.fin)).toLocaleString("en-GB")}`} label="peak weekly field" note="long panel" provenance="simulated" />
        <Stat value={`${((monthly.drawdown.at(-1)?.[1] ?? 0)).toFixed(1)}%`} label="current drawdown" note="vs running peak" provenance="derived" />
        <Stat value={`${(100 * (1 - retentionAt(survival.groups[0].curve, 52))).toFixed(0)}%`} label="one-year disengagement" note={survival.groups[0].label} provenance="derived" />
        <Stat value={fmtP(survival.logRankP)} label="log-rank p" note={`${survival.groups.length} strata`} provenance="derived" />
      </div>

      <Panel tone="dark" style={{ marginTop: 18 }}>
        <PanelHead title="Why survival analysis, and not a retention percentage" />
        <div className="grid grid--2" style={{ gap: 26 }}>
          <p className="note">
            A single "63% return" number hides two different things: people who never came back, and
            people who have not yet had the chance to. Kaplan–Meier uses the whole risk set and
            handles censoring honestly — someone who joined eight weeks ago contributes eight weeks of
            exposure, not a missing observation. The log-rank test compares the whole curve, not one
            arbitrary horizon.
          </p>
          <p className="note">
            The design's weakness is selection: runners differ in unobserved motivation, and course
            assignment is not random. The credible version of this analysis uses within-runner
            variation over time (weather shocks at the margin) and an instrumental-variable design
            built on forecast error, which is what Paper 3 proposes.
          </p>
        </div>
      </Panel>
    </Section>
  );
}
