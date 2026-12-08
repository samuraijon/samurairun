// Check the published other-archive summary and recovery table.
// The full per-memento scan stays in data/; this gate checks the release view.
import { readFile } from "node:fs/promises";

const read = async (path) => JSON.parse(await readFile(path, "utf8"));
const fail = (message) => {
  console.error(`other-archives QA: ${message}`);
  process.exitCode = 1;
};

const summary = await read("data/census/other-archives-summary.json");
const weeks = await read("data/census/other-archive-weeks.json");
const full = await read("data/census/other-archives.json");

if (summary.queried !== 317) fail(`expected 317 queried events, got ${summary.queried}`);
if (summary.with_other_archive_capture > summary.queried) fail("more hits than events");
if (summary.replay_usable !== weeks.length) fail("readable count does not match recovery table");
if (summary.recovered_weeks !== weeks.length) fail("recovered week count does not match");
if (summary.recovered_finishers !== weeks.reduce((n, w) => n + w.finishers, 0)) fail("finisher total does not match");
if (summary.captures_by_source["UK Web Archive"] !== 1704) fail("UK Web Archive capture count changed");
if (summary.replay_blocked < 100) fail("blocked captures were not recorded");
if (Object.keys(full.events).length !== 317) fail("full scan does not cover the 317 events");

for (const week of weeks) {
  for (const key of ["event", "date", "finishers", "source", "source_url", "median_min"]) {
    if (week[key] === undefined || week[key] === null || week[key] === "") fail(`${week.event}: missing ${key}`);
  }
  if (week.finishers < 10) fail(`${week.event}: k < 10`);
  if (!/^https:\/\//.test(week.source_url)) fail(`${week.event}: source URL is not https`);
  for (const key of ["k", "runner", "club", "age"]) {
    if (key in week) fail(`${week.event}: person-level field ${key} leaked`);
  }
}

if (!process.exitCode) {
  console.log(`other-archives QA: ${summary.queried} events, ${summary.with_other_archive_capture} with non-IA captures, ${weeks.length} readable weeks`);
}
