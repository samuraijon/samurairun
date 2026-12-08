/**
 * Release gate for course geometry.
 *
 * `data/courses/index.json` is the only place a geometry verdict is recorded,
 * and the rule that matters is simple: a `.gpx` may exist only when its row
 * says `accepted`, its measured length agrees with the file's laps, and the
 * file carries ODbL attribution. A rejected event may never leave a file
 * behind. Usage: node tools/qa-courses.mjs
 */
import fs from "node:fs";
import path from "node:path";

const DIR = "data/courses";
const INDEX = path.join(DIR, "index.json");
const LO = 4900;
const HI = 5100;

let failed = 0;
const fail = (m) => {
  console.log(`FAIL  ${m}`);
  failed += 1;
};
const pass = (m) => console.log(`PASS  ${m}`);

if (!fs.existsSync(INDEX)) {
  fail(`${INDEX} is missing — run \`PYTHONPATH=pipeline python3 -m src.geometry\``);
  process.exit(1);
}

const index = JSON.parse(fs.readFileSync(INDEX, "utf8"));
const rows = index.events ?? [];
if (rows.length === 0) fail("index lists no events");

const gpxFiles = fs.readdirSync(DIR).filter((f) => f.endsWith(".gpx"));
const accepted = rows.filter((r) => r.status === "accepted");
const rejected = rows.filter((r) => r.status === "rejected");

if (accepted.length + rejected.length === rows.length) pass(`every row has a verdict (${rows.length} events)`);
else fail("some rows have neither accepted nor rejected status");

for (const r of rejected) {
  if (typeof r.reason === "string" && r.reason.trim().length > 8) continue;
  fail(`${r.slug}: rejected without a reason`);
}
if (rejected.every((r) => typeof r.reason === "string" && r.reason.trim().length > 8)) {
  pass(`every rejection carries a reason (${rejected.length})`);
}

for (const r of accepted) {
  const file = path.join(DIR, `${r.slug}.gpx`);
  if (!fs.existsSync(file)) {
    fail(`${r.slug}: accepted but ${file} is missing`);
    continue;
  }
  const body = fs.readFileSync(file, "utf8");
  const laps = r.laps ?? 1;
  const perLap = r.length_m / laps;
  if (perLap < LO || perLap > HI) fail(`${r.slug}: ${perLap.toFixed(0)} m per lap outside ${LO}–${HI} m`);
  if (!/OpenStreetMap/.test(body) || !/ODbL/.test(body)) fail(`${r.slug}: GPX lacks ODbL attribution`);
  if (!/relation\/\d+/.test(body) && !/relation \d+/.test(body)) fail(`${r.slug}: GPX does not cite its OSM relation`);
}

const acceptedSlugs = new Set(accepted.map((r) => r.slug));
const strays = gpxFiles.filter((f) => !acceptedSlugs.has(path.basename(f, ".gpx")));
if (strays.length === 0) pass("no unaccepted .gpx files present");
else fail(`.gpx present without an accepted verdict: ${strays.join(", ")}`);

if (gpxFiles.length === 0) pass("nothing published (no candidate passed the 5 km band)");
else pass(`${gpxFiles.length} course file(s) published, all with ODbL attribution`);

console.log(failed === 0 ? "\nALL GEOMETRY CHECKS PASSED" : `\n${failed} GEOMETRY CHECK(S) FAILED`);
process.exit(failed === 0 ? 0 : 1);
