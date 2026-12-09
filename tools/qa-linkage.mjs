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

if (!process.exitCode) {
  console.log(
    `linkage QA: ${data.keys_multi_event} of ${data.keys} keys at 2+ events ` +
      `(${(data.share_multi_event * 100).toFixed(1)}%), ${data.pairs} event pairs`,
  );
}
