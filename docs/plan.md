# Samurai Run — Programme and Build Plan

**Version:** 1.1
**Date:** December 2026 (revision 7 December 2026)
**Status:** Plan for approval; Phase 0 not yet started
**Companion documents:** `docs/literature-review.md`; `docs/plan-global-year.md` (the 100-event panel this phase runs); `pipeline/README.md`; `docs/data-dictionary.md`

**Revision history.** v1.1, 7 December 2026 — decision D-001 (no Research Board application this phase), archive-only acquisition, risks R15–R19, provenance status in §12 corrected. v1.0 — initial plan.

---

## 1. Purpose and scope

> **Coverage.** `docs/mission-coverage.md` maps every explicit ask in the brief to the
> section of the site that answers it and to the gate that proves it, including the asks
> that the open data cannot support and where that is stated on the page. `tools/qa-coverage.mjs`
> enforces that table against the built site.

Samurai Run is a research programme and public platform for the quantitative study of parkrun: what determines whether people come, how fast they run, and whether they come back. It combines four things the existing literature keeps separate — **weather**, **course geometry**, **local demography**, and **longitudinal participation** — in one pre-registered, reproducible analysis.

### 1.1 What this programme will produce

| # | Deliverable | Type |
|---|---|---|
| D1 | A lawful, governed data assembly for event-week participation and covariates | Infrastructure |
| D2 | An open course-geometry feature set and feature dictionary for 5 km parkrun courses | Data + code |
| D3 | A pre-registered statistical analysis plan with published code and containers | Methods |
| D4 | Eight peer-reviewable papers: the six primary analyses in Section 7 (Papers 1–6), plus an environment-conditional economic evaluation (P7) and a governance/reproducibility protocol paper (P8) | Publications |
| D5 | A public website presenting methods, results and interactive instruments, with explicit provenance labelling | Platform |
| D6 | A prediction benchmark with temporal validation and proper scoring | Benchmark |

### 1.2 Explicit non-goals

- **No live requests to parkrun, and no circumvention of its bot protection.** parkrun states it does not condone scraping and its terms prohibit reproduction of participation data without permission. Acquisition is from **Internet Archive captures of already-public result pages only** (D-002): no request is sent to any parkrun host, no CAPTCHA is solved, no Save Page Now capture is requested, no mirror is used, and no page is redistributed. Individual-level records are archive-derived, de-identified at ingestion, held locally and never published (D-003); the waiver of the Board route is recorded in `qms/records/decisions/` as D-001.
- **No redistribution of parkrun data**, in raw or reconstructed form. The public site ships a clearly labelled synthetic corpus, not parkrun records.
- **No individual-level public outputs.** No table, chart or download may permit re-identification; small cells are suppressed (Section 8.9).
- **No claims of causality from cross-sectional association.** Causal language is reserved for the designs in WP3 that can support it.
- **No medical or training advice.** The site reports population-level associations, not individual prescriptions.

### 1.3 Why this ordering

Three constraints dictate the sequence:

1. **Access before analysis.** No Research Board application is made in this phase (D-001), so there is no approved dataset and no registration attributes. The individual-level panel is archive-derived, de-identified and held locally under `docs/plan-global-year.md` and QP-09; publication is aggregate-only. Analysis is contingent on the pilot verification in §3.5 and on the QMS controls that govern the data.
2. **Geometry before weather inference.** A weather coefficient estimated without a terrain term absorbs course differences. The course feature set must exist before any weather model is fitted.
3. **Estimands before prediction.** A prediction benchmark is meaningless until the outcome, population and horizon are fixed.

---

## 2. Programme architecture

| WP | Name | Depends on | Key output |
|---|---|---|---|
| WP0 | Governance, access, ethics | — | Approved application, DUA, ethics opinion, data management plan |
| WP1 | Ingestion and covariate assembly | WP0 | Versioned feature store; course geometry for all courses with public GPX |
| WP2 | Descriptive and environmental analysis | WP1 | Papers 1–2 |
| WP3 | Causal identification | WP2 | Paper 3 |
| WP4 | Catchment, inequality, event survival | WP1 | Paper 4 |
| WP5 | Retention and survival of participants | WP1, WP4 | Paper 5 |
| WP6 | Prediction, benchmark, economic conditioning | WP2–WP5 | Paper 6, live benchmark |
| WP7 | Platform and dissemination | continuous | Website, data descriptors, preprints |

---

## 3. Phase 0 — Governance and data access

### 3.1 Access routes, in order of preference

| Route | What it gives | Constraint |
|---|---|---|
| **parkrun Research Board** (AWRC, Sheffield Hallam) research support request | Anonymised registration and participation data, provided by parkrun to the approved principal investigator | Approval required; anonymity conditions; outputs acknowledged and supplied to the Board; no onward sharing |
| **Published aggregate statistics** (annual reports, event-history pages viewed manually) | Event-level counts for validation and public communication | Manual, non-systematic, not a research dataset; must not be bulk-harvested |
| **Third-party mirrors** | Nothing | Not used. Provenance and consent are unverifiable; redistribution breaches parkrun's terms |

**Decision (D-001, 7 December 2026):** no Research Board application is made in this phase, and inferential work does not wait on the Board route. The programme proceeds on the archive-derived, de-identified panel specified in `docs/plan-global-year.md`. Consequences, which bind every output: no claim of Board approval, data-use agreement or endorsement; no registration attributes (birth band, sex at registration, home event, deprivation decile); and the absence is stated as a limitation and as evidence about the field's access position (Gap 10). The Board route remains open and, if reopened, supersedes this decision by a further controlled record.

### 3.2 Application contents

> **Not exercised in this phase (D-001).** Retained for the record and for any future Board route; no application is being prepared or submitted now.

The Research Support Request would specify:

- **Purpose:** environmental and geographic determinants of participation, performance and retention; public-health relevance stated plainly.
- **Data requested:** anonymised registration attributes (year of birth band, sex category, registration date, home event, deprivation decile where held), participation records (event, date, finish time, age grade, volunteer credit flag), event metadata (location, start time, course identifier, founding date). **No names, no barcodes, no contact data, no free-text.**
- **Minimisation:** only fields with a stated analysis role; a field-by-field justification table is attached.
- **Retention:** analysis on an isolated encrypted volume; destruction 12 months after final publication; destruction certificate (aligned to `REG-06` and D-003).
- **Output control:** all outputs aggregate; cells with n < 10 suppressed; no event-level release for events with fewer than 30 finishers in the reporting window.
- **Named personnel**, institutional affiliation, ethics approval reference, conflicts of interest.
- **Commitments:** acknowledge the Board in every output; supply manuscripts and conference outputs to the Board; comply with parkrun brand guidelines (parkrun as one word, lower-case p, including at sentence start).

### 3.3 Ethics

- Institutional ethics approval before data transfer; amendment if the analysis plan adds a new data category.
- Legal basis: research in the public interest. No Board application is made in this phase (D-001), so no Board gatekeeper role is claimed; the archive-derived panel and its DPIA are recorded under `REG-02` and QP-18, and the absence of Board involvement is a stated limitation.
- No attempt at re-identification, no linkage to external person-level datasets, no use of the data to contact participants.
- A data protection impact assessment covering the isolated analysis environment, access logging, and the destruction schedule.

### 3.4 Licensing of covariates

| Source | Licence | Obligation |
|---|---|---|
| Open-Meteo historical weather (ERA5 / ERA5-Land) | CC-BY 4.0 (free tier, non-commercial) | Attribution; ≤10,000 calls/day, ≤5,000/hour, ≤600/minute; cache aggressively |
| Open-Meteo elevation (Copernicus DEM GLO-90) | Free, open | Attribution |
| OpenTopoData (SRTM 30 m / 90 m) | Free public API | ≤100 locations/request, 1 call/s, 1,000 calls/day |
| OpenStreetMap | ODbL 1.0 | Attribution; **share-alike on derived databases** — legal review required before publishing any OSM-derived course table |
| ONS Census 2021, English Indices of Deprivation 2019 | Open Government Licence | Attribution |
| US ACS; ABS SA2 | Public domain / CC-BY | Attribution |

The ODbL share-alike is the one that needs a decision, not a footnote: publishing a derived course-geometry database built from OSM ways may trigger ODbL obligations on that database. WP1 produces two artefacts — an internal geometry table, and a **publishable derivatives table** (scalars only: length, ascent, turning load) which legal review will clear or restrict.

### 3.5 Phase 0 exit criteria

1. D-001 signed, and every affected claim on the site and in `docs/claim-audit.md` reconciled with it (QP-13).
2. DPIA signed off for a locally held, de-identified archive panel (§3.3, QP-18).
3. Pilot verification passed: one event × 52 weeks parsed, keyed, reconciled and gated (QP-08, `docs/plan-global-year.md` §16).
4. Legal position recorded for ODbL on the published feature table and for archive-derived individual-level data (REG-02).
5. Data management plan and retention schedule deposited (QP-18).

### 3.6 Fallback if access is declined

> **Superseded for this phase by D-001 and `docs/plan-global-year.md`.** Retained as the position of record if the Board route is reopened.

Pre-register an **aggregate-only study** using event-history pages accessed manually at a rate consistent with normal browsing (no automation), covering a purposive sample of ~150 events, with all analysis at event-week level and no individual records. This supports Papers 0, 1, 2 and 4 at reduced power, and becomes the basis for a published commentary on data access in the field. It does **not** support Papers 3, 5 or 6.

---

## 4. Phase 1 — Ingestion and covariate assembly

### 4.1 Tables

```
events           event_id, name, country, lat, lon, founded_date, start_time_local,
                 timezone, course_id, status
event_week       event_id, iso_year, iso_week, date, finishers, volunteers,
                 first_timers, mean_time_s, median_time_s, p10_time_s, p90_time_s,
                 source, ingested_at
runners          runner_key (pseudonymous), birth_year_band, sex_category,
                 registration_date, home_event_id, imd_decile
runner_week      runner_key, event_id, date, finish_time_s, age_grade, pb_flag,
                 volunteer_flag, run_number
courses          course_id, length_m, laps, topology, surface_class,
                 straightness_index, sinuosity, turning_deg_per_km, corner_count,
                 ascent_m, climb_density_m_per_km, max_grade_pct, descent_ascent_ratio,
                 tree_cover_pct, water_distance_m, geometry_source, geometry_version
weather_event_week  event_id, date, t_apparent_mean, t_mean, rh_mean, precip_mm,
                 wind_max_kmh, gust_max_kmh, snow_depth_mm, wbgt_c, precip_24h,
                 precip_72h, precip_7d, t_mean_7d, heat_days_14d, anomaly_t
catchment        event_id, radius_m, population, median_age, pct_under18, pct_over65,
                 pct_female, imd_decile_pw, urban_share, car_ownership,
                 distance_to_next_event_km
forecast         event_id, date, lead_days, t_apparent_forecast, precip_forecast,
                 wind_forecast, source, issued_at
```

