/**
 * Spaced 2025 harvester. Resumes the existing per-event state; never restarts.
 *
 * Strategy per event, in order, one request at a time with real spacing:
 *   1. Light prefix CDX (`output=cdx`) listing captured week URLs for 2025.
 *   2. If that yields nothing usable, the Wayback availability API on the
 *      event's `latestresults` URL at a few 2025 timestamps. It answers from a
 *      different backend and returns the closest snapshot, which is one week.
 *   3. Every returned page is replayed at its exact timestamp and the event date
 *      is read ONLY from the page (`format-date`). Pages outside 2025 are dropped.
 *
 * Pacing: at least SPACING ms between any two requests, plus a COOLDOWN pause
 * after every BATCH requests. On a 503 the event is recorded as
 * "enumeration-failed" and left for a later resume; the run does not retry it in
 * a tight loop.
 *
 * D-002: every byte comes from the archive. D-003: names are hashed at ingest.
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
const ONLY = (args.only ?? "").split(",").map((s) => s.trim()).filter(Boolean);
const SPACING = Number(args.spacing ?? 1200);
const BATCH = Number(args.batch ?? 25);
const COOLDOWN = Number(args.cooldown ?? 25_000);
const YEAR = 2025;
const OUT = "data/parkrun/archive";
const STATE = path.join(OUT, `harvest-${YEAR}-state.json`);
const UA = "SamuraiRunResearch/1.0 (academic parkrun participation study)";

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
fs.mkdirSync(path.join(OUT, "harvest"), { recursive: true });

const SALT = fs.readFileSync(path.join(OUT, "salt"), "utf8").trim();
const runnerKey = (n) => crypto.createHmac("sha256", SALT).update(n.trim().toLowerCase()).digest("hex").slice(0, 16);

const state = JSON.parse(fs.readFileSync(STATE, "utf8"));
const saveState = () => fs.writeFileSync(STATE, JSON.stringify(state));

const frame = JSON.parse(fs.readFileSync(path.join(OUT, "frame.json"), "utf8")).events;
const raw = JSON.parse(fs.readFileSync(path.join(OUT, "parkrun-events-2026-11-24.json"), "utf8"));
const domains = new Map();
for (const [id, c] of Object.entries(raw.countries ?? {})) {
  if (c?.url) domains.set(Number(id), c.url.replace(/^https?:\/\//, "").replace(/\/.*$/, ""));
}
const events = frame.map((e) => ({ slug: e.slug, domain: domains.get(Number(e.country)) })).filter((e) => e.domain);

/* ------------------------------- pacing ------------------------------- */

let lastRequest = 0;
let sinceBatch = 0;
const pace = async () => {
  const wait = SPACING - (Date.now() - lastRequest);
  if (wait > 0) await sleep(wait);
  sinceBatch += 1;
  if (sinceBatch >= BATCH) {
    sinceBatch = 0;
    await sleep(COOLDOWN);
  }
  lastRequest = Date.now();
};

const get = async (url, timeout = 10_000) => {
  await pace();
  try {
    const res = await fetch(url, { headers: { "User-Agent": UA }, signal: AbortSignal.timeout(timeout) });
    const body = await res.text();
    if (res.ok && !/Temporarily Offline/i.test(body.slice(0, 300))) return { ok: true, body };
    return { ok: false, status: res.status };
  } catch {
    return { ok: false, status: "timeout" };
  }
};

