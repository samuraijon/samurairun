# Status

Brief: **v7 controls** (`parkrun-paper-complete-brief-v7.md`, 11 December 2026).
`docs/rewrite-brief-v3.md` is kept for reference. Changes from v3 are recorded in
`docs/brief-v7-deltas.md`.
Re-issued 11 December 2026, 135,480 bytes; read in full on 12 December. The only change
found by reading is the fixed title in section 2.
Updated: 12 December 2026.

## Now

- Title, fixed 11 December 2026: "How weather, daylight, terrain and neighbourhood shape
  attendance and performance at parkrun worldwide across two decades: a secondary
  open-data analysis" (20 words). Café: the event page names the official café; Google
  Places locates it when a key is supplied.

- Phase 1a: history crawl **finished** at 00:00 on 12 December. All 2,430 events are
  cached; 309 parsed at that point. The retry pass is running now on the 1,110 failed or
  empty events (`data/history/crawl-retry.log`, one request a second). The first retry
  process stopped at 639 of 1,110 when the session paused; a second pass covers the rest
  (`data/history/crawl-retry-2.log`). Snapshot at 00:45 was 418 events; the latest
  snapshot is **495 events parsed, 81,642 run rows, 80,487 Saturdays**. Coverage report:
  `docs/history-coverage.md`, from `pipeline/src/history_coverage.py`; regenerate it with
  `PYTHONPATH=pipeline python3 -m src.history_coverage` as the pass moves.
  - The panel is mostly pre-COVID, and the share grows with the retry pass: at 12:57,
    444 of 495 events end before 2020, 47 reach a Saturday on or after the 24 July 2021
    restart, and 41 reach 2022.
  - Countries at 12:57: UK 265, Australia 109, Ireland 49, South Africa 38, New Zealand
    17, Denmark 6, United States 4, Germany 3, Japan 1, Netherlands 1; Poland, Canada,
    Sweden, Norway, Austria, Singapore, Lithuania and Malaysia 0.
  - Mean field 146.6 finishers per event (median 120.0). A recent measured field exists
    for only 398 frame events; there the mean is 218.0. On the 114 events in both sets the
    history mean is 0.59 times the recent mean, so the pages describe an older, smaller
    parkrun. No field size exists for the other events, so no like-for-like size
    comparison over all 2,430 is possible.
  - Re-run the report when the retry pass ends: `PYTHONPATH=pipeline python3 -m
    src.history_coverage`.
  - The archive holds no event history page for most events. Checked by hand: Wimbledon
    Common and Altonwater have no capture at all; Abingdon's newest capture is June 2016;
    Bushy's is May 2022.
  - The live site is behind an Amazon WAF challenge (HTTP 202), so a direct crawl is
    blocked.
  - **Next action:** when the retry pass ends, search the CDX index by **prefix** and try
    several address patterns per event (history, latest results, weekly results, course,
    statistics) as v7 rule 4 and 5d require. Then decide with the author how to cover the
    rest (data request to parkrun, a community mirror, or a stated sample).
  - v7 gap: the frame holds the 2,430 **active** events from the current
    `events.json` only. v7 1a.1 also wants closed and suspended events, taken from
    archived `events.json` copies and country events pages. That is a supplement
    after this crawl, not a restart.
- Phase 1a table: `PYTHONPATH=pipeline .venv/bin/python -m src.history_table` reads the
  cache and writes `data/history/history.parquet` (one row per event-date with the six
  provenance fields) and `data/history/continuity.json`. At 12 December: 80,934 rows,
  492 events, 489 with a clean run-number sequence. 15,472 rows carry a content hash;
  the rest wait for the backfill.
- Environment: `pyarrow` was missing and the system Python blocks `pip`, so the analysis
  steps run from `.venv` (created with `--system-site-packages`, so the installed pandas,
  numpy and scipy are reused). The comparison of the three options and the reason for
  this one are in `docs/environment.md`. The crawlers still use the system `python3`.
- Phase 1a provenance: the six v7 5d fields are now in `pipeline/src/history.py`
  (`parser_version = history-1.1`). Every parsed row carries `source_url`,
  `capture_timestamp`, `replay_url`, `content_hash` (SHA-256 of the raw body),
  `fetched_at` and `parser_version`; the cache also keeps a `captures` list with the
  hash of every body read, including ones that parsed to nothing. Records written by
  the running crawl have no hashes yet, so run this **after** it ends:
  `PYTHONPATH=pipeline python3 -m src.history --backfill-provenance`. That replays the
  captures already listed in each cache record (no CDX query), with one request at a
  time. A failed replay keeps the old rows and writes `backfill: failed`. A plain crawl
  run also re-fetches any parsed record that still lacks a hash.
  - Checked with a stubbed replay, not against the live archive: the six fields are set,
    the hash equals the SHA-256 of the body, the replay URL and ISO timestamp are right,
    a legacy record is rehashed, and a failed replay keeps its rows.
  - The backfill ran live for about seven minutes and hashed 41 events (52 have
    provenance on every row now). It was stopped: see the archive limit below. Re-run the
    same command later; it skips records that are already complete.
