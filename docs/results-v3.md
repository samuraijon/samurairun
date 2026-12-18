# Paper v3 results

Generated 2026-12-18T22:29:13Z by `pipeline/src/paper_analysis.py`. Every value in `data/paper/results.json`; this file is a reading copy.

## Frame and cleaning

- frame_events: 2430
- frame_countries: 20
- events_with_history: 583
- share_history_pct: 24.0
- saturdays: 93573
- scope_saturdays: 89316
- scope_events: 573
- finishers: 16180020
- scope_finishers: 15291787
- volunteers: 1287679
- finishers_missing_rows: 3
- scope_finishers_missing_rows: 3
- volunteers_missing_rows: 1210
- weeks_both_winners: 93375
- events_with_weather: 573
- rows_with_weather: 89316
- weather_share_scope_pct: 100.0
- first_date: 2004-10-02
- last_date: 2024-03-16

- mmss_events: 63
- mmss_rows: 17009
- male_secs_out_of_range: 108
- male_secs_observed_min: 600.0
- male_secs_observed_max: 2215.0
- female_secs_out_of_range: 126
- female_secs_observed_min: 714.0
- female_secs_observed_max: 2388.0
- valid_min_secs: 600
- valid_max_secs: 2400

Model notes: RQ1, RQ3 and RQ5 light models use event fixed effects (within-event estimator), year dummies and week-of-year dummies, with SEs clustered by event. RQ2, RQ8 and RQ11 use event FE with year and week-of-year terms as stated in the code. RQ4 is between-event OLS with country dummies and HC1 SEs, events with >= 20 held weeks.


## RQ1 attendance (within event)

| Outcome | Model | Temperature | Rain | Wind | Humidity | Sunshine | n | Events |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| log finishers | full | +5.80% (<0.001) | -5.96% (<0.001) | -2.18% (<0.001) | -0.32% (0.288) | +2.13% (<0.001) | 89,311 | 571 |
| log finishers | single factor | +6.90% (<0.001) | -6.86% (<0.001) | -4.32% (<0.001) | -5.67% (<0.001) | +7.91% (<0.001) | 89,311 | 571 |
| winning time, men | full | -3.35 s (<0.001) | +3.28 s (<0.001) | +3.59 s (<0.001) | +1.69 s (<0.001) | -0.67 s (0.164) | 89,203 | 571 |
| winning time, men | single factor | -4.20 s (<0.001) | +4.76 s (<0.001) | +4.71 s (<0.001) | +4.42 s (<0.001) | -5.17 s (<0.001) | 89,203 | 571 |
| winning time, women | full | -4.36 s (<0.001) | +5.19 s (<0.001) | +5.09 s (<0.001) | +2.03 s (0.001) | +0.80 s (0.279) | 89,121 | 571 |
| winning time, women | single factor | -4.44 s (<0.001) | +6.76 s (<0.001) | +6.56 s (<0.001) | +4.76 s (<0.001) | -5.27 s (<0.001) | 89,121 | 571 |

Temperature spline: min at 0.0 C (-0.170 log points), max at 26.0 C (0.205); p non-linear 3.82e-102.

## RQ2 unrecorded Saturdays

2,432 of 91,748 Saturdays (2.65%), 573 events.
- temp_min: -0.434 pp per SD (p=1.1e-05, q=1e-05)
- temp_max: -0.667 pp per SD (p=2.13e-10, q=0)
- precip: +0.803 pp per SD (p=4.43e-17, q=0)
- wind_max: +0.385 pp per SD (p=6.99e-07, q=0)
- freeze_precip: +3.734 pp (share 6.22%, p=6.31e-13, q=0)
- hot_day: -2.338 pp (share 6.67%, p=3.05e-07, q=0)
- wet_day: +0.928 pp (share 42.89%, p=6.33e-16, q=0)
- very_windy: +2.224 pp (share 2.96%, p=0.000123, q=0.00012)
- bins: wind_ge_50 5.6% (n=2,712); wind_40_50 3.11% (n=7,192); wind_30_40 2.93% (n=16,356); wind_lt_30 2.41% (n=65,488); freeze_precip 7.05% (n=5,704); no_freeze_precip 2.36% (n=86,044); hot_ge_35 0.95% (n=733); hot_28_35 2.21% (n=5,391); hot_lt_28 2.69% (n=85,624); precip_ge_10 4.96% (n=5,304)
- logistic wind curve: base 2.65%, at 40 km/h 2.95%, max 4.19%; wind at 5%: not reached; wind at 20%: not reached