### 4.2 Join rules that must be fixed in advance

- **Event day** is the local calendar date of the run, not the UTC date. All weather joins use local time with the event's IANA timezone.
- **Race window** is 08:00–10:00 local for 09:00-start events; for events with a non-standard start time the window is start ±60 minutes.
- **Weather grid cell** is the nearest ERA5-Land grid point to the event's start coordinate; sensitivity analysis repeats with ERA5 0.25°. Grid-point elevation and event elevation are both recorded because ERA5-Land's lapse-rate correction can bias temperatures at altitude.
- **Catchment** is computed at 1, 3 and 5 km; the primary analysis uses 3 km. Population is apportioned by area-weighted intersection of census units with the buffer, not by centroid containment.
- **Duplicate events** (same course, renamed, relocated) are linked through a manual crosswalk with an evidence field; this crosswalk is a published artefact.
- **COVID period** 2020-03-16 to 2022-12-31 is excluded from primary models and analysed separately (Paper 4), because closure is a supply shock, not a demand response.

### 4.3 Missingness

Expected: GPX unavailable for a minority of courses; weather complete by construction; census complete; participant attributes partly missing (sex "prefer not to say", birth year band absent).

Rules:

- Course geometry missing → event excluded from geometry models, retained in weather models with a missing indicator; multiple imputation sensitivity.
- Participant attributes missing → never imputed for the primary return model; a "prefer not to say" category is retained because its missingness is informative.
- Weather missing → impossible for reanalysis; if a grid call fails, retry with exponential backoff, then mark the event-week incomplete and exclude from that model.

---

## 5. Phase 2 — Feature engineering

Every feature below is defined by a formula, has a unit, and is computed by versioned code. No feature may enter a model without an entry in `docs/data-dictionary.md`.

### 5.1 Course geometry

Input: official course GPX where published; otherwise a map-matched path from OSM foot routing, manually QA'd against the published course description. Paths resampled to 10 m spacing (`p_0 … p_n`), elevations from Copernicus DEM GLO-90, smoothed with a 5-point moving average.

| Feature | Definition | Unit | Notes |
|---|---|---|---|
| `length_m` | Σ great-circle distance between consecutive resampled points | m | Sanity check against 5,000 m ±2% |
| `net_displacement_m` | great-circle distance from start to finish | m | ≈0 for closed loops |
| `sinuosity` | length_m / max(net_displacement_m, 1) | ratio | **Only interpretable for open courses**; suppressed for loops |
| `hull_ratio` | length_m / perimeter(convex hull of path) | ratio | Loop-safe wiggliness measure, ≥1 |
| `turning_deg_per_km` | Σ\|Δθ\| over 10 m segments / (length_m/1000) | °/km | Heading smoothed over 5 points before differencing |
| `straightness_index` | 1 / (1 + turning_deg_per_km / 360) | 0–1 | 1 = perfectly straight; 0.5 = one full turn per km |
| `corner_count` | heading changes ≥45° with 20° hysteresis | count | Hysteresis prevents counting DEM/GPX jitter |
| `laps` | round(length_m / loop_length) from self-proximity detection | integer | A path point within 25 m of an earlier point >1 km back closes a lap |
| `topology` | loop / out-and-back / point-to-point / multi-lap | class | Manual QA of 100% of courses |
| `ascent_m` | Σ max(0, h_{i+1} − h_i) with 2 m threshold | m | Threshold suppresses DEM noise |
| `climb_density_m_per_km` | ascent_m / (length_m/1000) | m/km | Primary terrain variable |
| `max_grade_pct` | max over 200 m windows of Δh/Δd × 100 | % | Smoothed |
| `descent_ascent_ratio` | Σ max(0, −Δh) / ascent_m | ratio | Asymmetry / descent load |
| `surface_class` | length-weighted majority of OSM `surface` / `highway` tags | class | tarmac, gravel, grass, trail, mixed |
| `tree_cover_pct` | share of 10 m buffer intersecting OSM `natural=tree`, `landuse=forest`, `leisure=park` | % | Crude shade proxy; validated on a sample |
| `water_distance_m` | distance from course centroid to nearest OSM water polygon | m | Tests Gilburn's freshwater finding |

**Course Difficulty Score (CDS).** A pre-registered composite, reported with and without weights:

```
z_k = (x_k − median(x_k)) / IQR(x_k)        for k in {climb_density, turning_deg_per_km,
                                                          max_grade, surface_penalty, laps}

surface_penalty: tarmac 0, mixed 0.5, gravel 1.0, grass 1.5, trail 2.0

CDS = 100 × (0.40·z_climb + 0.25·z_turn + 0.15·z_grade
             + 0.10·z_surface + 0.10·z_laps)
```

Weights are fixed before outcome analysis. **Sensitivity:** 2,000 draws from a Dirichlet(α = 10·w) perturbation of the weight vector, reporting the Spearman rank correlation of event rankings and the range of the CDS coefficient. If the coefficient's sign flips across draws, the composite is reported as unstable and the components are interpreted individually. This is pre-specified, not a rescue attempt.

### 5.2 Weather features

| Feature | Definition |
|---|---|
| `t_apparent_mean` | Mean apparent temperature, race window, °C (ERA5-Land) |
| `t_mean` | Mean 2 m air temperature, race window |
| `rh_mean` | Mean relative humidity, % |
| `precip_mm` | Precipitation sum, race window |
| `wind_max_kmh`, `gust_max_kmh` | Max sustained wind and gust, race window |
| `snow_depth_mm` | Snow depth at window start |
| `wbgt_c` | WBGT proxy from Stull wet-bulb (`Tw`) plus globe estimate; recorded as an alternative exposure |
| `precip_24h`, `precip_72h`, `precip_7d` | Antecedent precipitation sums (ground conditions) |
| `t_mean_7d` | 7-day mean temperature (acclimatisation proxy) |
| `heat_days_14d` | Count of prior 14 days with max temp >25 °C |
| `anomaly_t` | Race-window temperature minus the 1991–2020 same-ISO-week mean for that grid cell |

**Stull wet-bulb approximation** (used only for the WBGT proxy, recorded for transparency):

```
Tw = T·atan(0.151977·(RH + 8.313659)^0.5) + atan(T + RH)
     − atan(RH − 1.676331) + 0.00391838·RH^1.5·atan(0.023101·RH)
     − 4.686035
```

**Forecast features** (WP3): archived forecast temperature/precipitation with lead time 1–7 days; `forecast_error = realised − forecast`. Available from 2021 through the historical-forecast archive; earlier years use a reanalysis-as-proxy with an explicit limitation.

#### 5.2.1 Environmental covariates (v2 extension, live 2026-12-08)

The weather set above describes the air. These variables describe the *light* and
the *ground*, which decide whether an otherwise identical 09:00 start is cool or
already warming: at UK latitudes sunrise moves by more than four hours across a
year, so 09:00 in December is before dawn and 09:00 in June is three hours into
the day's heating.

| Feature | Definition | Unit |
|---|---|---|
| `sun_elevation_deg` | Solar elevation at the event start, NOAA solar position algorithm, local clock time | ° |
| `sun_azimuth_deg` | Solar azimuth at the event start, clockwise from north | ° |
| `sunrise_local`, `sunset_local`, `solar_noon_local` | Daily sun times for the event date, from the archive's own ephemeris | local time |
| `daylight_hours`, `sunshine_hours` | Day length and bright-sunshine duration | h |
| `uv_index_max` | Daily maximum UV index (recorded unavailable where the reanalysis grid does not serve it) | index |
| `shortwave_wm2`, `direct_normal_irradiance_wm2` | Mean global and direct-beam radiation over the race window | W/m² |
| `vapour_pressure_deficit_kpa` | Mean VPD over the race window — evaporative demand, the heat-stress term | kPa |
| `wet_bulb_c`, `saturation_vapour_pressure_kpa` | Stull wet-bulb and Tetens saturation pressure, computed locally | °C / kPa |
| `dew_point_c` | Mean dew point over the race window | °C |
| `et0_mm` | FAO-56 reference evapotranspiration over the window | mm |
| `soil_moisture_0_7cm` | Volumetric soil moisture, 0–7 cm — the "muddy course" variable | m³/m³ |
| `wind_direction_deg`, `gust_kmh` | Mean wind direction and maximum gust (an out-and-back is penalised asymmetrically by a crosswind) | °, km/h |
| `precipitation_24h_mm`, `precipitation_72h_mm`, `precipitation_168h_mm` | Antecedent precipitation ending the hour before the start | mm |
| `temperature_max_c`, `temperature_min_c` | Daily envelope for the event date | °C |

The race window is fixed at 90 minutes from the local start hour (07:00 in
Brisbane, 09:00 in London and Amsterdam), which covers the tail of a parkrun
field. Start hour is chosen by timezone, not by event, and is recorded per file.

### 5.3 Demographic and spatial features

Population within 1/3/5 km; median age; share under 18 and over 65; share female; population-weighted IMD decile; urban share; car ownership; **distance to the next-nearest event** (a supply/competition term that is almost always omitted).

### 5.4 Participant features (approved data only)

