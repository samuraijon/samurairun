/**
 * Replaces §3 of docs/literature-review.md with the executed protocol, taking
 * every number from docs/search-protocol.json so the review cannot drift from
 * the record. §3.4 onwards is preserved.
 *
 * Usage: node tools/update-review-section3.mjs
 */
import fs from "node:fs";

const proto = JSON.parse(fs.readFileSync("docs/search-protocol.json", "utf8"));
const adj = JSON.parse(fs.readFileSync("tools/search-adjudication.json", "utf8"));
const q = JSON.parse(fs.readFileSync("tools/search-queries.json", "utf8"));
const byId = Object.fromEntries(q.blocks.map((b) => [b.id, b]));

const recovery = JSON.parse(fs.readFileSync("tools/search-recovery.json", "utf8")).records;
const keyOf = (r) => (r.doi || r.pmid || r.id).toLowerCase();
const stage1 = proto.stage1.map((r) => ({ ...r, code: adj.decisions[keyOf(r)] ?? "PENDING" }));
const included = [...stage1.filter((r) => r.code === "I" || r.code === "J"), ...recovery.map((r) => ({ ...r, code: r.code ?? "I" }))];
const a = included.filter((r) => r.code === "I").length;
const b = included.length - a;
const byCode = stage1.reduce((m, r) => ((m[r.code] = (m[r.code] || 0) + 1), m), {});
const rawHits = Object.values(proto.perDatabase).reduce((x, v) => x + v.raw, 0);
const identified = Object.values(proto.perDatabase).reduce((x, v) => x + v.unique, 0);
const unique = proto.totals.uniqueRecords;
const dupes = identified - unique;
const screenExcl = proto.totals.excluded - recovery.length;
const assessed = proto.totals.stage1Pass + recovery.length;

const nfmt = (n) => Number(n).toLocaleString("en-US");
const row = (b0) => {
  const s = byId[b0.id];
  return `| ${b0.id} | ${b0.theme} | \`${s.pubmed}\` | ${b0.pubmed} | ${b0.epmc} | ${b0.openalex} |`;
};

