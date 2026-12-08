/**
 * Release gate for the published 2025 archive panel.
 *
 * The panel is the only results-derived artefact that leaves the analysis
 * environment, so the conditions in `docs/plan.md` §15.11 have to be checked
 * against the file rather than trusted from prose:
 *
 *   1. aggregates only — no row-level field survives;
 *   2. k >= 10 — every published cell rests on at least ten rows;
 *   3. coverage is present and internally consistent;
 *   4. the needs-review tag is carried with the data.
 *
 * Usage: node tools/qa-panel.mjs
 */
import fs from "node:fs";

const PATH = "data/real/panel-2025.json";
const MIN_CELL = 10;
const ROW_KEYS = ["pos", "secs", "first_timer", "k", "runs", "age"];

let failed = 0;
const fail = (msg) => {
  console.log(`FAIL  ${msg}`);
  failed += 1;
};
const pass = (msg) => console.log(`PASS  ${msg}`);

if (!fs.existsSync(PATH)) {
  fail(`${PATH} is missing — run \`PYTHONPATH=pipeline python3 -m src.panel\``);
  process.exit(1);
}

const panel = JSON.parse(fs.readFileSync(PATH, "utf8"));

/* 4. provenance tag travels with the file */
if (panel.source?.openness === "needs-review") pass("panel carries the needs-review tag");
else fail(`panel source openness is "${panel.source?.openness}", expected needs-review`);

/* 1. aggregates only */
const serialised = JSON.stringify(panel);
const leaked = ROW_KEYS.filter((key) => new RegExp(`"${key}"\\s*:`).test(serialised));
if (leaked.length === 0) pass("no row-level field present");
else fail(`row-level fields present: ${leaked.join(", ")}`);

/* 2. suppression */
if (panel.release_rules?.minCell === MIN_CELL) pass(`release floor is k >= ${MIN_CELL}`);
else fail(`release floor is ${panel.release_rules?.minCell}, expected ${MIN_CELL}`);

let smallCells = 0;
let weeks = 0;
for (const event of panel.events ?? []) {
  for (const week of event.weeks ?? []) {
    weeks += 1;
    const n = week.finishers;
    if (n !== null && n < MIN_CELL) smallCells += 1;
    for (const key of ["median_secs", "p10_secs", "p90_secs", "male_share", "female_share", "first_timer_share", "pb_share"]) {
      if (week[key] !== null && (n === null || n < MIN_CELL)) smallCells += 1;
    }
  }
}
if (smallCells === 0) pass(`no published cell below k = ${MIN_CELL} (${weeks} event-weeks)`);
else fail(`${smallCells} published cell(s) below k = ${MIN_CELL}`);

/* 3. coverage consistency */
const cov = panel.coverage ?? {};
const summed = (panel.events ?? []).reduce((n, e) => n + (e.weeks_captured ?? 0), 0);
if (cov.eventWeeks === summed && cov.eventWeeks === weeks) pass(`coverage counts agree (${weeks} event-weeks)`);
else fail(`coverage.eventWeeks ${cov.eventWeeks} != summed ${summed} != enumerated ${weeks}`);

if (typeof cov.shareOfYear === "number" && cov.shareOfYear < 1) pass(`sample share stated (${(cov.shareOfYear * 100).toFixed(1)} % of a full season)`);
else fail("coverage.shareOfYear missing or not a sample share");

const overfull = (panel.events ?? []).filter((e) => (e.weeks_captured ?? 0) > 52);
if (overfull.length === 0) pass("no event claims more than 52 Saturdays");
else fail(`events with > 52 weeks: ${overfull.map((e) => e.slug).join(", ")}`);

console.log(failed === 0 ? "\nALL PANEL CHECKS PASSED" : `\n${failed} PANEL CHECK(S) FAILED`);
process.exit(failed === 0 ? 0 : 1);
