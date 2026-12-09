# Samurai Run — data dictionary

**Status:** v1.0 outline. The column set below is the contract between the
pipeline (`pipeline/`) and the site (`src/`). Units, permitted ranges and
derivation rules are part of the contract, not implementation detail.

Two rules govern every table:

1. **No individual identifiers** leave the analysis environment. The export
   stage suppresses any cell below the stated k-threshold.
2. **Every derived column has one definition.** If two parts of the programme
   compute "climb density" differently, the programme has two datasets.

---

## 1. `event`

One row per physical event location.

| Column | Type | Unit | Definition / rule |
|---|---|---|---|
| `event_id` | string | — | Stable surrogate key. Never a parkrun barcode or URL slug. |
| `name`, `city`, `country` | string | — | Display metadata. Composite in the demo corpus. |
| `lat`, `lon` | float | WGS84 | Start/finish point. Required for the weather join. |
| `founded` | year | — | First held event. Drives the growth ramp. |
| `surface_class` | category | — | Length-weighted majority of OSM `surface`/`highway` tags: `tarmac`, `gravel`, `grass`, `mixed`, `trail`. |
| `topology` | category | — | `single loop`, `multi-lap`, `out-and-back`, `point-to-point`, derived from geometry (Section 2). |
| `laps` | integer | 1–5 | Number of times the course polygon is traversed. |
| `length_km` | float | km | Should be 5.00 ± 0.05; deviations are flagged, not silently accepted. |
| `park_area_ha` | float | ha | Green-space polygon area containing the course. |
| `catchment_pop` | integer | persons | Population within 3 km (primary); 1 km and 5 km as sensitivity. |

## 2. `course_metrics`

Derived once per course, frozen before outcome analysis.

| Column | Type | Unit | Definition |
|---|---|---|---|
| `path_length_m` | float | m | Sum of segment lengths along the ordered GPX/GeoJSON trace. |
| `net_displacement_m` | float | m | Straight-line distance from first to last point. |
| `straightness` | float | 0–1 | `net_displacement / path_length`. Near 0 for out-and-back, near 1 for point-to-point. |
| `sinuosity` | float | ≥1 | `path_length / straight_line_extent`. Reciprocal of straightness when the course returns to its start. |
| `corners` | integer | count | Bearing changes exceeding 30°, after smoothing turns shorter than 10 m. |
| `climb_per_km` | float | m/km | Total ascent above a 2 m hysteresis threshold, divided by length. The threshold is stated because it changes the number. |
| `max_grade` | float | % | 95th percentile of segment gradient, to avoid single-point DEM spikes. |
| `surface_factor` | float | 0–1 | Ordinal resistance: tarmac 0, gravel 0.35, mixed 0.5, grass 0.75, trail 1. |
| `cds` | float | 0–100 | Weighted z-composite of the six components above; weights pre-registered at 0.30 / 0.22 / 0.16 / 0.14 / 0.12 / 0.06. |

## 3. `event_week`

The analysis unit. One row per event per held Saturday.

| Column | Type | Unit | Definition |
|---|---|---|---|
| `event_id`, `date` | key | — | Composite primary key. |
| `event_number` | integer | — | Sequential count of held events. Handles cancellations without imputing weeks. |
| `finishers` | integer | persons | Primary attendance outcome. |
| `volunteers` | integer | occasions | Volunteer roles filled, from the archived event-history page for that date. Blank when no archived history page exists or its finisher total does not agree within 2%. Roles, not unique people. |
| `first_timers` | integer | persons | First appearances at that event. |
| `mean_time_s` | float | s | Mean finish time. |
| `p10_time_s`, `p90_time_s` | float | s | Deciles of the finish-time distribution. |
| `mean_age_grade` | float | % | Mean age-graded score, where available. |

## 4. `not_held_week`

A Saturday inside an event's archived history with no held-event row. It is a
state, not an outcome, and not automatically a cancellation.

