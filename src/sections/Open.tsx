import { Chip, DataTable, Note, Panel, PanelHead, Section, Stat } from "../components/ui";
import { CORPUS_STATS } from "../lib/corpus";
import { ARCHIVE_TOTALS } from "../lib/realPanel";
import { fmtInt } from "../lib/format";

const RUNGS = [
  {
    status: "public",
    statusLabel: "public, not licensed",
    title: "Event results & history",
    body: (
      <>
        Every event publishes its results and an event-history table. There is no official API, and
        parkrun's terms define participation data as protected <em>Content</em>. The February 2024
        withdrawal of aggregate record pages shows the boundary is actively managed. Third-party
        scrapers exist — a 2024 MIT-licensed Python tool rebuilds the withdrawn record views from the
        public history table, through a spoofed headless browser or a manually saved page. Neither
        route is used here.
      </>
    ),
  },
  {
    status: "gated",
    statusLabel: "gated",
    title: "Bulk participation data",
    body: (
      <>
        Anonymised registration and participation records are released only through the parkrun
        Research Board at Sheffield Hallam's Advanced Wellbeing Research Centre, after review and a
        data-use agreement. Outputs must acknowledge the Board. One parkrun-derived file is genuinely open — the 2021 volunteering survey (60,680 responses, doi:10.17032/shu-180030) downloads directly — while the 2018 5K-stratified survey and the 2024 survey subset require data-sharing agreements (the latter dual-owned by parkrun and Sheffield Hallam). The same gate applies to archived outputs: a 2018 SHURDA deposit of an inactivity analysis (doi:10.17032/shu-180001) is request-only and still marked as awaiting parkrun IP confirmation.
      </>
    ),
  },
  {
    status: "open",
    statusLabel: "open · CC-BY 4.0",
    title: "Historical weather",
    body: (
      <>
        ERA5 reanalysis through the Open-Meteo archive: hourly, global, back to 1940, no key
        required. Free tier is 10,000 calls a day. This is the backbone of every weather join in the
        programme.
      </>
    ),
  },
  {
    status: "open",
    statusLabel: "open · ODbL",
    title: "Terrain & small areas",
    body: (
      <>
        OpenStreetMap for course geometry, Copernicus GLO-90 or SRTM 30 m for elevation, ONS Census
        2021 and the English Indices of Deprivation for catchment character; ABS SA2 and US ACS
        elsewhere.
      </>
    ),
  },
] as const;

const SOURCES = [
  ["Event results", "viewable only", "no API; anti-scraping policy", "—"],
  ["Event history", "viewable only", "per-event table, all seasons", "event-week counts"],
  ["Participation records", "research access", "Research Board + DUA", "individual, anonymised"],
  ["ERA5 weather", "open", "CC-BY 4.0, hourly from 1940", "event × week"],
  ["OSM course geometry", "open", "ODbL, attribution required", "course metrics"],
  ["Copernicus / SRTM DEM", "open", "90 m / 30 m global", "climb, grade"],
  ["Census / IMD", "open", "ONS, ABS, US Census", "catchment, 3 km"],
  ["Non-parkrun 5K corpora", "tables only", "RunRepeat/IAAF 2019; parkrun excluded, no dataset or licence", "age × sex; no event or date"],
];

