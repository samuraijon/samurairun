# Volunteer counts

The census now carries volunteer roles beside finishers, but only where the
archive can support the number.

## Why the results page is not enough

The archived results page lists finishers and clubs. It does not list the
volunteer team or a volunteer count. The count is on the **event-history** page:
one row per week with event number, date, finishers and volunteers.

The event-history page is archived less often than the results page. Most
captures in this pass are older than the 2024–2026 weeks that dominate the
census. This is an archive limitation, not a parsing choice.

## Method

`pipeline/src/volunteers.py` asks the Internet Archive CDX index for the latest
event-history capture of each event that contributes a published week. It
parses two page generations:

- current pages: numeric `data-parkrun`, `data-date`, `data-finishers` and
  `data-volunteers` attributes;
- pages before 2018: the first four cells of the `#results` table.

A row is joined to the census only when the event and date match and the
finisher total agrees within 2%. Volunteers are **roles filled**, not unique
people. Names are never read or stored.

Reproduce with:

```
PYTHONPATH=pipeline python3 -m src.volunteers --workers 4
PYTHONPATH=pipeline python3 -m src.census_panel
```

The per-event cache is git-ignored. `data/census/volunteers.json` holds the
matched weekly counts and event-level history totals.
`data/census/volunteers-summary.json` is the publishable summary.

## Coverage

| Measure | Count |
|---|---:|
| Published event-weeks | 419 |
| Weeks with a volunteer count | 7 |
| Share of published weeks | 1.7% |
| Events with an archived event-history capture | 75 of 360 |
| Volunteer roles on those history pages | 333,396 |

The seven matched weeks and their roles are:

| Event | Date | Finishers | Volunteers |
|---|---|---:|---:|
| Alexandra | 2019-11-16 | 46 | 19 |
| Brueton | 2013-12-14 | 177 | 29 |
| Haldon Forest | 2025-06-14 | 145 | 30 |
| Ryan Bonaminio | 2025-01-18 | 23 | 4 |
| Salmon Creek Trail | 2024-09-28 | 29 | 6 |
| Three Rivers Heritage Trail | 2025-06-28 | 10 | 4 |
| Watergrove | 2016-11-26 | 59 | 12 |

The other published weeks have `volunteers = null`. They are **not** estimated
from finishers, field size or a typical ratio.

## What the event-level total means

For 75 events, the archived history page gives a total across all weeks on that
page, for example 7,626 roles at Aberystwyth from 2012 to 2024. This total is
not a census-window total and is not comparable across events with different
history lengths. It is published as `history_volunteer_roles`, with the first
and last dates, and is not used in the model.

## Limits

- A missing weekly count means no archived event-history page matched the week,
  not that the event had no volunteers.
- Event-history captures can predate the census week. A 2022 capture cannot
  supply a 2025 count.
- The event-level total covers the page's own history, which may start in 2012
  and end before 2026.
- No volunteer names, roles by person, or barcodes are stored or published.
- The layer does not use live parkrun requests.
