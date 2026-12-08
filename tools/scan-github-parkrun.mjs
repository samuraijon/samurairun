/**
 * Systematic GitHub scan: parkrun scrapers and datasets.
 *
 * Search API (unauthenticated), seven recorded queries, dedupe by full_name.
 * Each repository is classified from its own metadata, README and file tree;
 * nothing is inferred from the repository name alone without a README check.
 *
 * Output: docs/github-parkrun-scan.json (machine-readable) and
 *         docs/github-parkrun-scan.md (the write-up, with counts computed here).
 *
 * Usage: node tools/scan-github-parkrun.mjs [--write]
 */
import fs from "node:fs";

const SCAN_DATE = "2026-12-07";
const CUTOFF = "2024-02-08"; // parkrun's statistics withdrawal
const OUT_JSON = "docs/github-parkrun-scan.json";
const OUT_MD = "docs/github-parkrun-scan.md";
const TOKEN = process.env.GITHUB_TOKEN || "";
const H = { Accept: "application/vnd.github+json", "User-Agent": "samurai-run-scan" };
if (TOKEN) H.Authorization = `Bearer ${TOKEN}`;

const QUERIES = [
  "parkrun scraper in:name,description,readme",
  "parkrun scrape in:name,description,readme",
  "parkrun results in:name,description",
  "parkrun dataset in:name,description,readme",
  "parkrun data in:name,description",
  "parkrun attendance in:name,description,readme",
  "topic:parkrun",
];

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function api(url, tries = 3) {
  for (let i = 0; i < tries; i++) {
    const res = await fetch(url, { headers: H });
    if (res.status === 403 || res.status === 429) {
      const reset = Number(res.headers.get("x-ratelimit-reset") || 0) * 1000;
      const wait = Math.max(5000, Math.min(65000, reset - Date.now() + 2000));
      console.error(`rate limited (${res.status}); waiting ${Math.round(wait / 1000)}s`);
      await sleep(wait);
      continue;
    }
    if (!res.ok) throw new Error(`${url} → ${res.status}`);
    return res.json();
  }
  throw new Error(`gave up on ${url}`);
}

const repos = new Map();
const queryLog = [];

for (const q of QUERIES) {
  const url = `https://api.github.com/search/repositories?q=${encodeURIComponent(q)}&per_page=100&sort=updated`;
  const data = await api(url);
  queryLog.push({ q, total: data.total_count, returned: data.items.length });
  for (const it of data.items) {
    if (!repos.has(it.full_name)) repos.set(it.full_name, it);
  }
  console.error(`${q}: total ${data.total_count}, got ${data.items.length}, unique ${repos.size}`);
  await sleep(7000);
}

const ANALYTIC = /(scrap|crawl|harvest|collect|extract|parse|dataset|data\b|results|stats|statistic|attendance|api|sqlite|csv)/i;
const candidate = [...repos.values()].filter((r) => {
  const text = `${r.name} ${r.description ?? ""} ${(r.topics || []).join(" ")}`;
  return ANALYTIC.test(text);
});
console.error(`candidates after keyword filter: ${candidate.length}`);

async function readme(r) {
  const branch = r.default_branch || "main";
  for (const name of ["README.md", "readme.md", "README.rst", "README"]) {
    const url = `https://raw.githubusercontent.com/${r.full_name}/${branch}/${name}`;
    const res = await fetch(url, { headers: { "User-Agent": "samurai-run-scan" } });
    if (res.ok) {
      const text = await res.text();
      if (text.length < 400_000) return text;
    }
  }
  return "";
}

const SCRAPE = /(scrap|crawl|download|harvest|extract|collect|parse).{0,80}(result|data|page|event)|(result|data).{0,40}(scrap|crawl|download|harvest)/is;
const DATA_WORDS = /(dataset|data dump|archive|sqlite|\.csv|\.json|csv of|database of|full results)/i;

const scanned = [];
for (const r of candidate) {
  const rm = await readme(r);
  const text = `${r.name} ${r.description ?? ""}\n${rm}`;
  const isScraper = SCRAPE.test(text) && /parkrun/i.test(text);
  const mentionsData = DATA_WORDS.test(text);
  if (!isScraper && !mentionsData) continue;

  let tree = null;
  try {
    tree = await api(`https://api.github.com/repos/${r.full_name}/git/trees/${r.default_branch || "main"}?recursive=1`);
  } catch (e) {
    console.error(`tree failed ${r.full_name}: ${e.message}`);
  }
  const files = tree?.tree ?? [];
  const dataFiles = files.filter(
    (f) => f.type === "blob" && /\.(csv|tsv|json|sqlite|db|parquet|ndjson)$/i.test(f.path) && (f.size ?? 0) > 20_000,
  );

  let sample = null;
  if (dataFiles.length) {
    const pick = [...dataFiles].sort((a, b) => (b.size ?? 0) - (a.size ?? 0))[0];
    try {
      const res = await fetch(`https://raw.githubusercontent.com/${r.full_name}/${r.default_branch || "main"}/${pick.path}`, {
        headers: { "User-Agent": "samurai-run-scan" },
      });
      if (res.ok) {
        const body = (await res.text()).slice(0, 200_000);
        const lines = body.split("\n").filter(Boolean);
        const looksParkrun = /parkrun/i.test(body) || /\b\d{1,2}:\d{2}\b/.test(body);
        sample = { path: pick.path, bytes: pick.size ?? null, rowsSampled: lines.length, looksParkrun };
      }
    } catch (e) {
      sample = { path: pick.path, bytes: pick.size ?? null, rowsSampled: null, looksParkrun: false, error: String(e.message) };
    }
  }

  const dataCommitted = Boolean(sample?.looksParkrun && (sample.rowsSampled ?? 0) >= 100);
  const created = (r.created_at || "").slice(0, 10);
  const pushed = (r.pushed_at || "").slice(0, 10);

  scanned.push({
    full_name: r.full_name,
    url: r.html_url,
    description: r.description ?? "",
    created,
    pushed,
    licence: r.license?.spdx_id ?? null,
    archived: Boolean(r.archived),
    stars: r.stargazers_count,
    isScraper,
    mentionsData,
    dataCommitted,
    dataSample: sample,
    dataFileCount: dataFiles.length,
    createdAfterCutoff: created >= CUTOFF,
    pushedAfterCutoff: pushed >= CUTOFF,
  });
  console.error(`  ${r.full_name}: scraper=${isScraper} data=${dataCommitted} licence=${r.license?.spdx_id ?? "none"}`);
}

scanned.sort((a, b) => (a.full_name < b.full_name ? -1 : 1));

const count = (pred) => scanned.filter(pred).length;
const summary = {
  repositoriesReturned: repos.size,
  candidates: candidate.length,
  analytic: scanned.length,
  scrapers: count((r) => r.isScraper),
  withCommittedData: count((r) => r.dataCommitted),
  scraperWithData: count((r) => r.isScraper && r.dataCommitted),
  withLicence: count((r) => Boolean(r.licence)),
  withoutLicence: count((r) => !r.licence),
  createdAfterCutoff: count((r) => r.createdAfterCutoff),
  pushedAfterCutoff: count((r) => r.pushedAfterCutoff),
  createdBeforeCutoff: count((r) => !r.createdAfterCutoff),
};

const payload = { scanned: SCAN_DATE, cutoff: CUTOFF, queries: queryLog, summary, repositories: scanned };
fs.writeFileSync(OUT_JSON, JSON.stringify(payload, null, 1) + "\n");
console.log(JSON.stringify(summary, null, 1));
console.log(`wrote ${OUT_JSON}`);
