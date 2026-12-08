/**
 * Executes the review's search protocol against open bibliographic APIs and
 * writes docs/search-protocol.json.
 *
 * Grammar notes (learned by execution, recorded in docs/search-protocol.md):
 *  - PubMed accepts boolean field tags: term[tiab], date range [dp].
 *  - Europe PMC does NOT correctly combine a parenthesised OR group followed by
 *    AND; theme strings therefore start with a single TITLE_ABS constraint.
 *  - OpenAlex ANDs repeated filter keys; boolean syntax inside one value is not
 *    supported, so themes use repeated title_and_abstract.search filters.
 *  - Crossref has no boolean fielded search. query.title is a ranked OR match,
 *    so its total-results reflect index size, not a relevant set. Crossref is
 *    therefore used for the anchor string only, and for DOI verification.
 *
 * Usage: node tools/run-search-protocol.mjs
 */
import fs from "node:fs";

const MAILTO = "samurai-run-review@example.org";
const FROM = "2004-01-01";
const TO = "2026-12-07";
const RUN_AT = new Date().toISOString();

export const BLOCKS = [
  {
    id: "A", theme: "Anchor — parkrun / park run / parkrunner (all outcomes)",
    pubmed: `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract] OR "parkrunner"[Title/Abstract])`,
    epmc: `TITLE_ABS:"parkrun" OR TITLE_ABS:"park run"`,
    openalex: `title_and_abstract.search:parkrun`,
    crossref: `parkrun`,
  },
  {
    id: "B", theme: "Attendance, participation, adherence, dropout, retention",
    pubmed: `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract] OR "parkrunner"[Title/Abstract]) AND (attendance[Title/Abstract] OR participation[Title/Abstract] OR adherence[Title/Abstract] OR retention[Title/Abstract] OR dropout[Title/Abstract] OR "drop-out"[Title/Abstract])`,
    epmc: `TITLE_ABS:"parkrun" AND (TITLE_ABS:"attendance" OR TITLE_ABS:"participation" OR TITLE_ABS:"adherence" OR TITLE_ABS:"retention" OR TITLE_ABS:"dropout")`,
    openalex: `title_and_abstract.search:parkrun,title_and_abstract.search:attendance`,
    crossref: null,
  },
  {
    id: "C", theme: "Weather, temperature, precipitation, seasonality",
    pubmed: `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract] OR "parkrunner"[Title/Abstract] OR "mass participation"[Title/Abstract]) AND (weather[Title/Abstract] OR temperature[Title/Abstract] OR precipitation[Title/Abstract] OR rainfall[Title/Abstract] OR humidity[Title/Abstract] OR season*[Title/Abstract] OR climate[Title/Abstract])`,
    epmc: `TITLE_ABS:"parkrun" AND (TITLE_ABS:"weather" OR TITLE_ABS:"temperature" OR TITLE_ABS:"precipitation" OR TITLE_ABS:"rainfall" OR TITLE_ABS:"humidity" OR TITLE_ABS:"seasonal" OR TITLE_ABS:"climate")`,
    openalex: `title_and_abstract.search:parkrun,title_and_abstract.search:weather`,
    crossref: null,
  },
  {
    id: "D1", theme: "Course geometry, elevation, gradient, terrain (parkrun)",
    pubmed: `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract]) AND (elevation[Title/Abstract] OR gradient[Title/Abstract] OR course[Title/Abstract] OR terrain[Title/Abstract] OR topography[Title/Abstract])`,
    epmc: `TITLE_ABS:"parkrun" AND (TITLE_ABS:"elevation" OR TITLE_ABS:"gradient" OR TITLE_ABS:"course" OR TITLE_ABS:"terrain" OR TITLE_ABS:"topography")`,
    openalex: `title_and_abstract.search:parkrun,title_and_abstract.search:elevation`,
    crossref: null,
  },
  {
    id: "D2", theme: "Parameter transfer — marathon / road race and environment",
    pubmed: `(marathon[Title/Abstract] OR "road race"[Title/Abstract] OR "distance running"[Title/Abstract]) AND ("wet bulb"[Title/Abstract] OR WBGT[Title/Abstract] OR "course elevation"[Title/Abstract] OR gradient[Title/Abstract] OR "race time"[Title/Abstract])`,
    epmc: `TITLE_ABS:"marathon" AND (TITLE_ABS:"wet bulb" OR TITLE_ABS:"WBGT" OR TITLE_ABS:"course elevation" OR TITLE_ABS:"gradient" OR TITLE_ABS:"temperature")`,
    openalex: `title_and_abstract.search:marathon,title_and_abstract.search:weather`,
    crossref: null,
  },
  {
    id: "E", theme: "Socioeconomic, demographic and ethnic correlates",
    pubmed: `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract]) AND (deprivation[Title/Abstract] OR socioeconomic[Title/Abstract] OR "socio-economic"[Title/Abstract] OR inequalit*[Title/Abstract] OR demographic*[Title/Abstract] OR ethnic*[Title/Abstract] OR "index of multiple deprivation"[Title/Abstract])`,
    epmc: `TITLE_ABS:"parkrun" AND (TITLE_ABS:"deprivation" OR TITLE_ABS:"socioeconomic" OR TITLE_ABS:"inequality" OR TITLE_ABS:"demographic" OR TITLE_ABS:"ethnic")`,
    openalex: `title_and_abstract.search:parkrun,title_and_abstract.search:deprivation`,
    crossref: null,
  },
  {
    id: "F", theme: "Volunteering",
    pubmed: `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract]) AND (volunteer*[Title/Abstract])`,
    epmc: `TITLE_ABS:"parkrun" AND (TITLE_ABS:"volunteer" OR TITLE_ABS:"volunteering")`,
    openalex: `title_and_abstract.search:parkrun,title_and_abstract.search:volunteer`,
    crossref: null,
  },
  {
    id: "G", theme: "Tourism, travel and event-location factors",
    pubmed: `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract]) AND (tourism[Title/Abstract] OR tourist*[Title/Abstract] OR travel[Title/Abstract] OR "location"[Title/Abstract] OR "destination"[Title/Abstract])`,
    epmc: `TITLE_ABS:"parkrun" AND (TITLE_ABS:"tourism" OR TITLE_ABS:"travel" OR TITLE_ABS:"location" OR TITLE_ABS:"destination")`,
    openalex: `title_and_abstract.search:parkrun,title_and_abstract.search:tourism`,
    crossref: null,
  },
];