- Phase 1c: course crawler exists (`pipeline/src/routes.py`, 92 routes from 159 events). It is paused on purpose: two crawlers at once get connection refusals from web.archive.org. Restart it when the history crawl ends:
  `setsid env PYTHONPATH=pipeline python3 -m src.routes --workers 2 > data/routes/crawl.log 2>&1 &`
- Phase 1a retry pass, second attempt: the first retry process stopped at 639 of 1,110
  when the session paused, so 622 events were still `cdx failed` or `no rows`. A new pass
  runs on them (`data/history/crawl-retry-2.log`, 4 workers, one request a second).
- Archive limit: one crawler at a time. Above about two requests a second the archive
  refuses connections.
  - Tested 12 December with two crawlers (retry pass plus provenance backfill, one request
    a second each). Both ran and both wrote results, but replay requests then failed with
    `[Errno 111] Connection refused`, and the refusals continued after one crawler was
    stopped. So a second crawler does not raise throughput: the limit is per address, not
    per process. Keep one crawler running and let its own retries absorb the refusals.

## Checklist

### Phase 1: build the data

- [x] 1a frame from events.json (2,430 active events)
- [ ] 1a frame rebuilt from every archived events.json and country events pages;
      closed, suspended and relocated events with status and closure dates (v7 1a.1)
- [ ] 1a history crawl complete
- [x] 1a `history.parquet` written from the cache by `pipeline/src/history_table.py`
      (81,357 rows from 494 events at the 12 December run); regenerate after each crawl pass
- [ ] 1a provenance fields on every record, replay_url per row (v7 5d)
- [ ] 1a `crawl_ledger` and `logs/crawl_*.md` per run (v7 5d)
- [ ] 1a every capture, several address patterns per event (v7 rule 4, `docs/brief-v7-deltas.md` 1.6)
- [ ] 1a conflicting finisher counts for one Saturday flagged, not dropped
- [x] 1a event-number continuity check: 492 of 494 events rise by exactly one number
      with no break. Two skip one number each (barnsley, oldham), one has a single row.
      No duplicate numbers, no falling dates, every page starts at run 1. Reported in
      `data/history/continuity.json`; special days (495 Christmas, 616 New Year, plus
      Boxing Day, 31 December, the 2011 royal wedding and the 2012 jubilee) are counted,
      not treated as errors.
- [ ] 1a finishers per country-year vs published totals (S19)
- [ ] 1b full results, every capture, two parsers, `results_weeks.parquet`
- [ ] 1c course geometry from Google My Maps and OSM, validation, `courses.parquet`
- [ ] 1d ERA5 and light for every event-date
- [ ] 1e place and network joins
- [ ] 1f winners and collision rate
- [ ] 1g COVID restart dates and baselines
- [ ] 1h validation against event statistics blocks (S42)
- [ ] 1i stopwatch and trivia checks
- [ ] 1j club and tourism aggregates
- [ ] 1c course surface by class along every 10 m (v7 S)
- [ ] 1c route map-matching and smoothing with sensitivity check (v7 T)
- [ ] 1c course difficulty score, physics and data-driven, compared (v7 U)
- [ ] 1d air quality joined per event-date (v7 C)
- [ ] 1d start time parsed per event and date (v7 N, S41)
- [ ] 1e population within 5 km and finishers per 1,000 residents (v7 B)
- [ ] 1a event survival analysis (v7 1a.1)
- [ ] 1h external validation against prior studies (v7 F)
- [ ] `phase1_report.md` with funnel, completeness, validation, privacy scan
- [ ] `sources.csv` rows S1–S44 with status

### Phase 2: variable audit

- [ ] `variables.csv` with coverage, role, family, provenance
- [ ] near-duplicate removal (r > 0.9) recorded

### Phase 3: descriptives and validation

- [ ] outcome distributions, country profiles, growth, attendance trend, validation plots

### Phase 4: analysis

- [ ] variance decomposition
- [ ] within/between (Mundlak) models
- [ ] cancellations
- [ ] course models
- [ ] light and DST
- [ ] place
- [ ] cannibalisation (staggered DiD)
- [ ] COVID recovery, cohorts, sensitivity
- [ ] winning concentration
- [ ] long-run trends
- [ ] partial R2 by family
- [ ] power curve
- [ ] variable soup (RQ12)
- [ ] simulator models
- [ ] GAMMs with smooths, EDF and linearity tests (v7 V)
- [ ] suspension weeks excluded, era interaction, pre/post refits (v7 W)
- [ ] DST design with non-DST controls; QLD-NSW border design (v7 D, N)
- [ ] replication panel against published estimates (v7 E, F)
- [ ] `results.json`

### Phase 5: figures and interactives

- [ ] 8 main figures, 4 tables, supporting figures
- [ ] captions, axis units and citation order per v7 AA
- [ ] winners board uses random per-event UUIDs (v7 X)
- [ ] event photos with a per-photo licence check (v7 Y)
- [ ] interactive JSON bundles under 5 MB each
- [ ] `figures/manifest.csv`

