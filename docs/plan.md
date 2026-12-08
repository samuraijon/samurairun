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
| **E1** | Rate ratio of weekly finishers per +1 °C race-window apparent temperature | All events, 2010–2025, excluding COVID | Finisher count | +1 °C vs reference 11 °C, within event |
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

*This plan is written to be falsifiable. Every estimand has a stated design, every design has stated assumptions, and every assumption has a pre-specified sensitivity analysis. Where the programme cannot support a claim, it says so.*
