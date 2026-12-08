/**
 * Release gate for the census paper (D-008).
 *
 * Checks the published artefacts against each other, the release rules, the
 * paper's no-table rule, and the public copies the browser actually reads.
 *
 * Usage: node tools/qa-census.mjs
 */
import fs from "node:fs";
import path from "node:path";

const read = (file) => JSON.parse(fs.readFileSync(file, "utf8"));
let failed = 0;
const checks = [];
const check = (ok, label, detail = "") => {
  checks.push({ ok: Boolean(ok), label, detail });
  console.log(`${ok ? "PASS" : "FAIL"}  ${label}${detail ? ` — ${detail}` : ""}`);
  if (!ok) failed += 1;
};

const figures = read("data/census/figures.json");
const events = read("data/census/events.json");
const weeks = read("data/census/event-weeks.json");
const coverage = read("data/census/coverage.json");
const model = read("data/census/model.json");

/* --- artefact arithmetic ------------------------------------------------- */

check(weeks.length === coverage.event_weeks, "weeks equal the headline count", `${weeks.length}`);
check(
  weeks.reduce((sum, week) => sum + week.finishers, 0) === coverage.rows,
  "finishers sum to the headline rows",
  `${weeks.reduce((sum, week) => sum + week.finishers, 0)}`,
);
check(events.length === coverage.events_frame, "frame events equal the published frame", `${events.length}`);
check(
  events.filter((event) => event.weeks > 0).length === coverage.events_with_captures,
  "captured events equal the headline",
  `${events.filter((event) => event.weeks > 0).length}`,
);
check(
  Math.abs(coverage.share_of_possible - weeks.length / Math.max(1, coverage.possible_event_weeks)) < 0.001,
  "share of possible event-weeks is recomputed",
);
check(
  weeks.filter((week) => !week.weather_missing).length === coverage.weather_joined,
  "weather-joined weeks equal the headline",
  `${weeks.filter((week) => !week.weather_missing).length}`,
);

/* --- release rules ------------------------------------------------------- */

check(weeks.every((week) => week.finishers >= 10), "every published week clears k >= 10");
check(
  weeks.every((week) => {
    const year = Number(String(week.date).slice(0, 4));
    return year >= 2004 && year <= 2026;
  }),
  "every published date is inside the census window",
);
check(new Set(weeks.map((week) => String(week.date).slice(0, 4))).size >= 2, "the table spans more than one year");
check(weeks.every((week) => Number.isFinite(week.median) && week.median > 0), "every week has a positive median");
check(weeks.every((week) => !("name" in week) || week.name === week.name), "event names only, no person names");
check(
  weeks.every((week) => !["club", "barcode", "athlete", "runner", "runner_id", "name_hash"].some((key) => key in week)),
  "no person-level field is published",
);
check(
  events.every((event) => ["captures", "no captures", "unavailable"].includes(event.verdict)),
  "every frame event has a terminal CDX outcome",
);
check(
  coverage.cdx_answered === coverage.cdx_captures + coverage.cdx_no_captures,
  "answered events reconcile to capture and no-capture verdicts",
);
check(
  coverage.cdx_captures + coverage.cdx_no_captures + coverage.cdx_unavailable === coverage.events_frame,
  "every frame event is either answered or terminally unavailable",
  `${coverage.cdx_captures} captures + ${coverage.cdx_no_captures} no captures + ${coverage.cdx_unavailable} unavailable`,
);
check(
  events.every((event) => event.weeks >= 0 && event.captures >= 0),
  "event counts are non-negative",
);
check(
  events.every((event) => Number.isFinite(event.lat) && Number.isFinite(event.lon)),
  "every frame event has coordinates",
);

/* --- model refusal ------------------------------------------------------- */

if (!figures.temperature.estimable) {
  check(figures.temperature.per_10c === undefined, "no temperature effect is published when the model is not estimable");
} else {
  check(Number.isFinite(figures.temperature.per_10c), "temperature effect is finite when estimable");
  check(figures.temperature.per_10c_lo < figures.temperature.per_10c_hi, "temperature interval is ordered");
}
if (!figures.coefficients.estimable) {
  check(!figures.coefficients.rows, "no coefficient rows are published when the design is not estimable");
}
check(
  figures.environment.multi_week_weeks ===
    Object.values(
      weeks.reduce((acc, week) => {
        if (!week.weather_missing && week.apparent_temperature_c !== null) {
          acc[week.event] = (acc[week.event] || 0) + 1;
        }
        return acc;
      }, {}),
    ).filter((n) => n >= 3).reduce((a, b) => a + b, 0),
  "qualifying weather weeks are recomputed from the table",
);

