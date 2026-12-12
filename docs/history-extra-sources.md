# Memento and Common Crawl search for history pages

Run 12 December 2026, after the history retry pass ended. The question: do indexes
other than the Internet Archive CDX hold readable event history pages, especially
from 2020 onwards?

## What was asked, and where

| Source | Endpoint | What it returns |
|---|---|---|
| Memento | `memgator.cs.odu.edu/timemap/json/<address>` (public MemGator) | Mementos from the UK Web Archive, Archive-It, Arquivo.pt, the national libraries and others |
| Common Crawl | `index.commoncrawl.org/<collection>-index` | WARC records for the exact address, read by byte range from `data.commoncrawl.org` |
| archive.today | `archive.ph/newest/<address>` | Probed only: the answer is a CAPTCHA page, so the source is recorded as blocked |

The address asked for is the event history page, `https://<domain>/<slug>/results/eventhistory/`.
`pipeline/src/history_extra.py` does the work and writes
`data/history/extra-memento.json` and `data/history/extra-cc.json`.

## Method

- The sample is the events that still had no parsed history after the retry pass:
  1,847 events. A seeded random sample of 300 was asked of Memento, and 60 of
  Common Crawl, because the second pass must not hold up the rest of Phase 1a.
- Every memento from 2020 onwards was replayed. A replay that returns HTTP 451
  (UK Web Archive legal block) or 403 is recorded as blocked, not as an empty archive.
- A parsed page only adds dates the cache does not already hold, so an Internet
  Archive row is never overwritten. Provenance is written per row exactly as in the
  main crawl.

## Memento result

| Measure | Count |
|---|---:|
| Events asked | 300 |
| Events with any memento | 54 |
| Events with a 2020-or-later memento | 48 |
| Mementos in total | 224 |
| Mementos from 2020 or later | 80 |
| Mementos from the UK Web Archive | 224 (all) |
| Mementos from any other archive | 0 |
| Replays tried | 80 |
| Replays that parsed | 0 |
| Replays blocked with HTTP 451 | 80 |
| Run rows added to the panel | 0 |

Every Memento hit is a UK Web Archive capture, and every one of them answers
**HTTP 451 Unavailable For Legal Reasons**. The captures are real and the dates are
genuine (2020-04 to 2022-10 for Bushy, for example), but no page can be read or parsed.
Memento therefore adds evidence of preservation, not a single week of data.

## Common Crawl result

| Measure | Count |
|---|---:|
| Events asked | 60 |
| Collections asked per event | 3 (newest since 2020) |
| Events with a capture of the history page | 0 |
| Pages parsed | 0 |

The index answered for the tested addresses with `No Captures found`. The domain-level
query (`parkrun.org.uk`, `matchType=domain`) times out with 504 and indexes mainly
`robots.txt`. Common Crawl does not hold parkrun result pages at the depth this study
needs.

## What this changes

- Nothing in the panel: 0 rows were added, so the coverage report is unchanged by this pass.
- The gap of about 1,847 unparsed events is now an access gap, not only an Internet
  Archive gap. The UK Web Archive preserves many of these pages and refuses to serve them;
  Common Crawl does not have them.
- The next realistic routes are a data request to parkrun, or a stated sample with the gap
  reported. A second crawl of the same indexes will not close it.

## Reproduce

```
PYTHONPATH=pipeline python3 -m src.history_extra --source memento --sample 300 --seed 12 \
  --write-cache --out data/history/extra-memento.json
PYTHONPATH=pipeline python3 -m src.history_extra --source commoncrawl --sample 60 --seed 12 \
  --collections 3 --out data/history/extra-cc.json
```

Both run at one request a second. Remove `--sample` to ask every event with no rows.
