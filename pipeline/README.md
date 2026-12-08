# Samurai Run — analysis pipeline

A reproducible research pipeline for studying **parkrun** participation: how
weather, course geometry, calendar and local demographics relate to attendance,
finish times and retention.

> **This repository ships no parkrun data.**
>
> There is no scraper here, and the pipeline never downloads parkrun pages.
> Every stage reads a file you supply and writes only to the git-ignored
> `pipeline/data/` directory. Any bundle, table or figure produced from real
> data stays on your machine unless you deliberately publish it.

---

## 1. Data access, ethics and licensing

### 1.1 parkrun data is public but not open-licensed

parkrun publishes results and an event-history page for each event, but it does
not offer a public API, and it states plainly that it **does not condone
scraping** (<https://www.parkrun.com/scraping>). Event pages carry a copyright
notice, and the site actively blocks automated clients. Third-party mirrors of
scraped results exist; they are not authorised redistributions and are not used
here.

The defensible route for research is the **parkrun Research Board**, managed by
the Advanced Wellbeing Research Centre at Sheffield Hallam University
(<https://awrcparkrunresearch.wordpress.com/>). Approved projects receive
anonymised registration and participation data under a data-use agreement,
together with conditions on publication (including the lower-case "parkrun"
brand convention and acknowledgement of the Board). Requests must preserve
anonymity: nothing that could identify an individual — including small-cell
descriptives — may be published.

Practical consequences for this pipeline:

* **Do not** point it at `parkrun.org.uk`, `parkrun.com` or any mirror.
* Put the approved export in `data/input/`. That directory, and everything else
  under `data/`, is git-ignored.
* Publish only the aggregated bundle (`data/out/bundle.json`) and your
  coefficient tables, subject to your data-use agreement.
* If you only need event-week aggregates, ask the Board for those; they are
  lower-risk than appearance-level records and sufficient for most of the
  questions this pipeline answers.

**Recorded governance decision for this phase (D-001).** No application to the
Research Board is made in this phase. Acquisition reads Internet Archive
captures of event pages and never issues a request to a parkrun host; each
capture's original URL and timestamp are retained. Appearances are de-identified
at ingestion — names, clubs, barcodes and profile links are discarded before any
row is written, and linked appearances use a salted key held outside the
repository. Individual-level tables are analysis-only: nothing person-level is
published, and released cells are aggregate or banded with k ≥ 10. The Board
guidance above remains the recommended route for appearance-level work, and any
paper using these data must state that no Board approval was sought.

### 1.2 Ancillary open data and its terms

| Source | Used for | Licence / terms | Attribution |
| --- | --- | --- | --- |
| **Open-Meteo archive** (ERA5, ERA5-Land, ECMWF IFS) | Historical weather at each event, back to 1940 | Free tier is **CC-BY 4.0**, non-commercial, ≤10,000 calls/day, 5,000/hour, 600/minute | "Weather data by Open-Meteo.com (CC-BY 4.0), based on ECMWF ERA5 reanalysis" |
| **Open-Meteo Elevation** | Terrain height where a GPX has no elevation | Copernicus DEM GLO-90, free worldwide licence | "Elevation: Copernicus DEM GLO-90 via Open-Meteo" |
| **OpenTopoData** (alternative) | SRTM 30 m / 90 m elevation | Public API: 1 call/s, 1,000 calls/day, 100 locations/request | Cite OpenTopoData and the underlying dataset |
| **OpenStreetMap** | Course geometry, park polygons, path networks | **ODbL 1.0**; attribution required; derived databases share alike | "© OpenStreetMap contributors, ODbL" on any map or derived table |
| **ONS / Census / IMD, ABS SA2, US ACS** | Catchment demographics | Open Government Licence (UK), CC-BY (AU/US) | Cite the release and vintage |

Two licences need care. **ODbL** is share-alike for *databases*: if you publish a
derived course-geometry database, publish it under ODbL too. **CC-BY 4.0** is
attribution-only, but the Open-Meteo free tier is non-commercial — a commercial
product needs a paid plan.

### 1.3 Personal data

Appearance-level tables must arrive pseudonymised (`runner_key`, never a
barcode) with no names, emails, dates of birth or postcodes. This pipeline
never writes an individual-level record into the export: `export_web.py`
asserts that forbidden keys are absent and aggregates everything first.

---

## 2. Quickstart

### 2.1 Offline demo (standard library only)

```bash
cd pipeline
python3 -m src.run --offline-demo
```

This synthesises 16 events × 78 weeks of event-weeks, generates 5 km course
geometries with different topologies and climbs, synthesises weather, builds
features, and writes an aggregate bundle to `pipeline/data/out/`. It needs no
network, no credentials and no packages beyond Python 3.10+. The modelling
stage is reported as `skipped` unless the scientific stack is installed.

### 2.2 Full run

```bash
cd pipeline
python3 -m venv .venv && source .venv/bin/activate
python3 -m pip install -r requirements.txt
cp config.example.yml config.yml          # then edit paths and study window
# place the approved export in data/input/ (see §3), and course files in data/input/courses/
python3 -m src.run --config config.yml
```

Individual stages, useful while developing:

```bash
python3 -m src.run --config config.yml --stages ingest,weather
python3 -m src.run --config config.yml --stages features,models
```

`--data-dir`, `--out-dir`, `--seed` and `--debug` override configuration.
`--demo-events`/`--demo-weeks` shrink the demo panel.

### 2.3 Tests

```bash
cd pipeline
python3 -m unittest discover -s tests -v     # no dependencies needed
# or: python3 -m pytest tests -q
```

---

## 3. Input schema

Two tables, both supplied by you. Column names below are the contract; extra
columns are ignored with a warning; missing optional columns reduce the models
that can run.

### 3.1 `event_weeks.csv` — one row per event per event date

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `event_id` | string | yes | Stable pseudonymous event key |
| `event_date` | date | yes | ISO 8601; normally a Saturday |
| `event_name` | string | no | May be generalised by the data holder |
| `country` | string | no | ISO 3166-1 alpha-2 |
| `latitude`, `longitude` | float | no | WGS84; required for weather |
| `surface` | string | no | tarmac / gravel / grass / mixed / trail |
| `course_id` | string | no | Joins to course geometry file stem |
| `finishers` | integer | yes | 0–5000 |
| `volunteers` | integer | no | 0–1000 |
| `first_timers` | integer | no | First-time participants at that event |
| `mean_time_s`, `median_time_s` | float | no | Seconds, 600–7200 |
| `male_share`, `junior_share` | float | no | 0–1 |
| `cancelled` | boolean | no | Keep for the cancellation analysis |
| `start_local_time` | time | no | `HH:MM`; default from config |
| `population_3km` | integer | no | Catchment population, from your lookup |
| `imd_decile` | integer | no | 1 = most deprived … 10 = least |

### 3.2 `appearances.csv` — one row per runner per appearance

Only under a data-use agreement that permits appearance-level analysis.

| Column | Type | Required | Notes |
| --- | --- | --- | --- |
| `runner_key` | string | yes | Pseudonymous, stable within the panel |
| `event_id` | string | yes | Must match `event_weeks.event_id` |
| `event_date` | date | yes | Must match an event-week row |
| `finish_time_s` | float | no | Seconds |
| `age_band` | string | no | e.g. `35-39`, `65+` |
| `sex` | string | no | `F`, `M`, `X`, `U` as recorded |
| `is_first_timer` | boolean | no | First parkrun ever, per the source |

### 3.3 Optional lookups

* `data/input/small_area_lookup.csv` — `event_id`, `population_3km`,
  `imd_decile`, `median_age`, `pop_density_per_km2`, `urbanity`. Building this
  join (which radius? which census year?) is a protocol decision, not something
  the pipeline invents.
* `data/input/holidays.csv` — `date` column, per jurisdiction.
* `data/input/courses/<course_id>.gpx` (or `.geojson`) — one file per course.

---

## 4. What each stage does

| Stage | Module | Output |
| --- | --- | --- |
| `ingest` | `src/ingest.py` | Typed, range-checked, de-duplicated records; `validation_report.json` with missingness, duplicates and every dropped row; Parquet (CSV fallback) under `data/interim/` |
| `weather` | `src/weather.py` | One record per event-week: start-window temperature, apparent temperature, humidity, wind, cloud, rain, snow depth, 24/72/168 h antecedent rain, 28-day temperature anomaly; cached JSON responses |
| `course` | `src/course.py` | Path length, net displacement, straightness, sinuosity, turn density, corner count, ascent/descent, climb per km, steepest 100 m, lap estimate, Course Demand Score and its components |
| `features` | `src/features.py` | Model-ready rows: calendar harmonics, event age, field size, first-timer share, volunteer ratio, lags, weather, course metrics, demographics |
| `models` | `src/models.py` | Tidy coefficient CSVs, fold tables, diagnostics figures, `model_summary.json` |
| `export` | `src/export_web.py` | `bundle.json` + `events.csv` with k-anonymity suppression and no individual records |

Weather retrieval makes **one request per event** for the whole study window
rather than one per week, is sequential with a fixed delay, and retries with
exponential backoff. Responses are cached by content hash, so a re-run is
offline.

### 4.1 Course Demand Score

```
climb_n    = clip(climb_per_km / 25, 0, 1)
corner_n   = clip(corners / 40, 0, 1)
meander_n  = clip(turn_per_km / 150, 0, 1)
grade_n    = clip(max_grade_pct / 8, 0, 1)

CDS = 100 * (0.45*climb_n + 0.20*corner_n + 0.20*meander_n + 0.15*grade_n)
```

Climb carries the largest weight because gradient is the dominant energetic cost
of a 5 km course (order 8–12 s/km per 1% of sustained grade in the running
literature). Corners force braking and re-acceleration; turn density captures
gentler continuous meander; the steepest 100 m captures the hardest single
effort. The weights are **a priori** — never fitted to finish times — and
`models.sensitivity_cds_weights` refits the attendance model under ±10%
perturbations of each weight. `straightness` is reported separately as
`1 / (1 + turn_per_km / 180)`, because net-displacement/path-length is degenerate
for closed loops.

Definitions that matter when you write them up:

* **Corner**: a heading change greater than 30° measured over a 30 m baseline
  (three 10 m resampled segments), with contiguous flagged segments merged. The
  baseline suppresses GPS jitter.
* **Ascent**: sum of positive elevation changes after a 5-point moving average,
  credited only once 2 m has accumulated (hysteresis). This removes DEM noise
  without erasing short hills.
* **Lap estimate**: mid-course passes within 150 m of the start point, excluding
  the first and last 250 m. Out-and-back courses count as one lap.
* **Elevation**: GPX survey data is preferred; otherwise a 90 m DEM is used,
  which smooths short sharp climbs. Stated as a limitation, not corrected.

---

## 5. Models and identifying assumptions

| Model | Outcome | Identifying variation | Uncertainty |
| --- | --- | --- | --- |
| Two-way FE OLS | log finishers | Within-event, within-month weather variation | Cluster-robust by event |
| Poisson / negative binomial | finisher count with log-population offset | Within-month, across events | Cluster-robust by event; NB overdispersion estimated by MLE |
| Natural cubic spline | attendance vs apparent temperature | Within-event weather variation | 95% fitted-value CI |
| Logistic | return within 8 weeks of a first appearance | Across first appearances, event FE | Cluster-robust by event |
| Kaplan–Meier / log-rank / Cox | weeks until dropout | Between strata | KM CI; Cox SEs |
| Gradient boosting | log finishers | Expanding-year time-series CV | Fold-level MAE, skill score |
| Benjamini–Hochberg | coefficient families | — | FDR at 5% |

Spline knots sit at the 10th, 50th and 90th percentiles of observed apparent
temperature, with boundary knots at the observed minimum and maximum; the exact
values are written to `spline_knots.json`.

**What these models can and cannot claim.** Weather is plausibly exogenous
conditional on event and month effects, which supports a causal reading of the
weather coefficients *with the caveat* that attendance and weather both respond
to holidays and school terms (included) and that reanalysis weather is measured
with error (attenuating coefficients). Course geometry is **not** randomly
assigned: hilly, meandering courses sit in particular places, attract particular
participants and are often older events. Course coefficients are associations
and must be described as such. Nothing here identifies the effect of parkrun
itself on health.

**Retention** uses an administrative dropout rule: a runner is treated as having
dropped out at their last appearance if the next appearance is more than eight
weeks later; otherwise they are censored at the panel end. This is not an
observed intention to stop, and left truncation at the panel start biases early
tenures. Report both.

---

## 6. Outputs

```
data/out/
  bundle.json              aggregate website bundle (schema 1.0.0)
  events.csv               one row per event, same aggregates
  validation_report.json   rows read/kept/dropped, duplicates, missingness
  feature_report.json      feature coverage and drop reasons
  run_manifest.json        stages, timings, seed, config, versions
  model_summary.json       status of every model
  coef_*.csv               tidy coefficients with SEs, CIs, BH-adjusted p
  gbt_folds.csv            per-fold accuracy and skill vs seasonal naive
  gbt_importance.csv       mean permutation importance
  sensitivity_cds_weights.csv
  temperature_response.csv curve with 95% CI
  retention_km.csv         Kaplan-Meier steps by stratum
  diag_*.png               residual, temperature and retention figures
```

`bundle.json` contains `meta` (mode, counts, k threshold), `events`, `weekly`,
`countries`, `correlations`, `models`, `coefficients` and `suppression`.

**k-anonymity rule.** Any aggregate cell built from fewer than `k_anon_min`
(default 10) contributing units is replaced with `null` and counted in
`suppression`. Event summaries need ≥10 event-weeks; weekly cells need ≥10
events that week; country cells need ≥10 events in the country. The demo's
country table is therefore fully suppressed — that is the rule working, not a
bug: 16 demo events spread over six countries cannot support country-level
release.

---

## 7. Reproducibility

* Every generative or analytical constant lives in `src/settings.py` or
  `config.example.yml`; nothing is hardcoded in a model.
* The demo corpus is a deterministic function of `--seed`; the same seed gives
  byte-identical aggregates.
* The run manifest records mode, seed, stage outcomes, config knobs and output
  counts. Cite it alongside any table.
* Coefficient CSVs are the artefact of record. A paper table should be
  regenerable from `coef_*.csv` without refitting.
* Weather and elevation caches make re-runs deterministic and polite; delete
  `data/cache/` only if you intend to re-query upstream.
* No result is written into this repository. If you publish a number, publish
  the table and the manifest revision that produced it.

### Citing

> Data: parkrun participation data provided under a data-use agreement with the
> parkrun Research Board (project reference …). Weather: Open-Meteo.com
> (CC-BY 4.0), based on ECMWF ERA5 reanalysis (Hersbach et al., 2020). Elevation:
> Copernicus DEM GLO-90. Course geometry: © OpenStreetMap contributors, ODbL.

Include the pipeline version (`src/__init__.py`), the git commit, the seed, the
k-anonymity threshold, and the model table from §5.

---

## 8. Known limitations

1. **Weather is reanalysis, not a park microclimate.** ERA5 at ~25 km (or
   ERA5-Land at ~11 km) misses showers, tree cover and course exposure; this
   attenuates coefficients toward zero.
2. **Finish times describe finishers only.** Walkers who do not finish, no-shows
   and cancellations are absent, so attendance is a selected outcome.
3. **Demographics are joined by a supplied lookup.** Catchment radius choice
   drives results; test several radii.
4. **Course metrics depend on thresholds** (corner angle, ascent threshold,
   resampling). Report the settings; sensitivity is cheap.
5. **Retention depends on the dropout rule** and on left truncation.
6. **No causal identification for course or demographics.** Use within-event
   variation, event fixed effects and, if you need stronger claims, a
   regression-discontinuity or weather-shock design with a pre-registered
   protocol.
7. **No forecast weather.** Only reanalysis is used, because forecast data would
   introduce look-ahead bias in any attendance model.
8. **Fixed-effects dummies do not scale indefinitely.** The two-way FE OLS uses
   one dummy per event and per month. For a panel of a few hundred events this
   is fine; for thousands, collapse to a coarser time effect or fit the
   within-transformed equivalent and report the degrees-of-freedom correction.
   The archetype matters: with ~150 events × 5 years expect a large design
   matrix and a few gigabytes of memory.

---

## 9. Repository layout

```
pipeline/
  README.md
  requirements.txt
  config.example.yml
  src/
    settings.py     documented assumptions and config loader
    ingest.py       schema, validation, demo panel
    weather.py      ERA5 retrieval, caching, offline synthesis
    course.py       GPX/GeoJSON → metrics → CDS
    features.py     event-week feature construction
    models.py       seven estimators, FDR, diagnostics
    export_web.py   k-anonymised aggregate bundle
    run.py          CLI
  tests/test_smoke.py
  data/.gitkeep     (everything else under data/ is git-ignored)
```
