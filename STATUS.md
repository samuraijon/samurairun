# Status

Brief: `docs/rewrite-brief-v3.md` (v3, 11 December 2026). Read it before any work.
Updated: 11 December 2026.

## Now

- Phase 1a: history crawl running in the background.
  - Command: `setsid env PYTHONPATH=pipeline HISTORY_RATE=2 python3 -m src.history --workers 8`
  - Log: `data/history/crawl.log`. Cache: `data/history/cache/*.json`. PID: `data/history/crawl.pid`.
  - Progress: see the last line of the log. The frame is 2,430 events; 1,684
    processed at 22:42, about 23 events a minute, so roughly 32 minutes left.
  - Status mix at 22:42: 222 parsed, 739 no capture, 700 cdx failed. The
    `--retry-failed` pass must run before `history.parquet` is written.
- Phase 1c: course crawler exists (`pipeline/src/routes.py`, 92 routes from 159 events). It is paused on purpose: two crawlers at once get connection refusals from web.archive.org. Restart it when the history crawl ends:
  `setsid env PYTHONPATH=pipeline python3 -m src.routes --workers 2 > data/routes/crawl.log 2>&1 &`
- Archive limit: one crawler at a time. Above about two requests a second the archive refuses connections.

## Checklist

### Phase 1: build the data

- [x] 1a frame from events.json (2,430 events)
- [ ] 1a history crawl complete, `history.parquet` written
- [ ] 1a event-number continuity check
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
- [ ] `results.json`

### Phase 5: figures and interactives

- [ ] 8 main figures, 4 tables, supporting figures
- [ ] interactive JSON bundles under 5 MB each
- [ ] `figures/manifest.csv`

### Phase 6: write

- [ ] main text 6,000–7,500 words
- [ ] numbers check against `results.json`
- [ ] DOI check
- [ ] privacy scan on the site build
- [ ] PDF export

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

## Last acceptance check

Design system, 11 December 2026: `npm run qa:design` exits 0 with 0 majors and
0 minors. `npx tsc --noEmit` exits 0. Zero contrast, spacing, type and alignment
failures on `#/v2` and `#/style`. The crawl does not affect this check.

Phase 1 is still open.

## Next action

1. When the history crawl ends: run `--retry-failed`, write `history.parquet`,
   run the event-number continuity check, then restart the course crawler.
2. Wait for the author's sign-off on the design sheet at `#/style`.
3. At the end of Phase 1, run the AUD-2026-02 audit in a separate session and
   close every major before Phase 2.
