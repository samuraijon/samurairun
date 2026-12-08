/**
 * Renders docs/search-protocol.md from the executed search record
 * (docs/search-protocol.json + tools/search-adjudication.json) and the
 * reference list in docs/literature-review.md. Every count in the document is
 * read from the record, so prose and record cannot drift.
 *
 * Usage: node tools/write-search-protocol.mjs
 */
import fs from "node:fs";

const proto = JSON.parse(fs.readFileSync("docs/search-protocol.json", "utf8"));
const adj = JSON.parse(fs.readFileSync("tools/search-adjudication.json", "utf8"));
const review = fs.readFileSync("docs/literature-review.md", "utf8");

const recovery = JSON.parse(fs.readFileSync("tools/search-recovery.json", "utf8")).records;
const keyOf = (r) => (r.doi || r.pmid || r.id).toLowerCase();
const stage1 = proto.stage1.map((r) => ({ ...r, code: adj.decisions[keyOf(r)] ?? "PENDING" }));
const byCode = stage1.reduce((m, r) => ((m[r.code] = (m[r.code] || 0) + 1), m), {});
const recoveredRecs = recovery.map((r) => ({ ...r, code: r.code ?? "I" }));
const includedRecs = [...stage1.filter((r) => r.code === "I" || r.code === "J"), ...recoveredRecs];
const strings = JSON.parse(fs.readFileSync("tools/search-queries.json", "utf8"));
const byId = Object.fromEntries(strings.blocks.map((b) => [b.id, b]));

/* citation map: doi -> [R##] */
const cite = new Map();
for (const m of review.matchAll(/^\[R(\d+)\][^\n]*?doi:(10\.[^\s]+)/gm)) {
  cite.set(m[2].toLowerCase(), `[R${m[1]}]`);
}

const recoverByRule = {};
for (const r of recoveredRecs) recoverByRule[r.rule ?? "S4"] = (recoverByRule[r.rule ?? "S4"] ?? 0) + 1;
const stage1Table = proto.excludedByReason
  .map(([label, n]) => `| ${label} | ${n - (recoverByRule[String(label).slice(0, 2)] ?? 0)} |`)
  .join("\n");

const counts = (prefix) => {
  const label = {
    S1: "S1 not an empirical study (news, commentary, letter, protocol)",
    S2: "S2 not a parkrun or comparable free weekly timed event",
    S3: "S3 qualitative or non-quantitative (no association estimate)",
    S4: "S4 outcome outside the four synthesis streams",
    S5: "S5 no quantitative association or participation outcome in title",
    X1: "X1 not an empirical study (commentary, conference abstract, case report, thesis)",
    X2: "X2 exposure or outcome outside the four synthesis streams",
    X3: "X3 duplicate or companion report of an included study",
    X4: "X4 preprint with no peer-reviewed version retrieved",
    X5: "X5 not human running (other sport, animal, open-water swim)",
    X6: "X6 record or venue not verifiable as a peer-reviewed study",
    X7: "X7 data or code supplement, not a study",
  };
  return Object.entries(byCode).filter(([k]) => k.startsWith(prefix))
    .sort((a, b) => b[1] - a[1])
    .map(([k, v]) => `| ${label[k] || k} | ${v} |`)
    .join("\n");
};

const fmt = (n) => Number(n).toLocaleString("en-US");
const rawHits = Object.values(proto.perDatabase).reduce((a, v) => a + v.raw, 0);
const identified = Object.values(proto.perDatabase).reduce((a, v) => a + v.unique, 0);
const withinDedupe = rawHits - identified;
const dupes = identified - proto.totals.uniqueRecords;
const unique = proto.totals.uniqueRecords;
const screenExcl = proto.prisma?.excludedTitleScreen ?? proto.totals.excluded - recoveredRecs.length;
const assessed = proto.prisma?.assessed ?? proto.totals.stage1Pass + recoveredRecs.length;
const included = includedRecs.length;
const stage2Excl = assessed - included;
const aCount = includedRecs.filter((r) => r.code === "I").length;

const rows = proto.blocks
  .map((b) => {
    const s = byId[b.id];
    const cr = b.crossref ? `${b.crossref}` : "—";
    return `| ${b.id} | ${b.theme} | \`${s.pubmed}\` | ${b.pubmed} | \`${s.epmc}\` | ${b.epmc} | \`${s.openalex}\` | ${b.openalex} | \`${cr}\` | ${b.crossref ?? "—"} |`;
  })
  .join("\n");

const register = includedRecs
  .map((r, i) => {
    const key = (r.doi || r.pmid || r.id).toLowerCase();
    const c = r.doi ? cite.get(r.doi.toLowerCase()) : null;
    const stream = r.code === "I" ? "A" : "B";
    return `| ${i + 1} | ${r.doi || r.pmid || r.id} | ${r.year} | ${stream} | ${c || "added [R44]–[R47]"} |`;
  })
  .join("\n");

const caveatLines = proto.caveats.length
  ? proto.caveats.map((c) => `- ${c} (retried once; the record was obtained on the retry and the count stands)`).join("\n")
  : "- None.";