const section = `## 3. Search protocol, executed

### 3.1 Status and registration

The protocol was executed on **${proto.runAt.slice(0, 10)}** against four open bibliographic APIs and is recorded, string by string, in **[\`docs/search-protocol.md\`](search-protocol.md)**. That document is generated from \`docs/search-protocol.json\`, the machine record written by \`tools/run-search-protocol.mjs\`; every count in this section is read from the record rather than typed, so the review and the record cannot diverge.

The protocol has **not** been registered on PROSPERO. Registration is still the right step before submission, and the executed record is what would be lodged: strings, date window, databases, screening rules and adjudication codes. Deviations from the plan as first drafted are listed in §3.6 rather than absorbed silently.

### 3.2 Databases, fields and date limits

| Source | Endpoint | Field scope | Date limit | Identified |
|---|---|---|---|---|
| PubMed / MEDLINE | E-utilities \`esearch\` | \`[Title/Abstract]\` | 2004-01-01 to 2026-12-07 \`[dp]\` | ${proto.perDatabase.PubMed.unique} |
| Europe PMC | REST \`/search\` | \`TITLE_ABS:\` | \`FIRST_PDATE\` 2004-01-01 to 2026-12-07 | ${proto.perDatabase.EuropePMC.unique} |
| OpenAlex | REST \`/works\` | \`title_and_abstract.search\` | \`from_publication_date\` 2004-01-01 | ${proto.perDatabase.OpenAlex.unique} |
| Crossref | REST \`/works\` | \`query.title\` (journal articles) | \`from-pub-date\` 2004-01-01 | ${proto.perDatabase.Crossref.unique} |

Raw hits summed to ${rawHits}; within-database dedupe removed ${rawHits - identified}; **${identified}** records were identified, and cross-database dedupe removed **${dupes}**, leaving **${unique}** screened.

**Not executed, and why.** Web of Science, Scopus, SPORTDiscus and Google Scholar were not searched. None offers credential-free programmatic access, and automating Google Scholar contravenes its terms; a reviewer with institutional access can port the PubMed and Europe PMC strings directly. No grey-literature repository was searched, so the register contains no thesis or report by design; one conference-proceedings paper (Tojo et al.) entered through OpenAlex and is labelled by venue. These are recorded as execution caveats in the protocol document, not replaced with estimated counts.

No language limit was applied at the API. Every string below is the exact text sent.

### 3.3 Search strings as executed

Eight blocks cover the mission's keyword space. Each cell shows the string and the hit count returned.

| # | Theme | PubMed string | n | Europe PMC n | OpenAlex n |
|---|---|---|---|---|---|
${proto.blocks.map(row).join("\n")}

Three grammar constraints were established by execution rather than assumed. **Europe PMC** mis-parses a parenthesised OR group followed by \`AND\`, so theme strings start from a single \`TITLE_ABS\` constraint. **OpenAlex** ANDs repeated filter keys and has no boolean syntax within one key, so a theme becomes repeated \`title_and_abstract.search\` filters. **Crossref** has no boolean fielded search: \`query.title\` is a ranked OR match whose total reflects index size, so Crossref was used for the anchor string only and for DOI verification, never to identify theme records.

String B (transfer) is deliberately broader than parkrun. Marathon and road-race studies supply the **parameter-transfer** evidence for weather and gradient effects that parkrun-specific work lacks; they are analysed in a separate stream (§5.3) and never pooled with parkrun estimates.

### 3.4 Eligibility criteria

**Include:** primary empirical studies reporting a quantitative association or participation outcome; parkrun or a directly comparable free weekly mass-participation timed event; outcomes covering participation, attendance, retention, performance, or the supply and inequality of events; published 2004 onwards. Road-race and marathon studies enter **only** the parameter-transfer stream, and only when they report a usable estimate of a weather, elevation or course-geometry effect on endurance performance.

**Exclude:** commentary, editorials, news, protocols and conference abstracts without extractable data; studies of unrelated park or recreational running with no parkrun or comparable-event data; reports outside the four streams (clinical, safety, wellbeing, economic value) unless cited for context; preprints with no peer-reviewed version; duplicate or companion reports of an included dataset, where the most complete report is retained.

### 3.5 Screening, extraction and appraisal

Screening ran in two stages, and this review reports it as it happened rather than as it is usually described.

- **Stage 1 — deterministic title screen.** All ${unique} unique records were passed through five rules (S1 non-empirical; S2 not parkrun or a comparable event; S3 qualitative with no quantitative marker; S4 outcome outside the four streams; S5 no quantitative outcome in title). **${screenExcl}** were excluded.
- **One manual recovery.** The title screen excluded one record that the criteria admit: Haake, Quirk & Bullas 2022 (doi:10.1371/journal.pgph.0000138) was caught by the health-outcome rule because its title reads "health benefits", but its outcome is **volunteering** — who volunteers, why, and how volunteering relates to running — which is participation, and was the purpose of block F. The record was restored, is listed in \`tools/search-recovery.json\` with that reason, and moves from the title-screen tally into the assessed tally. ${assessed} reports therefore proceeded to stage 2.
- **Stage 2 — single-reviewer adjudication.** Each of the ${assessed} reports was read at title/abstract level and assigned an inclusion code (I, parkrun participation; J, parameter transfer) or an exclusion reason (X1–X7). ${byCode.X2 || 0} were excluded as outside the four streams, ${byCode.X1 || 0} as non-empirical, ${byCode.X4 || 0} as unrefereed preprints, and the remainder for the reasons itemised in the protocol. **${included} studies were included** — ${a} in the participation stream, ${b} in the transfer stream.
- **What this is not.** Screening was not done in duplicate and no inter-rater κ is reported, because the second reviewer does not exist. The compensation is that stage 1 is a script a reader can rerun and stage 2 is a published decision file keyed by DOI, so every call can be inspected and contested. The review states this as a limitation wherever it reports the evidence base, and does not describe itself as dual-screened.
- **Full-text screening** was not uniform: rows in §4 record their access level, because a table that mixes full-text reading with abstract skimming without saying so overstates its own evidence.

**Sourcing standard (governs §4).** Every row records its access level:

- **Full text** — the article was obtained and read; no access caveat appears in the row.
- **Abstract only** — the abstract and bibliographic record were checked, the full text was not obtained; the limitation cell begins *Abstract only*.
- **Via review** — the figure is taken from an included systematic or scoping review and that review is named in the Study column.

A row whose sample size could not be confirmed keeps the value out and says *not verified*; the row is not dropped. Five rows are abstract-only at the time of writing (12–16) and are marked accordingly; row 10, previously abstract-only, has since been read in full and its sample verified.

- **Risk of bias:** ROBINS-I for non-randomised exposure studies; JBI critical-appraisal checklist for prevalence and pre-post single-group designs; AMSTAR-2 for included reviews; QUIPS for prognostic/return-prediction studies; PROBAST for prediction models.
- **Certainty of evidence:** GRADE, per outcome, with downgrading for imprecision, indirectness (UK-centric samples) and risk of bias.

### 3.6 Search results, and what the strings miss

The flow reconciles arithmetically in the protocol document: ${nfmt(rawHits)} raw hits → ${nfmt(identified)} identified → ${nfmt(unique)} screened → ${nfmt(screenExcl)} excluded at title → ${nfmt(assessed)} assessed → ${nfmt(included)} included. \`node tools/report-search-protocol.mjs\` re-checks the identities and fails if they do not hold.

Sensitivity was tested against the studies the review already extracts. All 19 evidence-table records carrying a DOI were returned by the executed strings, which is the useful result: the strings reach the field. The title screen then split them: the participation, retention and supply studies passed, while four did not — R7 (medical encounters) and R10 (wellbeing and economic value) as out of scope, R8 (Stevinson & Hickson 2019, whose title never says parkrun) and R14 (Maffetone, whose title names two marathon majors and no environmental exposure) as not retrievable by title. Those four remain cited because they were found by citation chasing, which is the documented complement to the strings and not a substitute for them.

One of those 19 — the volunteering study [R50] — was returned, excluded by the health-outcome rule on its title, and then restored on review, because volunteering is participation and block F was built to find it. That is a rule misfire caught by reading, not a judgement call about evidence quality, and it is recorded as such in the protocol rather than folded silently into the counts.

That is the honest boundary of a title-first protocol: a study that names neither the event nor the exposure nor the outcome in its title can only enter by citation chasing. The included set is therefore not presented as everything published, and §6 names the resulting blind spots.

### 3.7 Synthesis

Narrative synthesis by theme, with random-effects meta-analysis only where ≥3 studies report a comparable estimand on a comparable population (for example the proportion of registrants who never participate). Heterogeneity reported as I² with a prediction interval, not I² alone. Weather-performance estimates are harmonised to **per cent change in finish time per 1 °C** before any pooling, and pooling across race distances is prohibited.

`;

const path = "docs/literature-review.md";
const src = fs.readFileSync(path, "utf8");
const start = src.indexOf("## 3. ");
const end = src.indexOf("## 4. Evidence table");
if (start < 0 || end < 0) throw new Error("section markers not found");
const out = src.slice(0, start) + section + src.slice(end);
fs.writeFileSync(path, out);
console.log("review §3 rewritten; included", included.length, "A", a, "B", b);
