# Status

Brief: `docs/rewrite-brief-v3.md` (v3, 11 December 2026). Read it before any work.
Updated: 11 December 2026.

## Now

- Phase 1a: history crawl running in the background.
  - Command: `setsid env PYTHONPATH=pipeline HISTORY_RATE=2 python3 -m src.history --workers 8`
  - Log: `data/history/crawl.log`. Cache: `data/history/cache/*.json`. PID: `data/history/crawl.pid`.
  - Progress: see the last line of the log. The frame is 2,430 events.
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

## Last acceptance check

None yet. Phase 1 is open.

## Next action

Write the course geometry crawler (Phase 1c): course page → Google My Maps id → KML, plus Overpass search for parkrun routes. Run it in the background while the history crawl finishes.
