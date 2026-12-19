# Changes: paper v2

Log of this pass. The brief is `docs/prereg.md` for the questions and rules fixed before analysis.

## 19 December 2026

### Results sweep speedup; ERA5 quota measured (early morning)

- Cloud run 5 ended at 23:40 UTC on 18 December (350-minute limit) and saved the cache to
  `sweep-cache`: **1,612 of 2,430 events** walked (1,328 before), 2,299 pages replayed of
  which 1,472 parsed. Run 6 started at 23:40 UTC. Cache mix: 909 done, 472 no capture, 189
  `found, none parsed`, 42 `cdx failed`. Of the 2,299 pages, 576 had no date, 224 had timed
  out (`http 0`), and 27 answered 404/403/503/202 or were unusable.
- Cause of the slow runs: a single worker waited three 30 s tries on each dead replay (the 224
  timeouts alone are about 5.6 hours), and 61 `found, none parsed` records with a timed-out,
  429 or 5xx page plus 42 `cdx failed` records were reused as finished by `--resume`, so a
  transient failure was frozen instead of retried.
- `pipeline/src/results_coverage.py`: new `--workers` option with a lock-protected shared
  start limiter (still one request start a second) and one executor path; atomic cache
  writes; new status `replay failed` when no page parsed and at least one page failed for a
  transient reason; new `is_walked()` retries `replay failed`, `cdx failed` and
  `found, none parsed` records with a transient page, capped at 3 walks so the chain can
  end; new `missing_slugs()` used by the workflow guard. A re-walk reuses the known address
  list, so a failed or empty index query cannot erase it. Checked with stubbed requests:
  retry cap, preserved address list on an empty CDX answer, parallel main path, a `replay
  failed` event retried, a `done` event reused. On the 1,612-event cache the guard reports
  921 missing (818 not yet walked, 61 transient, 42 cdx failed); the old guard reported 860
  (818 + 42 cdx failed).