Age band, sex category, registration vintage, home event, runs in the trailing 28 and 364 days, lifetime runs, PB, age grade, tourism count (distinct events), volunteer credits, and **first-run conditions** (the weather and course of a runner's debut), which is the exposure for the retention model.

### 5.5 Leakage rules

Features must be computable **at the time the outcome is determined**. No feature may use information from the outcome week or later: trailing windows end the day before the run; event size is the size of *prior* weeks; catchment data are the census vintage in force. A prediction model that uses same-week finisher counts to predict same-week finisher counts is a tautology, and the pipeline will reject it at review.

---

## 6. Phase 3 — Analysis

### 6.1 Estimands

| ID | Estimand | Population | Outcome | Contrast |
|---|---|---|---|---|
| **E1** | Rate ratio of weekly finishers per +1 °C race-window apparent temperature | All captured events, 2004–2026, excluding COVID | Finisher count | +1 °C vs reference 11 °C, within event |
| **E2** | Rate ratio per +5 mm race-window precipitation | As E1 | Finisher count | +5 mm |
| **E3** | Difference in mean finish time per 1 SD of CDS | Events with geometry | Mean finish time | +1 SD CDS |
| **E4** | Odds ratio of returning within 8 weeks per CDS quartile | First-time adult finishers | Return (yes/no) | Q4 vs Q1 |
| **E5** | Hazard ratio of event closure per 1 SD of catchment deprivation | All events | Time to closure/suspension | +1 SD |

### 6.2 Primary model (E1, E2)

```
log E[ y_it ] = α_i + γ_t + f(T_it) + β1·precip_it + β2·wind_it
                + β3·snow_it + δ·holiday_it + θ·event_age_it + log(N_i)

y_it     finishers at event i, ISO week t
α_i      event fixed effects            (absorbs catchment, course, country, founding)
γ_t      ISO year-week fixed effects    (absorbs national shocks, school holidays, COVID)
f(·)     natural cubic spline, 4 df, knots at p10/p50/p90 of T within country
N_i      exposure offset: catchment population (3 km), or event mean size in a
         pre-period for the sensitivity specification
SEs      two-way cluster-robust by event and ISO week (Cameron–Gelbach–Miller)
```

Estimated by Poisson pseudo-maximum-likelihood; if the Pearson dispersion statistic exceeds 1.5, re-estimated as negative binomial (NB2) and both reported. The spline curve is reported as a rate-ratio plot with 95% CI against the 11 °C reference, plus the implied marginal effect at 5, 11, 18, 25 and 30 °C.

**Why event fixed effects.** They remove every time-invariant confounder — course, catchment, country, climate normals, founding cohort — at the cost of identifying only within-event variation. That is exactly the variation of interest, and it is why the design does not need to "control for" course type when estimating weather.

**Negative control.** Future weather (t+7) must not predict attendance conditional on current weather. A significant coefficient is evidence of a specification error, not of precognition, and triggers review.

### 6.3 Composition decomposition (extensive vs intensive margin)

For each event-week, model three outcomes jointly:

1. `finishers` (count, Poisson/NB as above);
2. `share_first_timers` and `share_female`, `share_over_55` (fractional logit or beta regression);
3. within-runner time change, for runners observed in consecutive weeks (OLS with runner fixed effects — a runner-level panel, which is the cleanest way to separate "who came" from "how fast they ran").

A significant weather effect on (1) with no effect on (2) means weather changes *how many* attend; an effect on (2) with none on (1) means it changes *who* attends. Both are publishable, and conflating them is Gap 4.

### 6.4 Course geometry (E3)

```
mean_time_it = α_i + γ_t + f(T_it) + β·CDS_i + ζ·(CDS_i × ability_i)
               + λ·surface_i + ε_it
```

`ability_i` is proxied by the event's age-graded median (which is itself terrain-dependent — acknowledged as a limitation and addressed by using the age-grade distribution's median rather than the mean, and by a sensitivity model with runner fixed effects on the subset with repeat runs at different courses). The identifying variation for CDS is **cross-sectional**, so the estimate is associational; the runner-fixed-effects tourism subsample is the closest thing to a causal design available and is reported as such.

### 6.5 Retention and survival (E4)

- **Kaplan–Meier** of time from first run to second run, by CDS quartile, sex, age band; log-rank tests with Bonferroni correction across the pre-specified stratifications.
- **Cox proportional hazards** with a shared frailty (random intercept) for event; covariates: CDS quartile, first-run apparent temperature, first-run precipitation, event size that week, first-timer share, age band, sex, IMD decile, season of first run. Proportional-hazards assumption tested with Schoenfeld residuals; if violated for CDS, a time-varying coefficient is reported.
- **Discrete-time hazard** (complementary log-log) as a robustness check with week-specific baseline hazards, because parkrun participation is observed in discrete weekly intervals.
- **Competing risk:** volunteering without running is not a failure; a sensitivity analysis treats a volunteer credit as a censoring event.

### 6.6 Event survival (E5)

Discrete-time hazard of an event ceasing to operate (closure, long suspension), with event age, catchment population, deprivation, course type, founding cohort and distance to the next event. Clustered by country. This is a new estimand for the field (Gap 7) and is reported with a clear caveat: closure is an organisational decision, so the model describes where events fail, not why.

### 6.7 Inference discipline

- **Multiplicity:** Benjamini–Hochberg FDR at q = 0.05 within three pre-specified families (weather main effects; course main effects; effect modification). No FDR control across exploratory analyses, which are labelled exploratory.
- **Reporting:** effect estimates with 95% CIs, not p-values alone; the number of event-weeks and events contributing to each estimate; the estimator and its version.
- **Clustering:** two-way clustered SEs for panel models; wild cluster bootstrap when the number of clusters is small (country-level analyses).
- **Sensitivity (pre-specified):** ERA5 vs ERA5-Land; 1/3/5 km catchments; CDS weight perturbation; with/without COVID years; complete-case vs imputed; alternative exposure (air temperature vs apparent temperature vs WBGT); exclusion of events with fewer than 30 finishers; exclusion of the first 12 months of each event's life.
- **Placebo tests:** future weather; a random reallocation of weather across event-weeks preserving the seasonal structure; a "course geometry" placebo using a permuted geometry vector.
- **Equivalence and precision:** where an effect is null, report the CI and state what magnitude can be excluded. "No effect" is not a finding.

### 6.8 Power

Power will be computed by **simulation**, not asserted, before the primary analysis is unblinded. The simulation resamples event-week panels from the observed design with a known injected effect (rate ratios 0.98–1.02 per °C), an assumed within-event temperature SD of ~5.5 °C, and an event-level ICC for attendance. The minimum detectable effect at 80% power, with the actual number of events and weeks, will be reported in the data descriptor and in every paper's limitations. If the design cannot detect the smallest effect of interest, the estimand is revised before analysis rather than after.

---

## 7. Phase 4 — Prediction and publication

### 7.1 Prediction protocol (Paper 6)

- **Outcome:** finishers at event-week level, 1 and 4 weeks ahead.
- **Features:** frozen from WP1/WP2; weather **forecast** at the appropriate lead time (never realised weather).
- **Models:** (a) seasonal-naïve baseline (same week last year, 4-week mean); (b) Poisson GLM with the E1 specification; (c) regularised regression (elastic net); (d) gradient boosting. Baselines are mandatory; a complex model that does not beat seasonal-naïve is not reported as a result.
- **Validation:** nested cross-validation — outer 5-fold **grouped by event** (so no event appears in both train and test), inner 5-fold for tuning; plus a **temporal holdout** of the final 52 weeks. No random row-wise splitting.
- **Scoring:** MAE, RMSE, Poisson deviance, CRPS for the predictive distribution, and calibration (observed vs predicted deciles). Reported with bootstrap CIs.
- **Interpretation:** SHAP or partial dependence, labelled as description of the fitted model, never as causal effect.
- **Pre-registration:** the feature list, model classes, hyperparameter grids, scoring rules and holdout are registered before the holdout is touched.

### 7.2 Publication plan

| Paper | Working title | Design | Target outlet | Gap |
|---|---|---|---|---|
| 0 | *A reproducible geometry and covariate framework for 5 km parkrun courses* | Data descriptor | *Scientific Data* / *BMC Research Notes* | G2, G10 |
| 1 | *Weather and weekly participation across the global parkrun network* | Event-week panel, FE | *Preventive Medicine* / *Environmental Research* | G1, G11 |
| 2 | *Terrain, weather and 5 km performance: separating course from climate* | Panel + cross-section | *J Sports Sci* / *Eur J Sport Sci* | G2, G3, G4 |
| 3 | *Forecast versus realisation: a natural experiment in outdoor participation* | Instrumental variable / forecast error | *SSM–Population Health* / *PLOS ONE* | G5 |
| 4 | *Catchments, inequality and the survival of community running events* | Spatial join; hazard model | *Health & Place* | G6, G7 |
| 5 | *First impressions: course difficulty and the hazard of not returning* | Kaplan–Meier, Cox frailty | *BMJ Open Sport & Exercise Medicine* | G8 |
| 6 | *A benchmark for participation forecasting, and environment-conditional social value* | Nested CV; SROI | *PLOS Digital Health* / *BMC Public Health* | G9, G12 |

Each paper: pre-registered analysis plan, published code, containerised environment, data statement naming the access route and approval, and a contribution-to-field paragraph that states what would falsify the claim.

### 7.3 Authorship and governance

Contributorship per CRediT. If the Board route is reopened, parkrun Research Board acknowledged in every output and manuscripts supplied to the Board before submission (not applicable this phase, D-001). No author will hold an undeclared financial relationship with parkrun or a competing event operator.

---

## 8. Statistical analysis plan — consolidated specification

### 8.1 Design summary

Observational panel: events × ISO weeks. Unit of analysis is the event-week for attendance models; the appearance is the unit for the within-person models. Individual-level (de-identified) data are used for the return hazard, off-panel attendance, within-person time and age-grade change, detraining and weather response, as specified in `docs/plan-global-year.md` E1–E6. No individual row is published (D-003).

### 8.2 Outcomes

| Role | Outcome | Model family |
|---|---|---|
| Primary | Weekly finisher count | Poisson / NB2 with exposure offset |
| Secondary | Mean and p50 finish time | OLS with event FE |
| Secondary | Share of first-timers, female, 55+ | Fractional logit |
| Secondary | Return within 8 weeks | Logistic; Cox |
| Secondary | Event closure | Discrete-time hazard |
| Prediction | Finishers at 1 and 4 weeks | Poisson GLM, elastic net, GBM |

### 8.3 Covariates

Event FE; year-week FE; weather spline; precipitation; wind; snow; holiday indicator; event age; catchment population (offset); course geometry in cross-sectional models; IMD in catchment models. **No covariate may be a post-treatment variable** — event size in the outcome week is excluded from models of that week.

### 8.4 Functional form

Natural cubic splines for temperature (4 df; 3 and 5 df sensitivity), linear terms for precipitation and wind after checking for non-linearity with a spline, log-transformed catchment population, CDS as continuous and in quartiles (both reported; quartiles for interpretability, continuous for the primary test).

### 8.5 Effect modification (pre-specified)

By country, by event size quintile, by catchment deprivation quintile, by course CDS tertile, by season. Each interaction is tested with a single likelihood-ratio test, and the family is FDR-controlled.

### 8.6 Missing data

Multiple imputation by chained equations (20 imputations) for course geometry and participant attributes; the outcome and event FE are included in the imputation model. Primary analysis pooled by Rubin's rules; complete-case analysis reported alongside. Missingness mechanism assessed by comparing included and excluded events.

