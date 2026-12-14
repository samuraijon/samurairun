# Crawl ledger, crawl logs and finisher-count flags

Generated 2026-12-14T19:34:19Z by `pipeline/src/crawl_ledger.py` from the cache on disk.
No request was made to build it, so it is safe to run while a crawl runs.

## Files

| File | One row per | What it holds |
| --- | --- | --- |
| `data/crawl_ledger/ledger.csv` | event and address pattern | newest capture, last run, found, new, parsed, failed, not attempted |
| `data/crawl_ledger/conflicts.csv` | event-date with disagreeing counts | both counts, both sources, the evidence, the run that found it |
| `data/crawl_ledger/summary.json` | run | totals, status counts, limits |
| `logs/crawl_YYYY-MM-DD.md` | crawl day | new captures, new weeks, merges, conflicts, failures, rate |

## How a record is counted

- A capture is named by `source_url` plus `capture_timestamp`, as v7 5d asks.
- A Saturday is named by the parsed event number and date.
- `found` counts the distinct captures the CDX index held for that pattern.
- `new` counts the captures recorded on the last run. This is the first ledger,
  so it equals `found`; a later run will count only what is new.
- `parsed` counts pages the parser kept; `failed` counts pages it read but could not
  use; `not_attempted` counts addresses found but not replayed.

## What the finisher flags show

- Flags: 26 event-dates.
- By evidence: {"rows short of markers": 26}.
- By kind: {"history vs full results": 26}.
- Saturdays found through more than one full-results page that agreed: 3.

`two history captures` means the history merge found two different finisher counts for one
Saturday. The newer capture kept its row; the older count is listed, not dropped.

`rows short of markers` means the page held more table rows than the parser kept.
`src.harvest.parse_page` skips a row with no time or no position, so the parsed count
can sit below the finisher cell of the history page. That is a parser shortfall. It is
still flagged, because the week's finisher count is short. Each flag names its evidence
so a reader never confuses the two.

## Limits

- The history cache keeps only the newest row per date. A disagreement between two history captures is recorded from 14 December 2026 onwards; records written earlier kept no count for the older capture, so their disagreements cannot be recovered.
- This is the first ledger, so new equals found; a later run counts only captures added after it.
- Most history records have no updated field; their last run comes from the file time.
- The cache stores no request times, so the rate is the configured one.
- A parsed full-results page can hold fewer rows than the page's own marker count.
