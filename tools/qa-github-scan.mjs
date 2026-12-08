/**
 * Gate for the GitHub parkrun scan (P8 evidence base).
 * Recomputes the inclusion decisions and every published count from
 * docs/github-parkrun-scan.json, checks the write-up and the site summary
 * against it, and exits non-zero on any mismatch.
 */
import fs from "node:fs";

const fail = [];
const ok = (cond, msg) => { if (!cond) fail.push(msg); };

const d = JSON.parse(fs.readFileSync("docs/github-parkrun-scan.json", "utf8"));
const md = fs.readFileSync("docs/github-parkrun-scan.md", "utf8");
const ts = fs.readFileSync("src/data/githubScan.ts", "utf8");
const R = d.repositories.filter((r) => r.included);
const X = d.repositories.filter((r) => !r.included);

ok(d.scanned === "2026-12-07", "scan date is 2026-12-07");
ok(d.cutoff === "2024-02-08", "cutoff is 2024-02-08");
ok(d.queries.length === 7, "seven recorded queries");
for (const q of d.queries) ok(q.total >= q.returned, `query total >= returned for ${q.q}`);

for (const r of d.repositories) {
  const meta = /parkrun/i.test(`${r.full_name} ${r.description}`);
  const intro = r.firstParkrunOffset >= 0 && r.firstParkrunOffset < 1200;
  ok(r.included === (meta || intro), `inclusion decision ${r.full_name}`);
  ok(r.included ? r.exclusionReason === null : typeof r.exclusionReason === "string", `exclusion reason ${r.full_name}`);
}

const sum = (p) => R.filter(p).length;
const licences = {};
const dataLicences = {};
for (const r of R) {
  licences[r.licence ?? "none"] = (licences[r.licence ?? "none"] ?? 0) + 1;
  if (r.dataCommitted) dataLicences[r.licence ?? "none"] = (dataLicences[r.licence ?? "none"] ?? 0) + 1;
}
const expect = {
  screened: d.repositories.length,
  excluded: X.length,
  analytic: R.length,
  scrapers: sum((r) => r.isScraper),
  withCommittedData: sum((r) => r.dataCommitted),
  withRecords: sum((r) => r.dataCommitted && r.dataFileCount > 0),
  scraperWithData: sum((r) => r.isScraper && r.dataCommitted),
  withLicence: sum((r) => Boolean(r.licence)),
  withoutLicence: sum((r) => !r.licence),
  createdAfterCutoff: sum((r) => r.createdAfterCutoff),
  createdBeforeCutoff: sum((r) => !r.createdAfterCutoff),
  pushedAfterCutoff: sum((r) => r.pushedAfterCutoff),
  archived: sum((r) => r.archived),
  withResults: sum((r) => r.tags.includes("results")),
  withAttendance: sum((r) => r.tags.includes("attendance")),
  withAthletes: sum((r) => r.tags.includes("athletes")),
  withEventHistory: sum((r) => r.tags.includes("event history")),
  withRecords: sum((r) => r.tags.includes("records")),
  createdAfterCutoffWithData: sum((r) => r.createdAfterCutoff && r.dataCommitted),
  createdAfterCutoffScrapers: sum((r) => r.createdAfterCutoff && r.isScraper),
  pushedAfterCutoffWithData: sum((r) => r.pushedAfterCutoff && r.dataCommitted),
};
for (const [k, v] of Object.entries(expect)) ok(d.summary[k] === v, `summary.${k} is ${d.summary[k]}, recomputed ${v}`);
ok(JSON.stringify(d.summary.licenceBreakdown) === JSON.stringify(licences), "licence breakdown matches");
ok(JSON.stringify(d.summary.dataLicenceBreakdown) === JSON.stringify(dataLicences), "data licence breakdown matches");
ok((licences.none ?? 0) + d.summary.withLicence === R.length, "licence split covers the analytic set");
ok(Object.values(dataLicences).reduce((a, b) => a + b, 0) === d.summary.withCommittedData, "data licence split covers data repos");