### 8.7 Measurement error

- DEM: Copernicus GLO-90 vertical error of a few metres dominates short-window ascent; hence the 2 m threshold and 25 m resampling. Sensitivity: SRTM 30 m at 100 m resampling.
- Weather: ERA5-Land (~11 km) vs ERA5 (~25 km); grid-point vs event elevation bias.
- Finish time: chip-timed by parkrun; assumed near-exact, with a small number of manual entries.

### 8.8 Clustering and dependence

Two-way cluster-robust SEs (event, ISO week) for all panel models. Country-level analyses use wild cluster bootstrap. **For the archive panel (`docs/plan-global-year.md`), the effective weather clusters are countries, not events**: cluster at country level, report the effective cluster count, and treat event-clustered SEs as optimistic. Prediction uses grouped CV by event.

### 8.9 Disclosure control

- Minimum cell size **k = 10** for any published cross-tabulation, matching `docs/data-dictionary.md` §7 and D-003. The earlier k = 5 figure is superseded.
- No event-level statistics for events with fewer than 30 finishers in the reporting window.
- No release of runner-level records, pseudonymised or otherwise.
- Rare combinations (very old age band × small event × unusual course) suppressed.
- Small-area joins published at LSOA/SA2 aggregation or coarser, never at address level.

### 8.10 Software

R (lme4, survival, mgcv, sandwich, fixest) and/or Python (statsmodels, lifelines, scikit-learn, LightGBM). Both are acceptable; **one** is chosen at Phase 1 and pinned. Every table in every paper is generated by a single script from the versioned feature store.

---

## 9. Data dictionary — outline

`docs/data-dictionary.md` will define, for every field: name, description, unit, type, permitted values, derivation, source, version introduced, missingness rule, disclosure class.

Sections: `events`; `event_week`; `courses`; `weather_event_week`; `forecast`; `catchment`; `runners`; `runner_week`; `crosswalk_events`; `derived_cds`; `model_outputs`.

The dictionary is a controlled artefact: a feature not in it may not enter a model, and any change increments the feature-store version.

---

## 10. Risk register

| # | Risk | Likelihood | Impact | Mitigation |
|---|---|---|---|---|
| R1 | Research Board declines or delays approval | Medium | Critical | Early application; fallback aggregate-only design (3.6); publish the access constraint as a finding |
| R2 | Accidental live request to a parkrun host, or breach of its terms | Low | Critical | Archive-only acquisition (D-002); request log asserted free of parkrun hosts by `qa-parkrun-year`; no CAPTCHA solving; no Save Page Now; no page redistribution; legal position recorded in REG-02 |
| R3 | Re-identification of a participant | Low | Critical | No names, clubs or barcodes; HMAC keys with a local salt; no person rows published; k≥10 on every cell; no external linkage; DPIA |
| R4 | ODbL share-alike triggered by published course table | Medium | High | Legal review; publish scalars only, or restrict to internal use |
| R5 | GPX unavailable for a large share of courses | High | Medium | OSM map-matching with manual QA; report coverage explicitly; missing-indicator sensitivity |
| R6 | DEM noise inflates ascent | High | Medium | 25 m resampling, 2 m threshold, smoothing; sensitivity across DEMs |
| R7 | Weather coefficient confounded by event-level promotion | Medium | High | Event FE; first-timer share as promotion proxy; negative-control test; limitation stated |
| R8 | Composition change mistaken for attendance change | Medium | High | Extensive/intensive decomposition (6.3); within-runner panel |
| R9 | Multiple testing inflates false positives | High | High | Pre-specified families; BH FDR; pre-registration |
| R10 | Findings do not replicate outside the UK | Medium | Medium | Country-stratified estimates; report heterogeneity rather than pooling silently |
| R11 | Publication bias toward significant weather effects | Medium | Medium | Pre-registration; report nulls with CIs; deposit analysis plans |
| R12 | Compute/storage cost of a 10^6-row panel with splines and FE | Low | Low | Fixed-effects demeaning, sparse matrices, chunked ingestion |
| R13 | Organisational sensitivity to findings about event closures | Medium | Medium | Pre-submission review with the Board; framing focused on support, not blame |
| R14 | Brand/legal issues in using the parkrun name on a public site | Medium | Medium | Clear non-affiliation statement; brand guidelines; no logo use without written permission |
| R15 | Availability selection bias: the archive-coverage screen selects large, old, well-archived events | High | High | Full census published for all candidates; inclusion logit on size, age and country; inverse-probability weights as sensitivity; "not representative" stated everywhere |
| R16 | Effective weather cluster count is ~10 countries, not 100 events, so event-clustered SEs overstate precision | High | High | Country-level clustering with wild bootstrap; effective cluster count and design effect reported; country-stratified estimates pre-specified |
| R17 | Internet Archive throttling, 429s or outage during a 5,000-page collection | High | Medium | ≥3 s sequencing, descriptive User-Agent, `Retry-After`, resumable manifest, prior contact with `info@archive.org`, stop rule at >10% 429 twice, 40-event fallback logged as a deviation |
| R18 | Re-identification from quasi-identifiers (age group × sex × event × exact time) | Medium | Critical | No person rows published; banded trajectories only; k≥10; no linkage to external person-level data; DPIA records the residual risk |
| R19 | QMS drift: procedures written but not followed | Medium | High | `qa-qms.mjs` enforcement in every build; twice-yearly internal audit; quarterly management review; CAPA with effectiveness checks |

---

## 11. Platform specification (D5)

### 11.1 Purpose

The website is a **methods-and-results instrument**, not a marketing page and not a data repository. It must let a reviewer see exactly what was estimated, on what data, with what uncertainty, and let a curious runner explore the same relationships interactively.

### 11.2 Provenance policy (non-negotiable)

Every chart carries one of three labels:

| Label | Meaning |
|---|---|
| **Measured** | A value taken from a cited published source, with the citation visible |
| **Derived** | Computed by this programme's pipeline from licensed inputs; the pipeline version is named |
| **Simulated** | Generated by the documented synthetic corpus generator, calibrated to published moments; **not parkrun records** |

The site must never present a simulated number as a parkrun measurement. The synthetic corpus exists so that the interface and the estimators can be demonstrated and reproduced before data access is granted; its generator is published, seeded and deterministic, so anyone can regenerate the exact figures shown.

### 11.3 Sections

1. **Hero** — what the programme is, in one sentence, with the scale of the network.
2. **Data access** — the honest verdict: public visibility is not open licensing; scraping is not condoned; the Research Board route; the covariate stack and its licences.
3. **Literature** — evidence table, synthesis, gaps.
4. **Variables** — the feature taxonomy: event, course, weather, calendar, catchment, runner.
5. **Course lab** — geometry definitions, CDS, elevation profiles, topology, and the geometry–performance relationship.
6. **Weather** — exposure–response curves, lags, effect modification, negative controls.
7. **Model** — the specification, diagnostics, and an interactive counterfactual explorer driven by the fitted coefficients.
8. **Retention** — Kaplan–Meier curves, hazard ratios, first-impression effects.
9. **Catchment** — map, reach, deprivation gradients, event survival.
10. **Market view** — attendance index, drawdown, volatility, forecast fan chart (the "finance" lens).
11. **Papers** — the publication plan with estimands and status.
12. **Methods** — SAP summary, assumptions, limitations, reproducibility checklist, provenance.

### 11.4 Engineering constraints

- Static build; no server-side secrets; no third-party analytics or trackers.
- Charts drawn as inline SVG with accessible text alternatives; no chart library required for the core figures.
- Colour is never the only encoding; every series is also labelled or patterned.
- The synthetic corpus is generated client-side from a seeded PRNG so the bundle stays small and every figure is reproducible from the published generator.
- Explicit "not affiliated with parkrun" statement in the footer, with attribution to Open-Meteo, OpenStreetMap, Copernicus and ONS where their data underlie a derived figure.

### 11.5 Delivery — site v1.0 (2026-12-08)

Every §11.3 item is on the built page. Two are delivered inside another section
rather than as their own heading, because they read as part of that argument:

| §11.3 | Delivered as | Anchor |
|---|---|---|
| 1 Hero | Programme statement and network scale | `#top` |
| 2 Data access | Openness: licence verdict, archive route, source ledger | `#open` |
| 3 Literature | Programme: gap analysis and the scraper ecosystem, counted | `#programme` |
| 4 Variables | Variable dictionary and provenance chips | `#variables` |
| 5 Course lab | Terrain: CDS, profiles, geometry–pace relationship | `#terrain` |
| 6 Weather | Temperature, rain, lags, marginal effects | `#weather` |
| 7 Model | Specification, weather coefficients, out-of-sample test, counterfactual machine | `#model` |
| 8 Retention | Kaplan–Meier, hazards, first-impression effects | `#retention` |
| 9 Catchment | People: deprivation gradient, composition, field size | `#people` |
| 10 Market view | Retention: index, 12-month mean, drawdown, volatility, six-month fan | `#retention` |
| 11 Papers | Programme: publication plan, estimands, status | `#programme` |
| 12 Methods | Programme: SAP summary, assumptions, limitations, reproducibility | `#programme` |

Gate evidence for this delivery is in `qms/records/releases/REL-2026-12-08.md`:
nine gates at exit 0, including a route crawl of every anchor, a render pass at
390 and 1440 px with no clipped, low-contrast or console-error findings, and a
visitor-level audit (`qa-site`) that fetches every referenced asset, decodes all
11 sections, rejects placeholder text, and follows all 85 internal links with
zero broken.

---

## 12. Reproducibility checklist

- [ ] Analysis plan registered (OSF or PROSPERO) before outcome data are touched.
- [ ] One pinned environment (container image digest recorded in every paper).
- [ ] Fixed random seeds for imputation, bootstrap, simulation and model fitting.
- [ ] Versioned feature store; every table records the feature-store version that produced it.
- [ ] One script per table and figure; no manual spreadsheet steps.
- [ ] Raw inputs hashed; derived artefacts addressed by content hash. **NOT YET IMPLEMENTED** — the chain is specified in QP-11 and `docs/plan-global-year.md` §14.1. Until the identifiers exist in the run manifest, the aggregate table and the site, no dataset may be described as content-addressed.
- [ ] Synthetic demo corpus generator published and seeded, so the public site is exactly reproducible.
- [ ] No redistribution of parkrun data; the repository contains code, dictionaries and synthetic data only.
- [ ] Every paper's data statement names the access route (Internet Archive captures), the decision record (D-001) and the capture dates; no approval reference is claimed where none exists.
- [ ] Independent replication attempt by someone outside the team before submission (internal "red team").
- [ ] All outputs supplied to the parkrun Research Board — **not applicable this phase (D-001)**; becomes a release condition if the Board route is reopened.

