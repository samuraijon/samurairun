/**
 * Collect one event's weeks for a study year from Internet Archive captures.
 *
 * Method (measured 2026-12-07, docs/plan-global-year.md §18):
 *   1. Enumerate the event's /results/ URLs with a CDX *prefix* query using
 *      `output=cdx`. The JSON form of the same query is refused with a 503
 *      "Temporarily Offline" page; the cdx output form succeeds on retry.
 *   2. Keep only URLs captured inside the study year and matching
 *      /results/<number>/. One row per URL (collapse=urlkey).
 *   3. Replay each capture at its EXACT timestamp with `id_`. A year-only
 *      timestamp returns the bot challenge (HTTP 202, empty body); an exact
 *      timestamp returns the archived page.
 *   4. Parse rows and drop names at ingest (HMAC pseudonym only).
 *
 * D-002: no request is made to a parkrun host. Everything is read from
 * web.archive.org.
 *
 * Usage:
 *   node pipeline/parkrun/archive/collect-year.mjs --slug bushy --domain www.parkrun.org.uk --year 2025
 */
import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";

const args = Object.fromEntries(
  process.argv.slice(2).reduce((acc, cur, i, arr) => {
    if (cur.startsWith("--")) acc.push([cur.slice(2), arr[i + 1]]);
    return acc;
  }, []),
);

const SLUG = args.slug;
const DOMAIN = args.domain ?? "www.parkrun.org.uk";
const YEAR = args.year ?? "2025";
const PAUSE = Number(args.pause ?? 1400);
const OUT = "data/parkrun/archive";
const UA = "SamuraiRunResearch/1.0 (academic parkrun participation study)";

if (!SLUG) {
  console.error("usage: --slug <event> [--domain <host>] [--year 2025]");
  process.exit(2);
}

fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SALT_FILE = path.join(OUT, "salt");
if (!fs.existsSync(SALT_FILE)) {
  fs.writeFileSync(SALT_FILE, crypto.randomBytes(32).toString("hex"), { mode: 0o600 });
}
const SALT = fs.readFileSync(SALT_FILE, "utf8").trim();
const runnerKey = (name) =>
  crypto.createHmac("sha256", SALT).update(name.trim().toLowerCase()).digest("hex").slice(0, 16);

/** Archive endpoints answer 503 with an HTML "Temporarily Offline" page. */
const get = async (url, { tries = 5, wait = 12_000 } = {}) => {
  let last = null;
  for (let i = 1; i <= tries; i++) {
    const res = await fetch(url, { headers: { "User-Agent": UA } });
    const body = await res.text();
    const offline = res.status === 503 || /Temporarily Offline/i.test(body.slice(0, 400));
    if (res.ok && !offline) return { ok: true, body, status: res.status, attempt: i };
    last = { ok: false, status: res.status, offline, attempt: i };
    if (res.status === 404) return { ...last, body };
    await sleep(wait);
  }
  return last;
};

/* ---------------------------- enumeration ---------------------------- */

const prefixUrl =
  `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(`https://${DOMAIN}/${SLUG}/results/`)}` +
  `&matchType=prefix&output=cdx&fl=timestamp,original&filter=statuscode:200` +
  `&from=${YEAR}0101&to=${YEAR}1231&collapse=urlkey&limit=1000`;

console.log(`enumerating ${DOMAIN}/${SLUG} for ${YEAR} ...`);
const enumeration = await get(prefixUrl);
if (!enumeration.ok) {
  console.error(`enumeration failed (status ${enumeration.status})`);
  process.exit(1);
}

const lines = enumeration.body.trim().split("\n").filter(Boolean);
const weeks = new Map();
for (const line of lines) {
  const [ts, ...rest] = line.trim().split(/\s+/);
  const original = rest.join(" ");
  const m = original.match(/\/results\/(\d+)\/?$/);
  if (!m || m[1] === "latestresults") continue;
  if (!weeks.has(m[1])) weeks.set(m[1], { number: Number(m[1]), timestamp: ts, original });
}
console.log(
  `enumeration attempt ${enumeration.attempt}: ${lines.length} rows, ` +
    `${weeks.size} distinct week URLs captured in ${YEAR}`,
);

/* ------------------------------- replay ------------------------------- */

/**
 * The results page carries its own date in
 *   <span class="format-date">25/03/2023</span>
 * That is the authoritative event date (WI-02). The capture timestamp is only a
 * fallback and must never override it: captures of old weeks taken in 2025 are
 * not 2025 events, a mistake that invalidated the first run.
 */