export function Open() {
  return (
    <Section
      id="open"
      index="03"
      eyebrow="Data access"
      title={
        <>
          The data is public.
          <br />
          It is not <em>open</em>.
        </>
      }
      lede="Those are different things, and the difference decides what this project can honestly claim. Four layers, four different permissions — and one of them is why the numbers on this page are simulations."
    >
      <div className="ladder">
        {RUNGS.map((r) => (
          <div className="rung" key={r.title}>
            <div className={`rung__status ${r.status}`}>
              <span className="dot" />
              {r.statusLabel}
            </div>
            <h3 className="rung__title">{r.title}</h3>
            <p className="rung__body">{r.body}</p>
          </div>
        ))}
      </div>

      <div className="grid grid--3-2" style={{ marginTop: 28 }}>
        <Panel>
          <PanelHead
            title="parkrun does not condone the scraping of our data."
            sub="parkrun, /scraping. The site also blocks automated clients, and the terms prohibit reproducing participation data without permission."
            right={<Chip kind="measured" />}
          />
          <p className="note">
            So this project never requests the live site, ships no scraper against parkrun, and
            does not reproduce results pages or runner identities. The one real-data sample here
            (section 01) is four archived results pages — three Brisbane events and one in Delft —
            reduced to aggregates and anonymised rows, with names, clubs and personal bests discarded
            at ingestion. Any wider set is read the same way: Internet Archive captures only, one
            Saturday at a time, de-identified at ingestion (decision D-002). The 2025 harvest stands
            at {ARCHIVE_TOTALS.events} events and {ARCHIVE_TOTALS.weeks} weeks —{" "}
            {ARCHIVE_TOTALS.rows.toLocaleString("en-GB")} de-identified rows — and that is a
            cross-section, not a panel. Its <strong>aggregates</strong> are published in section 02, at k ≥ 10, with
            coverage stated on every chart (decision D-005); its rows stay in the analysis
            environment.
          </p>
          <div className="hr" />
          <div className="grid grid--2">
            <div>
              <div className="stat__label">The sanctioned route</div>
              <p className="note" style={{ marginTop: 6 }}>
                Research Board application → ethical approval → data-use agreement → anonymised
                extract. Not pursued in this phase (decision D-001); the reason and the consequence
                are recorded in the plan and the QMS decision log.
              </p>
            </div>
            <div>
              <div className="stat__label">What this phase uses</div>
              <p className="note" style={{ marginTop: 6 }}>
                A de-identified harvest of archived pages: event, date, position, sex, age band, age
                grade, time and cumulative run count, for {ARCHIVE_TOTALS.events} events and{" "}
                {ARCHIVE_TOTALS.weeks} weeks so far. With one to nineteen weeks per event it is a
                cross-section, not a panel, and cannot carry the within-panel return hazard. Individual rows never leave the analysis environment;
                only event-week aggregates, suppressed below ten, are published.
              </p>
            </div>
          </div>
        </Panel>

        <Panel tone="dark">
          <PanelHead title="The demo corpus" sub="What you are actually looking at." />
          <div className="grid grid--2" style={{ gap: 14 }}>
            <Stat value={fmtInt(CORPUS_STATS.events)} label="composite events" provenance="simulated" />
            <Stat value={fmtInt(CORPUS_STATS.weeks)} label="event-weeks" provenance="simulated" />
            <Stat value={fmtInt(CORPUS_STATS.runners)} label="runner histories" provenance="simulated" />
            <Stat value={`${CORPUS_STATS.from.slice(0, 4)}–${CORPUS_STATS.to.slice(0, 4)}`} label="coverage" provenance="simulated" />
          </div>
          <p className="note" style={{ marginTop: 16 }}>
            Cities and coordinates are real. Event names are composites, and every observation is
            generated by a seeded model calibrated to published magnitudes — the temperature optimum
            from the marathon literature, the 63% twelve-month retention from Stevinson &amp;
            Hickson, the 43% never-participate rate from Reece et al.
          </p>
          <p className="source">
            No figure on this page describes an actual parkrun event. The estimators applied to the
            corpus are real, and the pipeline that would run them on approved data is included.
          </p>
        </Panel>
      </div>

      <Panel className="stack" tone="dark" >
        <PanelHead
          title="Source ledger"
          sub="Every layer, its permission, and the unit at which it joins."
        />
        <DataTable
          columns={["Layer", "Access", "Terms", "Join key"]}
          rows={SOURCES.map((r) => [
            <span className="mono" style={{ fontSize: 11.5 }}>{r[0]}</span>,
            r[1],
            <span className="muted">{r[2]}</span>,
            <span className="mono" style={{ fontSize: 11 }}>{r[3]}</span>,
          ])}
        />
        <Note>
          Two consequences follow, and they shape the whole programme. First: weather is exogenous
          and freely available at high resolution, so the exposure side can be built without
          permission. Second: participation is not, so the outcome side needs governance — which
          makes pre-registration and reproducibility the price of entry.
        </Note>
      </Panel>
    </Section>
  );
}
