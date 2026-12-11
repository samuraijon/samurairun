# v2 status check

Verified 11 December 2026, 17:05, against `docs/rewrite-brief-v2.md`.

**Verdict: not complete.** One phase is partly running; no phase has passed its acceptance check.

## Deliverables in section 9

| Deliverable | Status | Evidence |
|---|---|---|
| sources.csv | done | 36 rows, S1 to S36, status and licence on each |
| phase1_report.md | missing | no file |
| history table | partial | `data/history/history.csv` holds 237 rows from 1 event (an early test); the real crawl has 46 of 2,430 events cached, 14 parsed, 2,921 rows so far |
| results_weeks.parquet | missing | no file |
| courses.parquet and CSV copy | missing | no file |
| variables.csv | missing | no file |
| prereg.md | done | `docs/prereg.md`, dated before the analysis |
| results.json | missing | no file |
| figures/manifest.csv | missing | no file |
| interactive JSON bundles | missing | no file |
| rewritten site with new title | missing | live site still carries the v1 title "prediction of global participation" |
| PDF export | missing | no PDF in the build |
| referee_response.md | missing | no file |
| research_board_request.md | missing | no file |
| CHANGES.md | done | log of this pass |

## Phase acceptance checks

| Phase | Check | Status |
|---|---|---|
| 1 | Coverage funnel by country | not produced |
| 1 | History completeness by country | not produced |
| 1 | Validation ratios (published totals, parser agreement, ERA5, courses) | not produced |
| 1 | Privacy scan of every output | not run |
| 2 | variables.csv with roles and coverage | not started |
| 3 | Descriptives and validation plots | not started |
| 4 | RQ1 to RQ11 models and RQ12 variable soup | not started |
| 5 | 12 main figures, 12 supporting, 8 interactives | not started |
| 6 | Word budget 6,000 to 7,500 | current paper is about 16,000 words |
| 6 | Every number from results.json | no results.json |
| 6 | No simulated data, privacy scan on the site build | not checked on a new build |

## What does work

- The history parser reads both page generations and returns real rows: Aberdeen 237 Saturdays, Ally Pally 282, the rest of the 14 parsed events similar.
- First finisher names leave only as 16-character salted keys; the salt is git-ignored. A sample check found no plain name in the CSV.
- The crawl is polite, cached and resumable. It is running as PID 8519 and writes `data/history/crawl.log`.

## Current crawl numbers

- Frame: 2,430 events.
- Cached: 46.
- Parsed: 14.
- Rows: 2,921 Saturdays.
- Rate: about 0.3 events a second, so about 2 hours for the frame.

## Blocking gaps, in order

1. Finish Phase 1a, then write `phase1_report.md` with the funnel and completeness.
2. Phase 1b to 1g: full results, courses, ERA5 for every Saturday, place and network, winners, COVID dates.
3. Phases 2 to 6.

The paper, the site and the PDF cannot be rewritten before the panel exists, because the brief requires every number to come from `results.json` and forbids simulated values.
