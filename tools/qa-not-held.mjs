// Check the not-held layer. These are Saturdays with no held event in an
// archived history page, not confirmed cancellations.
import { readFile } from "node:fs/promises";

const read = async (path) => JSON.parse(await readFile(path, "utf8"));
const fail = (message) => {
  console.error(`not-held QA: ${message}`);
  process.exitCode = 1;
};

const data = await read("data/census/not-held.json");
const s = data.summary;
const weeks = data.weeks;

if (s.not_held_weeks !== weeks.length) fail("not-held count does not match the week list");
if (s.history_weeks !== s.held_weeks + s.not_held_weeks + s.suspension_weeks) {
  fail("history total does not reconcile");
}
if (s.weather_joined_not_held > s.not_held_weeks) fail("more weather rows than not-held weeks");
if (s.weather_joined_held > s.held_weeks) fail("more held weather rows than held weeks");
if (s.not_held_share < 0 || s.not_held_share > 1) fail("share out of range");

for (const row of weeks) {
  if (!row.event || !/^\d{4}-\d{2}-\d{2}$/.test(row.date)) fail("missing event or date");
  if (row.state !== "not-held") fail(`${row.event} ${row.date}: wrong state`);
  if (new Date(row.date + "T00:00:00Z").getUTCDay() !== 6) fail(`${row.event} ${row.date}: not a Saturday`);
  for (const key of ["club", "runner", "barcode", "k"]) {
    if (key in row) fail(`${row.event} ${row.date}: individual field ${key} leaked`);
  }
}

for (const c of data.conditions) {
  if (c.held_rate === null || c.not_held_rate === null) fail(`${c.condition}: missing rate`);
  if (c.held_rate < 0 || c.held_rate > 1 || c.not_held_rate < 0 || c.not_held_rate > 1) fail(`${c.condition}: rate out of range`);
}
if (!s.note || !s.note.includes("not automatically a cancellation")) {
  fail("the cancellation caveat is missing");
}

if (!process.exitCode) {
  console.log(
    `not-held QA: ${s.not_held_weeks} Saturdays (${(s.not_held_share * 100).toFixed(1)}%), ` +
      `${s.weather_joined_not_held} with weather, ${s.events} events`,
  );
}
