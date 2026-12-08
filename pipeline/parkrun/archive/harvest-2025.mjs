/**
 * Harvest 2025 results across the sampling frame, event by event.
 *
 * Per event:
 *   1. One CDX prefix query (output=cdx, 2025 window) lists captured week URLs.
 *      The JSON form of the same query is refused with a 503 "Temporarily
 *      Offline" page; the cdx form succeeds on retry.
 *   2. Each captured week URL is replayed at its exact timestamp.
 *   3. The event date is taken ONLY from the page (`format-date`). Pages dated
 *      outside 2025 are dropped, never inferred from the capture timestamp.
 *
 * Resumable: every finished event is written to state and skipped on re-run, so
 * the work continues across the environment's per-command time limit.
 *
 * D-002: all bytes come from web.archive.org, never from a parkrun host.
 * D-003: names are dropped at ingest; an HMAC pseudonym is all that is stored.
 *
 * Usage:
 *   node pipeline/parkrun/archive/harvest-2025.mjs --seconds 240 --concurrency 4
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
const SECONDS = Number(args.seconds ?? 240);
const CONCURRENCY = Number(args.concurrency ?? 4);
const PAUSE_MS = Number(args.pause ?? 150);
const YEAR = 2025;
const OUT = "data/parkrun/archive";
const RAW = path.join(OUT, "parkrun-events-2026-11-24.json");
const STATE = path.join(OUT, `harvest-${YEAR}-state.json`);
const UA = "SamuraiRunResearch/1.0 (academic parkrun participation study)";

fs.mkdirSync(path.join(OUT, "harvest"), { recursive: true });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

const SALT_FILE = path.join(OUT, "salt");
if (!fs.existsSync(SALT_FILE)) fs.writeFileSync(SALT_FILE, crypto.randomBytes(32).toString("hex"), { mode: 0o600 });
const SALT = fs.readFileSync(SALT_FILE, "utf8").trim();
const runnerKey = (n) => crypto.createHmac("sha256", SALT).update(n.trim().toLowerCase()).digest("hex").slice(0, 16);

/* ------------------------- domain per country ------------------------- */

