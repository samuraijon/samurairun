# Not-held weeks and weather

Parkrun results pages show only weeks that happened. A cancellation leaves a
gap. This layer records those gaps, but keeps them separate from confirmed
cancellations.

## What is counted

The event-history page has one row for each held event. The extractor takes the
first and last held date for each event, builds every Saturday in that range,
and marks a Saturday with no row as **not-held**. A not-held week can be a
cancellation, a holiday, a venue problem or another local decision. The page
does not give the reason.

- Not-held is **not** zero attendance.
- Not-held is **not** automatically a cancellation.
- The global COVID-19 suspension, 21 March 2020 to 24 July 2021, is separate
  and excluded from the weather comparison.
- Weeks with a held event but no usable results capture stay in the held group;
  they are not converted to cancellations.

## Coverage

| Measure | Count |
|---|---:|
| Events with a usable event-history page | 75 |
| Held Saturdays on those pages | 18,424 |
| Not-held Saturdays | 864 |
| Share of Saturdays not held | 4.5% |
| COVID-suspension Saturdays (excluded) | 1,107 |
| Not-held Saturdays with weather | 864 |

These are 75 events, not the 360 events in the results census. The event-history
page is archived less often, and most captures predate the 2025 weeks. This
layer therefore describes older histories; it does not fill the 2025 gaps.

## Weather comparison

Daily NASA POWER (MERRA-2) reanalysis at each event coordinate is joined to the
same event-years. Held and not-held Saturdays are compared within those events.

| Measure | Held (weather-joined) | Not held |
|---|---:|---:|
| Mean temperature (°C) | 12.58 | 10.98 |
| Mean precipitation (mm) | 2.47 | 4.25 |
| Mean wind (km/h) | 17.74 | 18.96 |
| Rain ≥ 1 mm | 42.8% | 50.7% |
| Rain ≥ 5 mm | 15.7% | 21.4% |
| Wind ≥ 30 km/h | 8.6% | 13.7% |
| Freezing or below | 1.4% | 7.2% |
| 25 °C or above | 3.9% | 5.7% |

The direction is consistent with weather and season: not-held Saturdays are
wetter, colder and windier, and December–February have the most not-held weeks.
That is an association. It does not prove that weather caused any decision, and
the archive page gives no reason.

| Month | Not held | Saturdays | Rate |
|---|---:|---:|---:|
| January | 126 | 1,787 | 7.1% |
| February | 95 | 1,501 | 6.3% |
| March | 78 | 1,605 | 4.9% |
| April | 65 | 1,493 | 4.4% |
| May | 46 | 1,517 | 3.0% |
| June | 54 | 1,513 | 3.6% |
| July | 48 | 1,572 | 3.1% |
| August | 50 | 1,645 | 3.0% |
| September | 52 | 1,552 | 3.4% |
| October | 39 | 1,659 | 2.4% |
| November | 72 | 1,659 | 4.3% |
| December | 139 | 1,785 | 7.8% |

## Reproduce

```bash
PYTHONPATH=pipeline python3 -m src.not_held
node tools/qa-not-held.mjs
```

Weather is cached under `data/census/notheld-nasa/` (git-ignored). The published
artefact is `data/census/not-held.json`. NASA POWER is a reanalysis product, not
a measurement at the park; cite NASA POWER / MERRA-2 when reused.

## Limits

- Only 75 events have event-history coverage; the 360-event census is larger.
- Coverage is historical and uneven by country and year.
- A not-held Saturday has no reason label. Do not describe the 864 as confirmed
  weather cancellations.
- A missing history row can also mean the page omitted a week. The method trusts
  the page's own held-event record.
- Weather is daily, not the 09:00 start window used in the event-week panel.