const pageDate = (html) => {
  const m = html.match(/class="format-date"[^>]*>\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return null;
  const [, d, mo, y] = m;
  return `${y}-${mo.padStart(2, "0")}-${d.padStart(2, "0")}`;
};

const nearestSaturday = (iso) => {
  const d = new Date(`${iso}T12:00:00Z`);
  const day = d.getUTCDay();
  const delta = day === 6 ? 0 : day === 0 ? -1 : 6 - day;
  d.setUTCDate(d.getUTCDate() + delta);
  return d.toISOString().slice(0, 10);
};

const outWeeks = [];
const outRows = [];
const outOfYear = [];
let throttled = 0;

for (const w of [...weeks.values()].sort((a, b) => a.number - b.number)) {
  const pageUrl = `https://web.archive.org/web/${w.timestamp}id_/${w.original}`;
  const page = await get(pageUrl, { tries: 4, wait: 10_000 });
  if (!page.ok) {
    console.log(`#${w.number}: skipped (${page.status})`);
    throttled += 1;
    continue;
  }
  const html = page.body;
  const eventDate = pageDate(html);
  if (!eventDate || eventDate.slice(0, 4) !== YEAR) {
    outOfYear.push({ number: w.number, capture: w.timestamp, eventDate });
    console.log(`#${w.number}: ${eventDate ?? "undated"} — outside ${YEAR}, not counted`);
    await sleep(PAUSE);
    continue;
  }
  const attr = (s, k) => {
    const m = s.match(new RegExp(`data-${k}="([^"]*)"`));
    return m ? m[1] : "";
  };
  const rowRe = /<tr class="Results-table-row"([^>]*)>([\s\S]*?)<\/tr>/g;
  let m;
  let count = 0;
  while ((m = rowRe.exec(html))) {
    const attrs = m[1];
    const cells = m[2];
    const name = attr(attrs, "name");
    if (!name) continue;
    const timeM = cells.match(/(\d{1,2}:\d{2})(?::\d{2})?/);
    if (!timeM) continue;
    const [mm, ss] = timeM[1].split(":").map(Number);
    outRows.push({
      k: runnerKey(name),
      event: SLUG,
      number: w.number,
      capture: w.timestamp,
      date: eventDate,
      pos: Number(attr(attrs, "position")) || null,
      sex: attr(attrs, "gender").startsWith("F") ? "F" : attr(attrs, "gender").startsWith("M") ? "M" : null,
      age: attr(attrs, "agegroup") || null,
      grade: Number(attr(attrs, "agegrade")) || null,
      runs: Number(attr(attrs, "runs")) || null,
      secs: mm * 60 + ss,
      first_timer: attr(attrs, "achievement") === "First Timer!" ? 1 : 0,
      pb: attr(attrs, "achievement") === "New PB!" ? 1 : 0,
    });
    count += 1;
  }
  const digest = crypto.createHash("sha256").update(html).digest("hex");
  outWeeks.push({
    event: SLUG,
    domain: DOMAIN,
    number: w.number,
    capture: w.timestamp,
    url: w.original,
    date: eventDate,
    date_source: "page_format_date",
    finishers: count,
    digest,
  });
  console.log(`#${w.number}: ${count} finishers (capture ${w.timestamp})`);
  await sleep(PAUSE);
}

/* ------------------------------- output ------------------------------- */

const meta = {
  slug: SLUG,
  domain: DOMAIN,
  year: YEAR,
  retrieved: new Date().toISOString().slice(0, 10),
  enumerationAttempts: enumeration.attempt,
  pagesCaptured: weeks.size,
  weeksInYear: outWeeks.length,
  weeksOutOfYear: outOfYear.length,
  coverage: Number((outWeeks.length / 52).toFixed(3)),
  rowCount: outRows.length,
  throttledPages: throttled,
  outOfYear,
  weeks: outWeeks,
};
fs.writeFileSync(path.join(OUT, `${SLUG}-${YEAR}-weeks.json`), JSON.stringify(meta, null, 1));
fs.writeFileSync(
  path.join(OUT, `${SLUG}-${YEAR}-rows.jsonl`),
  outRows.map((r) => JSON.stringify(r)).join("\n") + (outRows.length ? "\n" : ""),
);

console.log(
  `\n${SLUG} ${YEAR}: ${outWeeks.length}/52 weeks dated ${YEAR} (${Math.round(meta.coverage * 100)}%), ` +
    `${outOfYear.length} captured page(s) belong to other years, ` +
    `${outRows.length} de-identified rows, ${throttled} page(s) throttled`,
);
