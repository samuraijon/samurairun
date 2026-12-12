# Pre-registration: parkrun census paper v3

Written 11 December 2026, before the history analysis ran. Direction, estimand and test for every question. Any change after this date is recorded in CHANGES.md and reported as a change, not folded in.

## Unit and design

- Event-date row: one event, one Saturday, from the archived event history page.
- Within-event: same event, different Saturdays. Weather and light are tested here only.
- Between-event: different events. Course, place and composition are tested here only.
- All effects standardised. Cluster bootstrap by event, 95% intervals. Benjamini-Hochberg within each family.

## Scope

Amended 12 December 2026, after the coverage report and before any model ran.

- The analysis panel is **2004 to 2019**. Every tested question is answered inside that window.
- 2021 onwards is a **descriptive section**: restart, field size against a 2019 baseline, and
  which events the archive still covers. It carries no tested effect and no national claim.
- Reason: the archived history pages are right-censored. Most parsed events end before 2020,
  and only a minority reach the 24 July 2021 restart. Launch dates peak in 2011-2015, inside the
  window, so event-age and new-neighbour designs keep their treatment dates.
- This changes the year range of RQ9 and RQ11 only. RQ1 to RQ8, RQ10 and RQ12 keep their
  estimands. The change is logged in CHANGES.md and is not folded into an earlier text.
- The title is not changed until coverage is final.

## Core questions

| # | Question | Hypothesis | Estimand | Test |
|---|---|---|---|---|
| RQ1 | Does weather keep people home? | Finishers fall when the day is colder, wetter, windier or hotter than the event's own seasonal norm | Change in log finishers per 1 SD of within-event weather | Mundlak within/between model, season spline, event and country effects |
| RQ2 | Which Saturdays are unrecorded, and does weather explain them? | Unrecorded Saturdays cluster in snow, ice, high wind and extreme heat | Share of unrecorded Saturdays by weather extreme | Logistic model with event effects, thresholds at 5% and 20%; a Saturday with no row is called unrecorded, never a cancellation, because the page gives no reason. Renamed 12 December 2026 from "What weather cancels parkrun?". |
| RQ3 | Does weather change speed? | Winning and median times rise above about 12-15 C and with wind, U-shaped in temperature | Seconds per 1 SD, spline curve | Within-event model on winners and on sampled medians |
| RQ4 | Does terrain cost time? | Slower medians and winners on hillier and twistier courses | Seconds per m/km climb and per corner/km | Between-event model, composition and field size controlled |
| RQ5 | Do light and season matter? | New Year peak, winter trough, latitude gradient, clock-change step | Finishers by week; step at DST | Season curves by latitude band; regression discontinuity at clock change |
| RQ6 | Who turns up, and where? | More deprived areas have smaller fields and lower female and first-timer shares | Share and count by within-country deprivation decile | Between-event model with country effects |
| RQ7 | What matters most? | Composition explains more of median time than all uncontrollable factors together; between-event variance dominates | Variance shares; partial R2 by family | Mixed null model and partial R2 with bootstrap |

## Network questions

| # | Question | Hypothesis | Design |
|---|---|---|---|
| RQ8 | Do new events cannibalise neighbours? | Attendance falls after a new event opens within 5-10 km | Staggered difference-in-differences, event study -26 to +104 weeks |
| RQ9 | How did parkrun recover from COVID? | Described only in this paper: slower recovery in deprived areas and later-restart countries is a hypothesis for later work | Recovery curve per event against a 2019 baseline, shown as a description; the analysis panel ends in 2019 (scope, 12 December 2026), so post-2021 material is not a tested effect |
| RQ10 | How concentrated is winning? | Few runners take most first finishes; concentration falls with field size | History winners, salted keys, collision rate reported as an upper bound |
| RQ11 | Is parkrun getting slower? | Median and winning times drift up as participation broadens | Year effects with event fixed effects, 2004-2019 |

## Exploratory

RQ12. Which place characteristics (census, health, income, safety, green space, transport, climate, altitude, course) best predict attendance, composition and speed? Spatially blocked cross-validation, gradient boosting with SHAP, variable clusters at |rho| 0.7, bootstrap stability. Labels every result hypothesis-generating.

Named checks, reported whatever the result:

| # | Check |
|---|---|
| a | Area physical inactivity and obesity (S22) against finishers per 1,000 residents |
| b | Altitude (S28) against winning time |
| c | Cafe distance and open-by-finish-time (S37) against finishers, returning-runner share and volunteers |
| d | Playground nearby against share under 11 |
| e | University nearby against first-timer share and a summer dip |
| f | Transit departures before the start against finishers per capita in low car-ownership areas |
| g | Beach or sand courses against heat sensitivity |
| h | Crime rate against female share |

## Rules fixed in advance

- Course band: drawn length times laps between 4.5 and 5.5 km; start within 300 m of the event point; no gap above 50 m after resampling; resample to 10 m before any measure.
- Course cross-validation: Google My Maps route against OSM route. Agree if Hausdorff distance is at most 30 m and length differs by at most 3%. Report courses from Google only, OSM only, and both.
- Multiplicity: Benjamini-Hochberg within each family of questions. Effect sizes with 95% cluster-bootstrap intervals by event. Never a p-value alone.
- Validation agreement: TOST with margins fixed in advance, plus or minus 30 s for average finish time and plus or minus 5% for average finishers, and Bland-Altman limits of agreement.
- COVID cohorts: pre-COVID, launched during suspension, launched after restart. Run every analysis on all events, then within each cohort, and with baselines of at least 1, 13 and 26 pre-COVID Saturdays. Report all versions side by side.
- Corners: heading change above 45 degrees within 30 m after a 3-point smooth; sensitivity at 30 and 60 degrees.
- Published cells carry no minimum cell size. Public outputs are event-, event-date-,
  area- or group-level aggregates; runner-level rows, hashes and identifiers are never
  published (v7 section O, which replaces the earlier k >= 10 rule). Amended 11 December
  2026, before any model ran; the earlier rule is kept in the change record.
- Age grade is never an explanatory variable.
- A not-held Saturday is not called a cancellation without a notice.