const seen = new Set();
for (const r of d.repositories) {
  ok(!seen.has(r.full_name), `duplicate repository ${r.full_name}`);
  seen.add(r.full_name);
  ok(/^\d{4}-\d{2}-\d{2}$/.test(r.created), `created date ${r.full_name}`);
  ok(/^\d{4}-\d{2}-\d{2}$/.test(r.pushed), `pushed date ${r.full_name}`);
  ok(r.createdAfterCutoff === (r.created >= d.cutoff), `cutoff flag ${r.full_name}`);
  ok(r.pushedAfterCutoff === (r.pushed >= d.cutoff), `push cutoff flag ${r.full_name}`);
  ok(Array.isArray(r.tags), `tags ${r.full_name}`);
  if (r.dataCommitted && r.included) {
    ok(r.dataSample?.looksParkrun === true && (r.dataSample?.rowsSampled ?? 0) >= 100, `data sample test ${r.full_name}`);
    ok(typeof r.dataVerdict === "string" && r.dataVerdict.length > 0, `data verdict ${r.full_name}`);
    ok(r.dataFileCount === r.dataFiles.length, `data file count ${r.full_name}`);
    ok(
      r.dataTotalBytes === r.dataFiles.reduce((a, f) => a + f.bytes, 0),
      `data total bytes ${r.full_name}`,
    );
    ok(r.dataRowsBest === null || (Number.isInteger(r.dataRowsBest) && r.dataRowsBest >= 100), `data rows ${r.full_name}`);
    ok(r.dataRowsBest === null ? r.dataRowsBasis === null : typeof r.dataRowsBasis === "string", `rows basis ${r.full_name}`);
  } else if (!r.dataCommitted) {
    ok(r.dataFiles === undefined && r.dataFileCount === undefined, `no data scale outside the data set ${r.full_name}`);
  }
}
ok(seen.size === d.repositories.length, "no duplicate repositories");

const tableRows = md.split("\n").filter((l) => /^\| \[[^\]]+\]\(https:\/\/github\.com\//.test(l)).length;
ok(tableRows === R.length + X.length, `write-up names ${tableRows} repositories, expected ${R.length + X.length}`);
for (const r of d.repositories) ok(md.includes(r.full_name), `write-up names ${r.full_name}`);
ok(md.includes("## Excluded at the inclusion rule"), "exclusions section present");
ok(md.includes(`**${d.summary.excluded} repositories failed both tests`), "exclusion count stated");
for (const r of X) ok(md.includes(r.exclusionReason), `exclusion reason written for ${r.full_name}`);
ok(md.includes("chosen during adjudication"), "threshold selection disclosed in write-up");
ok(!md.includes("fixed before adjudication"), "no claim that the threshold was fixed before adjudication");
ok(/`NOASSERTION` is counted as a licence/.test(md), "NOASSERTION counted as a licence in write-up");
ok(md.includes(`| Analytic repositories | ${d.summary.analytic} |`), "analytic row");
ok(md.includes(`| Commit actual parkrun data | ${d.summary.withCommittedData} |`), "data row");
ok(md.includes(`| No licence | ${d.summary.withoutLicence} |`), "no-licence row");
ok(md.includes(`| Created on/after ${d.cutoff} | ${d.summary.createdAfterCutoff} |`), "cutoff row");
ok(md.includes("## Threats to validity"), "threats section present");
ok(md.includes("| Data files | Total size | Rows (best) |"), "scale columns present");
const fmtBytes = (b) =>
  !b ? "0 B" : b >= 1_000_000 ? `${(b / 1_000_000).toFixed(1)} MB` : `${Math.round(b / 1_000)} kB`;
for (const r of R.filter((x) => x.dataCommitted)) {
  const line = md.split("\n").find((l) => l.includes(`](${r.url})`)) ?? "";
  ok(line.includes(`| ${r.dataFileCount} | ${fmtBytes(r.dataTotalBytes)} |`), `scale cells ${r.full_name}`);
  if (r.dataRowsBest !== null) ok(line.includes(`| ${r.dataRowsBest.toLocaleString("en-GB")} |`), `row count ${r.full_name}`);
}
ok(md.includes("dependency lockfile") && md.includes("only a test fixture"), "non-dataset data test passes disclosed");
ok(md.includes(d.scanned) && md.includes(d.cutoff), "scan date and cutoff present in write-up");

const num = (key) => {
  const m = ts.match(new RegExp(`"${key}":\\s*(\\d+)`));
  ok(Boolean(m), `src/data/githubScan.ts has ${key}`);
  if (m) ok(Number(m[1]) === d.summary[key], `site ${key} ${m[1]} != ${d.summary[key]}`);
};
for (const k of ["analytic", "withCommittedData", "withRecords", "withoutLicence", "createdAfterCutoff", "pushedAfterCutoff"]) num(k);

if (fail.length) {
  console.error(`FAIL (${fail.length})`);
  for (const f of fail.slice(0, 25)) console.error(" - " + f);
  process.exit(1);
}
console.log(
  `PASS github scan: ${d.repositories.length} screened, ${d.summary.excluded} excluded, ${d.summary.analytic} analytic, ` +
    `${d.summary.scrapers} scrapers, ${d.summary.withCommittedData} with data, ${d.summary.withoutLicence} unlicensed, ` +
    `${d.summary.createdAfterCutoff} created after ${d.cutoff}`,
);