---

## 13. Timeline

| Phase | Months | Milestone |
|---|---|---|
| 0 | 0–3 | Application submitted; ethics; legal opinion on ODbL; SAP v1 registered |
| 1 | 3–7 | Data transfer; feature store v1; course geometry for all courses with GPX; data descriptor drafted |
| 2 | 7–11 | Weather panel estimated; Papers 1 and 2 submitted |
| 3 | 10–13 | Forecast-error design; Paper 3 |
| 4 | 11–15 | Catchment joins; event-survival model; Paper 4 |
| 5 | 13–16 | Retention models; Paper 5 |
| 6 | 15–18 | Prediction benchmark; environment-conditional SROI; Paper 6; platform public release |

Dependencies are hard: Paper 2 cannot be submitted before the geometry table is frozen, and Paper 6 cannot start before the feature store is frozen at the end of Phase 5.

---

## 14. Decisions required before Phase 0 closes

1. **Institution and principal investigator** for the Research Board application.
2. **R or Python** as the single analysis language.
3. **Primary exposure:** apparent temperature or WBGT — the SAP fixes one, the other is secondary.
4. **Catchment radius:** 3 km primary, 1 and 5 km sensitivity (proposed).
5. **Legal position on publishing OSM-derived course features.**
6. **Whether the site launches before data access** with the synthetic corpus only, or after Phase 1.

---

## 15. Phase 1b — Open acquisition, provenance and geometry (v2, executed 2026-12-08)

### 15.1 Why this section exists

Phase 0 assumed the Research Board would supply participation data. That route is
closed at the time of writing (the Board states it is not accepting new research
support requests), and parkrun states plainly that it does not condone scraping.
The programme therefore splits acquisition in two: an **open half** that can run
today and a **gated half** that cannot run without a decision by the owner. Both
halves are specified here so this document remains the single source of truth.

### 15.2 Access posture

| Posture | Content | Status |
|---|---|---|
| **A — open only** | OSM (ODbL), Copernicus DEM, Open-Meteo (CC-BY), ONS/ABS/ACS/IMD (OGL and equivalents) | **in force** |
| B — archive-only expansion | Wayback captures of parkrun pages, aggregates only, every dataset tagged `needs-review` | **authorised by owner 2026-12-08 (D-005), executed** |
| C — Research Board | Anonymised registration/participation extract under a data-use agreement | submit when the Board reopens |

No posture authorises a request to a parkrun host, CAPTCHA solving, Save Page Now,
or redistribution of person-level rows. D-002 stands unchanged.

### 15.3 Environmental covariates — executed

`pipeline/src/environment.py` retrieves, per event, the full ERA5/ERA5-Land
environmental record and reduces it to one row per Saturday: heat and humidity,
radiation and evaporative demand, ground state, wind vector and gusts, and solar
geometry. It is field-compatible with `weather.py` on the overlapping names, so
existing feature code consumes the new rows unchanged. The variable list is
specified in §5.2.1; the solar ephemeris is cross-checked against the archive's
own sunrise/sunset, and sun elevation is computed locally from NOAA's algorithm
so it is available even where the archive omits an ephemeris.

Timestamps need one careful conversion. The archive returns naive timestamps in
a *fixed-offset* zone announced by `utc_offset_seconds`: local wall clock where
the zone has no DST (Brisbane, +36000), and UTC where it does (London, +0, so a
summer sunrise reads 03:44 rather than 04:44 BST). The offset from the response
is attached, then converted to the named zone for reporting; anything else —
assuming UTC, or assuming the label means local time — shifts London by an hour
for half the year or Brisbane by ten hours all year.

Two requests per event (core, then extended). A variable the grid does not serve
is recorded in `variables.unavailable` — `uv_index_max` is one, since the ERA5
archive returns it as null even when accepted. A silent null would be an
inferred gap; a recorded one is a gap.

### 15.4 Execution record — 2026-12-08

| Event | Saturdays | Timezone | Start | Unavailable |
|---|---|---|---|---|
| bushy | 52 | Europe/London | 09:00 | uv_index_max |
| wimbledon | 52 | Europe/London | 09:00 | uv_index_max |
| newfarm | 52 | Australia/Brisbane | 07:00 | uv_index_max |
| southbank | 52 | Australia/Brisbane | 07:00 | uv_index_max |
| chermside | 52 | Australia/Brisbane | 07:00 | uv_index_max |
| delftsehout | 52 | Europe/Amsterdam | 09:00 | uv_index_max |

312 event-weeks, 0 fetch failures, written to `data/environment/<slug>-2025.json`
with an index at `data/environment/index.json`. Retrieved by
`PYTHONPATH=pipeline python3 -m src.environment --events ... --year 2025`.

The files were regenerated on 2026-12-08 after the unit tests exposed three
defects in the first pass (§15.10). Committed values and code therefore agree;
the provenance gate still classifies all seven files as `open` (CC-BY).

### 15.5 Course geometry ladder

The site currently draws synthetic outlines. Replacing them requires geometry,
and the measured position is not encouraging: of six events checked, exactly one
(Delftse Hout) has an OSM `network=parkrun` route relation, and its mapped ways
total **2.66 km** — a partial or lap loop, not a 5 km course. Archived parkrun
course pages embed Google *My Maps* iframes whose documents have no Wayback
captures at all, and none linked a GPX.

| Rung | Source | Output | Status |
|---|---|---|---|
| 1 | OSM `network=parkrun` route relation | exact mapped geometry | available for few events; must pass QA |
| 2 | OSM foot graph, map-matched to the published course description | derived approximate loop | planned, manual QA per course |
| 3 | Manual trace over OSM/orthophoto, recorded as such | approximate loop | fallback |
| 4 | none | no GPX; event excluded from geometry models with a missing indicator | — |

Acceptance rules (any failure ⇒ `rejected` or `needs-review`, never shipped):
length 5,000 m ±2% (or laps × loop length explaining the difference); start
within 500 m of the published coordinate; loop closure <50 m; no segment jumping
across water or buildings; no 30 m elevation step between adjacent 10 m samples;
and a round-trip through `course.py` reproducing the emitted metrics.

### 15.6 Provenance registry

`data/provenance.json` registers every dataset with source, method, licence,
attribution, retrieval date, `openness` (`open` / `needs-review` / `restricted`),
whether redistribution is permitted, whether it is person-level, its k-threshold
and the code path that reads it. `tools/qa-provenance.mjs` (npm `qa:provenance`)
fails the build when a data file is unregistered, an entry is incomplete, a glob
matches nothing, a file matches two datasets, or `src/` reads restricted data.

Current coverage: **10 datasets, 48 files** — 3 open, 7 `needs-review`, 0
restricted. The pseudonym salt is listed under `excluded` with a written reason
(local-only key, git-ignored, never committed) rather than silently skipped.

### 15.7 Visual and predictive scope

The chart programme is grouped by the grammar each family implies: clinical /
biological (4PL dose–response, Michaelis–Menten saturation, allometric scaling,
Kaplan–Meier with risk tables, population pyramids, Bland–Altman), financial
(GARCH volatility, drawdowns, Lorenz/Gini, OHLC pace candles, rolling beta,
co-movement network, waterfall), and engineering / SPC (XmR control charts,
CUSUM/EWMA, response-surface contours, phase portraits, Weibull reliability,
tornado, funnel and caterpillar plots) — plus the narrower set the parkrun
literature itself uses, so published comparisons are like-for-like.

Prediction targets, in order of how well the data supports them: weekly
attendance; finish-time quantiles; return probability; course-to-pace residual;
next-week nowcast. Baselines are specified first (negative-binomial GLMM,
quantile regression, Cox); gradient boosting must beat them on rolling-origin
CRPS to be kept. Deep sequence models are **not** justified at current volume
and are deferred until the real panel exists.

### 15.8 Gates added

| Gate | Assertion |
|---|---|
| `qa-provenance` | registry completeness, openness discipline, no restricted reads from `src/` |
| `qa:environment` | offline unit tests for the environmental module: solar position against physics anchors, fixed-offset time conversion, unavailable-field detection, committed-data consistency, 52-Saturday completeness |
| `qa-courses` (planned) | every GPX parses, length within tolerance or flagged, attribution present |

The existing gates are unchanged: `qa-qms`, `qa-claims`, `qa-coverage`,
`qa-prior-art`, `qa-github-scan`, `qa-parkrun`, `qa-routes`, `qa-site`,
`qa-render`.

### 15.9 What remains gated

Publication of OSM-derived geometry under ODbL (`REG-02` L7 currently states none is
published — no candidate has passed §15.5 yet, so nothing changed), the repository
licence, and any claim on the site that asserts a figure is real when it is simulated.
Results acquisition itself is no longer gated: posture B was authorised on
2026-12-08 and executed (§15.11). Person-level rows remain unpublished, and no
request is ever made to a parkrun host.

### 15.10 Defects found by the tests, and what changed

The first version of this module had no test at all, and the numbers it wrote
looked plausible because the errors were seasonal and latitude-dependent.

| Defect | Symptom | Fix |
|---|---|---|
| Timestamps assumed to be UTC | London summer sampled an hour late (09:00 UTC = 10:00 BST); Brisbane sampled ten hours late | Attach `utc_offset_seconds` to the naive axis, then convert to the named zone via `zoneinfo`; `start_utc` is now recorded explicitly |
| Azimuth measured from south | A 09:00 summer start reported 291° where the sun is at 97° east | Rotate the NOAA result by 180° so azimuth is clockwise from north |
| Daily sun times looked up by UTC date | A 07:00 Brisbane start picked the previous day's sunrise, reporting 16:37 for a 06:37 sunrise | Key the daily block by the **local** date of sunrise and look up by that |
| All-null columns passed through as values | `uv_index_max` was null in every row with no record that it was unavailable | `mark_unavailable` records all-null columns; partial nulls stay as missing values |

`pipeline/tests/test_environment.py` runs offline and covers: solstice maximum
elevation at both event latitudes (summer and winter) against the geometric
anchor `90 - |lat - declination|`; azimuth at solar noon; the sun's -0.833°
elevation at the archive's published sunrise (an independent ephemeris); the
sign flip across sunrise; the fixed-offset and DST conversions on specific
Saturdays; `mark_unavailable` firing and not firing; sunrise < solar noon <
sunset, daylight duration versus the interval, and start-hour elevation sign in
the committed files; and exactly 52 Saturday rows per year.

