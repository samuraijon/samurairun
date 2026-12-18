# Phase 1 report: data acquisition, coverage and validation

18 December 2026. Covers the work behind paper v3 (`paper/paper-v3.md`,
`data/paper/results.json`, `docs/sources-v3.md`, `docs/results-v3.md`).

## 1. Frame and funnel

| Step | Events | Saturdays | Notes |
|---|---:|---:|---|
| Frame: public event index | 2,430 | - | 20 countries |
| History pages parsed from Internet Archive | 583 (24.0%) | 93,573 | 2004-10-02 to 2024-03-16 |
| Analysis window 2004-2019 | 573 | 89,316 | 2020 and suspension excluded |
| Scope with weather | 573 | 89,316 | 100% weather join |
| Full weather model (RQ1/RQ3) | 571 | 89,311 | 3 rows lack finishers; 2 one-week events drop out |
| Finishers 2004-2019 | - | 15,291,787 | summed over rows with a recorded count (3 scope rows missing); 16,180,020 over the full history file |
| Post-restart rows (2021+) | 55 | 2,903 | descriptive only; 42 with a 2019 baseline |

Countries in the analysis panel (events, 2004-2019): United Kingdom 311, Australia 125,
Ireland 56, South Africa 46, New Zealand 20, Denmark 7, United States 5, Germany 1,
Italy 1, Japan 1. Total 573.
Exact table: `docs/results-v3.md` (Table 2 in the paper).

## 2. Data quality findings and cleaning

1. **Winning-time format.** On 63 events (17,009 rows) the history page stores
   `maletime`/`femaletime` as MM:SS digits (1827 = 18:27). Detected per event by median
   raw value > 1500 s and converted.
2. **Sentinel times.** Winning times outside 600-2400 s set missing: 108 male, 126 female
   values (mostly 3599).
3. **Units.** MERRA-2 wind is m/s; converted to km/h (x3.6).
4. **Course length rule.** The drawn GPX line is the full route, not one lap; the length
   check is on `length_m` directly. 92 of 93 courses valid, 37 matched to the history
   panel, n=34 in the between-event models (HC1 SE).
5. **Calendar week.** `((dayofyear - 1) // 7) + 1`.
6. **Collinearity.** Calendar year and event age are collinear within event FE; the
   attendance trend is estimated on established events (age >= 2 years; 367 events,
   40,603 event-weeks) with the all-weeks estimate (573 events) reported beside it.

## 3. Validation

- **DAT-08 two-parser rule.** In force for full-results weeks; not exercised by v3 because
  the panel uses history pages. History pages are read by a single parser
  (`parse_history`); v3 does not claim a two-parser check for them. Provenance fields:
  the content-hash backfill is pending (29,025 of 93,573 Saturdays carry a hash).
- **Weather join**: 573/573 events, 89,316/89,316 rows (100%).
- **Weather validation**: NASA POWER daily values compared with Meteostat station observations
  at 50 events whose nearest station is within 10 km and has a daily inventory covering
  2004-2019 (43 stations, 8,577 held Saturdays, 8 countries, median station distance 6.44 km;
  observation sources only, forecast-model values excluded). Between 3,157 and 6,099 of the
  Saturdays have both values, by variable. Mean temperature r = 0.977, bias -0.317 °C, RMSE
  1.25 °C; minimum r = 0.890, maximum r = 0.958; rain r = 0.580, RMSE 5.54 mm/day; mean wind
  r = 0.872, bias +2.834 km/h. Details in `docs/sources-v3.md` and
  `data/paper/weather_validation.json`. An ERA5 comparison could not be run because Open-Meteo
  answered HTTP 429 (daily request limit).
- **Solar geometry**: computed with NOAA equations at an assumed 09:00 local start; DST from
  IANA zones (`timezonefinder` + `zoneinfo`). Start time is not in the history page and
  is declared as a limitation.
- **Model checks**: attendance and winning-time models include event FE (within
  estimator), year dummies and week-of-year dummies, SEs clustered by event; reported as
  single-factor and full (all five weather variables) with Benjamini-Hochberg q-values.
  Temperature curves use a five-knot spline vs 10 C reference (p_nonlinear reported):
  attendance lowest at 0 C and highest at 26 C (grid edges); men's winning-time curve
  falls across the grid to 26 C, women's minimum at 17 C. RQ2, RQ8 and RQ11 use event FE
  with year and week-of-year terms. Course models are between-event OLS with country
  dummies and HC1 SEs on events with >= 20 held weeks (n=34); main corner density is the
  45-degree measure, 30/60-degree thresholds are male-only sensitivity checks. DST uses
  pooled clocks-back / clocks-forward RDiT around the transition Saturday
  (event-by-transition FE, running week, post) and an Australia DiD with non-DST states
  as controls (65 treated, 49 control events).
- **Sensitivity**: 30 and 60 degree corner thresholds; RQ10 multi-event win share flagged as an
  upper bound (salted hashes, no name-frequency correction).
- **Known data limits**: 2021+ descriptive only; history coverage 24.0% of the frame and not
  random; post-restart sample selected; Open-Meteo 429 forced NASA POWER (MERRA-2) weather
  and OpenTopoData elevation; the station check of NASA POWER covers 50 events chosen for
  station proximity and daily values, not hourly conditions at the start.

## 4. Privacy scan

- Only event-level aggregates and salted winner hashes as published by parkrun are used.
- No runner names, ages, clubs or individual results enter the panel or the paper.
- The paper reports aggregates only; no attempt is made to re-identify salted identifiers.
- Weather and course data are environmental; no personal data.
- Raw history extracts and caches remain local/untracked; the repository holds code,
  derived aggregates and results.

## 5. Reproducibility

- Commands: `PYTHONPATH=pipeline .venv/bin/python -m src.history_weather` (NASA POWER),
  `src.weather_validate --fetch` and `--compute` (Meteostat station validation),
  `src.paper_courses` (GPX + SRTM), `src.paper_analysis` (panel, models, results.json),
  `src.paper_figures` (8 figures + manifest), `src.paper_text --pdf` (manuscript, tables,
  numbers check, PDF). `src.weather_era5` is ready for ERA5 when Open-Meteo is available.
- Numbers check: every numeric token in `paper/paper-v3.md` (references excluded) traces to
  `data/paper/results.json` or a design-constant whitelist; 0 unmatched tokens; 328 placeholders
  resolved; main text 8,000 words (target 6,000-8,000, tables and captions excluded);
  abstract 284 words (limit 300). Result file: `qa/paper-v3-numbers.json`.
- Environment: `.venv` rebuilt with system site packages; added pyarrow, matplotlib,
  timezonefinder, markdown, fpdf2. NASA POWER and OpenTopoData caches are under `data/`.

## 6. Still open

- Phase 1a provenance backfill: 29,025 of 94,896 rows carry a content hash; run
  `PYTHONPATH=pipeline python3 -m src.history --backfill-provenance` when no sweep is crawling.
- Phase 1b whole-frame full-results sweep: cloud workflow running (1,328 of 2,430 events in the
  cache at 17:49 UTC on 18 December); results_weeks whole-frame run pending. Needed for RQ3
  medians, RQ6 and RQ12.
- ERA5 comparison: not run (Open-Meteo answered HTTP 429, daily request limit, again at
  validation); NASA POWER versus Meteostat stations done instead at 50 events.
- Site paper page (`src/paper/PaperV3.tsx`) untouched; paper deliverable is
  `paper/paper-v3.md` + `paper/paper-v3.pdf`.