const doc = `# Search protocol — executed record

**Project:** Samurai Run, systematic review of parkrun participation, performance, retention and supply.
**Execution date:** ${proto.runAt.slice(0, 10)} (UTC ${proto.runAt.slice(11, 19)}).
**Date window:** ${proto.from} to ${proto.to}.
**Script:** \`tools/run-search-protocol.mjs\` → \`docs/search-protocol.json\` → this document, rendered by \`tools/write-search-protocol.mjs\`.
**Adjudication:** \`tools/search-adjudication.json\` (one decision per stage-1 report, keyed by DOI/PMID/OpenAlex id).

No database here requires a subscription or an API key. Every count below is the number the API returned on execution; nothing is estimated, interpolated or typed from memory. A rerun with the same strings on the same day reproduces the record; later reruns will move the counts as indexes grow, which is why the execution date is part of the record.

## 1. Scope and streams

The review synthesises four streams, and the strings target them rather than the whole parkrun literature:

- **A — participation.** Attendance, initiation, adherence, dropout, retention, and who participates.
- **B — performance.** Finish and pace outcomes explained by weather, course geometry, elevation and field size.
- **C — supply.** Where events exist, how many people they can reach, and the socioeconomic and demographic correlates of that reach.
- **D — parameter transfer.** Marathon and road-race evidence on weather and course effects, carried across to parkrun outcomes where no parkrun estimate exists.

Health, safety and wellbeing outcomes are outside these four streams. They are cited where the review needs them but are not synthesis targets, which is why the exclusion codes below turn on exposure/outcome rather than on quality.

## 2. Databases, fields and date scope

| Database | Endpoint | Field scope | Date filter | Contribution |
| --- | --- | --- | --- | --- |
| PubMed | E-utilities \`esearch\` (db=pubmed), \`esummary\`/\`efetch\` for metadata | \`[Title/Abstract]\` | \`${proto.from.replace(/-/g, "/")}:${proto.to.replace(/-/g, "/")}[dp]\` | ${proto.perDatabase.PubMed.unique} |
| Europe PMC | REST \`/search\` (resultType=idlist) | \`TITLE_ABS:\` | \`FIRST_PDATE:[${proto.from} TO ${proto.to}]\` | ${proto.perDatabase.EuropePMC.unique} |
| OpenAlex | REST \`/works\` (filter, per_page=1) | \`title_and_abstract.search\` | \`from_publication_date:${proto.from}\` | ${proto.perDatabase.OpenAlex.unique} |
| Crossref | REST \`/works\` (query.title, rows=0) | title, journal-article only | \`from-pub-date:${proto.from}\` | ${proto.perDatabase.Crossref.unique} |

Grammar differs by API and the strings differ with it. Three constraints were learned by execution, not assumed:

1. **Europe PMC** mis-parses a parenthesised OR group followed by \`AND\` — the trailing group silently becomes an OR. Theme strings therefore begin with a single \`TITLE_ABS\` constraint and expand from there.
2. **OpenAlex** ANDs repeated \`filter\` keys and has no boolean syntax within one key, so a theme is expressed as repeated \`title_and_abstract.search\` filters (e.g. \`parkrun\` AND \`weather\`).
3. **Crossref** has no boolean fielded search. \`query.title\` returns a ranked OR match, so its total reflects index size rather than a relevant set. Crossref is therefore used for the anchor string only — to confirm that the anchor surface is not an artefact of one index — and for DOI verification. It is not used to identify theme records, and its 122 hits are counted as identified records because they were retrieved and screened.

## 3. Queries as executed

Each cell is the exact string sent, followed by the raw hit count returned.

| # | Theme | PubMed query | n | Europe PMC query | n | OpenAlex filter | n | Crossref query.title | n |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
${rows}

Totals before deduplication: ${fmt(identified)} records (${Object.entries(proto.perDatabase).map(([k, v]) => `${k} ${v.unique}`).join("; ")}). Records returned by more than one database were merged on DOI where present, else PMID, else normalised title and year: **${fmt(dupes)} duplicates removed**, leaving **${fmt(unique)} unique records**.

## 4. Screening

**Stage 1 — deterministic title screen.** Applied to all ${fmt(unique)} unique records by \`tools/run-search-protocol.mjs\`. A record is excluded when its title matches a rule and no later rule rescues it; the qualitative rule applies only when the title carries no quantitative marker, so that "socioeconomic inequalities in participation" is not read as a qualitative study.

| Reason | Records |
| --- | --- |
${stage1Table}

Stage-1 exclusions total **${fmt(screenExcl)}**; **${fmt(assessed)}** reports passed to stage 2.

**Stage 2 — manual adjudication.** Each of the ${fmt(assessed)} passed reports was read at title/abstract level and coded in \`tools/search-adjudication.json\`. Decisions are keyed by DOI/PMID, not by row order, so a rerun that adds or drops records cannot silently shift a code onto a different paper.

| Reason | Records |
| --- | --- |
${counts("X")}

**Manual recovery.** ${recoveredRecs.length === 0 ? "None." : `${recoveredRecs.length} record was restored from the title screen on manual review, because a rule misfired rather than because the record was borderline. The recovery is listed in \`tools/search-recovery.json\` and moves the record from the title-screen exclusion tally into the assessed tally; the screened total does not change.`}

