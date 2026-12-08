/**
 * Assemble one event's season for a study year from Internet Archive captures
 * and report every Saturday as found or missing.
 *
 * Method (measured, docs/plan-global-year.md §18.5):
 *   - Enumerate every captured /results/<number>/ URL with one CDX prefix query
 *     in `output=cdx` form. The JSON form, pagination and resumeKey all return
 *     503 "Temporarily Offline"; the cdx form succeeds on retry.
 *   - Replay each capture at its EXACT timestamp. A year-only timestamp returns
 *     the bot challenge (202, empty body).
 *   - Take the event date from the page itself:
 *     <span class="format-date">dd/mm/yyyy</span>. The capture timestamp is
 *     NEVER used as the event date.
 *   - Keep only pages dated inside the study year. A missing Saturday is reported
 *     as "not captured", never as "no event": the archive cannot tell a
 *     cancellation from an uncaptured week (unknown is not absence).
 *
 * D-002: every byte is read from web.archive.org, never from a parkrun host.
 *
 * Usage:
 *   node pipeline/parkrun/archive/collect-season.mjs --slug bushy --domain www.parkrun.org.uk --year 2025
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
const YEAR = Number(args.year ?? 2025);
const PAUSE = Number(args.pause ?? 900);
const OUT = "data/parkrun/archive";
const UA = "SamuraiRunResearch/1.0 (academic parkrun participation study)";

if (!SLUG) {
  console.error("usage: --slug <event> [--domain <host>] [--year 2025]");
  process.exit(2);
}

fs.mkdirSync(OUT, { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SALT_FILE = path.join(OUT, "salt");
if (!fs.existsSync(SALT_FILE)) fs.writeFileSync(SALT_FILE, crypto.randomBytes(32).toString("hex"), { mode: 0o600 });
const SALT = fs.readFileSync(SALT_FILE, "utf8").trim();
const runnerKey = (n) => crypto.createHmac("sha256", SALT).update(n.trim().toLowerCase()).digest("hex").slice(0, 16);

const get = async (url, { tries = 5, wait = 12_000 } = {}) => {
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, {
        headers: { "User-Agent": UA },
        // Without a deadline a single hung connection stalls the whole run.
        signal: AbortSignal.timeout(25_000),
      });
      const body = await res.text();
      if (res.ok && !/Temporarily Offline/i.test(body.slice(0, 400))) return { ok: true, body, attempt: i };
      if (res.status === 404) return { ok: false, status: 404, body, attempt: i };
    } catch (err) {
      if (i === tries) return { ok: false, status: "timeout", attempt: i };
    }
    if (i < tries) await sleep(wait);
  }
  return { ok: false, status: 503, attempt: tries };
};

const pageDate = (html) => {
  const m = html.match(/class="format-date"[^>]*>\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  if (!m) return null;
  return `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}`;
};

/* --------------------------- enumerate all --------------------------- */

const enumUrl =
  `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(`https://${DOMAIN}/${SLUG}/results/`)}` +
  `&matchType=prefix&output=cdx&fl=timestamp,original&filter=statuscode:200&collapse=urlkey&limit=4000`;

console.log(`enumerating every captured results URL for ${DOMAIN}/${SLUG} ...`);
const enumeration = await get(enumUrl, { tries: 6, wait: 12_000 });
if (!enumeration.ok) {
  console.error(`enumeration failed after ${enumeration.attempt} attempts`);
  process.exit(1);
}
const rows = enumeration.body.trim().split("\n").filter(Boolean);
const byNumber = new Map();
for (const line of rows) {
  const [ts, ...rest] = line.trim().split(/\s+/);
  const original = rest.join(" ");
  const m = original.match(/\/results\/(\d+)\/?$/);
  if (!m) continue;
  if (!byNumber.has(m[1])) byNumber.set(m[1], { number: Number(m[1]), timestamp: ts, original });
}
console.log(`attempt ${enumeration.attempt}: ${rows.length} rows, ${byNumber.size} distinct week URLs\n`);

/* ------------------------------ calendar ----------------------------- */

const saturdays = [];
const d = new Date(Date.UTC(YEAR, 0, 1));
while (d.getUTCDay() !== 6) d.setUTCDate(d.getUTCDate() + 1);
while (d.getUTCFullYear() === YEAR) {
  saturdays.push(d.toISOString().slice(0, 10));
  d.setUTCDate(d.getUTCDate() + 7);
}

/* ------------------------------- replay ------------------------------ */

/* Resumable: each replayed page is written to the progress file immediately, so
 * a run that hits the environment's five-minute limit can be continued without
 * refetching. Rows for a week are written once to their own file. */
const progressPath = path.join(OUT, `${SLUG}-${YEAR}-progress.json`);
const progress = fs.existsSync(progressPath)
  ? JSON.parse(fs.readFileSync(progressPath, "utf8"))
  : { done: {}, failures: [] };

const saveProgress = () => fs.writeFileSync(progressPath, JSON.stringify(progress));

const pending = [...byNumber.values()]
  .filter((w) => !progress.done[w.number])
  .sort((a, b) => a.number - b.number);
