import { useMemo } from "react";
import { Chip, Note, Panel, PanelHead, Section, SourceLine, Stat, DataTable } from "../components/ui";
import { ACCENT, Bars, INK, LineChart } from "../components/charts";
import { fmtClock, fmtInt } from "../lib/format";
import {
  ARCHIVE,
  ARCHIVE_EVENTS,
  ARCHIVE_TOTALS,
  ENV_SERIES,
  FIELD_BARS,
  RANGES,
  SHARES,
} from "../lib/realPanel";

const pct = (x: number | null, digits = 1) =>
  x === null ? "—" : `${(x * 100).toFixed(digits)}%`;

const TIME_LO = 1200; // 20:00
const TIME_HI = 3300; // 55:00
const pos = (secs: number) => `${((secs - TIME_LO) / (TIME_HI - TIME_LO)) * 100}%`;

function pearson(pairs: [number, number][]): number | null {
  const n = pairs.length;
  if (n < 3) return null;
  const mx = pairs.reduce((a, [x]) => a + x, 0) / n;
  const my = pairs.reduce((a, [, y]) => a + y, 0) / n;
  let sx = 0;
  let sy = 0;
  let sxy = 0;
  for (const [x, y] of pairs) {
    sx += (x - mx) ** 2;
    sy += (y - my) ** 2;
    sxy += (x - mx) * (y - my);
  }
  return sx > 0 && sy > 0 ? sxy / Math.sqrt(sx * sy) : null;
}