- Workflow `.github/workflows/results-sweep.yml`: sweep passes `--workers 6` (six replies in
  flight under the one-a-second limiter), guard calls `rc.missing_slugs()`, cached-event
  counts list `*.json` only; timeout and 350-minute limit unchanged. Branch pushed
  (`d905f4f..5f32f45`), so a queued run is on the new code (run 7 pending at 00:11 UTC; run
  6's end-of-run dispatch may replace that pending run with a later run on the same code,
  which restores run 6's saved cache).
- ERA5 fetch (Open-Meteo): Open-Meteo counts weighted API calls. One event (7 daily variables
  x 5,844 days) costs max(1, (7/10) x (5844/14)) = 292.2 calls; free tier 5,000/hour and
  10,000/day allows about 17 events/hour and 34/day. A 12-worker burst hit HTTP 429 on the
  hourly window (`X-RateLimit-Limit: 5000`, `Remaining: 0`, Retry-After 2,786 s) after 24
  files were cached, 4 of them in the 50-event validation sample. The fetcher was stopped;
  the full history panel (583 events, about 170,000 calls) needs about 17 days at the daily
  cap and is not feasible on the free tier. `pipeline/src/weather_era5.py` now paces requests
  to `ERA5_HOURLY_BUDGET` weighted calls an hour (default 4,500), stops cleanly when a 429
  asks for a wait over 5 minutes, and records the quota fields in its metadata; no API key
  support is built in. No paper or `results.json` change; the ERA5 comparison stays recorded
  as not run.
- 00:36 UTC: the token cannot cancel runs (HTTP 403 `Resource not accessible by personal
  access token`), so one commit set `cancel-in-progress: true` for the push; the concurrency
  group cancelled the old run 6 and the pending runs, and run 6's save step kept the cache at
  1,612 events. The next commit restored `cancel-in-progress: false`. Run 10
  (`workflow_dispatch`, `a7d768d`) started at 00:36:51 UTC on the six-worker code.
- Restore step now also restores `data/results/cloud-runs.txt` from `sweep-cache` (or writes
  0). Before, it checked out only the cache directory, so the 24-run chain cap counted from
  zero in every run. Commit `38ce7a4`; run 10 still carries the old restore step (it will
  save `cloud run 1`), so the counter applies from its successor onward and excludes
  earlier runs. A workflow comment now records why `cancel-in-progress` must stay false.
- No paper or results number changed.

### Secret scanner and pre-commit hook (SEC-05, PRV-09)

- New `qms/checks/secret_scan.py`: scans every blob in the git index (tracked files and
  the staged version of added or changed files); unstaged edits and untracked files are
  not scanned, so the result matches a commit. Skips binary files (UTF-16 text with a
  byte order mark is decoded and scanned); fails on token patterns (GitHub, AWS, Google,
  Slack, Anthropic, OpenAI `sk-`/`sk-proj-`/`sk-svcacct-`/`sk-admin-`, private-key
  blocks), on key-material file names (`.env` except templates, `.salt`, `.netrc`,
  `.git-credentials`, `.pgpass`, `.npmrc`, `.pypirc`, `id_rsa`/`id_dsa`/`id_ecdsa`/
  `id_ed25519`, `secrets.*`, `*.pem`, `*.key`) and on the exact value of `github_token`,
  `GITHUB_TOKEN`, `GH_TOKEN` or `OPEN_METEO_API_KEY` when set in the environment. A
  matched value is never printed. Run on 19 December: PASS, 2,876 text files checked of
  3,733 index paths (857 binary skipped), 1 environment value checked. Test
  repositories: clean pass; fake token fail without printing it; tracked `.env` fail;
  token staged but not in the working tree fail; token only unstaged pass; fake
  `sk-proj-` key, `id_rsa` name and UTF-16 text with a token fail. Log
  `logs/secret-scan-2026-12-19.md`.
- New `qms/hooks/pre-commit` runs the scan on commit; enable once per clone with
  `git config core.hooksPath qms/hooks`. Not enabled in the cloud clone (recorded open
  gap). The scan covers current tracked and staged content only, not git history or chat
  logs.
- `qms/checks/ims_check.py` checks that the scanner and hook exist, that the hook calls
  the scanner and is executable, and prints whether `core.hooksPath` enables the hook in
  this clone (unset here; shown as INFO, recorded as gap); `qms/checks/README.md` lists
  the check and the hook; `qms/dpia.md` DP-3 and
  `qms/records-of-processing.md` update the mitigation; `qms/ims-manual.md` removes the
  scanner gap, adds the hook-enable gap and updates the Open-Meteo supplier wording;
  `qms/registers/REG-05.md` v1.5 records QM-03, REG-13 and REG-14 v1.1. Checks pass:
  `secret_scan.py`, `ims_check.py`, `qa-qms.mjs`, `privacy_scan.py`. HMAC migration,
  F-10 key custody, ERA5 quota and the IMS gap audit remain open. No paper or results
  number changed.

## 18 December 2026

### IMS files built (v7 Q, late evening)

- New `qms/ims-manual.md` (QM-03): scope, alignment with ISO 9001:2015, ISO/IEC 25012,
  ISO/IEC 27001:2022 Annex A subset, ISO/IEC 29100, ISO/IEC 20889 and FAIR; states
  "aligned with, not certified"; asset classes, open gaps, review triggers.
- New `qms/statement-of-applicability.csv`: all 93 Annex A:2022 controls with status and
  reason (31 adopted, 36 partly adopted, 26 excluded).
- New `qms/information-asset-register.csv`: 17 assets (AST-01 to AST-17) with owner, class,
  retention and backup; raw history cache Confidential, paper release Public, secrets Restricted.
- New `qms/dpia.md` (REG-13), `qms/records-of-processing.md` (REG-14),
  `qms/retention-schedule.md` (REG-15, extends REG-06 with v3/v7 stores, trigger and
  deletion-record rule, current status: no destruction yet), `qms/data-quality-scorecard.csv`
  (8 datasets, ISO/IEC 25012 characteristics, ratings 1-4 with evidence and actions).
- New `qms/checks/ims_check.py` (checks files, SoA rows, linked documents, asset classes
  against the manual, scorecard ratings, LF endings; passes); `REG-05` v1.4 lists QM-03,
  REG-13 to REG-15 and NCR-004; `REG-12` gains T27-T36 for the IMS requirements;
  `qms/README.md` and `qms/checks/README.md` point to the new files. `node tools/qa-qms.mjs`
  passes.
- Review fixes after the same-evening audit: the sweep-cache branch holds page metadata only
  (no names or keys), so AST-04 is Internal (Internal 7, Confidential 2) and the DPIA and
  records of processing say so; A.5.17 is partly adopted (F-10 custody record unfilled), so
  SoA counts are 31 adopted, 36 partly adopted, 26 excluded; DS-01 conflict flags corrected
  from 26 to 37 (history pages vs full-results pages, rows short of markers); `data/history/.salt`
  set to mode 600; open gaps add SEC-04 permissions, SEC-05 no secret scanner, SEC-07/F-10
  unfilled, unstaged commits not yet pushed, and the late DPIA, logged as NCR-004; DPIA DP-2
  (UUID winners board not yet built) and DP-3 (no automated secret scanner yet) corrected;
  SoA A.6.7 link and LF endings fixed.
- No paper or data file changed. IMS gap audit, CAPA and re-audit remain open.

### Paper v3: weather validation against stations; cloud sweep snapshot (evening)

- Weather validation: new `pipeline/src/weather_validate.py` selects 50 events with a Meteostat
  station within 10 km whose daily inventory covers 2004-2019 (seed 7, country quotas: UK 20,
  AU 14, IE 5, ZA 5, DK 2, NZ 2, US 1, DE 1; 43 stations, median 6.44 km; 8,577 held Saturdays
  2004-2019, of which 3,157-6,099 have both values by variable). Observation sources only:
  a value is kept only when every source token is GHCND, ISD-lite, METAR or DWD POI; MOSMIX
  forecast values and the Meteostat model are excluded (11,603 numeric values dropped across
  the station files). NASA POWER vs station: mean temperature r = 0.977, bias -0.317 C, RMSE
  1.25 C; min r = 0.890; max r = 0.958; rain r = 0.580, RMSE 5.54 mm/day; mean wind r = 0.872,
  bias +2.834 km/h. Output `data/paper/weather_validation.json`, merged into
  `results.json["weather_validation"]`; station sample in `data/history/meteostat/selection.json`;
  Meteostat added as source S10 in Table 1. Station daily cache and station list are git-ignored.
- ERA5: Open-Meteo answered a few requests and then hit its daily request limit (HTTP 429,
  `X-RateLimit-Window: 86400`, Retry-After about 6,400 s); `pipeline/src/weather_era5.py` is
  written and ready, 10 ERA5 event files are cached (none in the validation sample), and the
  ERA5 comparison and ERA5 sensitivity models are recorded as not run in `results.json[
  "not_estimated"]` and `docs/sources-v3.md`. No simulated values were used.
- Manuscript: new Results subsection 3.4 "Validation of the weather data" with Table 3;
  old 3.4-3.9 renumbered 3.5-3.10 and in-text section refs updated; sample table stays Table 2,
  models table becomes Table 4; Methods 2.1/2.4, Limitations, 4.3, 4.6, data sources and
  acknowledgements updated; fixed the duplicated phrase in 4.1 and the conclusion clause that
  overstated heat slowing; prose trimmed to stay inside the word window. Builder now strips
  "Section N" labels before the number scan and generates `table:validation`. Check: 0 unmet
  placeholders, 0 unmatched numeric tokens, 0 number words, 328 placeholders, main text 8,000
  words (was 7,906), abstract 284 words; `paper-v3.md` and `paper-v3.pdf` rebuilt.
- Review fixes after the same-day audit: MOSMIX forecast values excluded from the station
  comparison (source whitelist); the manuscript now says the station inventory covers
  2004-2019 and gives n per variable (3,157-6,099 of 8,577) instead of implying all 8,577
  rows were compared; the dead ERA5 status branch and the `--era5` docstring claim were
  removed from `weather_validate.py` (ERA5 status is one recorded reason string); empty-table
  fallback fixed; `paper_analysis.py` now checks `weather_validation.json` before using it.
- Phase 1b sweep: cloud run 5 started 17:49 UTC and is in progress. The `sweep-cache` branch
  held 1,328 of 2,430 events and 1,240 parsed pages at 17:49 UTC. Restored the cache locally from
  that branch (no archive request), ran `crawl_ledger` and `results_coverage --report-only`,
  refreshed `data/crawl_ledger/`, `logs/crawl_2026-12-14/15/18.md`, `data/results/coverage.json`
  and `docs/results-coverage.md`. 1,114 of 1,240 parsed pages have fewer parsed rows than
  `Results-table-row` markers (16,019 rows in all); cause still to check.
- Still open: provenance backfill (needs the archive crawler, so waits for the cloud sweep);
  whole-frame `results_weeks`; row-filter check; ERA5 comparison; IMS files.

### Paper v3: panel, models, figures, manuscript

- Data: `pipeline/src/history_weather.py` (NASA POWER daily MERRA-2, 583/583 events cached
  in `data/history/weather/`, beta wind converted to km/h) and `pipeline/src/paper_courses.py`
  (93 GPX routes, 92 valid; OpenTopoData SRTM 30 m elevation cached in
  `data/course_geo/elev/`). Substitutions logged: Open-Meteo archive and elevation hosts
  returned HTTP 429 from the shared address, so ERA5 hourly weather, Open-Meteo elevation
  and the ERA5-vs-Meteostat validation were not done. Details: `docs/sources-v3.md`.
- Analysis: `pipeline/src/paper_analysis.py` writes `data/paper/results.json`,
  `panel.parquet`, `missing.parquet` and `data/paper-analysis.log` (~80 s). Scope 2004-2019:
  573 events, 89,316 Saturdays, 15,291,787 finishers; 2021+ kept descriptive (55 events).
  Cleaning: MM:SS winner times on 63 events (17,009 rows) detected by median > 1500 s and
  converted; 108 male + 126 female values outside 600-2400 s set missing. RQ1-RQ5, RQ7-RQ11
  estimated; RQ3 medians, RQ6, RQ12 and the ERA5 validation recorded in `not_estimated`.
  RQ11 attendance trend uses established events (age >= 2 years; 367 events) because year
  and event age are collinear within event FE; all-weeks reported beside it. Australia DST
  DiD added with non-DST states as controls (-12.29%, CI -16.56 to -7.8, n=2,447).
- Figures: `pipeline/src/paper_figures.py` writes 8 PNGs and `figures/v3/manifest.csv`.
- Manuscript: `paper/paper-v3.template.md` + `pipeline/src/paper_text.py` produce
  `paper/paper-v3.md`, `paper/paper-v3.pdf` (fpdf2 with matplotlib's DejaVu font) and
  `docs/results-v3.md`; numbers check in `qa/paper-v3-numbers.json` passes with 0
  unresolved placeholders and 0 unmatched numeric tokens; main text 7,430 words (tables and
  captions excluded), abstract 284 words. All numbers come from `results.json`.
- Reports: `docs/sources-v3.md`, `phase1_report.md`.
- Audit fixes (18 December, after one auditor pass): RQ1/RQ3/volunteer/light models rerun
  with event FE + year dummies + week-of-year dummies (were event-by-month + year); numbers
  in text/figures updated from results.json (attendance temp +5.80%/SD, rain -5.96%, wind
  -2.18%; men's winning-time temp -3.35 s/SD with curve minimum at 26 C grid edge, women's
  -4.36 s/SD minimum at 17 C; light 5.87/5.48/5.29%). RQ11 per-year index renamed
  `pct_vs_base` with base year 2006 (`finishers_by_year_base_year`); Fig. 7 label fixed.
  Cleaning keys renamed (`observed_min/max`, `valid_min/max_secs`), totals summed with
  `skipna` and missing-row counts stored (3 finisher rows in scope, 1,210 volunteer rows).
  Manuscript corrected: provenance/parser statements, DST pooled-sample description,
  45-degree corner measure and male-only threshold checks, RQ4 country FE and >=20-week
  filter, 571/573 model-sample wording, 9.4% denominator, missing Table 3 (models table is
  Table 3), 2006 baseline, singletons, double negatives, H4 subheadings, numbers formatted.
  Builder: fixed `docs/results-v3.md` sex-gap key and `None` for unreached wind thresholds;
  numbers check tightened (small design whitelist, prose-only scan, placeholder list and
  count, number-word scan, abstract<=300 check) and passes: 0 unmatched, 0 number words,
  main text 7,906 words, abstract 276 words.
- Not done: RQ3 medians, RQ6, RQ12 (need full-results release / place joins), ERA5
  validation, site paper page, Phase 7 referee passes; Phase 1a provenance backfill and
  Phase 1b sweep still pending.

## 14 December 2026

### Crawl ledger, per-run logs and finisher flags, from the cache

- New `pipeline/src/crawl_ledger.py`. It reads only the two caches on disk and makes no
  request, so it can run while the sweep runs. Output: `data/crawl_ledger/ledger.csv`
  (3,383 rows, one per event and address pattern: newest capture, last run, found, new,
  parsed, failed, not attempted), `conflicts.csv`, `summary.json`, one
  `logs/crawl_2026-12-DD.md` for each of the three crawl days, and `docs/crawl-ledger.md`
  to explain them.
- The address patterns are taken from the cached URLs, not from the page titles:
  `/results/latestresults/`, `/results/<run number>/`, `/results/weeklyresults/`,
  `/results/<date>/` (10 found, not yet replayed), and one row per event for the other
  index pages the CDX query returned.
- The flag found 26 event-dates whose finisher counts disagree, and a problem behind
  them: 566 of the 622 parsed full-results pages hold more `Results-table-row` markers
  than the parser kept. `src.harvest.parse_page` skips a row with no time or no position.
  Each conflict row names its evidence, so these 26 are recorded as a parser shortfall,
  not as a proven disagreement between two sources. The two-parser agreement check
  (DAT-08) cannot detect this, because both parsers drop the same rows.
- `pipeline/src/history.py` now records a finisher disagreement between two captures of
  the same Saturday in `conflicts` on the cache record, and still keeps the newer row
  (v7 5d). Checked with a stubbed replay: the newer count is kept, both counts and both
  capture stamps are listed. Records already on disk kept no count for the older
  capture, so their disagreements cannot be recovered.
- `STATUS.md` is updated; the sweep is still running from the cache and was restarted
  on 14 December after the pause at event 284.

## 13 December 2026

### Second parser and the two-parser weekly release

- New `pipeline/src/parse_dom.py`: the second Phase 1b parser builds an element tree with the
  standard library `html.parser` and reads the rows from the tree, so it shares no code with
  the regex parser in `src/harvest.py` (v7 DAT-08).
- New `pipeline/src/results_weeks.py`: it replays each page the sweep parsed, runs both
  parsers, and keeps a week only when they agree on the finisher count, the median time,
  the date and the event number. It writes `results_weeks.parquet` (aggregates, six
  provenance fields, both parser versions), `data/results/pages.json` (every page, including
  the ones that disagree) and `docs/results-weeks.md`. The row-level file is de-identified
  and stays internal (DAT-09).
- Tested on four archived pages from three events. The two parsers returned the same 33, 43,
  217 and 65 rows, the same dates and numbers, and no field differed. One earlier difference
  was found and fixed: `html.parser` decodes character references in attribute values, so a
  name written `G&#xFC;li` hashed differently in the two parsers. The DOM parser now hashes
  the raw start tag for the name only.
- `src/results_coverage.get` now waits as long as a `Retry-After` header asks (v7 5d).

### The whole-frame sweep restarted

- The sweep process was lost when the session paused on 12 December at 19:17, at event 193
  of 2,430. The cache held 469 events. It was restarted on 13 December from the cache, so no
  work was lost, and it skips events it already has.
- The `.venv` was also lost with the pause; it was rebuilt with `--system-site-packages` and
  `pyarrow` 26.0.1, the same as `docs/environment.md` describes.

## 12 December 2026

### Scope: 2004-2019, with a descriptive post-2021 section

- Decided after the coverage report and before any model ran. Written in `docs/scope.md`
  and in `docs/prereg.md` under "Scope".
- Reason: the history pages are right-censored. 523 of 583 parsed events end before 2020 and
  55 reach the 24 July 2021 restart, so a 2021+ test would use a small, self-selected set.
- Launches peak in the 2010s inside the panel (2013 and 2014 at 119 events each, 2015 at 88),
  so RQ8 keeps its treatment dates.
- Effect: RQ9 becomes descriptive only, RQ11 ends at 2019. The title is unchanged until
  coverage is final.

### RQ8 in the support table, and RQ2 renamed

- The "what each part supports" table in `docs/history-coverage.md` now has a row for launch
  dates and the RQ8 new-neighbour effect, and the launch section names the busiest years.
- RQ2 is renamed to "Which Saturdays are unrecorded, and does weather explain them?" and is
  tested against weather extremes. A Saturday with no row is called unrecorded, never a
  cancellation, because the archived page gives no reason.

### Memento and Common Crawl search

- New `pipeline/src/history_extra.py`. It asks the public MemGator aggregator and the Common
  Crawl index for the event history page, replays every memento from 2020 on, and writes
  `data/history/extra-memento.json` and `data/history/extra-cc.json`.
- 300 events asked of MemGator: 54 have mementos, all UK Web Archive; 80 captures from 2020
  or later, and every replay answered HTTP 451. Common Crawl: 60 events, 3 collections, no
  capture. 0 rows added. Report: `docs/history-extra-sources.md`.
- archive.today was probed and answers with a CAPTCHA page; recorded as blocked, not empty.

### Phase 1b: full-results coverage

- New `pipeline/src/results_coverage.py`. One CDX query per event from 2020 on, then the
  newest capture of each full-results address is replayed and parsed. A page counts as
  parsed only when the table parser returns rows and the `Results-table-row` marker count is
  at least as large.
- Seeded sample of 300 of 2,430 events (seed 12): 1,771 distinct addresses found, 304 pages
  parsed across 178 events. Tables by country and year in `docs/results-coverage.md`.
- The whole-frame sweep, the second parser and `results_weeks.parquet` remain open.

### Provenance fields in the history parser

- `pipeline/src/history.py` now writes the six v7 5d fields on every parsed row:
  `source_url`, `capture_timestamp`, `replay_url`, `content_hash`, `fetched_at`,
  `parser_version` (`history-1.1`). The CSV carries them as six extra columns, and
  `summary.json` reports `rows_with_provenance`.
- Each row is tagged with the capture it came from at merge time, so the newest capture
  keeps its own hash and replay link.
- The cache also stores a `captures` list: the six fields plus the row count for every
  body read, including a capture that parsed to nothing.
- New `--backfill-provenance` replays the captures already listed in each cache record to
  add the hashes. It sends no CDX query, keeps the old rows if a replay fails, and is to
  run after the retry pass ends.
- Checked with a stubbed replay: fields present, hash equals the SHA-256 of the body,
  ISO timestamp and replay URL correct, a legacy record rehashed, a failed replay keeps
  its rows. Not yet run against the live archive, because one crawler at a time.

### History table, continuity check and Python environment

- New `pipeline/src/history_table.py` writes `data/history/history.parquet` (one row per
  event-date, with the six provenance fields) and `data/history/continuity.json`. First
  run: 81,357 rows from 494 events, while the retry pass continues.
- Continuity: 492 of 494 events rise by one run number with no break. Two skip one number
  each (barnsley, oldham); one has a single row. No duplicated numbers, no falling dates,
  and every page starts at run 1.
- Non-Saturday rows are counted, not dropped: 495 Christmas, 616 New Year, and a few
  others (Boxing Day, 31 December, the 2011 royal wedding, the 2012 jubilee).
- Environment: the parquet step needed `pyarrow`, which was missing, and the system
  Python refused `pip`. Tested three install options; chose a `.venv` that reuses the
  system packages and adds only `pyarrow`. Reasoning in `docs/environment.md`.
- `.venv/` is git-ignored.

### Two crawlers tested

- Ran the retry pass and the provenance backfill at the same time, one request a second
  each. Both made progress, but replay requests then failed with
  `[Errno 111] Connection refused`, and the refusals continued after the backfill was
  stopped. One crawler is the limit, as `STATUS.md` records.
- The first retry process had stopped at 639 of 1,110 when the session paused. A new pass
  runs on the 622 events still marked `cdx failed` or `no rows`
  (`data/history/crawl-retry-2.log`).
- The backfill hashed 41 events before it was stopped; 52 events now carry all six fields
  on every row. It resumes where it left off.

### History coverage report

- New `pipeline/src/history_coverage.py` writes `data/history/coverage.json` and
  `docs/history-coverage.md`. Every count comes from the cached history pages.
- Snapshot at 00:45: 418 of 2,430 events parsed, 68,522 run rows, mean field 146.6 per
  event. The retry pass is still running, so these counts will rise.
- Headline limit: 381 of 418 events end before 2020 and only 34 reach a Saturday on or
  after the 24 July 2021 restart. The panel describes the pre-COVID years, not the 2020s.
- Field size exists for only 398 frame events (the 464 complete captured weeks), so a
  like-for-like size comparison over all 2,430 is not possible.

### Brief v7 re-issued

- The author supplied a new copy of `parkrun-paper-complete-brief-v7.md` (135,480
  bytes). I read all 135,075 characters. The visible change is in section 2: the
  working title is now the fixed title.
- New record in `docs/brief-v7-deltas.md` §1.6: the crawl rule is every capture and every
  address pattern, not the nearest capture of one address. The running crawl does not
  meet it (309 of 2,430 events parsed), so the crawler is widened next.
- Crawl result logged in `STATUS.md`: the archive holds no history page for most events,
  and the live site is behind an Amazon WAF challenge.

## 11 December 2026

### Brief v7 adopted

- The author supplied `parkrun-paper-complete-brief-v7.md`. It now controls;
  `docs/rewrite-brief-v3.md` stays for reference.
- Title fixed: "How weather, daylight, terrain and neighbourhood shape attendance and
  performance at parkrun worldwide across two decades: a secondary open-data analysis"
  (20 words). Now in `src/paper/PaperV3.tsx`.
- Change record `docs/brief-v7-deltas.md`: what changes for the running crawl, which
  rules are replaced, new work by phase, new files, decisions and open author decisions.
- Two gaps against the running crawl, both fixed after it ends: the frame holds active
  events only (v7 1a.1 also wants closed, suspended and relocated events); records carry
  no provenance fields (v7 5d).
- Privacy rule replaced (v7 O): public outputs are aggregates with no minimum cell size,
  and runner-level rows are never released. `PRV-03` and `PRV-05` are marked superseded,
  and `docs/prereg.md` is amended before any model ran.
- v7 requirements added in `qms/requirements-v7.csv` (57 rows; `SEC-` and `DQ-` are new
  areas). Four malformed rows in `qms/requirements-v3.csv` fixed (unquoted commas).

### Design system applied to the draft paper

- One token file, `styles/tokens.css`, scoped to `.p3`, takes the house style 3.2
  first (DINish, Ink, Baby blue, Delft blue, Soft blue, Frame) and the design
  brief's scales where the house style is silent (4–96 px spacing, 14–48 px type,
  12-column 1200 px grid). Mirror: `figures/theme.json`.
- DINish Light to Heavy self-hosted from `public/fonts/dinish/` with `OFL.txt`.
- `styles/paper3.css`: text columns 3–9, margin notes 10–12, sticky rail 1–2,
  booktabs tables, callouts, interactive card, footer band.
- `figures/style.tsx`: one plotting module (plot frame, axes, gridlines, marks,
  diverging and sequential scales, panel letters, direct labels).
- Draft paper rebuilt on the grid at `#/v2`; new one-page design sheet at
  `#/style` with sample figures from the current v1 build, labelled as samples.
- `tools/qa-design.mjs` (npm run qa:design): token lint, theme parity, spacing,
  type, alignment, contrast, figure lint and screenshots at 375, 768, 1280 and
  1600 px. Passes with 0 majors and 0 minors on both routes.
- Quality system: 11 `WEB-` requirements added (WEB-08 to WEB-18), audit
  `AUD-2026-03-design.md` opened with four minor NCRs (004 to 007), design record
  `docs/design-system.md` with the source of every token.

### Phase 1a started: event history backbone

- New module `pipeline/src/history.py`. It reads the frame (`data/census/events.json`), asks the Internet Archive CDX index for each event's history page, replays the newest captures, parses every row (run number, date, finishers, volunteers, first male and female with time) and merges captures by date.
- Names never leave the module: the first finisher is hashed with a local salt (`data/history/.salt`, git-ignored) and only the key is stored.
- Output: `data/history/history.csv` (event, country, date, number, finishers, volunteers, male key, male seconds, female key, female seconds) and `data/history/summary.json`. Six provenance columns were added on 12 December.
- Polite crawl: one request per second per host, six tries with exponential backoff, every response cached on disk, resumable by cache.
- Source audit: `data/history/sources.csv` lists S1 to S36 with status, records, date range, licence and failure.

### Quality system extended for v3

- Saved the author's module `docs/qms-audit-loop.md` and the reusable prompt
  `docs/research-site-audit-prompt.md`.
- Added section 6b to `docs/rewrite-brief-v3.md`, pointing the brief at the
  module and at the existing `qms/`.
- Added `qms/requirements-v3.csv`: 96 requirements across data, sources, privacy,
  analysis, figures, writing, website and reproducibility, each with a clause,
  a verification method, an acceptance criterion and the file that owns it.
- Added QP-19 (variable audit), QP-20 (figures and tables) and QP-21 (writing and
  numbers); bumped REG-05 to 1.1.
- Added R30–R38 to REG-01 (v1.1): cross-event linkage, published geometry, ODbL,
  archive refusal bias, capture quality, ERA5 resolution, missing events,
  simulator over-claim and premature release.
- Added `qms/checks/`: licence, privacy, numbers and traceability checks, each
  mapped to requirement ids and each able to return SKIP before its target
  exists.
- Added `qms/traceability.csv`, `qms/capa-log.csv` and the AUD-2026-02 Phase 1
  audit plan.

### Not yet done

- Phase 1b (every full-results capture), 1c (course rebuild from KML), 1d (ERA5 for every Saturday in history), 1e (place and network), 1f (winners), 1g (COVID dates).
- Phases 2 to 6: variables, analysis, figures, text, site.
- `research_board_request.md`, PDF export, `referee_response.md`.