const pageDate = (html) => {
  const m = html.match(/class="format-date"[^>]*>\s*(\d{1,2})\/(\d{1,2})\/(\d{4})/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : null;
};

const parseRows = (html, ev, number, date) => {
  const attr = (s, k) => (s.match(new RegExp(`data-${k}="([^"]*)"`)) ?? [])[1] ?? "";
  const rowRe = /<tr class="Results-table-row"([^>]*)>([\s\S]*?)<\/tr>/g;
  const out = [];
  let m;
  while ((m = rowRe.exec(html))) {
    const name = attr(m[1], "name");
    if (!name) continue;
    const t = m[2].match(/(\d{1,2}:\d{2})(?::\d{2})?/);
    if (!t) continue;
    const [mm, ss] = t[1].split(":").map(Number);
    out.push({
      k: runnerKey(name),
      event: ev.slug,
      number,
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
  }
  return out;
};

const harvestEvent = async (ev) => {
  const weeks = [];
  const rows = [];
  const seen = new Set();
  let enumerationBlocked = false;

  /* 1 — prefix CDX */
  const prefix =
    `https://web.archive.org/cdx/search/cdx?url=${encodeURIComponent(`https://${ev.domain}/${ev.slug}/results/`)}` +
    `&matchType=prefix&output=cdx&fl=timestamp,original&from=${YEAR}0101&to=${YEAR}1231&limit=200`;
  const list = await get(prefix, 9_000);
  if (!list.ok) enumerationBlocked = true;
  else {
    for (const line of list.body.trim().split("\n").filter(Boolean)) {
      const [ts, ...rest] = line.trim().split(/\s+/);
      const original = rest.join(" ");
      const m = original.match(/\/results\/(\d+)\/?$/);
      if (!m) continue;
      if (seen.has(ts)) continue;
      seen.add(ts);
      const page = await get(`https://web.archive.org/web/${ts}id_/${original}`);
      if (!page.ok) continue;
      const date = pageDate(page.body);
      if (!date || Number(date.slice(0, 4)) !== YEAR) continue;
      weeks.push({ number: Number(m[1]), date, capture: ts, finishers: 0 });
      rows.push(...parseRows(page.body, ev, Number(m[1]), date));
    }
  }

  /* 2 — availability API on latestresults, three points in the year */
  if (weeks.length === 0) {
    for (const stamp of ["20250201", "20250701", "20251101"]) {
      const api =
        `https://archive.org/wayback/available?url=${encodeURIComponent(`${ev.domain}/${ev.slug}/results/latestresults/`)}` +
        `&timestamp=${stamp}`;
      const res = await get(api, 9_000);
      if (!res.ok) continue;
      let json;
      try {
        json = JSON.parse(res.body);
      } catch {
        continue;
      }
      const snap = json?.archived_snapshots?.closest;
      if (!snap?.available || !snap.timestamp || seen.has(snap.timestamp)) continue;
      // Do not fetch a snapshot from another year: the page date decides the
      // year, and a 2024 capture can never be admitted to the 2025 set.
      if (!String(snap.timestamp).startsWith(String(YEAR))) continue;
      seen.add(snap.timestamp);
      const page = await get(`https://web.archive.org/web/${snap.timestamp}id_/${snap.url.replace(/^https?:\/\/web\.archive\.org\/web\/[^/]+\//, "")}`);
      if (!page.ok) continue;
      const date = pageDate(page.body);
      if (!date || Number(date.slice(0, 4)) !== YEAR) continue;
      weeks.push({ number: null, date, capture: snap.timestamp, finishers: 0, via: "availability" });
      rows.push(...parseRows(page.body, ev, null, date));
    }
  }

  if (weeks.length === 0) {
    return { status: enumerationBlocked ? "enumeration-failed" : "no-2025-page", weeks: 0, rows: 0 };
  }
  // Merge with any earlier run for this event: a later pass may capture a
  // different week, and overwriting would silently drop the earlier one.
  const file = path.join(OUT, "harvest", `${ev.slug}.json`);
  if (fs.existsSync(file)) {
    const prev = JSON.parse(fs.readFileSync(file, "utf8"));
    const byDate = new Map(prev.weeks.map((w) => [w.date, w]));
    for (const w of weeks) {
      const seenWeek = byDate.get(w.date);
      if (!seenWeek || (w.finishers ?? 0) > (seenWeek.finishers ?? 0)) byDate.set(w.date, w);
    }
    const seenRow = new Set();
    const merged = [...prev.rows, ...rows].filter((r) => {
      const key = `${r.k}|${r.date}|${r.pos}`;
      if (seenRow.has(key)) return false;
      seenRow.add(key);
      return true;
    });
    const mergedWeeks = [...byDate.values()].sort((a, b) => a.date.localeCompare(b.date));
    for (const w of mergedWeeks) w.finishers = merged.filter((r) => r.date === w.date).length;
    fs.writeFileSync(file, JSON.stringify({ slug: ev.slug, domain: ev.domain, year: YEAR, weeks: mergedWeeks, rows: merged }));
    return { status: "ok", weeks: mergedWeeks.length, rows: merged.length };
  }

  const payload = { slug: ev.slug, domain: ev.domain, year: YEAR, weeks, rows };
  fs.writeFileSync(file, JSON.stringify(payload));
  return { status: "ok", weeks: weeks.length, rows: rows.length };
};

/* -------------------------------- driver ------------------------------ */

let requeued = 0;
for (const [k, v] of Object.entries(state.done)) {
  if (v.status === "enumeration-failed") {
    delete state.done[k];
    requeued += 1;
  }
}
console.log(`re-queued ${requeued} throttled events (only failures)`);

const pending = events
  .filter((e) => !state.done[e.slug])
  .filter((e) => (ONLY.length ? ONLY.includes(e.slug) : true));
console.log(`frame ${events.length} | done ${Object.keys(state.done).length} | pending ${pending.length}`);
console.log(`spacing ${SPACING}ms, cooldown ${COOLDOWN}ms every ${BATCH} requests`);

const deadline = Date.now() + SECONDS * 1000;
let processed = 0;
for (const ev of pending) {
  if (Date.now() >= deadline) break;
  const res = await harvestEvent(ev);
  state.done[ev.slug] = { ...res, at: new Date().toISOString() };
  processed += 1;
  if (res.weeks > 0) console.log(`${ev.slug}: ${res.weeks} week(s), ${res.rows} rows`);
  saveState();
}

const done = Object.values(state.done);
const summary = {
  at: new Date().toISOString(),
  processed,
  eventsProcessed: done.length,
  eventsWith2025Weeks: done.filter((d) => (d.weeks ?? 0) > 0).length,
  weeksCollected: done.reduce((a, d) => a + (d.weeks ?? 0), 0),
  rowsCollected: done.reduce((a, d) => a + (d.rows ?? 0), 0),
  statuses: done.reduce((acc, d) => ({ ...acc, [d.status]: (acc[d.status] ?? 0) + 1 }), {}),
};
fs.writeFileSync(path.join(OUT, `harvest-${YEAR}-run.json`), JSON.stringify(summary, null, 1));
console.log(JSON.stringify(summary));