| Column | Type | Unit | Definition |
|---|---|---|---|
| `event`, `name` | key / string | — | Event slug and display name. |
| `date` | date | — | Saturday with no held event on the archived history page. |
| `state` | category | — | `not-held`. The page gives no reason, so no cancellation or weather label is assigned. |
| `temperature_c` | float | °C | Daily mean from NASA POWER / MERRA-2 at the event coordinate; blank if no join. |
| `precipitation_mm` | float | mm | Daily total from the same source; blank if no join. |
| `wind_kmh` | float | km/h | Daily 10 m wind speed from the same source; blank if no join. |

The COVID-19 suspension, 21 March 2020 to 24 July 2021, is stored as
`suspension`, not `not-held`, and is excluded from the weather comparison.

## 5. `weather`

Joined from ERA5/ERA5-Land at the event coordinate, sampled to the start window
(08:30–10:30 local by default). This table does not hold the not-held audit
weather; that uses daily NASA POWER / MERRA-2.

| Column | Type | Unit | Definition |
|---|---|---|---|
| `temp_c` | float | °C | Mean 2 m temperature in the window. |
| `apparent_c` | float | °C | Steadman apparent temperature. |
| `precip_mm` | float | mm | Precipitation in the window. |
| `rain_7d_mm` | float | mm | Total precipitation in the preceding seven days. |
| `wind_kmh` | float | km/h | Mean 10 m wind speed. |
| `humidity_pct` | float | % | Mean relative humidity. |
| `temp_anom_7d` | float | °C | Departure from the 1991–2020 weekly normal. |
| `snow_depth_m` | float | m | Snow depth at the grid cell. |

## 6. `catchment`

Small-area joins (ONS LSOA/Output Area, ABS SA2, US tract), area-weighted to a
3 km buffer around the start.

| Column | Type | Unit | Definition |
|---|---|---|---|
| `imd_decile` | integer | 1–10 | Population-weighted Index of Multiple Deprivation decile; 10 = least deprived. |
| `median_age` | float | years | Area-weighted median age. |
| `share_female` | float | % | Share of residents recorded female. |
| `urban_share` | float | 0–1 | Built-up land share. |
| `car_ownership` | float | % | Households with at least one car. |
| `woodland_share`, `water_share` | float | 0–1 | Land-cover shares; replication targets for the green/blue-space finding. |
| `travel_time_min` | float | min | Modelled travel time from catchment centroid to the start. |

## 7. `runner_appearance` (restricted)

Available only under an approved data-use agreement. Never exported to the site.

| Column | Type | Unit | Definition |
|---|---|---|---|
| `runner_key` | string | — | Salted, rotating pseudonym. Not the parkrun barcode. |
| `event_id`, `date` | key | — | Appearance. |
| `age_band` | category | 5-year | As recorded at registration. |
| `sex_category` | category | — | `female`, `male`, `prefer not to say`, `another identity`. |
| `age_grade` | float | % | parkrun's WMA-derived score. Note: no allowance for weather or terrain. |
| `finish_time_s` | float | s | Chip/barcode time. |
| `runs_to_date` | integer | count | Prior parkruns at the time of this appearance. |
| `first_seen` | date | — | Entry into the risk set. |
| `home_event` | string | — | Modal event over the trailing 52 weeks. |

---

## 8. `linkage_aggregate`

Public counts from the salted name key. No key, row pair or trajectory is
published.

| Column | Type | Unit | Definition |
|---|---|---|---|
| `rows` | integer | count | De-identified finisher rows in the harvest. |
| `keys` | integer | count | Distinct salted name keys. |
| `keys_multi_event` | integer | count | Keys recorded at two or more events. |
| `share_multi_event` | float | 0–1 | `keys_multi_event / keys`. |
| `max_events_for_one_key` | integer | count | Largest event count for one key. |
| `pairs` | integer | count | Distinct event pairs joined by at least one key. |
| `top_pairs` | list | — | Event pairs and key counts only; no person field. |

A repeated key is a repeated recorded name, not a verified person. Common names
collide and a name change breaks the link.

## 9. Suppression and release rules

- Minimum cell count **k = 10**. Any published cross-tab containing a cell below
  k is suppressed, not rounded.
- No free-text fields, no names, no barcodes, no exact dates of birth.
- The demo corpus on the site contains **no** rows from any of these tables. It
  is generated by `src/lib/corpus.ts` under a fixed seed and is labelled as
  simulated on every figure.
