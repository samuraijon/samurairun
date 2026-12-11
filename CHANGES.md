# Changes: paper v2

Log of this pass. The brief is `docs/prereg.md` for the questions and rules fixed before analysis.

## 11 December 2026

### Phase 1a started: event history backbone

- New module `pipeline/src/history.py`. It reads the frame (`data/census/events.json`), asks the Internet Archive CDX index for each event's history page, replays the newest captures, parses every row (run number, date, finishers, volunteers, first male and female with time) and merges captures by date.
- Names never leave the module: the first finisher is hashed with a local salt (`data/history/.salt`, git-ignored) and only the key is stored.
- Output: `data/history/history.csv` (event, country, date, number, finishers, volunteers, male key, male seconds, female key, female seconds) and `data/history/summary.json`.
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