const raw = JSON.parse(fs.readFileSync(RAW, "utf8"));
const domains = new Map();
// Shape: { countries: { "97": { url: "www.parkrun.org.uk" }, ... }, events: {...} }
for (const [id, c] of Object.entries(raw.countries ?? {})) {
  if (c && typeof c.url === "string" && c.url) {
    domains.set(Number(id), c.url.replace(/^https?:\/\//, "").replace(/\/.*$/, ""));
  }
}
const walk = (node) => {
  if (!node || typeof node !== "object") return;
  if (Array.isArray(node)) return node.forEach(walk);
  const id = node.id ?? node.countrycode ?? node.countryCode;
  const url = node.url ?? node.domain ?? node.website ?? node.site;
  if (id != null && typeof url === "string" && /parkrun\./.test(url)) {
    const host = url.replace(/^https?:\/\//, "").replace(/\/.*$/, "");
    if (!domains.has(Number(id))) domains.set(Number(id), host);
  }
  Object.values(node).forEach(walk);
};
walk(raw);

const frame = JSON.parse(fs.readFileSync(path.join(OUT, "frame.json"), "utf8")).events;
const events = frame
  .map((e) => ({ slug: e.slug, country: Number(e.country), domain: domains.get(Number(e.country)) }))
  .filter((e) => e.domain);

const state = fs.existsSync(STATE)
  ? JSON.parse(fs.readFileSync(STATE, "utf8"))
  : { started: new Date().toISOString(), done: {} };
const saveState = () => fs.writeFileSync(STATE, JSON.stringify(state));

// Throttled enumerations are retryable; clear them so each pass re-attempts them.
if (args["requeue-failed"]) {
  let n = 0;
  for (const [k, v] of Object.entries(state.done)) {
    if (v.status === "enumeration-failed") {
      delete state.done[k];
      n += 1;
    }
  }
  console.log(`re-queued ${n} throttled events`);
  saveState();
}

/* ------------------------------- network ------------------------------ */

const get = async (url, { tries = 3, wait = 6_000, timeout = 20_000 } = {}) => {
  for (let i = 1; i <= tries; i++) {
    try {
      const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(timeout) });
      const body = await res.text();
      if (res.ok && !/Temporarily Offline/i.test(body.slice(0, 300))) return { ok: true, body };
      if (res.status === 404) return { ok: false, status: 404 };
    } catch {
      if (i === tries) return { ok: false, status: "timeout" };
    }
    if (i < tries) await sleep(wait);
  }
  return { ok: false, status: 503 };
};

const pageDate = (html) => {
  const m = html.match(/class="format-date"[^>]*>\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
};

/* ------------------------------ one event ----------------------------- */

const harvestEvent = async (ev) => {
  // Deliberately light: no status filter and a small limit, filtered client-side.
  // The heavier query is refused far more often under load.
  const prefix =
    `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(`https://${ev.domain}/${ev.slug}/results/`)}` +
    `&matchType=prefix&output=cdx&fl=timestamp,original&from=${YEAR}0101&to=${YEAR}1231&limit=200`;
  // Fail fast: under throttling, retrying one event for a minute starves every
  // other event. Failures are re-queued and retried in a later pass instead.
  const list = await get(prefix, { tries: 1 });
  if (!list.ok) return { status: "enumeration-failed", weeks: 0, rows: 0 };

  const urls = new Map();
  for (const line of list.body.trim().split("\n").filter(Boolean)) {
    const [ts, ...rest] = line.trim().split(/\s+/);
    const original = rest.join(" ");
    const m = original.match(/\/results\/(\d+)\/?$/);
    if (m) urls.set(m[1], { ts, original, number: Number(m[1]) });
  }
  if (urls.size === 0) return { status: "no-captures", weeks: 0, rows: 0 };

  const weeks = [];
  const rows = [];
  for (const u of urls.values()) {
    const page = await get(`https://web.archive.org/web/${u.ts}id_/${u.original}`, { tries: 1 });
    if (!page.ok) continue;
    const date = pageDate(page.body);
    if (!date || Number(date.slice(0, 4)) !== YEAR) continue;

    const attr = (s, k) => (s.match(new RegExp(`data-${k}="([^"]*)"`)) ?? [])[1] ?? "";
    const rowRe = /<tr class="Results-table-row"([^>]*)>([\s\S]*?)<\/tr>/g;
    let m;
    let count = 0;
    while ((m = rowRe.exec(page.body))) {
      const name = attr(m[1], "name");
      if (!name) continue;
      const t = m[2].match(/(\d{1,2}:\d{2})(?::\d{2})?/);
      if (!t) continue;
      const [mm, ss] = t[1].split(":").map(Number);
      rows.push({
        k: runnerKey(name),
        event: ev.slug,
        number: u.number,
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
    weeks.push({ number: u.number, date, capture: u.ts, finishers: count });
  }

  const payload = { slug: ev.slug, domain: ev.domain, year: YEAR, weeks, rows };
  fs.writeFileSync(path.join(OUT, "harvest", `${ev.slug}.json`), JSON.stringify(payload));
  return { status: weeks.length ? "ok" : "captured-but-not-2025", weeks: weeks.length, rows: rows.length };
};

/* -------------------------------- driver ------------------------------ */

const pending = events.filter((e) => !state.done[e.slug]);
console.log(`frame ${events.length} events with a domain | ${Object.keys(state.done).length} done | ${pending.length} pending`);
console.log(`concurrency ${CONCURRENCY}, budget ${SECONDS}s`);

const deadline = Date.now() + SECONDS * 1000;
let cursor = 0;
let processed = 0;

const worker = async () => {
  while (cursor < pending.length && Date.now() < deadline) {
    const ev = pending[cursor++];
    const res = await harvestEvent(ev);
    state.done[ev.slug] = { ...res, at: new Date().toISOString() };
    processed += 1;
    if (res.weeks > 0) console.log(`${ev.slug}: ${res.weeks} week(s), ${res.rows} rows`);
    if (processed % 10 === 0) saveState();
    await sleep(PAUSE_MS);
  }
};

await Promise.all(Array.from({ length: CONCURRENCY }, worker));
saveState();

const done = Object.values(state.done);
const withData = done.filter((d) => (d.weeks ?? 0) > 0);
const summary = {
  at: new Date().toISOString(),
  eventsInFrame: events.length,
  eventsProcessed: done.length,
  eventsWith2025Weeks: withData.length,
  weeksCollected: done.reduce((a, d) => a + (d.weeks ?? 0), 0),
  rowsCollected: done.reduce((a, d) => a + (d.rows ?? 0), 0),
  statuses: done.reduce((acc, d) => ({ ...acc, [d.status]: (acc[d.status] ?? 0) + 1 }), {}),
};
fs.writeFileSync(path.join(OUT, `harvest-${YEAR}-summary.json`), JSON.stringify(summary, null, 1));
console.log(JSON.stringify(summary));