### Phase 6: write

- [ ] main text 6,000–8,000 words; flag above 9,000
- [ ] numbers check against `results.json`
- [ ] DOI check
- [ ] privacy scan on the site build
- [ ] statements used as written (v7 H, M)
- [ ] PDF export

### Phase 7: peer review (v7 I)

- [ ] three independent reviewer passes, then an editor decision
- [ ] `rebuttal_letter.md`, and the changes made in the paper itself
- [ ] at most three rounds, logged in `review/round_N/`
- [ ] whole-paper consistency audit (v7 J) passes
- [ ] SportRxiv-ready PDF

### Deliverables

- [ ] `phase1_report.md`
- [ ] `history.parquet`, `results_weeks.parquet`, `courses.parquet` (+ CSV)
- [ ] `variables.csv`
- [ ] `prereg.md` (v3, timestamped before Phase 4)
- [ ] `results.json`
- [ ] `figures/manifest.csv`
- [ ] site rewrite and PDF
- [ ] `referee_response.md`
- [ ] `research_board_request.md`
- [ ] `CHANGES.md`

### Design system (v3 paper)

- [x] Tokens: `styles/tokens.css` (house style 3.2 first), mirrored as
      `figures/theme.json`; theme parity is checked
- [x] Layout and components: `styles/paper3.css`, 12-column grid, text 3–9,
      margin 10–12, rail 1–2
- [x] One plotting module: `figures/style.tsx`
- [x] Draft paper rebuilt on the grid: `src/paper/PaperV3.tsx` (route `#/v2`)
- [x] One-page design sheet: `src/paper/StyleSheet.tsx` (route `#/style`)
- [x] Design QA: `npm run qa:design` passes (token, theme, spacing, type,
      alignment, contrast, figure lint, four widths)
- [ ] Author sign-off on the design sheet
- [ ] Migrate the v1 pages to the token file (NCR-004)

### Quality system (v3)

- Requirements register: `qms/requirements-v3.csv`, 96 rows (`DAT-`, `SRC-`,
  `PRV-`, `ANA-`, `FIG-`, `TXT-`, `WEB-`, `REP-`), derived from every rule and
  acceptance check in the brief.
- New procedures: QP-19 variable audit, QP-20 figures and tables, QP-21 writing
  and numbers. Registered in REG-05.
- Risk register REG-01 v1.1 adds R30–R38: cross-event linkage, derived geometry,
  ODbL, archive refusal bias, capture quality, ERA5 resolution, missing events,
  simulator over-claim, premature release.
- Checks: `qms/checks/` (licences, privacy, numbers, traceability). The numbers
  and traceability checks skip until `results.json` and `figures/manifest.csv`
  exist.
- Registries: `qms/traceability.csv` and `qms/capa-log.csv` (headers only; rows
  are added by the build, never by hand).
- Audit: **AUD-2026-02 planned, not run** (`qms/records/audits/AUD-2026-02.md`).
  It runs at the end of Phase 1 as a separate session. Open majors: 0. Open
  minors: 0.
- Requirements: the v3 baseline is `qms/requirements-v3.csv`; the v7 additions are in
  `qms/requirements-v7.csv` (`DAT-30` to `DAT-42`, `SRC-09`, `SRC-10`, `PRV-09` to
  `PRV-15`, `SEC-01` to `SEC-08`, `DQ-01` to `DQ-03`, `ANA-19` to `ANA-26`, `FIG-09` to
  `FIG-13`, `TXT-11` to `TXT-17`, `REP-09` to `REP-12`). `PRV-03` and `PRV-05` are
  marked superseded by v7 O.

### Integrated management system (v7 Q)

- [ ] `qms/ims-manual.md`: scope and policy over quality, security and privacy
- [ ] `qms/statement-of-applicability.csv`
- [ ] `qms/information-asset-register.csv`
- [ ] `qms/dpia.md` and `qms/records-of-processing.md`
- [ ] `qms/retention-schedule.md`
- [ ] `qms/data-quality-scorecard.csv`
- [ ] IMS gap audit, CAPA, re-audit to no open majors
- [ ] "Quality and validation" page text brought up to date

## Last acceptance check

Design system, 11 December 2026: `npm run qa:design` exits 0 with 0 majors and
0 minors. `npx tsc --noEmit` exits 0. Zero contrast, spacing, type and alignment
failures on `#/v2` and `#/style`. The crawl does not affect this check.

Phase 1 is still open.

## Next action

1. When the history crawl ends: run `--backfill-provenance` to hash the captures used
   for the parsed events, then write `history.parquet` and run the event-number
   continuity check. The code for the six fields is already in place.
2. Rebuild the frame from archived `events.json` copies and country events pages;
   crawl the closed and suspended events with the same pipeline.
3. Build the IMS files, then run the IMS gap audit.
4. Write `phase1_report.md`, then run AUD-2026-02 in a separate session and close
   every major before Phase 2.
5. Author: sign-off on the design sheet (`#/style`); decisions on the Google Places
   key (S37), on photos (Y) and on the title.
