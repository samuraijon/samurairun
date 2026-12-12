# Paper scope: a 2004-2019 analysis panel with a descriptive post-2021 section

Decided 12 December 2026, after the history coverage report and before any model ran.
Recorded here, in `docs/prereg.md` and in `CHANGES.md`. The title is not changed until
coverage is final.

## Decision

- The tested analysis panel is **2004 to 2019**.
- **2021 onwards is descriptive.** It describes the restart, field size against a 2019
  baseline, and what the archive still covers. It carries no tested effect and no national
  claim.
- No event-date from the suspension (March 2020 to July 2021) enters a test as a zero.
- 2020 is in neither part: parkrun did not hold regular Saturdays in the UK, Ireland,
  Australia and most other countries for most of that year.

## Why

1. **Right-censoring.** An archived history page ends at its capture date. Most parsed
   events end before 2020 and only a minority reach the 24 July 2021 restart, so a test
   inside 2021-2026 would use a small, self-selected set of events. Counts are in
   `docs/history-coverage.md`.
2. **Launches peaked in 2011-2015**, inside the panel. Event-age controls and the RQ8
   new-neighbour design need a launch date inside the window; a launch after 2019 cannot be
   a treatment for a 2004-2019 outcome.
3. **The questions do not need the 2020s.** Weather, daylight, terrain, place, cancellation,
   concentration and trend are all answerable inside 2004-2019. A 2021+ test would add
   selection, not evidence.

## What each question does

| Question | Status in this paper |
|---|---|
| RQ1 weather and attendance | Tested, 2004-2019 |
| RQ2 unrecorded Saturdays and weather extremes | Tested, 2004-2019; a Saturday with no row is never called a cancellation |
| RQ3 weather and speed | Tested, 2004-2019 |
| RQ4 terrain | Tested, 2004-2019 |
| RQ5 light and season | Tested, 2004-2019 |
| RQ6 who turns up | Tested, 2004-2019 |
| RQ7 what matters most | Tested, 2004-2019 |
| RQ8 new-neighbour effect | Tested, 2004-2019; launches inside the panel are the treatment dates |
| RQ9 COVID recovery | **Descriptive only** |
| RQ10 winning concentration | Tested, 2004-2019 |
| RQ11 getting slower | Tested, 2004-2019 (year effects end at 2019) |
| RQ12 place and prediction | Tested, 2004-2019; labelled hypothesis-generating |

## What the post-2021 section contains

- Restart dates by country, from parkrun's own notices and archived pages, not assumed.
- Field size in 2021-2026 against the same events' 2019 mean, shown as a curve with the
  event count behind each point.
- Which events the archive covers after the restart, so a reader can see the selection.
- A short statement that these are descriptions of covered events, not a national recovery
  estimate.

## What would change this decision

- Readable full-results pages from 2021 onwards for a large share of the frame, from a
  source that is not blocked. The Phase 1b sweep and `docs/results-coverage.md` measure
  this: today the readable 2021+ pages come from a minority of events.
- A data request to parkrun that returns the full results archive.
- Either would be a scope change, dated and logged, not a silent extension.

## Effect on the title

The fixed title says "across two decades". 2004-2019 is sixteen years, and the descriptive
section reaches 2026, so the title stays as written until coverage is final. Changing it is
an author decision.
