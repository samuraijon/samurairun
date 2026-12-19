# Status

Brief: **v7 controls** (`parkrun-paper-complete-brief-v7.md`, 11 December 2026).
`docs/rewrite-brief-v3.md` is kept for reference. Changes from v3 are recorded in
`docs/brief-v7-deltas.md`.
Re-issued 11 December 2026, 135,480 bytes; read in full on 12 December. The only change
found by reading is the fixed title in section 2.
Updated: 19 December 2026.

## Now

- 19 December early morning: results sweep speeded up and ERA5 quota measured.
  Cloud run 5 saved the cache at 23:40 UTC on 18 December: **1,612 of 2,430 events** walked
  (909 done, 472 no capture, 189 found none parsed, 42 cdx failed), 2,299 pages replayed
  of which 1,472 parsed (576 no date, 224 timed out, 27 other); run 6 started at 23:40 UTC.
  `results_coverage.py` and the workflow now use six workers under one shared
  start-a-second limiter (slow and dead replays overlap instead of blocking the run), write
  cache files atomically, mark an event whose pages all timed out or answered 429/5xx as
  `replay failed`, keep the known address list on a re-walk, and retry `replay failed`,
  `cdx failed` and `found, none parsed` records with such a page (61 + 42 in the saved
  cache) up to 3 walks instead of reusing them. On the saved cache the guard reports 921
  missing (818 unwalked, 61 transient, 42 cdx failed; the old guard reported 860). The
  token cannot cancel runs (HTTP 403), so a one-commit `cancel-in-progress: true` push
  stopped old run 6 at 00:36 UTC (its save step kept the cache at 1,612 events) and the
  next commit restored `false`. Run 10 is walking on the six-worker code since 00:36 UTC
  (`a7d768d`); it still has the old restore step, so it will save `cloud run 1`. From its
  successor onward the restore step also restores `cloud-runs.txt`, so the 24-run cap
  counts those runs (runs before the fix are not counted). Speed gain is not yet measured
  until run 10 saves or ends.
  ERA5 via Open-Meteo is quota-bound: 7 daily variables over 5,844 days cost about 292
  weighted calls per event, so the free tier (5,000/hour, 10,000/day) allows about 17
  events/hour and 34/day. 24 event files are cached (4 in the validation sample); the
  full 583-event panel (about 170,000 calls) is not feasible on the free tier. The fetcher
  now paces requests to 4,500 weighted calls an hour by default and stops cleanly on a long
  429. No paper or results number changed.
- Secret scanner added 19 December: `qms/checks/secret_scan.py` (PRV-09, SEC-05) scans
  git index content (tracked and staged files; not unstaged edits or untracked files)
  for token patterns, key-material file names and the value of token environment
  variables (never printed). Run: PASS, 2,876 text files checked of 3,733 index paths,
  857 binary skipped, 1 environment value checked; test repositories caught a fake
  token, an `sk-proj-` key, `id_rsa`, a tracked `.env`, a staged-only token and a
  UTF-16 token (values not printed) and passed an unstaged token. Pre-commit hook
  `qms/hooks/pre-commit` calls it; enable once per clone with
  `git config core.hooksPath qms/hooks` (not enabled in the cloud clone; recorded gap,
  and `ims_check` prints that status). Log `logs/secret-scan-2026-12-19.md`. DPIA DP-3,
  records of processing, IMS manual, REG-05 v1.5 and `ims_check.py` updated. HMAC
  migration, F-10 custody and the IMS gap audit remain open.