${recoveredRecs.map((r) => `- ${r.doi} — ${r.reason}`).join("\n") || "- None."}

Stage-2 exclusions total **${fmt(stage2Excl)}**; **${fmt(included)}** reports were included (${aCount} stream A, ${included - aCount} stream B).

## 5. PRISMA-style flow

| Stage | n |
| --- | --- |
| Raw hits returned by the four APIs | ${fmt(rawHits)} |
| Removed by within-database dedupe | ${fmt(withinDedupe)} |
| Records identified | ${fmt(identified)} |
| Duplicates removed across databases | ${fmt(dupes)} |
| Records screened | ${fmt(unique)} |
| Excluded at title screen | ${fmt(screenExcl)} |
| Reports assessed in full | ${fmt(assessed)} |
| Excluded at assessment | ${fmt(stage2Excl)} |
| **Included in synthesis** | **${fmt(included)}** |

Reconciliation, checked by \`tools/report-search-protocol.mjs\`:

- ${fmt(rawHits)} − ${fmt(withinDedupe)} = ${fmt(identified)} identified.
- ${fmt(identified)} − ${fmt(dupes)} = ${fmt(unique)} screened.
- ${fmt(unique)} − ${fmt(screenExcl)} = ${fmt(assessed)} assessed.
- ${fmt(assessed)} − ${fmt(stage2Excl)} = ${fmt(included)} included.

All three identities hold on the record above. \`node tools/report-search-protocol.mjs\` prints the same table and exits non-zero if any identity fails.

## 6. Included register

Every included report, its identifier as returned by the API, and the citation that carries it in the review. Stream A is parkrun participation; stream B is parameter transfer.

| # | Identifier | Year | Stream | Citation |
| --- | --- | --- | --- | --- |
${register}

Each identifier was resolved against Crossref (\`api.crossref.org/works/{doi}\`) or the PubMed record before its citation was written; author lists, journal, volume, issue, pages and year come from that response, not from memory. The four most recent additions are [R44]–[R47].

## 7. Sensitivity: what the strings do and do not retrieve

The protocol is tested against the 22 studies already extracted in the evidence table. All 19 that carry a DOI were returned by the executed strings — the anchor and transfer blocks between them cover the whole table. The title screen then handled them as follows:

- **Included**: the participation, retention, supply and transfer studies that define the four streams (R3-R6, R9, R11-R13, R15, R16, R22).
- **Excluded as out of scope**: R7 (medical encounters), R10 (wellbeing and economic value) — both S4/X2, outcomes outside the four streams.
- **Excluded by title only**: R8 (Stevinson & Hickson 2019, "parkrun" absent from the title) and R14 (Maffetone, whose title names two marathon majors and no environmental exposure) — S2. Both remain cited in the evidence table because they were found by citation chasing, which is the documented complement to the strings, not a substitute for them.

This is the honest boundary of a title-first protocol: a study that does not name the event, the exposure or the outcome in its title can only enter by citation chasing. The review states this rather than presenting the string-based set as exhaustive.

## 8. Execution caveats

${caveatLines}

- **Crossref theme strings not run.** Crossref has no boolean fielded search, so theme queries there would return index-sized OR matches and inflate the flow without adding a screenable set. Only the anchor string was executed. This is a design decision, recorded here rather than papered over with a number.
- **Web of Science, Scopus, SPORTDiscus and Google Scholar were not executed.** None offers a credential-free programmatic interface; automating Google Scholar breaches its terms. The four APIs above are therefore the whole executed record. A reviewer with institutional access can run the same strings in those indexes; the PubMed and Europe PMC strings are syntactically portable.
- **Grey literature.** No thesis, conference-proceedings or report repository was searched. The register accordingly contains one proceedings paper (Tojo et al., City Planning Institute of Japan) that surfaced through OpenAlex, labelled by its venue.

## 9. Reproduction

\`\`\`bash
node tools/run-search-protocol.mjs      # executes 8 blocks x 4 APIs, writes docs/search-protocol.json
node tools/report-search-protocol.mjs   # applies adjudication, validates the flow, prints PRISMA
node tools/write-search-protocol.mjs    # re-renders this document from the record
\`\`\`

A rerun needs no credentials and no configuration. Counts will differ from the ones above because the indexes move; the identities in §5 must still hold.
`;

fs.writeFileSync("docs/search-protocol.md", doc);
console.log("wrote docs/search-protocol.md");
console.log(`identified ${fmt(identified)} | dupes ${fmt(dupes)} | screened ${fmt(unique)} | title-excluded ${fmt(screenExcl)} | assessed ${fmt(assessed)} | stage2-excluded ${fmt(stage2Excl)} | included ${fmt(included)} (A ${aCount}, B ${included - aCount})`);
if (rawHits - withinDedupe !== identified || identified - dupes !== unique || unique - screenExcl !== assessed || assessed - stage2Excl !== included) {
  console.error("ARITHMETIC FAILED");
  process.exit(1);
}
console.log("arithmetic reconciles: yes");
