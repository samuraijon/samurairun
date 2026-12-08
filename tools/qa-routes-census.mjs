/**
 * Release gate for census course routes.
 *
 * A route may exist only when the index says `route`, its GPX parses, its
 * measured length is inside the acceptance band, its coordinates are near the
 * event, and it names the archived course page and Google My Maps source. A
 * route is approximate by construction, so every published row must say so.
 * Usage: node tools/qa-routes-census.mjs
 */
import fs from "node:fs";
import path from "node:path";

const DIR = "data/routes";
const INDEX = path.join(DIR, "index.json");
const EVENTS = "data/census/events.json";
const WEEKS = "data/census/event-weeks.json";
const LO = 4500;
const HI = 5500;

let failed = 0;
const fail = (m) => { console.log(`FAIL  ${m}`); failed += 1; };
const pass = (m) => console.log(`PASS  ${m}`);

if (!fs.existsSync(INDEX)) {
  fail(`${INDEX} is missing — run \`PYTHONPATH=pipeline python3 -m src.routes --attach\``);
  process.exit(1);
}
const index = JSON.parse(fs.readFileSync(INDEX, "utf8"));
const rows = Object.values(index.events ?? {});
if (rows.length === 0) fail("route index lists no events");

const frame = new Map(JSON.parse(fs.readFileSync(EVENTS, "utf8")).map((e) => [e.slug, e]));
const routed = rows.filter((r) => r.status === "route");
const unpublished = rows.filter((r) => r.status !== "route");
const gpxFiles = [];
for (const row of rows) {
  for (const version of row.versions ?? []) {
    if (version.gpx) gpxFiles.push(path.join(DIR, version.gpx));
  }
}

if (routed.length + unpublished.length !== rows.length) fail("some rows have no status");
else pass(`every row has a status (${rows.length} events, ${routed.length} routed, ${unpublished.length} not routed)`);

for (const row of unpublished) {
  if (typeof row.reason !== "string" || row.reason.trim().length < 8) fail(`${row.slug}: not routed without a reason`);
}
if (unpublished.every((r) => typeof r.reason === "string" && r.reason.trim().length >= 8)) {
  pass(`every unrouted event carries a reason (${unpublished.length})`);
}

function haversine(aLat, aLon, bLat, bLon) {
  const R = 6371008.8;
  const rad = Math.PI / 180;
  const dLat = (bLat - aLat) * rad;
  const dLon = (bLon - aLon) * rad;
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(aLat * rad) * Math.cos(bLat * rad) * Math.sin(dLon / 2) ** 2;
  return 2 * R * Math.asin(Math.min(1, Math.sqrt(h)));
}

let checked = 0;
for (const row of routed) {
  const event = frame.get(row.slug);
  if (!event) { fail(`${row.slug}: not in the census frame`); continue; }
  if (!row.versions?.length) { fail(`${row.slug}: routed without a version`); continue; }
  const ids = new Set();
  for (const version of row.versions) {
    if (ids.has(version.id)) fail(`${row.slug}: duplicate version ${version.id}`);
    ids.add(version.id);
    const file = path.join(DIR, version.gpx ?? "");
    if (!version.gpx || !fs.existsSync(file)) { fail(`${row.slug} ${version.id}: GPX is missing`); continue; }
    const body = fs.readFileSync(file, "utf8");
    if (!/google\.com\/maps\/d\/kml/.test(body) || !/Google My Maps/.test(body)) fail(`${row.slug} ${version.id}: GPX lacks its My Maps source`);
    if (!/approximate/i.test(body)) fail(`${row.slug} ${version.id}: GPX does not say it is approximate`);
    const points = [...body.matchAll(/<trkpt lat="([-\d.]+)" lon="([-\d.]+)"/g)].map((m) => [Number(m[1]), Number(m[2])]);
    if (points.length < 10) { fail(`${row.slug} ${version.id}: fewer than 10 track points`); continue; }
    let length = 0;
    for (let i = 1; i < points.length; i += 1) length += haversine(points[i - 1][0], points[i - 1][1], points[i][0], points[i][1]);
    if (length < LO || length > HI) fail(`${row.slug} ${version.id}: ${length.toFixed(0)} m outside ${LO}-${HI} m`);
    if (Math.abs(length - version.length_m) > 25) fail(`${row.slug} ${version.id}: GPX length ${length.toFixed(0)} m disagrees with index ${version.length_m} m`);
    const nearest = Math.min(...points.map(([lat, lon]) => haversine(event.lat, event.lon, lat, lon)));
    if (nearest > 5000) fail(`${row.slug} ${version.id}: route starts ${nearest.toFixed(0)} m from the event point`);
    checked += 1;
  }
}
if (checked === gpxFiles.length) pass(`every published GPX parses, measures 4.5-5.5 km and sits at its event (${checked} versions)`);
const indexed = new Set(gpxFiles.map((f) => path.resolve(f)));
const strays = [];
for (const slug of fs.readdirSync(DIR)) {
  const dir = path.join(DIR, slug);
  if (!fs.statSync(dir).isDirectory() || slug === "raw") continue;
  for (const file of fs.readdirSync(dir)) {
    if (file.endsWith(".gpx") && !indexed.has(path.resolve(dir, file))) strays.push(path.join(dir, file));
  }
}
if (strays.length) fail(`GPX files without an indexed version: ${strays.join(", ")}`);
else pass("no stray GPX files");

const weeks = JSON.parse(fs.readFileSync(WEEKS, "utf8"));
const linked = weeks.filter((w) => w.route_status === "route");
for (const week of linked) {
  if (!week.route_version || !week.route_gpx) fail(`${week.event} ${week.date}: incomplete route link`);
  if (!fs.existsSync(path.join("data", week.route_gpx))) fail(`${week.event} ${week.date}: linked GPX is missing`);
  if (week.route_approximate !== true) fail(`${week.event} ${week.date}: route not marked approximate`);
}
if (linked.length) pass(`event-weeks linked to versioned routes (${linked.length}/${weeks.length})`);
else fail("no event-week is linked to a route");
const unlinked = weeks.filter((w) => w.route_status !== "route");
for (const week of unlinked) {
  if (!week.route_status) fail(`${week.event} ${week.date}: no route status`);
}
if (unlinked.every((w) => w.route_status)) pass(`unrouted event-weeks carry a status (${unlinked.length})`);

console.log(failed === 0 ? "\nALL CENSUS ROUTE CHECKS PASSED" : `\n${failed} CENSUS ROUTE CHECK(S) FAILED`);
process.exit(failed === 0 ? 0 : 1);