- Phase 6 / paper v3 (18 December 2026): **manuscript, figures and results written**.
  `paper/paper-v3.md` (plus `.pdf` and `.template.md`) built by `pipeline/src/paper_text.py`
  from `data/paper/results.json`; 8 figures in `figures/v3/` with manifest; digest
  `docs/results-v3.md`; sources `docs/sources-v3.md`; `phase1_report.md`. Numbers check
  passed (0 unresolved placeholders, 0 unmatched numeric tokens, 0 number-words-with-units;
  328 placeholders resolved; main text 8,000 words excluding tables and captions; abstract 284 words).
  - Weather validation added 18 December evening. `pipeline/src/weather_validate.py` compares
    NASA POWER daily values with Meteostat station observations at 50 events (station within
    10 km with daily inventory dates spanning 2004-2019; observation sources only, forecast-model
    values excluded; 43 stations, 8,577 held Saturdays, 3,157-6,099 with both values by
    variable, 8 countries, median distance 6.44 km). Mean temperature r = 0.977, bias -0.317 C,
    RMSE 1.25 C; minimum r = 0.890; maximum r = 0.958; rain r = 0.580, RMSE 5.54 mm/day; mean
    wind r = 0.872, bias +2.834 km/h. New Results 3.4 and Table 3; sections renumbered 3.5-3.10.
    ERA5 via Open-Meteo answered briefly and then hit its daily request limit (HTTP 429); 10
    ERA5 files are cached (`pipeline/src/weather_era5.py`, none in the validation sample) and
    the ERA5 comparison is logged as not estimated.
  Audit pass (one reviewer, 18 Dec) fixed: FE wording vs code (RQ1/RQ3/light rerun with
  event FE + year + week-of-year dummies); RQ11 index relabelled to base year 2006;
  DST pools described truthfully (countries/dates pooled); 45-degree corner measure;
  cleaning window 600-2400 s; missing Table 3 renumbered; provenance and single-parser
  wording; totals summed over observed rows; 3 uncited refs now cited; numbers check
  tightened (whitelist cut, prose-only scope, placeholder count recorded).
  - Weather: NASA POWER daily MERRA-2 (Open-Meteo archive and elevation both returned
    HTTP 429 from the shared address); 573/573 events, 89,316/89,316 scope rows. Hourly
    ERA5 was not fetched; the NASA POWER vs Meteostat station check at 50 events was added
    later on 18 December (above), and the ERA5 comparison is listed as not estimated.
  - Courses: 93 measured, 92 valid, 37 matched to history, n=34 between-event (HC1).
  - Cleaning: MM:SS winner times on 63 events / 17,009 rows converted; 108 male and 126
    female out-of-range values set missing; wind m/s -> km/h.
  - New results beside the earlier digest: Australia DST DiD -12.29% (CI -16.56 to -7.8;
    65 treated vs 49 control events, 362 event-transitions); autumn RDiT +10.26% but the
    jump is concentrated in week 0 and partly reverses, so light is reported as suggestive.
  - Not estimated in v3: RQ3 medians, RQ6 place/deprivation/composition, RQ12 variable
    soup, ERA5 comparison and ERA5 sensitivity models, hourly ERA5 (recorded in
    `results.json["not_estimated"]`). NASA POWER vs Meteostat stations is done.
  - IMS files (v7 Q) built 18 December late evening: `qms/ims-manual.md` (QM-03),
    `qms/statement-of-applicability.csv` (93 Annex A controls; 31 adopted, 36 partly
    adopted, 26 excluded), `qms/information-asset-register.csv` (17 assets),
    `qms/dpia.md` (REG-13), `qms/records-of-processing.md` (REG-14),
    `qms/retention-schedule.md` (REG-15) and `qms/data-quality-scorecard.csv`
    (8 datasets). New check `qms/checks/ims_check.py` passes; `node tools/qa-qms.mjs`
    passes; REG-05 v1.4 and REG-12 T27-T36 updated. Review fixes: AST-04 sweep cache
    reclassified Internal (page metadata only); A.5.17 partly adopted, so SoA counts are
    31 adopted, 36 partly adopted, 26 excluded; `.salt` set to mode 600; NCR-004 opened
    because the DPIA was written after the v3 analysis; no secret scanner yet (added
    19 December, see above); F-10
    custody record unfilled; recent commits not pushed. IMS gap audit still open.
  - Site paper page (`src/paper/PaperV3.tsx`) not touched. Still open: Phase 1a provenance
    backfill; Phase 1b cloud sweep and whole-frame `results_weeks` run.
- Title, fixed 11 December 2026: "How weather, daylight, terrain and neighbourhood shape
  attendance and performance at parkrun worldwide across two decades: a secondary
  open-data analysis" (20 words). Café: the event page names the official café; Google
  Places locates it when a key is supplied.