## RQ3 winning times (within event)

| Outcome | Model | Temperature | Rain | Wind | Humidity | Sunshine | n | Events |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| log finishers | full | +5.80% (<0.001) | -5.96% (<0.001) | -2.18% (<0.001) | -0.32% (0.288) | +2.13% (<0.001) | 89,311 | 571 |
| log finishers | single factor | +6.90% (<0.001) | -6.86% (<0.001) | -4.32% (<0.001) | -5.67% (<0.001) | +7.91% (<0.001) | 89,311 | 571 |
| winning time, men | full | -3.35 s (<0.001) | +3.28 s (<0.001) | +3.59 s (<0.001) | +1.69 s (<0.001) | -0.67 s (0.164) | 89,203 | 571 |
| winning time, men | single factor | -4.20 s (<0.001) | +4.76 s (<0.001) | +4.71 s (<0.001) | +4.42 s (<0.001) | -5.17 s (<0.001) | 89,203 | 571 |
| winning time, women | full | -4.36 s (<0.001) | +5.19 s (<0.001) | +5.09 s (<0.001) | +2.03 s (0.001) | +0.80 s (0.279) | 89,121 | 571 |
| winning time, women | single factor | -4.44 s (<0.001) | +6.76 s (<0.001) | +6.56 s (<0.001) | +4.76 s (<0.001) | -5.27 s (<0.001) | 89,121 | 571 |
- male temperature curve: min at 26.0 C, value at 0 C +13.72 s, at 25 C -10.40 s (p non-linear 7.55e-24)
- female temperature curve: min at 17.0 C, value at 0 C +29.71 s, at 25 C -0.74 s (p non-linear 4.21e-20)

## RQ4 courses (between events)

- status: between-event, winning times and field size only
- courses_measured: 93
- courses_valid: 92
- matched_events: 37
- caveat: event-drawn route lines from Google My Maps (not a survey), SRTM 30 m elevation, winning times only; median times need the full-results release
- summary: {'climb_per_km_median': 12.0, 'climb_per_km_p10': 6.0, 'climb_per_km_p90': 17.7, 'corners_per_km_median': 1.3, 'corners_per_km_p10': 0.4, 'corners_per_km_p90': 3.6, 'length_m_median': 4998.0}
- male_secs (n=34): climb_per_km +59.6 per SD (5.11, 114.2; p=0.0395); corners_per_km +47.5 per SD (4.68, 90.31; p=0.037)
- female_secs (n=34): climb_per_km +79.6 per SD (15.58, 143.57; p=0.0204); corners_per_km +52.4 per SD (2.85, 101.91; p=0.0461)
- mean_log (n=34): climb_per_km +0.0 per SD (-0.01, 0.03; p=0.41); corners_per_km +0.0 per SD (-0.0, 0.03; p=0.0746)
- corner sensitivity: {'threshold_30': {'beta_per_unit': 39.418099, 'p': 0.09697557156905157, 'median_per_km': 2.2, 'sd': 1.36}, 'threshold_60': {'beta_per_unit': 121.223916, 'p': 0.027927782402274802, 'median_per_km': 0.6, 'sd': 0.44}}

## RQ5 season, light, clock change

