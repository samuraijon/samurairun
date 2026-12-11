# Changes: paper v2

Log of this pass. The brief is `docs/prereg.md` for the questions and rules fixed before analysis.

## 11 December 2026

### Phase 1a started: event history backbone

- New module `pipeline/src/history.py`. It reads the frame (`data/census/events.json`), asks the Internet Archive CDX index for each event's history page, replays the newest captures, parses every row (run number, date, finishers, volunteers, first male and female with time) and merges captures by date.
- Names never leave the module: the first finisher is hashed with a local salt (`data/history/.salt`, git-ignored) and only the key is stored.
- Output: `data/history/history.csv` (event, country, date, number, finishers, volunteers, male key, male seconds, female key, female seconds) and `data/history/summary.json`.
- Polite crawl: one request per second per host, six tries with exponential backoff, every response cached on disk, resumable by cache.
- Source audit: `data/history/sources.csv` lists S1 to S36 with status, records, date range, licence and failure.

### Not yet done

- Phase 1b (every full-results capture), 1c (course rebuild from KML), 1d (ERA5 for every Saturday in history), 1e (place and network), 1f (winners), 1g (COVID dates).
- Phases 2 to 6: variables, analysis, figures, text, site.
- `research_board_request.md`, PDF export, `referee_response.md`.
