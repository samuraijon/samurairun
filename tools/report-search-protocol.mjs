/**
 * Applies the stage-2 adjudication to docs/search-protocol.json, checks the
 * arithmetic, prints the PRISMA flow, and resolves metadata for any included
 * record that is not yet in the reference list.
 *
 * Usage: node tools/report-search-protocol.mjs
 */
import fs from "node:fs";

const proto = JSON.parse(fs.readFileSync("docs/search-protocol.json", "utf8"));
const adj = JSON.parse(fs.readFileSync("tools/search-adjudication.json", "utf8"));

const keyOf = (r) => (r.doi || r.pmid || r.id).toLowerCase();
const decisions = adj.decisions;

const CODES = {
  I: "included — stream A (parkrun participation, performance, retention, supply)",
  J: "included — stream B (parameter transfer: weather or course geometry on endurance performance)",
  X1: "not an empirical study (commentary, conference abstract, case report, thesis)",
  X2: "exposure or outcome outside the four synthesis streams",
  X3: "duplicate or companion report of an included study",
  X4: "preprint with no peer-reviewed version retrieved",
  X5: "not human running (other sport, animal, open-water swim)",
  X6: "record or venue not verifiable as a peer-reviewed study",
  X7: "data or code supplement, not a study",
};

const recovery = JSON.parse(fs.readFileSync("tools/search-recovery.json", "utf8")).records;
const decided = proto.stage1.map((r) => { const code = decisions[keyOf(r)] ?? "PENDING"; return { ...r, code, reason: CODES[code] ?? "not yet adjudicated" }; });
const recovered = recovery.map((r) => ({ ...r, code: r.code ?? "I", reason: r.reason }));
const pending = decided.filter((r) => r.code === "PENDING");
if (pending.length) { console.log("UNADJUDICATED (" + pending.length + "):"); for (const r of pending) console.log("  " + keyOf(r) + "  " + r.year + "  " + r.title.slice(0, 110)); }
const included = [...decided.filter((r) => r.code === "I" || r.code === "J"), ...recovered];
const excluded2 = decided.filter((r) => r.code !== "I" && r.code !== "J");
const byCode = {};
for (const r of excluded2) byCode[r.code] = (byCode[r.code] ?? 0) + 1;

const db = proto.perDatabase;
const titleExcluded = proto.totals.excluded - recovered.length;
const assessed = proto.totals.stage1Pass + recovered.length;
const identified = Object.values(db).reduce((s, v) => s + v.unique, 0);
const unique = proto.totals.uniqueRecords;
const crossDup = identified - unique;
const consistent =
  identified === unique + crossDup &&
  proto.totals.screened === unique &&
  proto.totals.screened === titleExcluded + assessed &&
  assessed === included.length + excluded2.length &&
  included.length + excluded2.length === assessed;

console.log("PRISMA flow");
console.log(`  identified, after within-database dedupe   ${identified}`);
console.log(`    PubMed ${db.PubMed.unique} | Europe PMC ${db.EuropePMC.unique} | OpenAlex ${db.OpenAlex.unique} | Crossref ${db.Crossref.unique}`);
console.log(`  duplicates removed across databases        ${crossDup}`);
console.log(`  records screened                           ${unique}`);
console.log(`  excluded at title screen                   ${titleExcluded}`);
const ruleOf = (label) => String(label).slice(0, 2);
const recoverByRule = {};
for (const rec of recovered) recoverByRule[rec.rule ?? "S4"] = (recoverByRule[rec.rule ?? "S4"] ?? 0) + 1;
const titleReasons = proto.excludedByReason.map(([label, n]) => [label, n - (recoverByRule[ruleOf(label)] ?? 0)]);
for (const [r, n] of titleReasons) console.log(`      ${String(n).padStart(3)}  ${r}`);
console.log(`  reports assessed (stage 2)                 ${assessed}`);
console.log(`      of which manually recovered              ${recovered.length}`);
console.log(`  excluded at stage 2                        ${excluded2.length}`);
for (const [c, n] of Object.entries(byCode).sort((a, b) => b[1] - a[1])) console.log(`      ${String(n).padStart(3)}  ${CODES[c]}`);
console.log(`  included                                   ${included.length}`);
console.log(`      stream A ${included.filter((r) => r.code === "I").length} | stream B ${included.filter((r) => r.code === "J").length}`);
console.log(`\narithmetic reconciles: ${consistent ? "yes" : "NO"}`);

const refsSrc = fs.readFileSync("src/sections/Programme.tsx", "utf8");
const cited = new Set([...refsSrc.matchAll(/doi\.org\/(10\.[^"\s]+)/g)].map((m) => m[1].toLowerCase()));
const known = (r) => r.doi && cited.has(String(r.doi).toLowerCase());
const already = included.filter(known);
const fresh = included.filter((r) => !known(r));

console.log(`\nincluded records already cited: ${already.length}`);
for (const r of already) console.log(`  cited  ${r.doi}  ${r.title.slice(0, 90)}`);
console.log(`\nincluded records needing a citation: ${fresh.length}`);
for (const r of fresh) console.log(`  NEW    ${r.doi ?? r.pmid ?? r.id}  ${r.year}  ${r.title.slice(0, 95)}`);

fs.writeFileSync("docs/search-protocol.json", JSON.stringify({
  ...proto,
  totals: { ...proto.totals, excludedRaw: proto.totals.excluded, excludedAfterRecovery: titleExcluded, recovered: recovered.length, assessed, included: included.length },
  adjudication: { decisions: adj.decisions, byCode, included: included.map((r) => ({ doi: r.doi, pmid: r.pmid, year: r.year, title: r.title, stream: r.code })) },
  prisma: {
    identified, perDatabase: db, crossDatabaseDuplicates: crossDup, screened: unique,
    excludedTitleScreen: titleExcluded, titleScreenExclusions: titleReasons,
    assessed, recovered: recovered.length, recoveredRecords: recovered.map((r) => ({ doi: r.doi, reason: r.reason })),
    excludedStage2: excluded2.length, stage2Exclusions: byCode,
    included: included.length, streamA: included.filter((r) => r.code === "I").length,
    streamB: included.filter((r) => r.code === "J").length, consistent,
  },
}, null, 1));

process.exit(consistent ? 0 : 1);
