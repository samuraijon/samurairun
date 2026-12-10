// Check the public cross-event name-key aggregate.
import { readFile } from "node:fs/promises";

const data = JSON.parse(await readFile("data/census/linkage.json", "utf8"));
const fail = (message) => {
  console.error(`linkage QA: ${message}`);
  process.exitCode = 1;
};

if (data.keys_multi_event > data.keys) fail("multi-event keys exceed all keys");
if (data.share_multi_event < 0 || data.share_multi_event > 1) fail("share out of range");
if (data.max_events_for_one_key > 2430) fail("event count above the frame");
if (data.top_pairs.some((pair) => pair.events.length !== 2 || pair.keys < 2)) fail("bad pair");
if (data.top_pairs.some((pair) => pair.events.some((event) => /[A-Z]/.test(event)))) fail("bad event slug");
for (const key of ["k", "runner_key", "name", "club", "barcode", "trajectory"]) {
  if (key in data) fail(`individual field ${key} leaked`);
}
if (!data.note || !data.note.includes("not a verified person")) fail("caveat missing");

const movement = JSON.parse(await readFile("data/census/movement.json", "utf8"));
const nodes = new Map(movement.events.map((event) => [event.slug, event]));
if (!movement.flows.length) fail("movement flows missing");
const sameMin = movement.min_floor ?? movement.floor;
if (movement.flows.some((flow) => flow.keys < sameMin)) fail("movement flow below the floor");
if (!movement.flows.some((flow) => flow.keys >= movement.floor)) fail("movement layer reaches no read floor");
if (movement.flows.some((flow) => !nodes.has(flow.a) || !nodes.has(flow.b))) fail("flow endpoint not in events");
if (movement.flows.some((flow) => nodes.get(flow.a).country !== nodes.get(flow.b).country)) {
  fail("cross-country flow published");
}
if (movement.flows.some((flow) => nodes.get(flow.a).country !== flow.country)) fail("flow country mismatch");
if (!Array.isArray(movement.cross)) fail("cross-country layer missing");
const crossMin = movement.cross_min_floor ?? movement.cross_floor;
if (movement.cross.some((flow) => flow.keys < crossMin)) fail("cross-country flow below its floor");
if (!movement.cross.some((flow) => flow.keys >= movement.cross_floor)) fail("cross-country layer reaches no read floor");
if (movement.cross.some((flow) => nodes.get(flow.a).country === nodes.get(flow.b).country)) {
  fail("cross-country layer holds a same-country pair");
}
if (movement.totals.pairs_cross_country_at_min !== movement.cross.length) {
  fail("cross-country total does not match the layer");
}
if (
  movement.totals.pairs_cross_country_at_floor !==
  movement.cross.filter((flow) => flow.keys >= movement.cross_floor).length
) {
  fail("cross-country read-floor total does not match the layer");
}
for (const key of ["k", "runner_key", "name", "club", "barcode", "trajectory"]) {
  if (key in movement) fail(`individual field ${key} leaked from movement`);
}
if (!movement.note || !movement.note.includes("upper bounds on movement")) fail("movement caveat missing");
const published = JSON.parse(await readFile("public/census/movement.json", "utf8"));
if (JSON.stringify(published) !== JSON.stringify(movement)) fail("public movement copy is stale");

if (!process.exitCode) {
  console.log(
    `linkage QA: ${data.keys_multi_event} of ${data.keys} keys at 2+ events ` +
      `(${(data.share_multi_event * 100).toFixed(1)}%), ${data.pairs} event pairs; ` +
      `${movement.totals.pairs_same_country_at_floor} movement links at ${movement.floor}+ repeated names`,
  );
}
