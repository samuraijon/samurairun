import { useMemo } from "react";
import { Chip, DataTable, Note, Panel, PanelHead, Section, Stat } from "../components/ui";
import { Bars, Ridge, Scatter, ACCENT, SAND, TEAL } from "../components/charts";
import { COUNTRY_LABEL, EVENTS, RUNNERS, type Country } from "../lib/corpus";
import { fmtInt, fmtPctPlain } from "../lib/format";

const BARRIERS = [
  ["Inconvenient start time", 20, 24],
  ["Feeling too unfit", 13, 4],
  ["Pain, injury or illness", 12, 15],
  ["No time", 12, 21],
  ["Childcare obligations", 10, 14],
] as const;

export function People() {
  const bands = ["18–24", "25–34", "35–44", "45–54", "55–64", "65+"] as const;
  const pyramid = useMemo(() => {
    const female = bands.map((b) => RUNNERS.filter((r) => r.cohort === b && r.sex === "female").length);
    const male = bands.map((b) => RUNNERS.filter((r) => r.cohort === b && r.sex === "male").length);
    const max = Math.max(...female, ...male);
    return { female, male, max };
  }, []);

  const imdPoints = useMemo(
    () =>
      EVENTS.map((e) => ({
        x: e.imd,
        y: (e.attendance / (e.popM * 1e6)) * 1e5,
        label: `${e.name}, ${e.city}`,
        meta: `${fmtInt(e.attendance)} field · decile ${e.imd}`,
        r: 2.4,
      })),
    [],
  );

  const countryBars = useMemo(() => {
    const map = new Map<Country, { sum: number; n: number }>();
    for (const e of EVENTS) {
      const cur = map.get(e.country) ?? { sum: 0, n: 0 };
      cur.sum += e.attendance;
      cur.n += 1;
      map.set(e.country, cur);
    }
    return Array.from(map.entries())
      .map(([c, v]) => ({ label: COUNTRY_LABEL[c], value: v.sum / v.n, note: `${v.n} events` }))
      .sort((a, b) => b.value - a.value);
  }, []);

  const ridges = useMemo(() => {
    const biggest: Country[] = ["GB", "AU", "ZA", "US"];
    const colours = [ACCENT, TEAL, SAND, "#5d6b78"];
    return biggest.map((c, i) => ({
      label: COUNTRY_LABEL[c],
      color: colours[i],
      values: EVENTS.filter((e) => e.country === c).flatMap((e) => e.weeks.map((w) => w.fin)),
    }));
  }, []);

  const imdFit = useMemo(() => {
    const xs = imdPoints.map((p) => p.x);
    const ys = imdPoints.map((p) => p.y);
    const mx = xs.reduce((a, b) => a + b, 0) / xs.length;
    const my = ys.reduce((a, b) => a + b, 0) / ys.length;
    let sxy = 0;
    let sxx = 0;
    for (let i = 0; i < xs.length; i++) {
      sxy += (xs[i] - mx) * (ys[i] - my);
      sxx += (xs[i] - mx) ** 2;
    }
    const slope = sxy / sxx;
    return { slope, intercept: my - slope * mx };
  }, [imdPoints]);

  return (
    <Section
      id="people"
      index="06"
      eyebrow="People & place"
      title={
        <>
          Who is in the park,
          <br />
          and <em>who is not.</em>
        </>
      }
      lede="parkrun's own registration data carries the most uncomfortable number in the sport: 43% of people who sign up never start. The variation that matters is geographical."
    >
      <div className="kpi-strip" style={{ marginBottom: 20 }}>
        <Stat value="43%" label="registrants never start" note="UK, AU, IE · 2017–19" provenance="measured" />
        <Stat value="22%" label="start exactly once" note="same cohort" provenance="measured" />
        <Stat value="63%" label="still active at 12 months" note="survey cohort, 2014" provenance="measured" />
        <Stat value="18" label="fatalities, 702 events" note="2014–19 · 0.056 per 100k" provenance="measured" />
        <Stat value="0.26" label="serious events / 100k" note="702 UK events, 29.5m runs" provenance="measured" />
      </div>

      <div className="grid grid--sidebar">
        <Panel>
          <PanelHead
            title="The deprivation gradient"
            sub={`Attendance per 100,000 residents against the catchment's IMD decile. 10 is least deprived. n = ${EVENTS.length} composite events.`}
            right={<Chip kind="simulated" />}
          />
          <Scatter
            points={imdPoints}
            xLabel="Deprivation decile"
            yLabel="Attendance per 100k"
            xDomain={[0.5, 10.5]}
            formatX={(v) => v.toFixed(0)}
            formatY={(v) => v.toFixed(0)}
            fit={imdFit}
            height={320}
            color={ACCENT}
          />
          <p className="source">
            The slope is the thing to argue about, but the published English evidence already rules
            out the simplest explanation: events sit closer to deprived areas, yet participation is
            lower there (Smith et al. 2021), and ethnic density predicts lower participation
            independently of deprivation (Smith et al. 2020). Distance is not the binding constraint.
            Demand, supply, or both is the open question — and the founding hazard is the next test.
          </p>
          <p className="source">
            These joins are modelled. Event-level catchment and participant data are not openly
            published — parkrun releases them under approved access — so every demographic figure in
            this section is simulated and labelled as such rather than attributed to a real event.
          </p>
        </Panel>

        <div className="stack">
          <Panel>
            <PanelHead title="Age and sex composition" sub="Simulated runner histories, aggregated." right={<Chip kind="simulated" />} />
            <div className="stack" style={{ gap: 7 }}>
              {bands.map((b, i) => {
                const fw = (pyramid.female[i] / pyramid.max) * 100;
                const mw = (pyramid.male[i] / pyramid.max) * 100;
                return (
                  <div key={b} style={{ display: "grid", gridTemplateColumns: "1fr 34px 1fr", alignItems: "center", gap: 8 }}>
                    <div style={{ display: "flex", justifyContent: "flex-end" }}>
                      <div style={{ width: `${fw}%`, height: 12, background: ACCENT, opacity: 0.75, borderRadius: "2px 0 0 2px" }} title={`${pyramid.female[i]} female`} />
                    </div>
                    <span className="mono" style={{ fontSize: 9.5, textAlign: "center", color: "var(--muted)" }}>{b}</span>
                    <div>
                      <div style={{ width: `${mw}%`, height: 12, background: TEAL, opacity: 0.75, borderRadius: "0 2px 2px 0" }} title={`${pyramid.male[i]} male`} />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="row" style={{ marginTop: 10, justifyContent: "space-between" }}>
              <span className="mono" style={{ fontSize: 9.5, color: ACCENT }}>female {fmtPctPlain((RUNNERS.filter((r) => r.sex === "female").length / RUNNERS.length) * 100, 0)}</span>
              <span className="mono" style={{ fontSize: 9.5, color: TEAL }}>male {fmtPctPlain((RUNNERS.filter((r) => r.sex === "male").length / RUNNERS.length) * 100, 0)}</span>
            </div>
          </Panel>

          <Panel>
            <PanelHead title="Field size by country" sub="Mean median-field, composite events." />
            <Bars data={countryBars} formatValue={(v) => fmtInt(v)} />
          </Panel>
        </div>
      </div>

      <div className="grid grid--3-2" style={{ marginTop: 18 }}>
        <Panel>
          <PanelHead
            title="Distribution of weekly fields"
            sub="Every observed event-week, by country. Density, not counts."
            right={<Chip kind="simulated" />}
          />
          <Ridge rows={ridges} xLabel="finishers" formatX={(v) => fmtInt(v)} />
          <Note>
            Britain is not just bigger — it is wider. The Australian and South African distributions
            are tighter around a few hundred, with a long right tail from a handful of flagship
            events.
          </Note>
        </Panel>

        <Panel>
          <PanelHead
            title="Why people do not come back"
            sub="Self-reported barriers, weighted survey of registrants who never attended vs attended once."
            right={<Chip kind="measured" />}
          />
          <DataTable
            dense
            columns={["Barrier", "Never", "Once"]}
            align={["left", "right", "right"]}
            rows={BARRIERS.map(([label, never, once]) => [
              label,
              <span className="mono">{never}%</span>,
              <span className="mono">{once}%</span>,
            ])}
          />
          <div className="hr" />
          <p className="source">
            Reece et al., BMC Public Health 2022;22:83. Start time is the most cited barrier in both
            groups. Women were more likely to report feeling too unfit (OR 1.47, 95% CI 1.15–1.89 for
            never-attenders); the 65+ group reported injury far more often after a single attempt (OR
            9.96, 95% CI 4.14–24.00).
          </p>
        </Panel>
      </div>

      <Panel tone="dark" style={{ marginTop: 18 }}>
        <PanelHead title="Two cautions that decide whether this is science" />
        <div className="grid grid--2" style={{ gap: 26 }}>
          <div>
            <div className="stat__label" style={{ color: "var(--deep-text)" }}>Aggregation is not a person</div>
            <p className="note" style={{ marginTop: 8 }}>
              Joining census data to a 3 km catchment tells you about the place, not the runners.
              Inferring that a slower average time means "slower people live here" is the ecological
              fallacy with a stopwatch. Every catchment result on this page is labelled
              <em> ecological</em> for that reason.
            </p>
          </div>
          <div>
            <div className="stat__label" style={{ color: "var(--deep-text)" }}>Age grading is not a level playing field</div>
            <p className="note" style={{ marginTop: 8 }}>
              parkrun's own documentation states that age grading makes no allowance for weather or
              terrain, and that the tables are unpublished. Comparing age grades across a hilly,
              windy course and a flat, sheltered one therefore compares courses as much as people —
              which is precisely the correction this programme is trying to build.
            </p>
          </div>
        </div>
      </Panel>
    </Section>
  );
}
