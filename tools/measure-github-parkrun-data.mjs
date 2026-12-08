/**
 * Data-scale measurement for the GitHub parkrun scan.
 *
 * For every analytic repository that meets the data test, re-reads the file
 * tree and records what it actually holds:
 *   dataFiles       [{ path, bytes }]  committed files that can hold records
 *   dataFileCount   how many there are
 *   dataTotalBytes  their total size
 *   dataRowsBest    best available record count, from the largest countable file
 *   dataRowsBasis   which file that count came from
 *   dataRowsMethod  how the records were counted
 *   dataVerdict     one line on what the repository commits
 *
 * Dependency manifests and lockfiles, config and schema files, and test
 * fixtures are excluded: they are not a parkrun dataset, even though the data
 * test (any data-extension file over 20 kB) accepts them. This step does not
 * re-adjudicate dataCommitted: it records the scale so the write-up can show a
 * full archive beside a small fixture.
 *
 * Updates docs/github-parkrun-scan.json in place; run before
 * tools/enrich-github-parkrun.mjs, which recomputes the summary and write-up.
 *
 * Usage: node tools/measure-github-parkrun-data.mjs
 */
import fs from "node:fs";

const FILE = "docs/github-parkrun-scan.json";
const H = { "User-Agent": "samurai-run-scan", Accept: "application/vnd.github+json" };
const DATA_EXT = /\.(csv|tsv|json|sqlite|db|parquet|ndjson)$/i;
const MANIFEST =
  /^(package(-lock)?\.json|npm-shrinkwrap\.json|tsconfig[^/]*\.json|[^/]*\.schema\.json|manifest\.json|cdk(\.context)?\.json|settings\.json|tasks\.json|launch\.json|extensions\.json|.*\.lock)$/i;
const TESTY = /(^|\/)(tests?|__tests__|fixtures?|testdata|supporting-data)(\/|$)/i;

const data = JSON.parse(fs.readFileSync(FILE, "utf8"));
const base = (p) => p.split("/").pop();
const isManifest = (p) => MANIFEST.test(base(p));
const isTest = (p) => TESTY.test(p) || /^test/i.test(base(p));
const measured = data.repositories.filter((r) => r.included && r.dataCommitted);

for (const r of data.repositories) {
  if (!measured.includes(r)) {
    for (const k of ["dataFiles", "dataFileCount", "dataTotalBytes", "dataRowsBest", "dataRowsBasis", "dataRowsMethod", "dataVerdict"]) {
      delete r[k];
    }
  }
}

async function tree(full) {
  const res = await fetch(`https://api.github.com/repos/${full}/git/trees/HEAD?recursive=1`, { headers: H });
  if (res.ok) return (await res.json()).tree ?? [];
  // HEAD is not accepted everywhere: fall back to the repository's default branch.
  const repo = await fetch(`https://api.github.com/repos/${full}`, { headers: H });
  if (!repo.ok) throw new Error(`repo ${repo.status}`);
  const { default_branch: branch } = await repo.json();
  const res2 = await fetch(`https://api.github.com/repos/${full}/git/trees/${branch}?recursive=1`, { headers: H });
  if (!res2.ok) throw new Error(`tree ${res2.status}`);
  return (await res2.json()).tree ?? [];
}

async function raw(full, path) {
  const res = await fetch(`https://raw.githubusercontent.com/${full}/HEAD/${path}`, {
    headers: { "User-Agent": "samurai-run-scan" },
  });
  if (!res.ok) throw new Error(`raw ${res.status}`);
  return res.text();
}

/** Records in a file, or null when the format cannot be counted as rows. */
function countRows(text, path) {
  if (/\.(csv|tsv)$/i.test(path)) {
    const lines = text.split(/\r?\n/).filter((l) => l.trim() !== "");
    const header = lines.length > 0 && !/\d/.test(lines[0]);
    return {
      rows: lines.length - (header ? 1 : 0),
      method: header ? "non-empty lines, header removed" : "non-empty lines",
    };
  }
  if (/\.ndjson$/i.test(path)) {
    return { rows: text.split(/\r?\n/).filter((l) => l.trim() !== "").length, method: "non-empty lines" };
  }
  if (/\.json$/i.test(path)) {
    let value;
    try {
      value = JSON.parse(text);
    } catch {
      return null;
    }
    if (Array.isArray(value)) return { rows: value.length, method: "elements of a JSON array" };
    if (value && typeof value === "object") {
      const arrays = Object.values(value).filter(Array.isArray).map((a) => a.length);
      if (arrays.length) return { rows: Math.max(...arrays), method: "longest array in a JSON object" };
    }
    return null;
  }
  return null;
}

for (const r of measured) {
  let files = [];
  try {
    files = await tree(r.full_name);
  } catch (e) {
    console.error(`tree failed ${r.full_name}: ${e.message}`);
    r.dataVerdict = `tree could not be read (${e.message})`;
    continue;
  }

  const bigData = files.filter((f) => f.type === "blob" && DATA_EXT.test(f.path) && (f.size ?? 0) > 20_000);
  const qualifying = bigData
    .filter((f) => !isManifest(f.path) && !isTest(f.path))
    .map((f) => ({ path: f.path, bytes: f.size ?? 0 }))
    .sort((a, b) => b.bytes - a.bytes);

  r.dataFiles = qualifying;
  r.dataFileCount = qualifying.length;
  r.dataTotalBytes = qualifying.reduce((a, f) => a + f.bytes, 0);

  if (!qualifying.length) {
    const only = bigData[0];
    r.dataRowsBest = null;
    r.dataRowsBasis = null;
    r.dataRowsMethod = null;
    r.dataVerdict = !only
      ? "no data-extension file over 20 kB"
      : bigData.every((f) => isManifest(f.path))
        ? `only dependency manifests or configuration (largest: ${only.path})`
        : bigData.every((f) => isTest(f.path))
          ? `only test fixtures (largest: ${only.path})`
          : "no file outside dependency manifests or test fixtures";
    console.error(`${r.full_name}: ${r.dataVerdict}`);
    continue;
  }

  let counted = null;
  for (const f of qualifying) {
    if (/\.(sqlite|db|parquet)$/i.test(f.path)) continue;
    try {
      const text = await raw(r.full_name, f.path);
      const c = countRows(text, f.path);
      if (!c) continue;
      counted = { ...f, ...c, looksParkrun: /parkrun/i.test(text) || /\b\d{1,2}:\d{2}\b/.test(text) };
      break;
    } catch (e) {
      console.error(`raw failed ${r.full_name}/${f.path}: ${e.message}`);
    }
  }

  r.dataRowsBest = counted ? counted.rows : null;
  r.dataRowsBasis = counted ? counted.path : null;
  r.dataRowsMethod = counted ? counted.method : null;
  r.dataVerdict = counted
    ? `commits parkrun records (${counted.rows.toLocaleString("en-GB")} rows in ${counted.path})`
    : `commits data; records not countable as rows (${qualifying.length} file${qualifying.length === 1 ? "" : "s"})`;
  console.error(`${r.full_name}: ${r.dataVerdict}`);
}

fs.writeFileSync(FILE, JSON.stringify(data, null, 1) + "\n");
console.log(`measured ${measured.length} repositories; wrote ${FILE}`);
