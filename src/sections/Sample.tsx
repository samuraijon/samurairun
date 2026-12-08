import { Chip, Note, Panel, PanelHead, Section, SourceLine, Stat } from "../components/ui";
import { LineChart, Legend, WorldMap } from "../components/charts";
import { WORLD_PATH } from "../data/world";
import { fmtClock } from "../lib/benchmark";
import {
  REAL_MAP_POINTS,
  SAMPLE,
  SAMPLE_ECDF_SERIES,
  SAMPLE_EVENTS,
  SAMPLE_LEGEND,
  SAMPLE_TOTALS,
  SAMPLE_WEATHER,
  sky,
  weatherFor,
} from "../lib/parkrunSample";

const pct = (x: number) => `${(x * 100).toFixed(1)}%`;

export function Sample() {
  return (
    <Section
      id="sample"
      index="01"
      eyebrow="Real results · four events"
      title={
        <>
          Four Saturdays,
          <br />
          pulled from the source.
        </>
      }
      lede="Not the demo corpus. These are the actual results pages of three Brisbane parkruns and one in Delft — 982 timed finishers in total — read from Internet Archive captures because parkrun answers automated requests with a bot check. Names, clubs and PBs were thrown away on the way in; what is left is the distribution of who turned up and how fast they went."
    >
      <div className="grid grid--4 grid--stats" style={{ gap: 18, marginBottom: 20 }}>
        <Stat value={SAMPLE_TOTALS.events} label="events" note="one Saturday each" provenance="measured" />
        <Stat value={SAMPLE_TOTALS.finishers.toLocaleString("en-GB")} label="timed finishers" note="all four fields" provenance="measured" />
        <Stat value={fmtClock(SAMPLE_TOTALS.medianSeconds)} label="pooled median" note="all four fields" provenance="derived" accent />
        <Stat
          value={pct(SAMPLE_TOTALS.women / SAMPLE_TOTALS.finishers)}
          label="women"
          note={`${SAMPLE_TOTALS.women} of ${SAMPLE_TOTALS.finishers}`}
          provenance="derived"
        />
      </div>

      <div className="grid grid--3-2">
        <Panel>
          <PanelHead
            title="Share of the field finished, by clock time"
            sub="Each line is one event: how much of that Saturday's field had crossed the line by a given time."
            right={<Legend items={SAMPLE_LEGEND} />}
          />
          <LineChart
            series={SAMPLE_ECDF_SERIES}
            height={330}
            yLabel="Share finished"
            xDomain={[900, 4200]}
            yDomain={[0, 100]}
            formatY={(v) => `${Math.round(v)}%`}
            formatX={(v) => fmtClock(v)}
            legend={false}
          />
          <p className="source">
            Read it as a survival curve in reverse. Delftse Hout is the smallest field (70 finishers)
            and also the quickest at the median, so its curve sits left; South Bank&rsquo;s 368-strong
            field is the slowest, and its long right tail is the walkers and run-walkers. Curves are
            derived from the rows, not drawn by hand.
          </p>
          <SourceLine>
            Cumulative distribution of finish times, computed from{" "}
            {SAMPLE_TOTALS.finishers.toLocaleString("en-GB")} timed rows across four archived results
            pages, retrieved {SAMPLE.retrieved}.
          </SourceLine>
        </Panel>

        <Panel tone="dark" className="stack">
          <PanelHead title="Where these came from" sub="One page per event, captured, not scraped live." />
          <div className="provenance">
            {SAMPLE_EVENTS.map((e) => (
              <div className="provenance__row" key={e.slug}>
                <span className="provenance__key">{e.city}</span>
                <span className="provenance__val">
                  {e.name}, {formatDate(e.date)}, #{e.number} —{" "}
                  <a href={e.source.snapshotUrl} target="_blank" rel="noreferrer">
                    archived page
                  </a>{" "}
                  captured {e.source.captured.slice(0, 10)}
                </span>
              </div>
            ))}
            <div className="provenance__row">
              <span className="provenance__key">Dropped</span>
              <span className="provenance__val">runner names, clubs, personal bests — kept: position, sex, age band, age grade, time</span>
            </div>
            <div className="provenance__row">
              <span className="provenance__key">Terms</span>
              <span className="provenance__val">{SAMPLE.terms}</span>
            </div>
          </div>
          <p className="source">
            A sample, not a corpus: four events on three dates, chosen because they were the captures
            available. Nothing here estimates anything about parkrun as a whole, and the weather,
            terrain and retention sections below still run on the simulated corpus.
          </p>
        </Panel>
      </div>

      <Panel style={{ marginTop: 24 }}>
        <PanelHead
          title="The morning each field ran"
          sub="ERA5 reanalysis at the event's local start hour, from the city's coordinates."
          right={<Chip kind="measured" />}
        />
        <div className="grid grid--4" style={{ gap: 18, marginTop: 6 }}>
          {SAMPLE_EVENTS.map((e) => {
            const w = weatherFor(e.slug);
            if (!w) return null;
            return (
              <div key={e.slug} style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
                <div className="stat__label">{e.name.replace(" parkrun", "")}</div>
                <div className="stat__note">
                  {w.localTime.slice(11)} local · {formatDate(e.date)}
                </div>
                <div className="stat__value" style={{ fontSize: 28, marginTop: 8 }}>{w.values.temperature}°C</div>
                <div className="stat__note">
                  feels {w.values.apparent}°C · {sky(w.values.code)} · rain {w.values.precipitation} mm · wind{" "}
                  {w.values.wind} km/h
                </div>
              </div>
            );
          })}
        </div>
        <p className="source">
          These are reanalysis values for the reanalysis cell containing the city, not a measurement taken
          in the park, and the join rule is fixed in advance: the event's date and its local start hour.
          With four events there is nothing here to infer about weather and attendance — it is the join
          itself, shown so the pipeline can be checked. The weather model further down still runs on the
          simulated corpus.
        </p>
        <SourceLine>
          Open-Meteo historical weather API (ERA5 / ERA5-Land reanalysis, CC-BY 4.0) at{" "}
          {SAMPLE_WEATHER.events[0].place.lat.toFixed(3)}, {SAMPLE_WEATHER.events[0].place.lon.toFixed(3)} and{" "}
          {SAMPLE_WEATHER.events[1].place.lat.toFixed(3)}, {SAMPLE_WEATHER.events[1].place.lon.toFixed(3)};
          retrieved {SAMPLE_WEATHER.retrieved}. Join rule and request recorded in{" "}
          <span className="mono">data/parkrun/weather.json</span>.
        </SourceLine>
      </Panel>

      <Panel tone="dark" style={{ marginTop: 24 }}>
        <PanelHead
          title="Four real events, where they ran"
          sub="Brisbane three times and Delft once, at the city coordinates used for the weather join."
          right={<Chip kind="measured" />}
        />
        <WorldMap points={REAL_MAP_POINTS} path={WORLD_PATH} height={320} />
        <div className="row" style={{ justifyContent: "space-between", marginTop: 12 }}>
          <Legend
            items={[
              { label: "Brisbane ×3", color: "#2a6a63" },
              { label: "Delft", color: "#d92b1f" },
            ]}
          />
          <p className="source" style={{ margin: 0 }}>
            Not the simulated network above; four points from the results pages this section uses.
            Three Brisbane events share the city's coordinates; their marker carries the count.
          </p>
        </div>
      </Panel>

      <Panel className="stack" style={{ marginTop: 24 }}>
        <PanelHead
          title="The four fields"
          sub="Every figure below is computed from the archived rows; medians are run times, not estimates."
          right={<Chip kind="measured" />}
        />
        <div className="grid grid--4" style={{ gap: 18 }}>
          {SAMPLE_EVENTS.map((e) => (
            <div key={e.slug} style={{ borderTop: "1px solid var(--line)", paddingTop: 12 }}>
              <div className="stat__label">{e.name.replace(" parkrun", "")}</div>
              <div className="stat__note">
                {e.city} · {formatDate(e.date)} · #{e.number}
              </div>
              <div style={{ display: "grid", gridTemplateColumns: "1fr auto", gap: "6px 10px", marginTop: 10 }}>
                <span className="stat__note">Finishers</span>
                <span className="mono" style={{ textAlign: "right" }}>{e.finishers.toLocaleString("en-GB")}</span>
                <span className="stat__note">Median</span>
                <span className="mono" style={{ textAlign: "right" }}>{fmtClock(e.medianSeconds)}</span>
                <span className="stat__note">Women</span>
                <span className="mono" style={{ textAlign: "right" }}>{pct(e.womenShare)}</span>
                <span className="stat__note">Fastest</span>
                <span className="mono" style={{ textAlign: "right" }}>{fmtClock(e.fastestSeconds)}</span>
              </div>
            </div>
          ))}
        </div>
        <Note>
          Positions on each page include untimed runners and volunteers (for example 444 positions for
          368 timed finishers at South Bank), so “finishers” counts timed rows only. The pooled median
          is computed over all four fields together, which weights each event by its field size — it is
          a description of this sample, not a parkrun average.
        </Note>
      </Panel>
    </Section>
  );
}

function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" });
}