### 15.11 Decision D-005 — archived results and course geometry, executed

Owner instruction, 2026-12-08: *"the results scraping you need to do on internet archive
like previously … course geometry … include them … update the site so the page shows
populated real data and new analyses."* That authorises posture B for the archive route
and asks for geometry. Both were executed the same day.

**Publication rule.** Event-week aggregates only, suppressed below k = 10, with captured
weeks stated on every figure; rows never leave the analysis environment; every published
dataset carries `needs-review` until the redistribution question is settled. The rule is
enforced in code (`data/real/panel-2025.json`'s `release_rules`, checked by `qa:panel`),
not in prose.

**Results harvest, executed.** The first pass inherited 16 events, 24 event-weeks and
12,688 rows; the D-006 sweep (§15.12) widened this to 46 event-weeks and 24,363 rows. `pipeline/src/panel.py` reduces them to
`data/real/panel-2025.json`; completeness is checked against each page's own finisher count
(> 2 % disagreement marks the capture unusable). One harvest defect was found and handled:
St Peters filed two weeks' rows under a single event number, so rows are grouped by date.

**What the panel can support.** 46 of 832 possible event-weeks (5.5 %), five events with
three or more weeks. Still a cross-section: no event has more than 19 captured Saturdays of
52, so season trends and within-panel hazards remain unsupported. Field sizes, finish-time quantiles, first-timer/PB/sex shares, and a
descriptive field-size vs median-time correlation are publishable. Within-panel return
hazards, season trends, and anything about the 808 unarchived event-weeks are not.

**Course geometry, executed.** `pipeline/src/geometry.py` runs rung 1 (OSM route relations)
for all 16 events. Five relations were found and measured: Kingston 6,713 m (open path,
239 m gap), Brockwell 3,296 m (open path, 460 m gap), Hackney Marshes 6,080 m (member ways
disjoint by 919 m), Finsbury matched *Highbury Fields* parkrun rather than the event, and
the Delftse Hout loop (2.66 km) fails the 2-lap check at 5.32 km. Eleven events have no
parkrun relation within 2.5 km. Nothing passes the 5 km ± 2 % band, so **no GPX is
published** and `REG-02` L7 is unchanged; every verdict is recorded in
`data/courses/index.json`. Rung 2 (map-matching to a validated trace) is not implemented,
which is the honest reason geometry is still absent rather than a claim that no mapping
exists.

**Site change.** New section 02 ("Archive 2025") renders six real panels — field size per
captured Saturday, finish-time p10–median–p90 by event, first-timer/PB/sex shares, coverage
and exclusions, and the ERA5 temperature and start-hour solar-elevation joins for London
and Brisbane. The Openness section's previous sentence that "none of it appears on this
site" was false the moment this shipped and was corrected in the same commit.

### 15.12 Decision D-006 — the sweep and rung 2, authorised before execution

The first D-005 pass published 24 event-weeks from a harvest it inherited; it did not run
a sweep of its own, and geometry stopped at `network=parkrun` relations. Both gaps are
authorised here, before either is run, with their bounds fixed in advance.

**Extension 1 — a bounded sweep.** Targets: the 16 events already held. Window: 2025 only.
Bounds: at most 40 result pages per event, 0.8 s between archive requests, exact-timestamp
replay (`id_`), never a request to a parkrun host. A CDX probe found 79 distinct 2025
result pages across those events, so the sweep terminates on exhausted candidates, not on a
coverage target. Every target gets a verdict in `harvest-2025-verdicts.json`: `captured`,
`no captures`, `capture unusable`, or `fetch failed`. Parsing keeps the existing row shape
(name and club discarded, salted hash retained) and the panel keeps its date-based row
grouping and 2 % completeness tolerance.

**Extension 2 — geometry rung 2.** For all 16 events, discover not only `network=parkrun`
relations but named `route=running|fitness_trail` routes within 3 km, assemble them with the
same endpoint-continuity rule, and cross-check any in-band loop against the archived
`/course/` page's stated lap count or distance. The publication rule is unchanged and now
explicit: **a shape may be published only if its measured length is within 5,000 m ± 2 %
(after any lap multiplication) and its source terms permit redistribution.** OSM/ODbL
qualifies with attribution; parkrun page text and third-party GPX libraries do not, so they
are recorded as verdicts and never republished. Where no candidate exists, the row records
the measured distance of the nearest candidate and why it failed — `no relation`,
`open path`, `disjoint members`, `wrong event`, or `source terms`.

**Execution record (D-006).** Three sweeps were needed because the first two exposed defects
in the harvester rather than in the archive: pages whose time cell carries a trailing "New
PB!" badge defeated the time regex, and some captures replay with `Content-Encoding: gzip`
left on, so the parser saw binary. Both were fixed (compact-value extraction; gzip
detection), plus an out-of-year guard — early Bushy/Townmoor captures legitimately contain
2024/2022 result pages. Final sweep result: 46 event-weeks held across 16 targets, up from
24; Townmoor alone contributes 19. Per-target verdicts in `harvest-2025-verdicts.json`:
`captured` (with weeks), `no captures` (Bromley, Amager — CDX holds none for 2025),
`capture out of year`, `capture unusable`, `fetch failed` (archive throttling after four
retries, recorded rather than retried forever). Rung 2 geometry ran for all 16 events: 14
produced a measured candidate and 2 had none; every candidate failed the band or the
source test, so nothing was published (Kingston 7,170 m disjoint, Preston 5,273 m disjoint,
Reading's nearest route 39 km, Southampton 34 km, Banstead 80 km and 1.8 km off-coordinate,
Finsbury/Richmond matched master relations with no way geometry).

Nothing in this decision widens scope: no additional events, no Save Page Now, no CAPTCHA,
no person-level publication.

---

## 16. Decision D-007 — the paper, the repeat-runner design, and a bounded model benchmark

Owner instruction, 2026-12-08: *"plan how you are gonna present the data and what analysis
youre gonna do like a scentific paper. what stats are you gonna run. what plots to make. can
we make a deep learning model out of this, and what for? redo the main page for that."* The
owner accepted the three proposed choices the same day (paper replaces the landing page; the
salted hash may be used locally for within-runner estimates; both model tasks are built as
deterministic benchmarks). This decision is written **before** either analysis is run.

### 16.1 What the data can carry, stated before results

The archive panel holds 46 event-weeks across 14 events and 24,363 de-identified finisher
rows — 5.5 % of the 832 possible 2025 event-weeks, with Townmoor contributing 19 weeks and
45 % of rows. Of the six events carrying ERA5 files, only **Bushy (3 captured weeks)** is in
the panel, so no weather effect is estimable; the paper reports the overlap and a minimum
detectable effect instead of a coefficient. No course passed rung 2, so geometry remains a
verdict, not a covariate. The paper is therefore a **measurement and data-descriptor study**,
not an environmental-effects study, and says so in its abstract.

### 16.2 Primary estimand — the repeat-runner week effect

The harvest writes `k = sha256(SALT:name)[:16]`, stable across weeks. This is used **locally
only**, under D-003, to identify runners with two or more appearances at the same event.
The primary estimand is the variance of week effects in
`outcome ~ runner fixed effect + week fixed effect`, with **age grade as the primary
outcome** and finish time secondary, estimated within-runner by demeaning and regressing on
week dummies. Inference: cluster bootstrap over runners (200 replicates) and a permutation
null that shuffles week labels within runner (199 permutations). Published output is limited
to variance components, week effects and R²; **no runner-level estimate, trajectory or key
is released**, and no published cell has fewer than k = 10 supporting runners. Events with
fewer than 3 usable weeks or fewer than 10 repeat runners are not modelled and are recorded
as such.

### 16.3 Secondary analyses (exploratory, BH-controlled)

Coverage and selection (capture rate per event, row concentration, date spread); finish-time
and age-grade distributions by event, sex and age band with cells suppressed below k = 10;
cluster bootstrap by event-week (1,000 replicates) for pooled statistics; nested variance
decomposition (event / week-within-event / row) for time and age grade, and one-way ICC for
event-week aggregates; field size against median time within event; cross-event repeat
runners as paired within-runner contrasts, suppressed if fewer than 10 runners contribute;
descriptive calibration against the transcribed Pedlar medians (27:47 overall, 25:20 male,
31:00 female), explicitly not a test. One primary outcome only; everything else is labelled
exploratory and BH-adjusted.

### 16.4 The model benchmark

**Task A** predicts the finish-time distribution (τ = 0.1, 0.5, 0.9) from age band, sex,
runs-to-date band, first-timer and PB flags, field size and event. Baselines: empirical
conditional quantiles and linear quantile regression; ceiling: histogram gradient boosting
with quantile loss; challenger: a small two-hidden-layer MLP trained on pinball loss in
NumPy (fixed seeds, CPU only, no new dependency). Validation is 5-fold **grouped by
event-week**, plus leave-one-event-out. The pre-registered criterion is that the MLP must
reduce pinball loss by at least 5 % against linear quantile regression to be reported as an
improvement; otherwise the paper reports a negative result.

**Task B** asks how much of a finish time is the runner and how much is the day. The additive
runner-plus-week model is fitted on 80 % of repeat appearances and evaluated on held-out
appearances, warm-start (runner seen) and cold-start (runner unseen), against an event-mean
baseline. No per-runner prediction is published.

**Rejected, with reasons in the paper:** attendance or retention forecasting (46 event-weeks),
course-difficulty learning (0 accepted geometries), sequential per-runner models (no history
beyond runs-to-date). A power calculation states the coverage that would be required.

### 16.5 Site change

The landing page becomes the paper: masthead, structured abstract, numbered sections,
figures with captions stating n and source, limitations and reproducibility, with the
instrument moved to **Appendix A (design sandbox, simulated)** and the existing data and
programme sections to Appendix B/C. Results may display only numbers rebuilt from
`data/real/analysis-2025.json` or `data/real/model-benchmark.json`. A new gate, `qa:paper`,
fails when a displayed number, figure caption or suppression rule disagrees with those
artefacts, or when a simulated figure appears in Results.

### 16.6 Execution record (D-007)

Executed 2026-12-08, after this section was written. One deviation is recorded rather than
smoothed: the repeat-runner model drops weeks with fewer than k = 10 repeat appearances, so
Townmoor contributes **18** usable weeks, not 19 (the 1 November capture has four repeat
appearances). The cross-event analysis publishes pair-level contrasts, not one row per
runner, so no cell rests on fewer than ten runners.

**Artefacts.** `data/real/analysis-2025.json` and `data/real/model-benchmark.json`, produced
by `pipeline/src/analysis.py` and `pipeline/src/model_benchmark.py`; model card in
`docs/model-card.md`.

**Panel.** 46 event-weeks, 24,363 rows, 14 of 16 events, 5.5 % of 832 possible weeks;
Townmoor 44.6 % of rows; three weather-joined weeks (all Bushy); 0 of 16 courses publishable.
Pooled median finish time 28:08 (p10 21:36, p90 37:29), median age grade 53.7 %, first-timers
19.8 %, PBs 11.8 %.

**Variance.** Field size is 87.7 % between-event (ICC); median finish time 42.8 %;
individual finish time 1.2 % event and 0.7 % week; individual age grade 1.0 % event and
0.9 % week.

**Primary.** Townmoor age grade, within runner: 1,752 runners, 6,829 repeat appearances,
18 weeks. Week effects explain 3.9 % of within-runner variance (95 % CI 3.1–5.7),
permutation p = 0.005 (199 permutations); week-effect SD 0.82 age-grade points against
residual SD 3.48. Of total variance, 87.7 % is between runners, 0.5 % the week and 11.9 %
within-runner noise. Replication: Bushy 5.3 %, Reading 7.8 %, Finsbury 1.2 % (p = 0.33,
three weeks, 181 runners).

**Weather.** Not estimable: three Bushy weeks. Minimum detectable effect 41.5 s per 10 °C
per event-week; a 1 % effect would need about 119 event-weeks at 80 % power.

**Models.** Grouped 5-fold CV by event-week, 24,363 appearances. Pinball loss: constant
quantiles 102.0 s, linear quantile regression 86.3 s, histogram gradient boosting 86.3 s,
quantile MLP 88.7 s. The MLP is 2.8 % **worse** than the pre-registered comparator, so no
improvement is claimed; its 80 % interval covers 74.4 % against 79.4 % for the linear model.
Additive runner-plus-week, held-out appearances: warm-start skill 38–60 % by event,
cold-start skill approximately zero (−3.9 % to +4.2 %).

**Site.** The landing page is the paper (§1–§6, eight figures); the instrument is Appendix B
(simulated) and the data sections are Appendix A. `tools/qa-paper.mjs` rebuilds the displayed
numbers from the artefacts and rejects a simulated figure or causal environmental claim in
Results. Gate results and the deployment receipt are recorded in the release record; nothing
in Results is hand-typed.

---

## 17. Proposed plan — the 2025 national census and a clean-slate publication

**Status: approved 2026-12-08 (D-008); execution in progress.** Owner instruction, 2026-12-08: combine
the paper and the site instead of appending to the old page; remove tables from the paper
and put them on a separate data page; harvest as many 2025 parkruns as the Internet Archive
holds; fetch weather, environment, sunrise/sunset and meteorology for every location; plot
thousands of locations rather than a hundred separate charts; and rebuild the site from a
clean slate rather than layering on the old content (including the Brisbane/Delftse Hout
pilot and the simulated sandbox). No crawl, deletion or deployment happens until this
section is approved; on approval, D-008 is opened first.

### 17.1 The measured constraint, stated before the plan

The archived list holds 3,029 events including juniors; after excluding junior slugs and
events without a country domain, the census frame is **2,430 senior events in 20 country
codes** (`data/parkrun/archive/parkrun-events-2026-11-24.json`,
capture `20261124115621`), or 157,508 possible event-weeks. The archive does not hold a
weekly series: the executed probes found **0–6 captures per event for 2025**, with the
current panel achieving 46 weeks from 16 events. A full census therefore targets **every
capture that exists**, expected to yield roughly **3,000–9,000 usable event-weeks** and
1–3 million finisher rows — a 100× increase on the current panel, but not 157,000 weeks and
not a 52-week panel. The paper says this plainly; it does not describe the result as a
sample, a season or a national series.

### 17.2 Acquisition

**Scope.** All frame events except junior events (slug suffix `-juniors`) and any event
without a resolvable country/domain. Calendar 2025, determined from the page's own
`format-date`, never from the capture timestamp.

**Stage 1 — CDX census.** One prefix query per event in `output=cdx` form (the only form
measured to work), 1.4 s pacing, retry with backoff, resumable state file. One verdict per
event: `captures`, `no captures`, `out of year`, `unavailable`, `blocked`. About 2,430
requests; 1.5–2 hours at pace. Stop rule: ten consecutive throttled responses end the
batch; the next run resumes from the state file.

**Stage 2 — replay.** Newest capture per event-week, exact-timestamp `id_` replay, gzip
decoding, parser hardened by the D-006 defects (trailing PB badge in the time cell).
About 9,000–21,000 replays at 1.4 s, in chunks of at most 4,000 requests per run; 4–9 hours
in total. Per-event JSONL, gzip, git-ignored.

**Stage 3 — reduce.** Event-week aggregates at k ≥ 10 immediately; row-level data stays
local and compressed. No per-event environment JSON is committed at scale; one event-week
covariate table is published.

**Never.** No request to any parkrun host, no Save Page Now, no CAPTCHA work, no throttle
workaround. Hosts contacted are recorded in the run manifest and checked by a gate.

### 17.3 Weather, environment and solar geometry

For every event with at least one captured week, two Open-Meteo archive requests (core and
extended), then immediate reduction to the race window and antecedent horizons; the hourly
payload is discarded. About 3,000–6,000 requests, inside the documented 10k/day and
600/minute limits, paced.

Variables: temperature and apparent temperature at the start window, humidity, dew point,
wet-bulb, precipitation and rain, wind speed, gusts and direction, cloud, shortwave, DNI,
VPD, ET0, soil moisture, snow, 7-day and 28-day antecedent rain, sunrise, sunset, daylight,
sunshine duration, and solar elevation/azimuth at the start computed locally. Timezone and
daylight-saving handling is unchanged from `pipeline/src/environment.py`.

Every published week either joins a weather row or carries `weather_missing`. No
imputation. Sunrise/sunset are displayed as exposures, not decoration: the start is at
09:00 in the UK/Europe and 07:00–08:00 in Australia/New Zealand, so solar elevation at the
gun is not captured by clock time.

### 17.4 Data model and publication

Published artefacts, all derived and all checked by gates:

- `data/census/events.json` — 2,430 senior frame events with coverage, verdict, coordinates and country.
- `data/census/event-weeks.json` — the analysis table, one row per usable event-week, roughly
  5–9k rows and 45 columns (outcomes, quantiles, composition shares, weather, solar). About
  5 MB uncompressed; loaded lazily by the data page.
- `data/census/figures/*.json` — plot-ready series: hexbins, ECDFs, partial effects, variance
  shares, coefficient draws, calibration bins. The browser draws, it does not fit.
- `data/census/model.json` — benchmark metrics, seeds, splits.
- `data/census/verdicts.json` — per-event acquisition verdict and request log summary.

No person rows are published; repeat-runner estimates are aggregate coefficients only. The
raw harvest stays in a git-ignored, compressed local store; the repository carries the
aggregates and the code that rebuilds them.

### 17.5 Clean-slate site

Version 1 of the site is tagged `site-v1` and removed from the public page, not merged: the
four-event pilot, the simulated corpus sections and the current appendices all go. The new
site is one publication with three routes, hash-based so GitHub Pages needs no server
fallback:

- `#/` — the paper. No tables. Every result is a figure; every caption states n, source and
  suppression; each figure links to its data.
- `#/data` — the only tables: event-week and event tables, sortable and virtualised, with
  CSV download. This is where a reader goes to inspect rather than look.
- `#/methods` — data dictionary, crawl verdicts, model card, gate log, provenance.

Typography and chart conventions stay from the current design system, but the information
architecture and section components are rewritten. The paper content is generated from the
artefacts; no number is typed into JSX.

### 17.6 Analysis plan

**Primary (pre-registered).** Effect of race-window apparent temperature on median finish
time, **within event**, among events with at least three usable weeks: event and ISO-week
fixed effects, 4-df natural spline in temperature, event-clustered standard errors, reported
per 10 °C with a 95 % CI. The subset is stated because one-week events cannot identify a
within-event exposure.

**Secondary (exploratory, BH-controlled).** Field size (negative binomial with event and
week FE); p10/p90 quantile models; precipitation and 7-day antecedent rain; wind and gust;
start solar elevation with temperature held; first-timer and PB shares; seasonality
harmonics; country/climate interactions.

**Heterogeneity.** Random slope for temperature by event; report the SD of slopes and the
climate-zone interaction. This replaces the old per-event spaghetti plots.

**Repeat runners.** Appearance-level runner FE + event FE on age grade for runners at two or
more events; event effects net of who ran, published only as aggregates at k ≥ 10.

**Selection.** Logistic capture model on country, latitude and observed field size;
inverse-probability weights as a sensitivity analysis, with the unweighted estimate primary.
No representativeness claim.

**Models.** Quantile MLP, gradient boosting and GLM on the pooled appearance sample,
grouped CV by event-week and leave-one-country-out, with the same 5 % pinball improvement
criterion as D-007. A neural additive model with event and week embeddings is the only
deep-learning candidate; attendance forecasting stays rejected while most events have fewer
than three weeks.

### 17.7 Figures (no tables in the paper)

1. Map of 2,430 senior events: size = weeks captured, colour = coverage.
2. Coverage ECDF and row-concentration Lorenz curve.
3. Finish-time ridgeline, pooled and by country (at most 12 rows).
4. Hexbin of field size against median time, with within-event slopes for 30 sampled events.
5. Temperature dose–response with CI ribbon, by season.
6. Coefficient dot-and-whisker for rain, wind, solar elevation and humidity.
7. Seasonality ribbon with sunrise/sunset overlaid.
8. Variance decomposition by event, week and runner.
9. Distribution of event-level temperature slopes, extremes labelled.
10. Cross-event repeat-runner contrasts and event-effect caterpillar.
11. Model calibration and pinball loss by quantile.
12. Capture probability by country and latitude.

Small multiples cap at 12 series; dense scatters use canvas and 2D binning; colour encodes
country or climate, never event identity. Tables live only on `#/data`, linked from each
figure.

### 17.8 Gates

`qa-census` (every frame event has a verdict; no parkrun-host request; timestamp and digest
per published week); `qa-weather` (every week joined or flagged; solar sanity: sunrise before
start, elevation within range); `qa-figures` (no `<table>` in the paper; every figure has n,
source and a data link; series caps; canvas fallback); plus the existing `qa-paper`,
`qa-provenance`, `qa-site` and `qa-qms`.

### 17.9 Phases and exit criteria

1. Approval of this section; open D-008. Exit: decision record signed.
2. Census crawler and verdicts. Exit: every event has a verdict, request log reconciles.
3. Scale parser and event-week table. Exit: completeness rule passes, counts reconcile.
4. Weather/solar join. Exit: every week joined or flagged; `qa-weather` passes.
5. Analysis and figure artefacts. Exit: primary estimate with CI, models benchmarked.
6. Site and data page. Exit: paper has no tables, `/data` serves the tables, all gates pass.
7. Paper text and deployment. Exit: live URL verified, numbers rebuilt from artefacts.

### 17.10 Risks and stop rules

| Risk | Response |
|---|---|
| Archive throttles the census | Recorded stop, resume from state; publish reached coverage with verdicts |
| Yield is lower than expected | Report measured yield; no target is promised in advance |
| Page date or timezone defects | Keep the format-date rule; record undated pages as excluded |
| Event frame lacks country/domain labels | Build and validate a 20-code lookup; list unmapped codes |
| Weather payload too large | Reduce at fetch time; never retain hourly series |
| Selection bias | Capture model and IPW sensitivity; no representativeness claim |
| Site weight | Runtime data fetch, canvas, lazy `/data`; bundle budget 350 KB |

### 17.11 Authorisation and execution record

Approved by the owner on 2026-12-08 ("accept plan and build"), with all five skeleton
choices accepted: median finish time primary; measurement/census title register; v1 removed
from the public page and kept only in git; CSV downloads; English country names with ISO
codes. D-008 is open in `qms/records/decisions/D-008.md`.

**Execution record — first release, 2026-12-08.** Where the archive stopped the crawl, the
reached coverage is published with per-event verdicts; no target is reported as achieved
unless the manifests support it.

| Stage | Reached | Measured detail |
|---|---|---|
| Frame | 2,430 senior events, 20 countries | 3,029 archived events minus 599 junior/no-domain slugs |
| CDX | 376 events resolved | 126 with captures, 250 with no captures, 325 unavailable |
| Replay | 104 events attempted | 58 captured, 29 unusable (page date outside 2025 or < 10 rows) |
| Event-weeks | 71 weeks, 17,242 finishers | 58 events, all cells k ≥ 10 |
| Weather | 46 of 71 weeks joined | 64.8%; 2 events with ≥ 3 joined weeks (8 weeks) |
| Primary model | **not estimable** | too few qualifying weeks; no coefficient published |
| Model benchmark | **not estimable** | 71 rows, 58 events; grouped CV would test identity |
| Site | four routes, ten figures, ten credited photographs | no table in the paper; tables on `#/data`; credits on `#/credits` |
| Gate | `qa-census` 30/30 | build and typecheck pass |
| Deployment | **not performed** | first release is local until reviewed |

The archive's CDX endpoint returned `503 Temporarily Offline` above roughly four concurrent
queries, then refused connections entirely after the largest burst. The crawler now treats
an unavailable query as requeued, not as a verdict; the stopped census resumes from state.
The measured yield is one usable week per 1.2 captured events, so the full frame would add
weeks slowly. That measured behaviour, not a target, is what the paper reports.

---

## 18. Executed widening — depth-first replay, secondary analyses and open data

**Status: approved 2026-12-08 (D-009); executed and published locally.** The first release
is frozen in §17.11 as the first-release record. This section records the widening that
followed it.

### 18.1 What changed

1. **Depth-first replay.** Every result URL already listed in the 126 capture manifests was
   replayed, not only the newest three per event. The replay streams pages, writes an event
   as soon as all of its listed captures have been attempted, and keeps completed events
   when a run reaches its time limit. 522 result URLs were attempted, including events with
   104, 82 and 51 listed captures.
2. **Secondary analyses.** Rank correlations across event-weeks (Spearman, pairwise complete,
   BH q), within-event repeat appearances from the salted name key, and activity volume in
   finisher-hours and finisher-kilometres.
3. **Open-data boundary.** A public `#/open` note and `docs/open-data-whitepaper.md` state
   the four tiers, the licences, the governance rules and the claims the archive cannot
   support.

### 18.2 Measured result

| Stage | First release (§17.11) | Widened release |
|---|---|---|
| Events with a usable week | 58 | 58 |
| Result URLs replayed | 104 events, newest 3 each | 522 listed URLs across 126 events |
| Event-weeks | 71 | 80 |
| Finishers | 17,242 | 18,927 |
| Weather-joined weeks | 46 | 56 |
| Events with >= 3 joined weeks | 2 (8 weeks) | 2 (8 weeks) |
| Primary temperature model | not estimable | not estimable |
| Model benchmark | not estimable | not estimable (56 joined rows) |
| Figures in the paper | 10 | 13 |
| Repeat appearances | not published | 1,695 in 10 multi-week events (17.0% of their rows) |
| Captured activity | not published | 9,645.6 finisher-hours, 94,635 finisher-km |
| Open-data route | none | `#/open` plus whitepaper |

The depth pass added nine usable weeks. Most archived result URLs point at older event
numbers whose page date is outside 2025, so depth is bounded by what the archive captured,
not by how many URLs are listed. CDX remains the binding constraint: a single prefix query
measured about 52–60 s, a whole-domain query returned `504` or the archive's offline page,
and 2,054 frame events were still unreached at this release. Per-event CDX queries are
kept resumable; the stopped census is published with verdicts rather than described as
complete.

### 18.3 What the new figures say

The rank matrix is dominated by two near-mechanical blocks: daylight and solar elevation
(rho 0.93), and age grade with median finish time (rho -0.87), the latter partly because age
grade is computed from time, age and sex. Setting those aside, composition is the informative
pattern: older fields have faster medians and narrower p10–p90 spreads (-0.66), larger fields
have tighter spreads (-0.48), and a higher male share goes with a faster median (-0.40).
Apparent temperature is weakly associated with median time (rho 0.14). This is an event-week
association with event identity uncontrolled; it is not a runner-level effect. Two events reach
four joined weeks, so Figure 8 draws their separate slopes (0.002 and 0.029 minutes per °C)
rather than an empty panel; with two events the pooled coefficient remains unestimated.

Where an event repeats, 1,695 of 9,974 rows (17.0%) are repeat name keys, with a median
paired change of -5 s and 52.6% of pairs faster. The events that repeat are not a random
set, faster runners are more likely to return, and a name key can collide or break; the
paper states all three limits. Captured activity is 9,645.6 finisher-hours and 94,635
finisher-km, a lower bound on the captured fields, not an annual or national estimate.

### 18.4 What remains refused

No postcode or deprivation inference, no unapproved record linkage, no GDP or monetary
claim, no causal weather coefficient, no individual prediction and no representativeness
claim. The primary estimand is unchanged; the secondary analyses do not substitute for it.

### 18.5 Next

Complete the CDX census when the archive is responsive; add a genuine repeated-event core
before attempting the primary model; and keep the open-data tiers under review as coverage
changes. No deployment is part of this record.

## 19. Breadth pass and interactive explorer

### 19.1 What changed

A spread pass was run after the release in §18. Two acquisition changes made it practical:

1. **Local status filtering.** A server-side CDX `statuscode:200` filter took 45–60 s or
   timed out; the same query without it returned in 10–20 s. The pipeline now requests the
   status column and filters `200` locally, preserving the same release rule.
2. **Country-interleaved ordering.** A resume in alphabetical order spent its budget on
   one country's A–E events. `--spread` interleaves countries and alternates north/south
   within each, so every country gets a turn and each country is sampled from both edges.

`#/explore` is a browser-side explorer over the published event-week table. It adds no new
estimand: country and period filters, a single-week mode, a Southern Hemisphere
season-alignment display toggle, and a temperature scatter. The filters select captured
weeks; they do not impute missing Saturdays.

### 19.2 Measured result

| Stage | §18 release | 2025 breadth pass | Completed multi-year frame |
|---|---:|---:|---:|
| Frame events with a CDX outcome | 370 | 1,189 | 2,430 |
| Answered events | 370 | 1,189 | 2,113 |
| Terminal-unavailable events | 0 | 0 | 317 |
| Events with a listed capture | 126 | 339 | 625 |
| Events with a usable week | 58 | 107 | 360 |
| Event-weeks | 80 | 135 | 419 |
| Calendar years represented | 1 | 1 | 13 (2012–2026) |
| Countries represented | 11 | 16 | 18 |
| Finishers | 18,927 | 27,217 | 92,217 |
| Weather-joined weeks | 56 | 122 | 164 |
| Events with ≥ 3 joined weeks | 2 (8 weeks) | 3 (11 weeks) | 3 (11 weeks) |
| Primary temperature model | not estimable | not estimable | not estimable |
| Repeat appearances | 1,695 (17.0%) | 2,041 (16.0%) | 2,999 (11.4%) |
| Captured activity | 9,645.6 finisher-hours | 14,035.2 finisher-hours | 47,687.2 finisher-hours |

The completed pass queried every remaining frame event and wrote a terminal outcome for all
2,430: **2,113 answered** (625 with a listed capture, 1,488 with no captures) and **317
terminal archive refusals** after repeated bounded backoff. Replay of the wider capture set
produced **419 usable event-weeks from 360 events and 92,217 finishers** across **13 captured
years (2012–2026)** and 18 countries. Every capture-positive event then received a 2004–2026
history query: 231 returned at least one older numbered result page, 255 returned no captures,
and 139 remained terminally unavailable. The panel now spans 2026 as well as older pages.
The temperature model is still refused: only 11 weather-joined weeks across 3 events qualify.
The repeated-event core is 46 events and 2,999 repeat appearances; it remains selected and
sparse.

### 19.3 What remains

There is no unqueried frame event. The 317 terminal refusals are archive-side failures, not
evidence that a page does not exist. Of 625 capture-positive events, 360 yield a usable week;
the other 265 have listed pages that failed the date, k ≥ 10 or replay checks. History coverage
is thinner still: 139 of 625 capture-positive events returned a terminal history refusal. The
release publishes the funnel and per-event verdicts rather than treating the frame as complete.
`--spread`, `--history`, `--year-from/--year-to`, `--refresh` and persisted state make the next
pass reproducible and resumable.

---

*This plan is written to be falsifiable. Every estimand has a stated design, every design has stated assumptions, and every assumption has a pre-specified sensitivity analysis. Where the programme cannot support a claim, it says so.*
