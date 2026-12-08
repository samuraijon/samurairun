// Check the published volunteer layer: every count must be aggregate, tied to
// an archived event-history page, and agree with the event-week table.
import { readFile } from "node:fs/promises";

const read = async (path) => JSON.parse(await readFile(path, "utf8"));
const fail = (message) => {
  console.error(`volunteers QA: ${message}`);
  process.exitCode = 1;
};

const summary = await read("data/census/volunteers-summary.json");
const data = await read("data/census/volunteers.json");
const weeks = await read("data/census/event-weeks.json");
const joined = weeks.filter((week) => week.volunteers !== null && week.volunteers !== undefined);

if (summary.published_weeks !== weeks.length) fail("published week count does not match event-weeks");
if (summary.weeks_with_volunteers !== joined.length) fail("joined count does not match event-weeks");
if (Object.keys(data.weeks).length !== joined.length) fail("volunteer map does not match event-weeks");
if (summary.volunteer_roles_in_matched_weeks !== joined.reduce((n, week) => n + week.volunteers, 0)) {
  fail("volunteer role total does not match event-weeks");
}
if (summary.weeks_with_volunteers > summary.published_weeks) fail("more volunteer weeks than published weeks");

for (const [key, row] of Object.entries(data.weeks)) {
  const [event, date] = key.split("|");
  if (row.event !== event || row.date !== date) fail(`${key}: key does not match row`);
  if (!Number.isInteger(row.volunteers) || row.volunteers < 1 || row.volunteers > 1000) {
    fail(`${key}: volunteer count out of range`);
  }
  if (!row.source || !/^https?:\/\/(www\.)?web\.archive\.org\//.test(row.source)) {
    fail(`${key}: missing archived provenance`);
  }
  if (!row.capture || !/^\d{14}$/.test(row.capture)) fail(`${key}: missing capture timestamp`);
  for (const field of ["runner", "volunteer_name", "name", "club", "barcode"]) {
    if (field in row) fail(`${key}: individual field ${field} leaked`);
  }
}

const ratio = weeks.length ? joined.length / weeks.length : 0;
if (Math.abs(ratio - summary.coverage) > 0.0002) fail("coverage does not match the event-week join");

if (!process.exitCode) {
  console.log(
    `volunteers QA: ${joined.length}/${weeks.length} weeks (${(ratio * 100).toFixed(1)}%), ` +
      `${summary.volunteer_roles_in_matched_weeks} roles`,
  );
}