- Phase 1a: history crawl **finished**. All 2,430 events are cached. The retry pass
  ended at 15:00 on 12 December: **583 events parsed**, 1,683 `no capture`,
  106 `cdx failed`, 58 `no rows`. That is 94,896 run rows and 93,573 Saturdays in
  `docs/history-coverage.md`: 24.0% of the frame, up from 309 events (12.7%) at the first
  pass. The first retry process had stopped at 639 of 1,110 when the session paused; the
  second pass (`data/history/crawl-retry-2.log`) covered the rest.
  - Phase 1a provenance is **not complete**: 29,025 of 94,896 rows carry a content hash.
    Run `PYTHONPATH=pipeline python3 -m src.history --backfill-provenance` (one crawler,
    one request a second) to finish it; nothing else may crawl the archive at the same time.
  - Memento and Common Crawl search, 12 December: 300 events asked of the public MemGator,
    60 of Common Crawl. 54 events have mementos, all UK Web Archive; 80 captures from 2020
    or later were replayed and **all 80 answered HTTP 451**, so 0 rows were added. Common
    Crawl held no history page. Report: `docs/history-extra-sources.md`.
  - Phase 1b seed sample of 300 of 2,430 events (seed 12), captures from 2020 on: 1,771
    distinct full-results addresses found, 304 pages parsed across 178 events. By country
    and year: `docs/results-coverage.md`, from `pipeline/src/results_coverage.py`.
  - 18 December evening to 19 December: cloud run 5 started at 17:49 UTC and ended at the
    350-minute limit at 23:40 UTC, saving **1,612 of 2,430 events** walked and **2,299 pages
    replayed (1,472 parsed)** to `sweep-cache`; run 6 started at 23:40 UTC and was cancelled
    at 00:36 UTC once the faster code was ready, and run 10 (six workers) started at
    00:36 UTC on `a7d768d`. The
    local results cache was lost when the chat paused and was restored from that branch (a
    git fetch, no archive request); `crawl_ledger` and `results_coverage --report-only` were
    run on the restored cache, refreshing `data/crawl_ledger/`, `logs/crawl_2026-12-14/15/18.md`,
    `data/results/coverage.json` and `docs/results-coverage.md`. No local crawler runs while
    the cloud job walks the archive (one crawler at a time).
  - Phase 1b whole-frame sweep **running, restarted again**. The first process was lost
    when the session paused on 12 December at 19:17, at event 193 of 2,430. The second was
    lost the same way at event 284 (log stopped 13 December, 01:18; cache 552 events). It
    restarted on 13 December from the cache, so no work was lost. Progress and the end
    report are in `data/results/sweep-full.log`; the run rewrites `data/results/sweep.json`
    and `docs/results-coverage.md` when it ends. It takes about 1.5 hours at one request a
    second. The `.venv` was lost with the second pause and rebuilt the same way.
  - A supervisor, `pipeline/keep_crawl.sh`, runs in the shared terminal. It checks every
    15 s and starts the sweep again only after the process is gone, so there is never
    more than one crawler on the archive. It stops when `data/results/coverage.json`
    holds a run newer than the `started` time in `sweep.json`, and gives up after 40
    restarts. Its own record is `data/results/keep-crawl.log`. If the session pauses, the
    supervisor stops too and must be started again.
  - The sweep now runs with `--resume --timeout 30`. `--resume` reuses every event with a
    finished walk (`done`, `no capture`, `found, none parsed`), so a restart reaches the
    frontier in under a minute instead of re-walking the first 390 events; `cdx failed` is
    still retried. `--timeout 30` stops one dead capture from holding the run for three
    minutes a page. A timeout is recorded as a failed page, never as zero.
  - Cloud sweep (15 Dec): `.github/workflows/results-sweep.yml` runs the same sweep on a
    GitHub Actions machine, so it does not stop when a chat pauses. The cache, the
    coverage report and the cloud sweep log are saved to the `sweep-cache` branch after
    every run and restored at the start of the next one. One job at a time (`concurrency`),
    350-minute job limit, so a long run pauses and the next run carries on. A step skips
    the sweep when no event is left to walk; `cdx failed` is always walked again.
    Started by `workflow_dispatch`, or by a push that changes the workflow file. When a
    run ends with events left, its last step starts the next run by itself
    (`workflow_dispatch` with the run's own token, `actions: write`), so the chain
    continues until no event is left. A counter in `data/results/cloud-runs.txt` on
    `sweep-cache` caps the chain at 24 cloud runs. The daily schedule starts only once
    the file is on `main`. Do not run the chat supervisor while a cloud job runs: one
    crawler at a time.
  - Each cloud run checks itself: it writes a status table (events cached, events left,
    done) to its Actions summary page; after asking for the next run it waits up to
    two minutes for a queued run and fails if none appears; when the guard finds no
    event left it posts a GitHub issue, `Results sweep complete`, with the coverage
    numbers (once).
  - State at 09:34 UTC on 15 Dec: event 451 of 2,430 walked, 703 events cached, about 8 s
    per event (roughly 4.4 h left if the chat stays open). The sweep stops when the
    session pauses; start `bash pipeline/keep_crawl.sh` in the shared terminal to resume.
    It reaches the frontier in seconds from the cache.
  - Phase 1a/1b ledger, per-run logs and finisher flags: **built from the cache on
    disk** on 14 December, with no crawl. New `pipeline/src/crawl_ledger.py` writes
    `data/crawl_ledger/ledger.csv` (3,383 rows, one per event and address pattern:
    newest capture, last run, found, new, parsed, failed, not attempted),
    `conflicts.csv`, `summary.json`, and `logs/crawl_2026-12-11.md`,
    `logs/crawl_2026-12-12.md`, `logs/crawl_2026-12-13.md`. How to read them:
    `docs/crawl-ledger.md`. Run it again after each crawl day.
  - The flag found one open problem: **566 of the 622 parsed full-results pages hold
    more `Results-table-row` markers than the parser kept**. `src.harvest.parse_page`
    skips a row with no time or no position. All 26 flagged Saturdays carry that
    evidence, so none is yet a proven disagreement between two sources; each row of
    `conflicts.csv` says which evidence it has. The two-parser check (DAT-08) cannot
    see this: a row dropped by the same rule on both sides still agrees. Check the row
    filter on one archived page after the sweep ends.
  - The history merge now records a finisher disagreement between two captures in
    `conflicts` on the cache record, instead of keeping the newer row silently. Checked
    with a stubbed replay: newer row kept, both counts and both capture stamps recorded.
    It takes effect at the next crawl or provenance backfill; records already on disk
    hold no count for the older capture.
  - Phase 1b two-parser release **written and tested, not yet run on the whole frame**.
    `pipeline/src/parse_dom.py` is the independent DOM parser and
    `pipeline/src/results_weeks.py` replays each parsed page, keeps a week only when both
    parsers agree on finishers, median, date and number (DAT-08), and writes
    `results_weeks.parquet` plus `docs/results-weeks.md`. Tested on four real pages: no field
    differed. Run it after the sweep ends, alone:
    `PYTHONPATH=pipeline .venv/bin/python -m src.results_weeks`.
  - The panel is mostly pre-COVID: 523 of 583 events end before 2020, 55 reach a Saturday
    on or after the 24 July 2021 restart, and 49 reach 2022. This is why the paper scope is
    now 2004-2019 with a descriptive post-2021 section (`docs/scope.md`).
  - Countries: UK 313, Australia 125, Ireland 56, South Africa 46, New Zealand 23,
    Denmark 7, United States 5, Germany 3, Netherlands 2, Japan 1, Italy 1, Finland 1; the
    rest 0. The exact table is in `docs/history-coverage.md`.
  - Mean field 147.9 finishers per event (median 120.0). A recent measured field exists
    for only 398 frame events; there the mean is 218.0. On the 140 events in both sets the
    history mean is 0.59 times the recent mean, so the pages describe an older, smaller
    parkrun. No field size exists for the other events, so no like-for-like size
    comparison over all 2,430 is possible.
  - Launches in the parsed panel peak in the 2010s, inside the 2004-2019 window: the five
    busiest years are 2013 and 2014 (119 events each), 2015 (88), 2012 (65) and 2016 (49),
    440 in all. The 2011-2015 band holds 436. That keeps RQ8's treatment dates inside the
    panel.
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
- [x] 1a `crawl_ledger` and `logs/crawl_*.md` per run (v7 5d): built 14 December
      from the cache, no crawl. 3,383 ledger rows and one log for each of three crawl
      days. Run `pipeline/src/crawl_ledger.py` again after each crawl day.
- [ ] 1a every capture, several address patterns per event (v7 rule 4, `docs/brief-v7-deltas.md` 1.6)
- [x] 1a conflicting finisher counts for one Saturday flagged, not dropped
      (v7 5d): 26 flags in `data/crawl_ledger/conflicts.csv`, all with the evidence
      stated. The history merge now records new disagreements; older records hold no
      count for the older capture. Open: 566 of 622 parsed pages are short of their own
      marker count, which the two-parser check cannot see.
- [x] 1a event-number continuity check: 492 of 494 events rise by exactly one number
      with no break. Two skip one number each (barnsley, oldham), one has a single row.
      No duplicate numbers, no falling dates, every page starts at run 1. Reported in
      `data/history/continuity.json`; special days (495 Christmas, 616 New Year, plus
      Boxing Day, 31 December, the 2011 royal wedding and the 2012 jubilee) are counted,
      not treated as errors.
- [ ] 1a finishers per country-year vs published totals (S19)
- [ ] 1b full results, every capture, two parsers, `results_weeks.parquet`
      Sample sweep done: 300 of 2,430 events, 304 pages parsed from 1,771 found addresses,
      by country and year in `docs/results-coverage.md`. The whole-frame sweep is running;
      the two parsers and the release builder are written and tested on four pages. Open:
      the whole-frame run of both.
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

- [x] `qms/ims-manual.md`: scope and policy over quality, security and privacy
      (built 18 December, QM-03)
- [x] `qms/statement-of-applicability.csv` (93 controls: 31 adopted, 36 partly adopted,
      26 excluded)
- [x] `qms/information-asset-register.csv` (17 assets; raw cache Confidential, release
      Public, secrets Restricted)
- [x] `qms/dpia.md` and `qms/records-of-processing.md` (REG-13, REG-14)
- [x] `qms/retention-schedule.md` (REG-15, extends REG-06; deletion dates wait on final
      publication)
- [x] `qms/data-quality-scorecard.csv` (8 datasets, ISO/IEC 25012, ratings 1-4)
      All six built 18 December; `qms/checks/ims_check.py` passes and `qa-qms.mjs` passes.
- [x] Secret scanner `qms/checks/secret_scan.py` and pre-commit hook `qms/hooks/pre-commit`
      (19 December; passes; hook needs `git config core.hooksPath qms/hooks` per clone)
- [ ] IMS gap audit, CAPA, re-audit to no open majors
- [ ] "Quality and validation" page text brought up to date

## Last acceptance check

Design system, 11 December 2026: `npm run qa:design` exits 0 with 0 majors and
0 minors. `npx tsc --noEmit` exits 0. Zero contrast, spacing, type and alignment
failures on `#/v2` and `#/style`. The crawl does not affect this check.

Phase 1 is still open.

## Next action

1. Wait for cloud run 10 and its successor chain to finish (run 10 walking with the
   six-worker code since 00:36 UTC), then run the whole-frame `results_weeks` release
   (`PYTHONPATH=pipeline .venv/bin/python -m src.results_weeks`) once no cloud job is crawling.
   When the cloud cache holds no event left to walk, fetch `sweep-cache` and rerun
   `src.results_coverage --report-only` and `src.crawl_ledger`.
1b. Run `PYTHONPATH=pipeline python3 -m src.history --backfill-provenance` alone, one
   crawler, until the remaining 65,871 rows carry a hash (after the cloud sweep ends; the
   archive allows one crawler at a time). Then re-run `src.history_table` and `src.history_coverage`.
2. Run the whole-frame Phase 1b sweep
   (`PYTHONPATH=pipeline python3 -m src.results_coverage`), about 40 minutes of CDX
   queries plus replays, then write `results_weeks.parquet`.
2b. Check the row filter on one archived results page: 1,114 of 1,240 parsed pages in the
    cloud cache hold fewer rows than their `Results-table-row` marker count (16,019 rows in
    all). Find the cause before a `results_weeks.parquet` row count is treated as a finished
    count. Needs one archive replay, so do it when no sweep is running.
2c. Re-run `pipeline/src/crawl_ledger.py` after each crawl day, and keep `logs/` current.
3. Rebuild the frame from archived `events.json` copies and country events pages;
   crawl the closed and suspended events with the same pipeline.
4. Run the IMS gap audit (files built 18 December), log CAPA, re-audit to no open majors.
5. Write `phase1_report.md`, then run AUD-2026-02 in a separate session and close
   every major before Phase 2.
6. Author: sign-off on the design sheet (`#/style`); decisions on the Google Places
   key (S37), on photos (Y) and on the title once coverage is final.
