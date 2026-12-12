# v7 brief: change record

Date: 11 December 2026. Re-issued 11 December 2026, 135,480 bytes (135,075
characters); read in full on 12 December.
Source: `parkrun-paper-complete-brief-v7.md`, supplied by the author.
Status: **v7 controls all work from now.** `docs/rewrite-brief-v3.md` stays for reference
and for a record of what was agreed before. Where v7 and v3 differ, v7 wins.

v7 is v3 plus Part 2 (v5 additions), Part 3 (v6 additions), Part 4 (v7 additions),
Appendix A (QMS) and Appendix B (design brief). Parts 2–4 take precedence over Part 1
where they differ.

---

## 1. What changes for the work now running

### 1.1 The event frame is too small (v7 1a.1, DAT-01)

v7 requires the frame to come from **every archived copy of `events.json` and every
archived country events page**, and to include **closed, suspended and relocated events**:
France (whole country), Russia (2022), Zimbabwe, Camp Bastion, the cancelled UK events,
events that changed name and moved.

Our frame is 2,430 events taken from the **current** `events.json` only
(`data/census/events.json`), so it holds active events only. That is why the running
crawl shows no French or Russian events.

Decision: the running crawl (2,430) stays valid and is not thrown away. After it ends, a
supplementary frame pass adds the missing events from archived copies of `events.json`
and from country events pages, with `status`, `closure_date` and `closure_reason`. The
new events then get the same history crawl. One archive crawler at a time, as before.

### 1.2 Provenance on every record (v7 5d, DAT-33 to DAT-35)

Every parsed record must carry:

`source_url`, `capture_timestamp`, `replay_url`, `content_hash` (SHA-256 of the raw body),
`fetched_at`, `parser_version`.

`pipeline/src/history.py` today records the capture timestamp and URL **per event**
(`used` list in the cache), not per row, and records no content hash, fetch time or
parser version.

Decision: add the six fields before `history.parquet` is written. The capture used for
each row is known at merge time, so it can be kept per row. The content hash needs the
raw body, which the current run did not keep, so the captures listed in the cache for
the parsed events are re-fetched once to hash them. That is about 220 events, not 2,430.

Also from 5d: identify a capture by `source_url + capture_timestamp`, identify the
Saturday by the parsed event number and date, merge duplicates on (event, event number),
and **flag** captures of the same Saturday whose finisher counts disagree instead of
silently keeping the first row. Add `crawl_ledger` (one row per event and address
pattern, newest capture seen, last run, counts found / new / parsed / failed) and
`logs/crawl_YYYY-MM-DD.md` per run.

### 1.3 Privacy rule replaced (v7 O, PRV-09 to PRV-16)

v7 O **replaces the k = 10 rule everywhere**:

- internal analysis data keeps full granularity, runner-level rows included;
- public outputs carry event-, event-date-, area- or group-level aggregates with **no
  minimum cell size** (parkrun publishes these per event);
- runner-level rows, hashes and identifiers are never released.

This contradicts PRV-03, PRV-05, `docs/prereg.md` ("k >= 10 for every published cell"),
`docs/data-dictionary.md` §9, `qms/checks/privacy_scan.py` (K = 10), `qms/procedures/QP-10.md`
(DQ-09) and the v1 site text ("cells below k = 10 are suppressed").

Decision: apply the new rule to the v3 paper, the release and the QMS now. The v1 pages
keep their old wording until the Phase 6 rewrite, because the paper system is scoped to
`.p3` (same treatment as NCR-004). Recorded as a planned change, re-checked at the
Phase 1 audit.

### 1.4 Keyed hash replaced by HMAC (v7 P, PRV-09)

The briefing replaces the salted SHA-256 in `pipeline/src/history.py` with
**HMAC-SHA-256 and a secret key** held outside the repo, injected from the environment,
with `key_id` on every hashed field. A plain hash can be reversed by hashing a list of
common names.

Today: salt file `data/history/.salt`, git-ignored, 16-character keys, no `key_id`, no
secret scan. No cleartext names are stored (checked), so the correction is contained.

### 1.5 Word budget (v7 Phase 6, TXT-14)

Main text 6,000–8,000 words; anything above 9,000 must be flagged. v3 said 6,000–7,500.
TXT-01 is superseded.

### 1.6 Every capture, every address pattern (v7 rule 4 and 5d, DAT-30)

The re-issued brief makes the crawl rule explicit: **use every capture available, not
just the nearest one**, crawl both `/results/latestresults/` (every capture) and
`/results/weeklyresults/?runSeqNumber=N` (fixed run pages), and never mark data
unavailable after one attempt.

The running crawl does not meet this. `pipeline/src/history.py` reads **one address
pattern** (`/{slug}/results/eventhistory/`) and only `CAPTURES = 2` captures of it. Its
result at 2,430 events was 309 parsed, 1,011 "no capture" and 1,034 lookup failures;
49,725 weekly rows.

Decision: widen the crawler to ask the CDX index by **prefix** for each event and to try
several address patterns per event (event history, latest results, weekly results,
course page, statistics pages). Re-run only the events that have no usable history, so
the 309 parsed events are not fetched again. If a prefix search still finds nothing, the
event has no archived page and the gap is reported as such.

---

## 2. New work, by phase

### Phase 1
- 1a.1 closed and suspended events, event survival analysis (closure vs field size,
  volunteers, deprivation, neighbours).
- 1a: gaps split into regular Saturday, special (Christmas / New Year), COVID window
  (already in DAT-04).
- 1c: course surface by class along every 10 m, from OSM tags, Overture, WorldCover,
  course text (v7 S); map-matching and smoothing rules with a sensitivity check (v7 T);
  course difficulty score built two ways, physics and data-driven, and compared (v7 U).
  The old equal-rank composite becomes a sensitivity check only.