export function Archive() {
  const usableWeeks = useMemo(
    () =>
      ARCHIVE_EVENTS.flatMap((e) =>
        e.weeks.filter((w) => w.complete && w.finishers !== null && w.median_secs !== null),
      ),
    [],
  );

  const corr = useMemo(
    () => pearson(usableWeeks.map((w) => [w.finishers as number, w.median_secs as number])),
    [usableWeeks],
  );

  const spread = useMemo(() => {
    const ratios = usableWeeks
      .filter((w) => w.p10_secs !== null && w.p90_secs !== null)
      .map((w) => (w.p90_secs as number) / (w.p10_secs as number));
    const sorted = [...ratios].sort((a, b) => a - b);
    return sorted.length ? sorted[Math.floor(sorted.length / 2)] : null;
  }, [usableWeeks]);

  const tempDelta = useMemo(() => {
    const b = ENV_SERIES.find((e) => e.slug === "bushy");
    const c = ENV_SERIES.find((e) => e.slug === "chermside");
    if (!b || !c || b.medianTemp === null || c.medianTemp === null) return null;
    return c.medianTemp - b.medianTemp;
  }, []);

  const busiest = ARCHIVE_TOTALS.busiest;

  return (
    <Section
      id="archive"
      index="02"
      eyebrow="Real results · 2025 archive panel"
      title={
        <>
          {ARCHIVE_TOTALS.events} events,
          <br />
          {ARCHIVE_TOTALS.weeks} captured Saturdays.
        </>
      }
      lede={`The four-event sample in section 01 was a pilot. This is the harvest behind it: every 2025 results page the Internet Archive holds for ${ARCHIVE_TOTALS.eventsAttempted} parkruns, replayed this pass and parsed to de-identified rows, then reduced to event-week aggregates here. ${ARCHIVE_TOTALS.eventsAttempted - ARCHIVE_TOTALS.events} of those events returned nothing usable, so ${ARCHIVE_TOTALS.events} contribute. It is still a sample — ${ARCHIVE_TOTALS.weeks} of ${ARCHIVE_TOTALS.eventsAttempted * ARCHIVE.coverage.saturdaysInYear} possible event-weeks — and every panel below says so.`}
    >
      <div className="grid grid--4 grid--stats" style={{ gap: 18, marginBottom: 20 }}>
        <Stat
          value={ARCHIVE_TOTALS.events}
          label="events with captures"
          note={`${ARCHIVE_TOTALS.eventsAttempted} attempted; 2 returned nothing`}
          provenance="measured"
        />
        <Stat
          value={fmtInt(ARCHIVE_TOTALS.rows)}
          label="de-identified rows"
          note={`${ARCHIVE_TOTALS.weeks} event-weeks`}
          provenance="measured"
        />
        <Stat
          value={pct(ARCHIVE_TOTALS.shareOfSeason)}
          label="of a full season"
          note={`${ARCHIVE_TOTALS.weeks} of ${ARCHIVE_TOTALS.eventsAttempted * ARCHIVE.coverage.saturdaysInYear} event-weeks`}
          provenance="derived"
          accent
        />
        <Stat value={`k ≥ ${ARCHIVE_TOTALS.minCell}`} label="release floor" note="smaller cells are null" provenance="derived" />
      </div>

      <div className="grid grid--2">
        <Panel>
          <PanelHead
            title="Field size on every captured Saturday"
            sub="Each bar is one archived results page, largest field first. Bushy on 12 July is the outlier the whole panel is anchored by."
            right={<Chip kind="measured" />}
          />
          <Bars
            data={FIELD_BARS.map((b, i) => ({
              ...b,
              color: i === 0 ? ACCENT : INK,
            }))}
            height={FIELD_BARS.length * 24 + 16}
            formatValue={(v) => fmtInt(v)}
            unit="finishers"
          />
          <p className="source">
            Read the lengths, not the order: the median captured field is{" "}
            {fmtInt(
              [...FIELD_BARS].sort((a, b) => a.value - b.value)[Math.floor(FIELD_BARS.length / 2)]?.value ?? 0,
            )}{" "}
            finishers and the largest is {fmtInt(busiest?.finishers ?? 0)}. Field size is a property of the
            event, not of the week, so this chart measures coverage as much as attendance.
          </p>
        </Panel>

        <Panel>
          <PanelHead
            title="Where each field finishes"
            sub="10th percentile to 90th percentile of finish time, with the median marked. One row per event with at least one complete capture."
            right={<Chip kind="derived" />}
          />
          <div className="rangeChart">
            <div className="rangeChart__axis">
              <span>{fmtClock(TIME_LO)}</span>
              <span>{fmtClock((TIME_LO + TIME_HI) / 2)}</span>
              <span>{fmtClock(TIME_HI)}</span>
            </div>
            {RANGES.map((r) => (
              <div className="rangeChart__row" key={r.slug}>
                <span className="rangeChart__label">{r.slug}</span>
                <div className="rangeChart__track">
                  {r.p10 !== null && r.p90 !== null && (
                    <div
                      className="rangeChart__band"
                      style={{ left: pos(r.p10), width: `${((r.p90 - r.p10) / (TIME_HI - TIME_LO)) * 100}%` }}
                    />
                  )}
                  <div className="rangeChart__median" style={{ left: pos(r.median) }} />
                </div>
                <span className="rangeChart__value">{fmtClock(r.median)}</span>
              </div>
            ))}
          </div>
          <p className="source">
            The pooled p90/p10 ratio is {spread ? spread.toFixed(2) : "—"} — the slowest tenth of a field takes
            roughly {spread ? Math.round(spread) : "—"}× as long as the fastest tenth. That spread is why a
            mean finish time hides more than it shows.
          </p>
        </Panel>
      </div>

      <div className="grid grid--3-2" style={{ marginTop: 18 }}>
        <Panel>
          <PanelHead
            title="Who turns up, and how often they are new"
            sub="Averaged over each event's complete captures. Shares are of timed finishers."
          />
          <DataTable
            columns={["Event", "Weeks", "Median field", "First-timers", "PBs", "Women"]}
            align={["left", "right", "right", "right", "right", "right"]}
            dense
            rows={SHARES.map((s) => [
              s.slug,
              s.weeks,
              s.medianField === null ? "—" : fmtInt(s.medianField),
              pct(s.firstTimer),
              pct(s.pb),
              pct(s.female),
            ])}
          />
          <p className="source">
            First-timer share is the share of the field running that event for the first time, not new to
            parkrun; PB share is the share recording a personal best at that event. Both come from the
            archived page&rsquo;s own flags, so a change in parkrun&rsquo;s page format would move them.
          </p>
        </Panel>

        <Panel tone="dark" className="stack">
          <PanelHead title="What the coverage can and cannot support" sub="The constraint is weeks, not rows." />
          <div className="provenance">
            <div className="provenance__row">
              <span className="provenance__key">Captured</span>
              <span className="provenance__val">
                {ARCHIVE_TOTALS.weeks} event-weeks across {ARCHIVE_TOTALS.events} events —{" "}
                {ARCHIVE_EVENTS.filter((e) => e.weeks_captured >= 3).length} events have three or more.
              </span>
            </div>
            <div className="provenance__row">
              <span className="provenance__key">Excluded</span>
              <span className="provenance__val">
                {ARCHIVE_EVENTS.reduce(
                  (n, e) => n + e.weeks.filter((w) => !w.complete).length,
                  0,
                )}{" "}
                captures whose parsed rows disagree with the page&rsquo;s finisher count by more than 2%.
              </span>
            </div>
            <div className="provenance__row">
              <span className="provenance__key">Correlation</span>
              <span className="provenance__val">
                Field size vs median finish time, across usable weeks: r ={" "}
                {corr === null ? "—" : corr.toFixed(2)}. Descriptive only — event identity drives both.
              </span>
            </div>
            <div className="provenance__row">
              <span className="provenance__key">Geometry</span>
              <span className="provenance__val">
                OSM discovery ran for all 16 events; none passed the 5 km ±2% check, so no course shape is
                drawn. Reasons are recorded in <span className="mono">data/courses/index.json</span>.
              </span>
            </div>
          </div>
          <Note tone="warn">
            This is a cross-section. It cannot carry a within-panel return hazard, a season-long trend, or
            anything about the 816 event-weeks nobody archived. Those stay in the simulation, labelled as
            such.
          </Note>
        </Panel>
      </div>

      <div className="grid grid--2" style={{ marginTop: 18 }}>
        <Panel>
          <PanelHead
            title="Temperature at the 09:00 start, week by week"
            sub="ERA5 via Open-Meteo, joined to each event's local Saturday. London and Brisbane in the same year."
          />
          <LineChart
            series={ENV_SERIES.map((e) => ({
              name: e.slug,
              color: e.colour,
              points: e.temperature,
            }))}
            height={280}
            yLabel="°C"
            xLabel="day of 2025"
            xDomain={[0, 365]}
            formatX={(v) => String(Math.round(v))}
            formatY={(v) => `${Math.round(v)}`}
          />
          <p className="source">
            Median start temperature: bushy {ENV_SERIES[0]?.medianTemp?.toFixed(1) ?? "—"} °C, chermside{" "}
            {ENV_SERIES[1]?.medianTemp?.toFixed(1) ?? "—"} °C
            {tempDelta !== null ? ` — a ${Math.abs(tempDelta).toFixed(1)} °C gap in the same calendar year` : ""}
            , and the seasons run in opposite directions. Any model that shares a seasonal term across
            hemispheres is wrong by construction.
          </p>
        </Panel>

        <Panel>
          <PanelHead
            title="How high the sun is when the run starts"
            sub="Solar elevation at the local start hour, computed from the archived timestamp and the event's coordinates."
          />
          <LineChart
            series={ENV_SERIES.map((e) => ({
              name: e.slug,
              color: e.colour,
              points: e.sun,
            }))}
            height={280}
            yLabel="degrees"
            xLabel="day of 2025"
            xDomain={[0, 365]}
            formatX={(v) => String(Math.round(v))}
            formatY={(v) => `${Math.round(v)}°`}
          />
          <p className="source">
            Mean start elevation: bushy {ENV_SERIES[0]?.meanSun?.toFixed(1) ?? "—"}°, chermside{" "}
            {ENV_SERIES[1]?.meanSun?.toFixed(1) ?? "—"}°. Brisbane starts near sunrise all year, so its
            winter runs finish in full daylight while London&rsquo;s winter runs start below the horizon
            line for much of the field.
          </p>
        </Panel>
      </div>

      <SourceLine>
        {fmtInt(ARCHIVE_TOTALS.rows)} de-identified rows from {ARCHIVE_TOTALS.weeks} Internet Archive
        captures of parkrun results pages, reduced to event-week aggregates at k ≥{" "}
        {ARCHIVE_TOTALS.minCell} by <span className="mono">pipeline/src/panel.py</span>; environment from
        ERA5 via Open-Meteo (CC-BY 4.0), computed by <span className="mono">pipeline/src/environment.py</span>.
        Panel generated {ARCHIVE.generated}. Licence status: needs review — parkrun grants no reuse licence,
        so only aggregates are shown and no page content is reproduced.
      </SourceLine>
    </Section>
  );
}