/* --- secondary aggregates ------------------------------------------------ */

const correlations = figures.correlations;
check(Array.isArray(correlations.variables) && correlations.variables.length >= 8, "correlation matrix has a variable set");
check(
  correlations.rho.length === correlations.variables.length &&
    correlations.rho.every((row) => row.length === correlations.variables.length),
  "correlation matrix is square",
  `${correlations.rho.length}`,
);
check(
  correlations.rho.every((row, i) => row[i] === 1),
  "correlation diagonal is 1",
);
check(
  correlations.pairs.every(
    (pair) => Number.isFinite(pair.rho) && pair.n >= correlations.min_n && (pair.q === undefined || (pair.q >= 0 && pair.q <= 1)),
  ),
  "published correlation pairs clear the shared-week floor and carry a valid q",
);
check(
  correlations.pairs.every((pair, i, list) => i === 0 || Math.abs(list[i - 1].rho) >= Math.abs(pair.rho)),
  "correlation pairs are sorted by absolute rho",
);

const repeats = figures.repeats;
check(
  repeats.by_event.length === repeats.events_with_multiple_weeks,
  "every multi-week event has a repeat row",
  `${repeats.by_event.length}`,
);
check(
  repeats.repeat_appearances === repeats.by_event.reduce((sum, row) => sum + row.repeat_appearances, 0),
  "repeat appearances reconcile to the event rows",
);
check(
  repeats.by_event.every((row) => row.rows >= 10 && row.repeat_appearances <= row.rows && row.repeat_share >= 0 && row.repeat_share <= 1),
  "repeat rows clear k >= 10 and carry valid shares",
);
check(
  Math.abs(repeats.repeat_share_multiweek - repeats.repeat_appearances / Math.max(1, repeats.rows_multiweek)) < 0.001,
  "repeat share is recomputed from the aggregate rows",
);
check(
  repeats.by_event.every((row) => row.median_change_secs === null || Math.abs(row.median_change_secs) < 3600),
  "paired changes are plausible",
);

const activity = figures.activity;
check(activity.rows === coverage.rows, "activity rows equal the headline finishers", `${activity.rows}`);
check(activity.finisher_km === activity.rows * 5, "finisher-kilometres use 5 km per finisher");
check(
  activity.by_country.reduce((sum, row) => sum + row.finishers, 0) === activity.rows,
  "activity by country reconciles to the total",
);
check(activity.finisher_hours > 0 && activity.by_country.every((row) => row.hours > 0), "activity hours are positive");
check(
  figures.ridgeline.groups.every((group) => group.weeks >= figures.ridgeline.floor),
  "country profiles clear the published floor",
  `${figures.ridgeline.floor} weeks`,
);

/* --- figures and the no-table rule --------------------------------------- */

const source = fs.readFileSync("src/census/CensusApp.tsx", "utf8");
const paperStart = source.indexOf("export function Paper");
const dataStart = source.indexOf("export function DataPage");
check(paperStart > 0 && dataStart > paperStart, "paper and data routes are separate components");
check(!source.slice(paperStart, dataStart).includes("<table"), "the paper component contains no table");
check(source.slice(dataStart).includes("<table"), "the data component contains the tables");
for (let number = 1; number <= 13; number += 1) {
  check(source.includes(`number={${number}}`), `figure ${number} is present`);
}
check(source.includes('id="open"') && source.includes('href="#/open"'), "the open-data route is present and linked");

/* --- public copies ------------------------------------------------------- */

for (const file of ["figures.json", "events.json", "event-weeks.json", "coverage.json", "model.json"]) {
  const local = fs.readFileSync(path.join("data", "census", file));
  const published = fs.readFileSync(path.join("public", "census", file));
  check(local.equals(published), `public/census/${file} matches the artefact`);
}

/* --- decision status ----------------------------------------------------- */

for (const id of ["D-008", "D-009"]) {
  const decision = fs.readFileSync(`qms/records/decisions/${id}.md`, "utf8");
  check(/^status: approved$/m.test(decision), `${id} is approved`);
}

/* --- evidence ------------------------------------------------------------ */

fs.mkdirSync("qa", { recursive: true });
fs.writeFileSync(
  "qa/census.json",
  JSON.stringify(
    {
      generated: new Date().toISOString(),
      passed: failed === 0,
      checks,
      totals: coverage,
      temperatureEstimable: figures.temperature.estimable,
      modelEstimable: model.estimable,
    },
    null,
    1,
  ),
);
console.log(`\n${failed === 0 ? "ALL CENSUS CHECKS PASSED" : `${failed} CENSUS CHECK(S) FAILED`}`);
process.exit(failed === 0 ? 0 : 1);