- 1d: air quality (CAMS EAC4 PM2.5 / PM10 / O3 / NO2, European and Open-Meteo, OpenAQ
  validation, pollen), source and resolution per row (v7 C); start time per event and
  date parsed, never assumed (v7 N, S41).
- 1e: population within 5 km from GHS-POP with a census-weighted cross-check, density,
  finishers per 1,000 residents, Voronoi catchment where circles overlap (v7 B).
- 1h: external validation against published studies as well as event statistics (v7 F).

### Phase 2
Unchanged structure; add air, start time, surface and population variables.

### Phase 4
- GAMMs for inference, boosters for prediction, one neural benchmark in the appendix (v7 V).
- Linearity tests per smooth, turning points with CIs.
- COVID suspension excluded from models of attendance and performance, never coded as
  zero; period factor; era interaction; pre/post sensitivity (v7 W).
- DST: clocks change on Sunday, first affected Saturday is six days later; tz per event;
  DiD against regions that do not change clocks; RDiT ±3 weeks (v7 D).
- Border design on the QLD–NSW boundary with QLD as control; start-time changes as extra
  natural experiments (v7 N).
- Air quality added to the within-event effect grid (v7 C).
- Replication panel: our estimate next to each published estimate (v7 E, F).
- Event survival analysis (v7 1a.1).

### Phase 5
Figure set unchanged in name (8 main figures), but the panel map, the effect-grid rules
and the caption rules are now explicit (AA, FIG-09 to FIG-13). Winners board shows
random per-event UUIDs, never hashes (v7 X). Event profile card uses openly licensed
photos, with the course map as fallback (v7 Y).

### Phase 6
Ethics, de-identification, AI-use, conflict, funding, author note, acknowledgements and
data-availability statements are given **as text** in v7 H and M and are used as written,
adjusting only facts. Terminology rules in v7 A. Honesty paragraph in v7 G, stated once.

### Phase 7 (new)
Three independent simulated reviewer passes (methods, domain, data and ethics), an
editor decision, `rebuttal_letter.md`, changes made in the paper, up to three rounds,
logged in `review/round_N/`.

### After Phase 7
Whole-paper consistency audit (v7 J), then the SportRxiv-ready PDF (v7 K). No journal
submission pack yet.

### QMS
`qms/` becomes an integrated management system (v7 Q): align with ISO 9001, ISO/IEC 25012,
a proportionate ISO/IEC 27001:2022 Annex A subset with a statement of applicability,
ISO/IEC 29100, ISO/IEC 20889 and FAIR. Say "aligned with", never "certified to".

---

## 3. New files

- `qms/ims-manual.md`, `qms/statement-of-applicability.csv`,
  `qms/information-asset-register.csv`, `qms/dpia.md`, `qms/records-of-processing.md`,
  `qms/retention-schedule.md`, `qms/data-quality-scorecard.csv`
- `crawl_ledger`, `logs/crawl_YYYY-MM-DD.md`
- `data/internal/` (runner-level, hashed, git-ignored) and `data/release/` (aggregates)
- `literature_matrix.csv`
- `review/round_N/`, `rebuttal_letter.md`, consistency-audit report under `qms/records/audits/`
- `/versions/vX.Y.Z/` snapshots on the site, with a status banner and a drift check

---

## 4. Decisions taken now

1. v7 controls; v3 is kept as the record of the earlier agreement.
2. The running history crawl finishes as it is. Its frame gap (active events only) is
   fixed by a supplement, not by a restart.
3. Provenance fields go in before `history.parquet` is written.
4. The IMS files are built before the Phase 1 audit, so that audit covers them.
5. `docs/prereg.md` is amended now, before any model has run, to the new release rule.
   The amendment is dated and logged, not hidden.
6. Requirements register gains `SEC-` and `DQ-` rows and a v7 block of `DAT-`, `PRV-`,
   `ANA-`, `FIG-`, `TXT-` and `REP-` rows.

## 5. Author decisions

- **Title, fixed 11 December 2026:** "How weather, daylight, terrain and neighbourhood
  shape attendance and performance at parkrun worldwide across two decades: a secondary
  open-data analysis". 20 words, at the brief's limit, so no words can be added. It is in
  `src/paper/PaperV3.tsx`. A shorter fallback, if a journal is strict, is "Weather,
  daylight, terrain and neighbourhood in parkrun worldwide: a two-decade analysis of
  attendance and performance from open data" (18 words).
- **Café source (S37), confirmed by the author:** the event page names the official café
  for that event, and that is **the** café. Order of work:
  1. parse the named café from the event page (post-run coffee section);
  2. find that named café in the official Google Places API when a key is supplied, to
     get its coordinates and opening hours, and check by name and distance; store
     `place_id` and the derived values only, never bulk-copy Google data, never scrape
     Google Maps pages;
  3. for events with no named café, and for "nearest café of any kind", use OSM, then
     Overture and Foursquare, then Google Places by distance.

  Record which source supplied each event's café, and report hours coverage by source.
- **Photos (Y):** the tier order is confirmed as written: event Flickr account or group,
  Wikimedia Commons, Geograph, any other openly licensed Flickr photo near the start,
  other open sources such as Openverse, then the course map. Licence checked per photo;
  no photo where an identifiable runner or a child is the main subject. The v1 register
  `docs/image-register.md` covers the site's illustrative images only; per-event photos
  are new work.

## 6. Order of work after the crawl

1. Finish the crawl, then `--retry-failed`.
2. Add provenance fields and re-hash the captures used for parsed events.
3. Frame supplement for closed and suspended events; crawl their histories.
4. `history.parquet`, event-number continuity check, coverage funnel.
5. IMS files and the IMS gap audit.
6. `phase1_report.md`, then AUD-2026-02.