console.log(`replaying ${pending.length} of ${byNumber.size} pages (${Object.keys(progress.done).length} already done)\n`);

for (const w of pending) {
  const page = await get(`https://web.archive.org/web/${w.timestamp}id_/${w.original}`, { tries: 2, wait: 8_000 });
  if (!page.ok) {
    progress.failures.push({ number: w.number, status: page.status });
    progress.done[w.number] = { number: w.number, status: `fetch-${page.status}` };
    saveProgress();
    continue;
  }
  const html = page.body;
  const date = pageDate(html);
  if (!date) {
    progress.done[w.number] = { number: w.number, status: "undated" };
    saveProgress();
    continue;
  }
  if (Number(date.slice(0, 4)) !== YEAR) {
    progress.done[w.number] = { number: w.number, status: "other-year", date };
    saveProgress();
    await sleep(PAUSE);
    continue;
  }
  const attr = (s, k) => (s.match(new RegExp(`data-${k}="([^"]*)"`)) ?? [])[1] ?? "";
  const rowRe = /<tr class="Results-table-row"([^>]*)>([\s\S]*?)<\/tr>/g;
  const weekRows = [];
  let m;
  let count = 0;
  while ((m = rowRe.exec(html))) {
    const name = attr(m[1], "name");
    if (!name) continue;
    const t = m[2].match(/(\d{1,2}:\d{2})(?::\d{2})?/);
    if (!t) continue;
    const [mm, ss] = t[1].split(":").map(Number);
    weekRows.push({
      k: runnerKey(name),
      event: SLUG,
      number: w.number,
      date,
      pos: Number(attr(m[1], "position")) || null,
      sex: attr(m[1], "gender").startsWith("F") ? "F" : attr(m[1], "gender").startsWith("M") ? "M" : null,
      age: attr(m[1], "agegroup") || null,
      grade: Number(attr(m[1], "agegrade")) || null,
      runs: Number(attr(m[1], "runs")) || null,
      secs: mm * 60 + ss,
      first_timer: attr(m[1], "achievement") === "First Timer!" ? 1 : 0,
      pb: attr(m[1], "achievement") === "New PB!" ? 1 : 0,
    });
    count += 1;
  }
  const digest = crypto.createHash("sha256").update(html).digest("hex");
  progress.done[w.number] = { number: w.number, status: "in-year", date, capture: w.timestamp, finishers: count, digest };
  fs.writeFileSync(
    path.join(OUT, `${SLUG}-${YEAR}-rows-${w.number}.jsonl`),
    weekRows.map((r) => JSON.stringify(r)).join("\n") + (weekRows.length ? "\n" : ""),
  );
  saveProgress();
  console.log(`#${w.number} ${date}: ${count} finishers`);
  await sleep(PAUSE);
}

/* -------------------------------- report ----------------------------- */

const done = Object.values(progress.done);
const found = done.filter((w) => w.status === "in-year").sort((a, b) => a.date.localeCompare(b.date));
const outOfYear = done.filter((w) => w.status === "other-year");
const failures = done.filter((w) => w.status !== "in-year" && w.status !== "other-year");

const foundDates = new Set(found.map((f) => f.date));
const missing = saturdays.filter((s) => !foundDates.has(s));
const unscheduled = found.filter((f) => !saturdays.includes(f.date));

const outRows = [];
for (const w of found) {
  const f = path.join(OUT, `${SLUG}-${YEAR}-rows-${w.number}.jsonl`);
  if (!fs.existsSync(f)) continue;
  for (const line of fs.readFileSync(f, "utf8").split("\n")) if (line.trim()) outRows.push(JSON.parse(line));
}

const report = {
  event: SLUG,
  domain: DOMAIN,
  year: YEAR,
  retrieved: new Date().toISOString().slice(0, 10),
  dateSource: "page_format_date",
  enumeration: { rows: rows.length, distinctWeekUrls: byNumber.size, attempts: enumeration.attempt },
  saturdaysInYear: saturdays.length,
  weeksFound: found.length,
  coverage: Number((found.length / saturdays.length).toFixed(3)),
  weeksMissing: missing.length,
  missingSaturdays: missing,
  weeksOutsideSaturdaySchedule: unscheduled.map((u) => u.date),
  pagesFromOtherYears: outOfYear.length,
  pageFailures: failures.length,
  failureDetail: failures,
  totalRows: outRows.length,
  weeks: found,
};

fs.writeFileSync(path.join(OUT, `${SLUG}-${YEAR}-season.json`), JSON.stringify(report, null, 1));
fs.writeFileSync(
  path.join(OUT, `${SLUG}-${YEAR}-rows.jsonl`),
  outRows.map((r) => JSON.stringify(r)).join("\n") + (outRows.length ? "\n" : ""),
);

console.log(
  `\n${SLUG} ${YEAR}: ${found.length}/${saturdays.length} Saturdays found (${Math.round(report.coverage * 100)}%), ` +
    `${missing.length} missing, ${outOfYear.length} captured pages from other years, ${failures.length} failures, ` +
    `${outRows.length} de-identified rows`,
);
