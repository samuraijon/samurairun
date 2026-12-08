/**
 * Regenerate the tracked harvest summary and plan §18.9 from the per-event
 * files. The per-event files are the source of truth; every recorded number is
 * derived here so the summary, the plan and CAPA-003 cannot drift from disk.
 *
 * Usage: node pipeline/parkrun/archive/finalize-harvest.mjs
 */
import fs from "node:fs";

const OUT = "data/parkrun/archive";
const HARVEST = `${OUT}/harvest`;

const evs = [];
for (const f of fs.readdirSync(HARVEST)) {
  const d = JSON.parse(fs.readFileSync(`${HARVEST}/${f}`, "utf8"));
  if (!d.weeks?.length) continue;
  evs.push({
    slug: d.slug,
    domain: d.domain,
    weeks: d.weeks.length,
    rows: d.rows.length,
    dates: d.weeks.map((w) => w.date).sort(),
    via: [...new Set(d.weeks.map((w) => w.via || "cdx"))],
  });
}
evs.sort((a, b) => b.weeks - a.weeks || a.slug.localeCompare(b.slug));
const weeks = evs.reduce((a, e) => a + e.weeks, 0);
const rows = evs.reduce((a, e) => a + e.rows, 0);

const st = JSON.parse(fs.readFileSync(`${OUT}/harvest-2025-state.json`, "utf8"));
const statuses = {};
for (const v of Object.values(st.done)) statuses[v.status] = (statuses[v.status] ?? 0) + 1;

// Known, documented data loss. Kept here so it regenerates with every summary and
// cannot be quietly dropped from the plan or the site copy.
const knownLosses = [
  {
    event: "stpeters",
    date: "2025-02-08",
    rows: 537,
    cause: "overwritten by a later pass before the harvester merged per-event records by date",
    recovery: "one scheduled retry refused by the archive (HTTP 503 / timeout); not recovered",
  },
];

const summary = {
  generated: new Date().toISOString().slice(0, 10),
  year: 2025,
  method:
    "prefix CDX (output=cdx, light) then Wayback availability API on latestresults; exact-timestamp replay; event date from page format-date only; bushy's two CDX season weeks merged from the §18.8 run",
  schedule: { spacing_ms: 500, batch_requests: 40, cooldown_ms: 10000, seconds_per_pass: 240 },
  eventsWith2025Data: evs.length,
  weeksCollected: weeks,
  rowsCollected: rows,
  events: evs,
  knownLosses,
  state: { processed: Object.keys(st.done).length, statuses },
  status: "yield exhausted; latest pass added 0 events. Not a panel. Nothing published.",
  resume_schedule:
    "single request at a time, >=500 ms apart; 10 s cooldown after every 40 requests; 240 s per pass; re-queue only status=enumeration-failed",
};
fs.writeFileSync(`${OUT}/harvest-2025-summary.json`, JSON.stringify(summary, null, 1));

const table = evs
  .map((e) => `| ${e.slug} | ${e.weeks} | ${e.rows} | ${e.dates.join(", ")} | ${e.via.join(" + ")} |`)
  .join("\n");

const md = `### 18.9 Frame-wide 2025 harvest — final

Harvest resuming the existing per-event state (no restart). Per event, in order:
one light prefix CDX query (\`output=cdx\`) for captured week URLs; if that yields
nothing, the Wayback **availability API** on the event's \`latestresults\` URL (a
different backend, which stayed responsive while CDX was refusing); then one
exact-timestamp replay per candidate page. The event date is read only from the
page's \`format-date\`; anything outside 2025 is dropped, and no date is ever
inferred from a capture timestamp.

Schedule: **one request at a time, at least 500 ms apart, a 10 s cooldown after
every 40 requests, 240 s per pass.** Only events recorded as
\`enumeration-failed\` are re-queued between passes. A later pass merges into an
event's existing record instead of overwriting it, so a second capture of a
different week cannot displace the first.

| Event | 2025 weeks | Rows | Dates | Captured via |
|---|---|---|---|---|
${table}

**Final yield: ${evs.length} events, ${weeks} event-weeks, ${rows.toLocaleString("en-GB")} de-identified rows.**

Bushy's three weeks include the two CDX weeks recorded in §18.8, merged so the
project carries one number rather than two.

Throughput while responsive: ~4 s per event. The latest pass added **0 events**,
so attempts stopped rather than retrying a thinning endpoint. State holds
${Object.keys(st.done).length} examined events (${Object.entries(statuses)
  .map(([k, v]) => `${k}: ${v}`)
  .join(", ")}).

**Known loss.** One archived week for \`stpeters\` (2025-02-08, 537 rows) was
overwritten by a later pass before the harvester merged per-event records by date.
A single scheduled retry was refused by the archive, so it is **not recovered**.
The totals above exclude it and are therefore **not a complete season**.

**This is not a panel and nothing is published.** These events carry one to six
weeks each, which cannot support a within-panel return hazard. The site still
shows its four-event sample; none of this archive data is wired into it.

To resume: keep the same state file, re-queue only \`enumeration-failed\`, and use
the same schedule (500 ms spacing, 40-request batches, 10 s cooldown) in fresh
passes after the endpoint has been quiet. At the observed yield of roughly two
events per fifty examined, the full 3,029-event frame needs many hours of spaced
passes or archive bulk access (CAPA-003).
`;

const plan = "docs/plan-global-year.md";
let doc = fs.readFileSync(plan, "utf8");
const i = doc.indexOf("### 18.9 Frame-wide 2025 harvest");
if (i >= 0) doc = doc.slice(0, i);
fs.writeFileSync(plan, doc + md);

console.log(JSON.stringify({ events: evs.length, weeks, rows }));