const caveats = [];
async function getJSON(url, label, tries = 3) {
  for (let i = 0; i < tries; i++) {
    try {
      const r = await fetch(url, {
        headers: { "User-Agent": `samurai-run-review/1.0 (mailto:${MAILTO})` },
        signal: AbortSignal.timeout(40_000),
      });
      if (!r.ok) throw new Error(`HTTP ${r.status}`);
      return JSON.parse(await r.text());
    } catch (e) {
      if (i === tries - 1) { caveats.push(`${label}: ${e.message}`); return null; }
      await new Promise((res) => setTimeout(res, 1000 * (i + 1)));
    }
  }
  return null;
}
const qs = (o) => Object.entries(o).map(([k, v]) => `${encodeURIComponent(k)}=${encodeURIComponent(v)}`).join("&");
const dp = `${FROM.replace(/-/g, "/")}:${TO.replace(/-/g, "/")}[dp]`;

/* counts ------------------------------------------------------------------ */

const pubmedCount = async (t) => {
  const j = await getJSON(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?${qs({ db: "pubmed", term: `${t} AND (${dp})`, retmode: "json", retmax: 0 })}`, `PubMed count ${t.slice(0, 30)}`);
  return j ? Number(j.esearchresult.count) : null;
};
const epmcCount = async (q) => {
  const j = await getJSON(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?${qs({ query: `(${q}) AND (FIRST_PDATE:[2004-01-01 TO 2026-12-31])`, format: "json", pageSize: 1, resultType: "idlist" })}`, `EPMC count ${q.slice(0, 30)}`);
  return j ? Number(j.hitCount) : null;
};
const oaCount = async (f) => {
  const j = await getJSON(`https://api.openalex.org/works?${qs({ filter: `${f},from_publication_date:${FROM}`, per_page: 1, mailto: MAILTO })}`, `OpenAlex count ${f.slice(0, 30)}`);
  return j ? Number(j.meta.count) : null;
};
const crCount = async (q) => {
  const j = await getJSON(`https://api.crossref.org/works?${qs({ "query.title": q, rows: 0, mailto: MAILTO, filter: `from-pub-date:${FROM},type:journal-article` })}`, `Crossref count ${q.slice(0, 30)}`);
  return j ? Number(j.message["total-results"]) : null;
};

/* records ------------------------------------------------------------------ */

async function pubmedRecords(t) {
  const j = await getJSON(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esearch.fcgi?${qs({ db: "pubmed", term: `${t} AND (${dp})`, retmode: "json", retmax: 5000 })}`, `PubMed ids ${t.slice(0, 30)}`);
  if (!j) return [];
  const ids = j.esearchresult.idlist ?? [];
  const out = [];
  for (let i = 0; i < ids.length; i += 150) {
    const chunk = ids.slice(i, i + 150);
    const s = await getJSON(`https://eutils.ncbi.nlm.nih.gov/entrez/eutils/esummary.fcgi?${qs({ db: "pubmed", id: chunk.join(","), retmode: "json" })}`, `PubMed summary ${i}`);
    if (!s) continue;
    for (const id of chunk) {
      const r = s.result?.[id];
      if (!r) continue;
      out.push({ source: "PubMed", id: `pmid:${id}`, pmid: id, doi: (r.articleids ?? []).find((a) => a.idtype === "doi")?.value ?? null, title: r.title ?? "", year: (r.pubdate ?? "").slice(0, 4) });
    }
  }
  return out;
}

