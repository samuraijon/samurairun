/**
 * Provenance gate.
 *
 * The rule the site depends on: a figure may only claim what its data can
 * support, and a reader must be able to see which data sits behind it.
 *
 * This asserts four things:
 *
 *  1. Every data file under `data/` is registered in `data/provenance.json`.
 *     An unregistered file is an unattributed claim waiting to happen.
 *  2. Every registry entry is complete: source, licence, attribution, method,
 *     retrieval date, openness and the code path that reads it.
 *  3. `openness` is one of the three defined values, and `restricted` datasets
 *     are never read by `src/`.
 *  4. Files on disk actually exist for every non-glob path, and every glob in
 *     the registry matches at least one file (no stale entries).
 *
 * Evidence: qa/provenance.json. Exit 0 only when every check passes.
 */
import fs from "node:fs";
import path from "node:path";

const DATA = "data";
const REGISTRY = path.join(DATA, "provenance.json");
const OPENNESS = new Set(["open", "needs-review", "restricted"]);
const REQUIRED = [
  "id",
  "label",
  "paths",
  "source",
  "method",
  "licence",
  "attribution",
  "openness",
  "redistribution",
  "personLevel",
  "retrieved",
  "code",
];

const failures = [];
const fail = (message) => failures.push(message);

/* --- registry ------------------------------------------------------------ */

if (!fs.existsSync(REGISTRY)) {
  console.error(`missing ${REGISTRY}`);
  process.exit(1);
}

const registry = JSON.parse(fs.readFileSync(REGISTRY, "utf8"));
const datasets = registry.datasets ?? [];
if (datasets.length === 0) fail("registry has no datasets");

const ids = new Set();
for (const entry of datasets) {
  if (ids.has(entry.id)) fail(`duplicate dataset id: ${entry.id}`);
  ids.add(entry.id);
  for (const field of REQUIRED) {
    if (entry[field] === undefined || entry[field] === null || entry[field] === "") {
      fail(`${entry.id}: missing ${field}`);
    }
  }
  if (!OPENNESS.has(entry.openness)) fail(`${entry.id}: openness "${entry.openness}" is not defined`);
  if (typeof entry.redistribution !== "boolean") fail(`${entry.id}: redistribution must be boolean`);
  if (typeof entry.personLevel !== "boolean") fail(`${entry.id}: personLevel must be boolean`);
  if (entry.openness === "open" && entry.redistribution !== true) {
    fail(`${entry.id}: openness "open" requires redistribution: true`);
  }
  if (entry.openness === "needs-review" && entry.redistribution === true) {
    fail(`${entry.id}: "needs-review" cannot claim redistribution: true`);
  }
  if (entry.personLevel && entry.kMin === null) {
    fail(`${entry.id}: person-level data must declare a kMin`);
  }
}

/* --- file coverage ------------------------------------------------------- */

/** Minimal glob: `*` within a segment, `**` across segments. */
const globToRegExp = (glob) =>
  new RegExp(
    "^" +
      glob
        .split("/")
        .map((segment) =>
          segment === "**"
            ? "(?:.*)"
            : segment.replace(/[.*+?^${}()|[\]\\]/g, "\\$&").replace(/\\\*/g, "[^/]*"),
        )
        .join("/") +
      "$",
  );

const patterns = datasets.flatMap((entry) =>
  entry.paths.map((glob) => ({ id: entry.id, glob, re: globToRegExp(glob) })),
);

const walk = (dir) =>
  fs.readdirSync(dir, { withFileTypes: true }).flatMap((item) => {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) return walk(full);
    return [full];
  });

const excluded = registry.excluded ?? [];
const excludedPaths = new Set();
for (const entry of excluded) {
  if (!entry.path || !entry.reason) fail(`excluded entry needs path and reason: ${JSON.stringify(entry)}`);
  excludedPaths.add(entry.path);
  if (fs.existsSync(entry.path) === false) fail(`excluded path does not exist: ${entry.path}`);
}

const files = walk(DATA).filter(
  (file) => path.resolve(file) !== path.resolve(REGISTRY) && !excludedPaths.has(file),
);
const unmatched = [];
for (const file of files) {
  const hit = patterns.filter((p) => p.re.test(file));
  if (hit.length === 0) unmatched.push(file);
  if (hit.length > 1) fail(`${file} matches more than one dataset: ${hit.map((h) => h.id).join(", ")}`);
}
for (const file of unmatched) fail(`unregistered data file: ${file}`);

for (const pattern of patterns) {
  const matched = files.filter((f) => pattern.re.test(f));
  if (matched.length === 0) fail(`${pattern.id}: path pattern matches nothing: ${pattern.glob}`);
  pattern.matches = matched.length;
}

/* --- src/ may not read restricted data ----------------------------------- */

const restricted = datasets.filter((d) => d.openness === "restricted");
const srcFiles = fs.existsSync("src") ? walk("src") : [];
const leaks = [];
for (const file of srcFiles) {
  const text = fs.readFileSync(file, "utf8");
  for (const entry of restricted) {
    for (const glob of entry.paths) {
      const stem = path.basename(glob).split("*")[0].replace(/\.(json|jsonl|csv|gpx)$/, "");
      if (stem && stem.length > 4 && text.includes(stem)) {
        leaks.push(`${file} references restricted dataset ${entry.id} (${glob})`);
      }
    }
  }
}
for (const leak of leaks) fail(leak);

/* --- report -------------------------------------------------------------- */

const report = {
  registry: REGISTRY,
  datasets: datasets.length,
  files: files.length,
  byOpenness: datasets.reduce((acc, d) => {
    acc[d.openness] = (acc[d.openness] ?? 0) + 1;
    return acc;
  }, {}),
  coverage: patterns.map((p) => ({ id: p.id, glob: p.glob, files: p.matches ?? 0 })),
  unmatched,
  leaks,
  failures,
};

fs.mkdirSync("qa", { recursive: true });
fs.writeFileSync(path.join("qa", "provenance.json"), JSON.stringify(report, null, 1) + "\n");

console.log(
  JSON.stringify(
    {
      datasets: report.datasets,
      files: report.files,
      byOpenness: report.byOpenness,
      unmatched: report.unmatched.length,
      leaks: report.leaks.length,
      failures,
    },
    null,
    1,
  ),
);

process.exit(failures.length === 0 ? 0 : 1);
