# Field audit

**Artefact:** `data/census/fields.json` (published), built by
`pipeline/src/audit_fields.py`.

The audit lists every column in `data/census/event-weeks.json` plus the frame
fields, with its source, coverage across the 419 captured weeks, and a 20-bin
distribution for numeric columns with at least 30 values. It is mechanical: it
records what the scrape, the weather join and the solar computation produced,
including columns that came back empty.

## What the scrape yields

| Group | Fields | Example columns |
|---|---|---|
| Results page | 17 | field size, mean/median time, p10–p90 times, time SD, male and female share, first-timer share, PB share, median age grade, age-band shares |
| Weather (ERA5) | 16 | temperature, apparent temperature, dew point, wet bulb, humidity, rain, 7-day rain, wind, gust, cloud, snow, wind direction |
| Solar (computed) | 6 | sunrise, sunset, daylight, sunshine, sun elevation, sun azimuth |
| Volunteers | 2 | volunteers, volunteers per finisher |
| Derived | 1 | p10–p90 spread |
| Frame | 11 | event, name, country, coordinates, date, month, ISO week |
| Flags | 2 | complete week, weather missing |

55 fields in total. The weather and solar block is joined for 419 of 419 weeks
(39.1%); the results block covers all 419.

## Blanks

`shortwave_wm2`, `vapour_pressure_deficit_kpa` and `soil_moisture_0_7cm` are
empty in this build. Volunteers cover 7 weeks. `sunshine_hours` covers 148
weeks. These are published as blanks, not zeroes.

## What enters the rank-correlation figure

27 measured columns: 13 from the results page, 11 weather variables and 3 solar
variables. Left out on purpose:

- **identifiers and dates** — `event`, `country`, `lat`, `lon`, `date`, `month`,
  `iso_week`, `year` are not measurements;
- **exact copies** — median time in seconds is the minute column times 60, and
  `precipitation_mm` equals `rain_mm`;
- **mirrors** — female share is one minus male share;
- **circular angles** — a rank correlation over sun azimuth has no meaning
  across 0–360 degrees.

Near-copies inside the matrix are still visible and expected: temperature,
apparent temperature, wet-bulb temperature and dew point agree at ρ 0.98–0.99,
and wind with gust at 0.95. They show redundancy, not separate findings.

## Rules

- No name, barcode or individual row is audited or published.
- `n` is the number of captured weeks with a value, not the number of events.
- A histogram spans the 1st–99th percentile, so one outlier cannot flatten it.