- season north_50plus: peak week 18 (+11.3%), trough week 50 (-25.5%), amplitude 36.7%, n=62,495
- season south: peak week 5 (+27.7%), trough week 29 (-19.7%), amplitude 47.5%, n=26,191
- January weeks: {'week_1': -6.7, 'week_2': 7.9, 'week_3': 8.3, 'week_4': 13.0, 'week_5': 6.0, 'week_6': 4.5, 'week_7': 3.6}; other weeks 0.5%
- daylight per-event slope: {'events': 526, 'median_pct_per_hour': 2.03, 'iqr_low_pct': 0.64, 'iqr_high_pct': 4.04, 'lat_50plus': {'events': 344, 'median_pct_per_hour': 1.61}, 'lat_35_50': {'events': 54, 'median_pct_per_hour': 4.5}, 'lat_under_35': {'events': 128, 'median_pct_per_hour': 4.86}}
- light models: daylight_hours +5.87% per SD (q=0); sun_elevation_start +5.48% per SD (q=0); from_sunrise_min +5.29% per SD (q=0)
- DST spring: -0.79 (CI -0.027924 to 0.012039); p=0.436; n=10,221; events 435; transitions 1469
  - by week from change: {'-3': -3.25, '-2': -7.92, '-1': 0.0, '0': -1.18, '1': 1.02, '2': 7.32, '3': 4.75}
- DST autumn: 10.26 (CI 0.079949 to 0.115467); p=3.54e-24; n=10,446; events 434; transitions 1514
  - by week from change: {'-3': 2.64, '-2': 4.88, '-1': 0.0, '0': 8.49, '1': -1.03, '2': -0.72, '3': -6.65}
- DST au_did: -12.29 (CI -16.56 to -7.8); p=1.11e-06; n=2,447; events 114; treated 65 vs control 49; transitions 362

## RQ7 variance shares (%)

- log finishers: country 15.3, event within country 52.2, year-week 10.7, residual 21.9 (n=89,313)
- winning time, men (s): country 11.2, event within country 39.7, year-week 1.9, residual 47.2 (n=89,205)
- winning time, women (s): country 10.6, event within country 33.7, year-week 2.1, residual 53.5 (n=89,123)

## RQ8 new neighbour within 10 km

138 treated events, 113 neighbours, median distance 7.41 km, n=15,561
- b0_4: -5.17% (CI -8.23, -2.02; p=0.00181)
- b5_12: -0.52% (CI -4.45, 3.57; p=0.799)
- b13_26: +2.03% (CI -3.08, 7.41; p=0.445)
- b27_52: +1.98% (CI -3.5, 7.76; p=0.488)
- b53_104: +3.11% (CI -4.92, 11.82; p=0.46)
- pre_far: -2.97% (CI -6.28, 0.47; p=0.0921)

## RQ9 after the restart (descriptive)

- events_with_post_restart_rows: 55
- rows: 2903
- last_date: 2024-03-16
- events_with_baseline: 42
- median_ratio_post_vs_2019: 0.791
- median_base_finishers: 238.1
- median_post_finishers: 186.6
- share_below_baseline_pct: 92.9
- events_covered_share_pct: 9.4
- by_last_year: {'2021': 51, '2022': 48, '2023': 23, '2024': 5}

## RQ10 winning concentration

- events: 546
- top1_median_pct: 9.5
- top1_p10_pct: 5.5
- top1_p90_pct: 17.7
- top5_median_pct: 29.5
- hhi_median: 0.0298
- streak_median: 5.0
- streak_max: 29
- rho_top1_field: -0.212
- p_top1_field: 5.665480725179774e-07
- rho_top1_age: -0.258
- p_top1_age: 9.105274923172092e-10
- top1_small_field_pct: 11.4
- top1_large_field_pct: 8.1
- distinct_winning_keys: 42670
- keys_winning_at_two_or_more_events: 10632
- multi_event_share_pct: 24.92
- keys_with_multiplicity_single_check: upper bound: salted names can collide; no name-frequency correction available in this release
- winning time vs field size, male: rho -0.478 (n=89,205)
- winning time vs field size, female: rho -0.479 (n=89,123)

## RQ11 trends, 2004-2019 (within event)

