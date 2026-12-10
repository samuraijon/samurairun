// Guards the field audit: data/census/fields.json must describe every column
// of the published event-weeks table, agree with the correlation figure, and
// carry no individual-level field.
import { readFileSync } from "node:fs";

const read = (path) => JSON.parse(readFileSync(path, "utf8"));
const fields = read("data/census/fields.json");
const figures = read("data/census/figures.json");
const weeks = read("data/census/event-weeks.json");

const failures = [];
const check = (ok, message) => {
  if (!ok) failures.push(message);
  console.log(`${ok ? "PASS" : "FAIL"}  ${message}`);
};

const byKey = new Map(fields.fields.map((field) => [field.key, field]));
const weekKeys = new Set(weeks.flatMap((row) => Object.keys(row)));

check(fields.weeks === weeks.length, `weeks agrees with event-weeks.json (${fields.weeks})`);
check(
  fields.fields.length >= weekKeys.size,
  `covers every event-week column (${fields.fields.length} fields, ${weekKeys.size} columns)`,
);
check(byKey.size === fields.fields.length, "field keys are unique");

for (const key of weekKeys) {
  check(byKey.has(key), `event-week column ${key} is audited`);
}

for (const field of fields.fields) {
  check(typeof field.label === "string" && field.label.length > 0, `${field.key}: has a label`);
  check(typeof field.group === "string" && field.group !== "unknown", `${field.key}: has a source group`);
  check(
    Number.isInteger(field.n) && field.n >= 0 && field.n <= weeks.length,
    `${field.key}: n within 0-${weeks.length}`,
  );
}

const correlationKeys = figures.correlations.variables.map((variable) => variable.key);
check(correlationKeys.length >= 20, `correlation figure carries the trimmed variable set (${correlationKeys.length})`);
for (const key of correlationKeys) {
  const field = byKey.get(key);
  check(Boolean(field), `correlation variable ${key} is audited`);
  if (field) {
    const exploratory = (figures.correlations.exploratory?.keys ?? []).includes(key);
    const floor = exploratory ? (figures.correlations.exploratory?.min_n ?? 6) : figures.correlations.min_n;
    check(field.n >= floor, `${key}: at least ${floor} weeks (${field.n})`);
    check(
      field.kind === "number" && (exploratory || (Array.isArray(field.histogram) && field.histogram.length > 0)),
      `${key}: has a distribution`,
    );
  }
}

for (const field of fields.fields.filter((row) => row.kind === "number" && row.n >= 30)) {
  check(
    Array.isArray(field.histogram) && field.histogram.length > 0,
    `${field.key}: numeric field with values has a histogram`,
  );
}

const banned = /barcode|athlete_id|runner_id|person|surname|firstname|email/i;
for (const field of fields.fields) {
  check(!banned.test(field.key), `${field.key}: no individual-level field`);
}

const published = read("public/census/fields.json");
check(
  JSON.stringify(published) === JSON.stringify(fields),
  "public copy matches the artefact",
);

if (failures.length) {
  console.error(`\n${failures.length} field-audit check(s) failed`);
  process.exit(1);
}
console.log(`\nALL FIELD AUDIT CHECKS PASSED (${fields.fields.length} fields)`);
