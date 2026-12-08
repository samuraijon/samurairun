# Other web archives pass

The primary census asks the Internet Archive CDX index. 317 events ended with a
terminal `unavailable` verdict. This pass asks a wider set of public Memento
archives for those same events, and records what each one holds.

## Method

`pipeline/src/other_archives.py` runs a local
[MemGator](https://github.com/oduwsdl/MemGator) aggregator against the exact
results index:

```
https://<country-domain>/<slug>/results/
```

MemGator fans the query out to Archive-It, Arquivo.pt, the Australian Web
Archive, BAnQ, Bibliotheca Alexandrina, the Icelandic Web Archive, Library and
Archives Canada, the Library of Congress, the National Diet Library of Japan,
the National Library of Israel, the National Records of Scotland, the New
Zealand Web Archive, Perma.cc, Stanford, The National Archives (UK), the UK Web
Archive, archive.today and the Internet Archive.

The script records every memento with its host and timestamp. It then replays
the latest memento from each non-Internet-Archive source and records the HTTP
status. A source is **usable** only when the replay returns 200 with content.
Captures that return 401, 403 or 451 are real captures but cannot enter the
census; a 451 is a legal block, not an empty archive.

Reproduce with:

```
memgator --version                     # 1.0-rc9 used here
PYTHONPATH=pipeline python3 -m src.other_archives --workers 4 --memgator /path/to/memgator
PYTHONPATH=pipeline python3 -m src.other_archives --verify-only --workers 8 --memgator /path/to/memgator
```

The full scan and per-memento statuses are in `data/census/other-archives.json`.
A small summary and the readable weeks are published to the Data page.

## Result

| Measure | Count |
|---|---:|
| Events queried | 317 |
| Any capture, including the Internet Archive | 177 |
| Capture outside the Internet Archive | 176 |
| UK Web Archive captures | 1,704 |
| Internet Archive captures found by the wider query | 35 |
| Arquivo.pt captures | 2 |
| Non-IA captures that replay with content | 2 |
| Non-IA captures blocked (401/403/451) | 176 events |

The UK Web Archive dominates the result. Its captures are genuine, but every
tested replay answers **HTTP 451 Unavailable For Legal Reasons**. The
Internet Archive capture tested in this pass is parkrun's own 403 "please don't
scrape" page, so a capture count is not a usable week.

## Readable recoveries

Two Arquivo.pt captures replay the latest results page and parse with the
existing harvester:

| Event | Week | Finishers | Capture |
|---|---|---:|---|
| Fulham Palace | 2022-01-29 | 408 | `20220713095234` |
| Hackney Marshes | 2022-07-09 | 295 | `20220713095312` |

These 703 finishers are in `data/census/other-archive-weeks.json`, with the
median, quantiles, sex shares and age bands computed from the same parser as
the main census. They are **not pooled** in the 419-week release: that release
is frozen, and adding weeks would change its totals, figures and model. They are
an explicit recovery table and a route into a future release.

## What this does not establish

- A UK Web Archive capture is not a usable page. The 1,704 captures are
  evidence of preservation, not of readable results.
- A 451 is not a `no captures` verdict. It is a refusal to serve the capture.
- A wider query does not make the archive representative. The readable
  recoveries are two London events in 2022, not a correction to the sampling
  frame.
- The scan does not contact parkrun. It only asks archive indexes and replays
  archive URLs.

## Sources still blocked

Earlier manual checks also found these endpoints unusable from this workspace:

| Source | Response |
|---|---|
| Australian Web Archive | bot challenge |
| New Zealand Web Archive | bot challenge |
| UK Government Web Archive | 405 human verification |
| Library of Congress | Cloudflare 403 |
| Common Crawl | no parkrun result pages in tested collections; index timeouts |
| archive.today | 404 for the tested parkrun result URLs |
| UK Web Archive prefix search | HTTP 403 |
| Arquivo.pt (CDX search) | empty for tested prefixes; replay works for two captures |

These are access results, not archive verdicts. They are recorded so a later
pass does not mistake a block for an empty archive.