- finishers, established events: {'per_year': 12.55, 'ci_low': 10.92, 'ci_high': 14.19, 'p': 6.079381736593662e-44, 'n': 40603, 'events': 367, 'unit': 'pct', 'pct_10y': 226.0, 'note': 'established events only (at least 2 years since the first held Saturday); event FE, week-of-year FE; cluster by event'}
- finishers, all weeks: {'per_year': 21.93, 'ci_low': 20.04, 'ci_high': 23.86, 'p': 3.914967865187079e-93, 'n': 89313, 'events': 573, 'unit': 'pct', 'pct_10y': 626.6}
- men's winning time, established: {'per_year': -0.38, 'ci_low': -1.42, 'ci_high': 0.65, 'p': 0.4669486792410498, 'n': 40546, 'events': 367, 'unit': 'secs'}
- women's winning time, established: {'per_year': -1.06, 'ci_low': -2.53, 'ci_high': 0.41, 'p': 0.15776819519395643, 'n': 40516, 'events': 367, 'unit': 'secs'}
- sex gap: {'median_secs': 206.0, 'mean_secs': 212.9, 'n': 89123}; trend {'beta': -0.659717, 'ci_low': -1.977307, 'ci_high': 0.657873, 'p': 0.3270574893483591, 'n': 40516}
- sex gap by country (median seconds): {'United Kingdom': {'median_secs': 203.0, 'weeks': 54476}, 'Australia': {'median_secs': 196.0, 'weeks': 17981}, 'Ireland': {'median_secs': 211.0, 'weeks': 5577}, 'South Africa': {'median_secs': 250.0, 'weeks': 5036}, 'New Zealand': {'median_secs': 200.0, 'weeks': 3094}, 'Denmark': {'median_secs': 268.0, 'weeks': 2226}, 'United States': {'median_secs': 227.0, 'weeks': 549}}

## Weather validation (50 events with a Meteostat station within 10 km)

Sample: 50 events, 8,577 Saturdays; countries {'Australia': 14, 'Denmark': 2, 'Germany': 1, 'Ireland': 5, 'New Zealand': 2, 'South Africa': 5, 'United Kingdom': 20, 'United States': 1}; median station distance 6.44 km.
- NASA POWER vs station, temp_mean: n=4361, r=0.977, bias=-0.317, rmse=1.251, limits=-2.69 to 2.055
- NASA POWER vs station, temp_min: n=5960, r=0.89, bias=1.043, rmse=2.953, limits=-4.374 to 6.459
- NASA POWER vs station, temp_max: n=6099, r=0.958, bias=-0.905, rmse=2.287, limits=-5.021 to 3.211
- NASA POWER vs station, precip: n=3157, r=0.58, bias=-0.078, rmse=5.539, limits=-10.935 to 10.78
- NASA POWER vs station, wind_mean: n=3753, r=0.872, bias=2.834, rmse=5.03, limits=-5.313 to 10.981
- Station-source filter: 11,603 numeric values excluded across the station files because their source was not GHCND, ISD-lite, METAR or DWD POI (MOSMIX forecast / Meteostat model).
- ERA5 comparison: not run: Open-Meteo archive API answered HTTP 429 (daily request limit of the shared address) before the 50 validation events could be fetched

## Not estimated in this version

- rq6_place: not estimated in this version: the history backbone carries no composition outcomes (female share, first-timer share) and no within-country deprivation index; the full-results release and place joins are pending
- rq12_variable_soup: not estimated in this version: the place joins cover the 398-event v1 census sample, not the 2,430-event frame
- rq3_median: median finish times not estimated: they need the whole-frame full-results release (Phase 1b sweep in progress); winning times come from the history pages
- era5_vs_station: not run: Open-Meteo archive API answered HTTP 429 (daily request limit of the shared address) at the join and again at validation; the NASA POWER weather used in the models is validated against Meteostat station records at 50 events instead
- era5_hourly: hourly ERA5 at the 09:00 start time not fetched; weather values are daily
