import { Chip, DataTable, Note, Panel, PanelHead, Section, SourceLine, Stat } from "../components/ui";
import { LineChart, ACCENT, TEAL, Legend } from "../components/charts";
import {
  BENCHMARK,
  BENCHMARK_BANDS,
  BENCHMARK_CELLS,
  BENCHMARK_SERIES,
  PARKRUN_BENCHMARK,
  PARKRUN_STATS,
  bandAt,
  fmtClock,
} from "../lib/benchmark";

export function Benchmark() {
  const src = BENCHMARK.source;
  const pr = PARKRUN_BENCHMARK;
  const prSrc = pr.source;

  return (
    <Section
      id="benchmark"
      index="08"
      eyebrow="External benchmarks · transcribed"
      title={
        <>
          Five kilometres, measured two ways.
          <br />
          Both published. Neither modelled.
        </>
      }
      lede="Two reference points, each copied cell by cell from a published table and stored with its URL, retrieval date and table title. One is parkrun itself — the median UK finish time across 29.5 million participations. The other is US timed races, whose age-and-sex table reports means. They are kept apart on this page because a parkrun median and a US race mean describe different populations."
    >
      <Panel>
        <PanelHead
          title="UK parkrun, 2014–2019: the median finisher"
          sub="Every 5K parkrun participation in the UK across six years. This is parkrun itself."
          right={<Chip kind="measured" />}
        />
        <div className="grid grid--3" style={{ gap: 18, marginBottom: 18 }}>
          {(["overall", "male", "female"] as const).map((k) => (
            <Stat
              key={k}
              value={pr.series[k].printed}
              label={pr.series[k].label}
              note={`median · IQR ${pr.series[k].iqrPrinted[0]}–${pr.series[k].iqrPrinted[1]}`}
              provenance="measured"
              accent={k === "overall"}
            />
          ))}
        </div>
        <p className="source">
          {PARKRUN_STATS.participations.toLocaleString("en-GB")} participations by{" "}
          {PARKRUN_STATS.participants.toLocaleString("en-GB")} people at {PARKRUN_STATS.locations} UK
          events over {PARKRUN_STATS.period}; the field was {pr.population.sexSplitByRun} by run. These
          are medians of the cleaned data the authors analysed, so the middle finisher sits at 27:47
          and the interquartile range is wide — half of all parkrun finishes fall between 24:08 and
          32:05. A median and a mean are not interchangeable, which is why the US figures below are
          never pooled with these.
        </p>
        <div className="provenance">
          <Row k="Paper" v={`${prSrc.authors.split(",")[0]}, et al. ${prSrc.title}. ${prSrc.journal} ${prSrc.volume}(${prSrc.issue}):${prSrc.pages}.`} />
          <Row k="DOI" v={<span className="mono">{prSrc.doi}</span>} />
          <Row k="Table" v={`“${prSrc.tableTitle}”, row “${prSrc.rowLabel}”`} />
          <Row k="Read from" v={prSrc.retrievedFromLabel} />
          <Row k="Retrieved" v={formatDate(prSrc.retrieved)} />
          <Row k="Licence" v={prSrc.licence} />
        </div>
        <SourceLine>
          Values transcribed from the accepted manuscript deposited at{" "}
          <a href={prSrc.retrievedFrom} target="_blank" rel="noreferrer">
            discovery.ucl.ac.uk
          </a>
          ; the same medians for men and women appear in the Results text, the overall median only in
          the table. Published as{" "}
          <a href={prSrc.doiUrl} target="_blank" rel="noreferrer">
            doi:{prSrc.doi}
          </a>
          .
        </SourceLine>
      </Panel>

      <div className="grid grid--3-2" style={{ marginTop: 24 }}>
        <Panel>
          <PanelHead
            title="US timed 5K races, 2018 — not parkrun"
            sub="Age across the horizontal axis, finish time up the vertical, sex as the two series."
            right={<Chip kind="measured" />}
          />
          <LineChart
            series={BENCHMARK_SERIES}
            height={320}
            yLabel="Finish time"
            xDomain={[-0.35, BENCHMARK_BANDS.length - 0.65]}
            yDomain={[1800, 3000]}
            formatY={(v) => fmtClock(v)}
            formatX={(v) => bandAt(v)}
          />
          <p className="source">
            Mean, not median: {BENCHMARK.measure.toLowerCase()}. Both series rise monotonically from
            the under-20 band, and women are slower than men in every band. The gap widens from{" "}
            {fmtClock(BENCHMARK_CELLS[0].female.seconds - BENCHMARK_CELLS[0].male.seconds)} at under-20
            to {fmtClock(BENCHMARK_CELLS[5].female.seconds - BENCHMARK_CELLS[5].male.seconds)} at 60+;
            the gap column in the table below is the page’s only computed figure.
          </p>
          <SourceLine>
            Transcribed from{" "}
            <a href={src.url} target="_blank" rel="noreferrer">
              runrepeat.com/the-us-5k-stats-page
            </a>
            , retrieved {formatDate(src.retrieved)}. Table titles as printed:{" "}
            <span className="mono">{src.printedTables[0]}</span> and{" "}
            <span className="mono">{src.printedTables[1]}</span>, column {src.figureColumn}.
          </SourceLine>
        </Panel>

        <Panel tone="dark" className="stack">
          <PanelHead title="Provenance" sub="What makes each number checkable." />
          <div className="provenance">
            <Row k="Source" v={src.publisher} />
            <Row k="Page" v={src.pageTitle} />
            <Row k="URL" v={<span className="mono">{src.url}</span>} />
            <Row k="Retrieved" v={formatDate(src.retrieved)} />
            <Row k="Published" v={`${formatDate(src.published)}; updated ${formatDate(src.updated)}`} />
            <Row k="Figure" v={`Table column ${src.figureColumn}, both printed tables`} />
            <Row k="Licence" v={src.licence} />
          </div>
          <p className="source">
            The source’s own words: “{src.exclusion}” The transcription also preserves one internal
            disagreement: the page’s prose puts the male 50s average at 36:24, while the table’s 2018
            cell reads 36:34. The cell is transcribed and the discrepancy is reported rather than
            smoothed.
          </p>
        </Panel>
      </div>

      <Panel className="stack" style={{ marginTop: 24 }}>
        <PanelHead
          title="The table, cell for cell"
          sub="US race finishers, 2018. Printed values as they appear on the source page."
          right={<Legend items={[{ label: "Women", color: ACCENT }, { label: "Men", color: TEAL }]} />}
        />
        <DataTable
          columns={["Age group", "Women", "Men", "Gap"]}
          align={["left", "right", "right", "right"]}
          rows={BENCHMARK_CELLS.map((c) => [
            c.label,
            <span className="mono">{c.female.printed}</span>,
            <span className="mono">{c.male.printed}</span>,
            <span className="mono">{fmtClock(c.female.seconds - c.male.seconds)}</span>,
          ])}
        />
        <Note>
          Scope: {BENCHMARK.scope} Means are sensitive to field composition, and the 2018 US fields
          were slower than 2009 in every band — a selection change, not a physiological one. Treat the
          table as the published benchmark it is; the parkrun analyses on this site are separate
          estimates from a simulated corpus.
        </Note>
      </Panel>
    </Section>
  );
}

function Row({ k, v }: { k: string; v: React.ReactNode }) {
  return (
    <div className="provenance__row">
      <span className="provenance__key">{k}</span>
      <span className="provenance__val">{v}</span>
    </div>
  );
}

function formatDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00Z`);
  return d.toLocaleDateString("en-GB", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