async function epmcRecords(q) {
  const out = [];
  let cursor = "*";
  for (let page = 0; page < 4; page++) {
    const j = await getJSON(`https://www.ebi.ac.uk/europepmc/webservices/rest/search?${qs({ query: `(${q}) AND (FIRST_PDATE:[2004-01-01 TO 2026-12-31])`, format: "json", pageSize: 1000, cursorMark: cursor, resultType: "lite" })}`, `EPMC records ${q.slice(0, 30)} p${page}`);
    if (!j) break;
    for (const r of j.resultList?.result ?? []) {
      out.push({ source: "EuropePMC", id: r.pmid ? `pmid:${r.pmid}` : `epmc:${r.id}`, pmid: r.pmid ?? null, doi: r.doi ?? null, title: r.title ?? "", year: r.pubYear ?? "" });
    }
    if (!j.nextCursorMark || j.nextCursorMark === cursor) break;
    cursor = j.nextCursorMark;
    if (out.length >= 3000) break;
  }
  return out;
}

async function oaRecords(f) {
  const out = [];
  let cursor = "*";
  for (let page = 0; page < 10; page++) {
    const j = await getJSON(`https://api.openalex.org/works?${qs({ filter: `${f},from_publication_date:${FROM}`, "per-page": 200, cursor, mailto: MAILTO })}`, `OpenAlex records ${f.slice(0, 30)} p${page}`, 4);
    if (!j) break;
    for (const w of j.results ?? []) {
      out.push({ source: "OpenAlex", id: w.id, pmid: null, doi: w.doi ? w.doi.replace(/^https?:\/\/doi\.org\//, "") : null, title: w.title ?? "", year: String(w.publication_year ?? "") });
    }
    cursor = j.meta?.next_cursor;
    if (!cursor) break;
    await new Promise((r) => setTimeout(r, 150));
  }
  return out;
}

async function crRecords(q) {
  const j = await getJSON(`https://api.crossref.org/works?${qs({ "query.title": q, rows: 200, mailto: MAILTO, select: "DOI,title,issued", filter: `from-pub-date:${FROM},type:journal-article` })}`, `Crossref records ${q.slice(0, 30)}`);
  if (!j) return [];
  return (j.message?.items ?? []).map((it) => ({ source: "Crossref", id: `doi:${(it.DOI ?? "").toLowerCase()}`, pmid: null, doi: it.DOI ?? null, title: (it.title ?? [""])[0] ?? "", year: String(it.issued?.["date-parts"]?.[0]?.[0] ?? "") }));
}

/* run ---------------------------------------------------------------------- */

const counts = [];
const all = [];
for (const b of BLOCKS) {
  const row = { id: b.id, theme: b.theme, pubmed: null, epmc: null, openalex: null, crossref: null };
  row.pubmed = await pubmedCount(b.pubmed);
  row.epmc = await epmcCount(b.epmc);
  row.openalex = await oaCount(b.openalex);
  row.crossref = b.crossref ? await crCount(b.crossref) : "not run — API has no boolean fielded search";
  counts.push(row);
  console.log(`${b.id.padEnd(2)} pm=${String(row.pubmed).padStart(5)} ep=${String(row.epmc).padStart(5)} oa=${String(row.openalex).padStart(5)} ${b.theme}`);
}
for (const b of BLOCKS) {
  all.push(...(await pubmedRecords(b.pubmed)));
  all.push(...(await epmcRecords(b.epmc)));
  all.push(...(await oaRecords(b.openalex)));
  if (b.crossref) all.push(...(await crRecords(b.crossref)));
}

/* dedupe ------------------------------------------------------------------- */

const norm = (t) => (t ?? "").toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
const byKey = new Map();
let duplicateCollapses = 0;
for (const r of all) {
  const keys = [];
  if (r.pmid) keys.push(`pmid:${r.pmid}`);
  if (r.doi) keys.push(`doi:${String(r.doi).toLowerCase()}`);
  const tk = norm(r.title);
  if (tk.length > 25) keys.push(`title:${tk}`);
  let hit = null;
  for (const k of keys) if (byKey.has(k)) { hit = byKey.get(k); break; }
  if (hit) {
    duplicateCollapses += 1;
    hit.sources.add(r.source);
    if (!hit.doi && r.doi) hit.doi = r.doi;
    if (!hit.pmid && r.pmid) hit.pmid = r.pmid;
  } else {
    const rec = { ...r, sources: new Set([r.source]) };
    for (const k of keys) byKey.set(k, rec);
  }
}
const unique = [...new Set(byKey.values())];

/* stage 1: title screen (deterministic rules) ------------------------------- */

const NEWS = /\b(protocol|commentary|editorial|letter|response to|erratum|correction|news|blog|minutes|zoo|sixty seconds|prescribing|planned|launches|launch|takes over|up & running|want to get involved|reasons to get involved|obituary|book review|interview)\b/i;
const QUAL = /\b(qualitative|exploratory|ethnograph|interviews?|experiences?|identity|motivations?|perceptions?|views|narrative|social capital|attachment|meaning|leisure|solidarity|community)\b/i;
const HEALTH = /\b(mental health|wellbeing|well-being|quality of life|injur|medical encounter|cardiac|blood pressure|fitness|weight|depress|anxiety|satisfaction|asthma|dyspnoea)\b/i;
const QUANT = /\b(association|associated|predict|rate ratio|odds|regression|hazard|risk|effect|effects|trend|trends|model|estimat|determinant|correlat|impact|influence|attendance|participation|retention|dropout|return|finishers?|inequalit)\b/i;
const STREAM = /\b(parkrun|park run|parkrunner)\b/i;
const TRANSFER = /\b(marathon|road race|distance running|race time|finish time|world marathon majors)\b/i;
const ENV = /\b(weather|temperature|heat|cold|humidity|precipitation|rain|wind|elevation|gradient|topography|course|terrain|altitude|wet bulb|wbgt|environmental|climate)\b/i;

const screened = unique.map((r) => {
  const t = norm(r.title);
  const mk = (verdict, reason) => ({ ...r, sources: [...r.sources].sort().join("+"), verdict, reason });
  if (!t) return mk("exclude", "S0 no title in record");
  if (NEWS.test(r.title)) return mk("exclude", "S1 not an empirical study (news, commentary, letter, protocol)");
  const parkrun = STREAM.test(t);
  const transfer = !parkrun && TRANSFER.test(t) && ENV.test(t);
  if (!parkrun && !transfer) return mk("exclude", "S2 not a parkrun or comparable free weekly timed event");
  if (transfer) return mk("include", "stream B (parameter transfer)");
  if (QUAL.test(r.title) && !QUANT.test(r.title)) return mk("exclude", "S3 qualitative or non-quantitative (no association estimate)");
  if (HEALTH.test(r.title)) return mk("exclude", "S4 outcome outside the four synthesis streams");
  if (!QUANT.test(r.title)) return mk("exclude", "S5 no quantitative association or participation outcome in title");
  return mk("include", "stage-1 pass; stage-2 assessment required");
});

const stage1 = screened.filter((r) => r.verdict === "include");
const excluded = screened.filter((r) => r.verdict === "exclude");

/* per-database unique counts (within-database dedupe) --------------------- */
const perSource = {};
for (const r of all) {
  const s = (perSource[r.source] ??= { raw: 0, keys: new Set() });
  s.raw += 1;
  const k = r.pmid ? `pmid:${r.pmid}` : r.doi ? `doi:${String(r.doi).toLowerCase()}` : `title:${norm(r.title)}`;
  s.keys.add(k);
}
const perDatabase = Object.fromEntries(
  Object.entries(perSource).map(([k, v]) => [k, { raw: v.raw, unique: v.keys.size }]),
);

fs.writeFileSync("docs/search-protocol.json", JSON.stringify({
  runAt: RUN_AT, from: FROM, to: TO,
  blocks: counts, caveats, perDatabase,
  totals: { identifiedRaw: all.length, duplicatesRemoved: duplicateCollapses, uniqueRecords: unique.length, screened: screened.length, stage1Pass: stage1.length, excluded: excluded.length },
  excludedByReason: Object.entries(excluded.reduce((m, r) => { m[r.reason] = (m[r.reason] ?? 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1]),
  stage1,
  excluded,
}, null, 1));

console.log(`\nraw=${all.length} dup=${duplicateCollapses} unique=${unique.length} excluded=${excluded.length} stage1=${stage1.length}`);
console.log("\nexcluded by reason:"); for (const [r, n] of Object.entries(excluded.reduce((m, r) => { m[r.reason] = (m[r.reason] ?? 0) + 1; return m; }, {})).sort((a, b) => b[1] - a[1])) console.log(`  ${n}\t${r}`);
console.log("\nstage-1 candidates:");
for (const r of stage1) console.log(`  ${r.year} | ${r.doi ?? r.pmid ?? r.id} | ${r.title.slice(0, 118)}`);
if (caveats.length) console.log("\ncaveats:", caveats);
