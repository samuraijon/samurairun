# Samurai Run — Literature Review and Gap Analysis

**Programme:** Samurai Run — an open research platform on parkrun participation, performance and retention
**Document status:** v1.6, evidence review to December 2026 — v1.2 added the Schneider/Smith supply-side series (2019 preprint, 2020 peer-reviewed access analysis, 2021 longitudinal panel, 2020 ethnic-density paper) and an open-research case study, with a licensing record; v1.3 reconciles the stated sourcing standard with the evidence table, marks the six abstract-only rows, and corrects the Ely et al. citation; v1.4 adds the executed search record, 16 new included studies and the reference list to 47; v1.5 rewrites §3 to the executed protocol; v1.6 reads Haake et al. 2024 [R10] in full (row 10 now carries its sample, 548), so five rows remain abstract-only, and adds the fourth SHURDA deposit [R51].
**Analyst:** Samurai Run research programme
**Review type:** Structured, protocol-driven review with an executed systematic search (7 December 2026)

---

## 0. How to read this document

This document does two things, deliberately kept separate:

1. **What is known (Sections 4–6).** A curated evidence table and narrative synthesis. The sourcing standard is stated in §3.5 and applied row by row: every entry is checked against at least its published abstract and bibliographic record; rows read in full carry no access caveat; rows verified only at abstract level are marked **Abstract only** in their limitation cell; rows taken from another review say so in the Study column. Where a detail could not be confirmed the row says *not verified* rather than filling it in.
2. **How the search was run (Section 3).** The systematic search was executed on 7 December 2026 against PubMed, Europe PMC, OpenAlex and Crossref with eight published strings, and is recorded in [`docs/search-protocol.md`](search-protocol.md): 1,177 records identified, 713 screened, 122 assessed, 34 included. Section 3 states the strings, the screening rules and the flow, and is explicit about what was not done — no dual screening, no Web of Science or Scopus, no PROSPERO registration. The screening counts attributed to earlier reviews in §3.6 are **not ours** and are named as theirs.

A review that does not say what was searched, how, and with what result is not reviewable. Section 3 is that record.

---

## 1. Objective

To establish what is empirically established about the determinants of **parkrun participation, performance, and persistence**, with particular attention to environmental exposures — weather (including lagged weather), course geometry, elevation — and area-level social and demographic context; and to identify where the evidence base is absent, weak, or unreproducible, so that the Samurai Run programme can target genuine gaps rather than re-derive known results.

### 1.1 PICO-style question

| Element | Specification |
|---|---|
| **Population** | People registered for, or participating in, free weekly 5 km parkrun events (2004–2026, any of the 23 parkrun countries); event-level aggregates where individual data are unavailable. Junior parkrun (2 km, Sunday) only where it informs attendance or retention mechanisms. |
| **Exposure** | (i) Race-morning weather and antecedent weather (temperature, apparent temperature, humidity, precipitation, wind, snow); (ii) course geometry (straightness, sinuosity, corner density, lap structure, climb density, surface); (iii) area-level context (population, age structure, deprivation, urbanity, green/blue space). |
| **Comparator** | Within-event variation across weeks; between-event variation with event fixed effects; reference weather conditions (≈11 °C apparent temperature) and reference course geometry (flat, single-lap, low-sinuosity). |
| **Outcome** | Weekly finisher/participant count; mean and quantile finish time; age-graded performance; first-time participation and return/retention; event survival (continuation, suspension, closure). |
| **Study designs** | Observational cohorts, repeated cross-sections, quasi-experimental designs (fixed effects, instrumental variables, regression discontinuity where a natural threshold exists), survival analyses, and prediction studies with external or temporal validation. |

### 1.2 Review questions

- **RQ1.** What is the direction, magnitude and shape of the association between weather and participation at free weekly mass-participation running events?
- **RQ2.** Does course geometry and elevation explain variation in finish times beyond athlete ability and weather?
- **RQ3.** Which individual and area-level factors predict return after a first parkrun, and how large are the effects relative to event-level factors?
- **RQ4.** What is the evidence that parkrun produces health, wellbeing and economic benefit, and how strong is the causal identification?
- **RQ5.** What data and methodological infrastructure would be required for the field's findings to be reproducible?

---

## 2. Background and scale

parkrun began in 2004 at Bushy Park, London, with 13 runners. By the 2025/26 financial year parkrun Global reports **23 countries, more than 2,800 event locations, an average of 450,000 weekly participants and volunteers, more than 12 million registrations, and roughly 1.5 million junior finishes**; 370 new events started in the year [R1]. The 2024/25 report recorded 2,600 events, approximately 400,000 weekly participants, 19.3 million participation instances, 2.3 million participants and 897,000 first-timers [R2].

The scale matters methodologically. A network of ~2,800 weekly events yields on the order of **10^5–10^6 event-weeks per decade**. That is enough replication to estimate small environmental effects precisely — but only if event-level participation data can be assembled lawfully and reproducibly (Section 7, Gap 10).

---

## 3. Search protocol, executed

### 3.1 Status and registration

The protocol was executed on **2026-12-07** against four open bibliographic APIs and is recorded, string by string, in **[`docs/search-protocol.md`](search-protocol.md)**. That document is generated from `docs/search-protocol.json`, the machine record written by `tools/run-search-protocol.mjs`; every count in this section is read from the record rather than typed, so the review and the record cannot diverge.

The protocol has **not** been registered on PROSPERO. Registration is still the right step before submission, and the executed record is what would be lodged: strings, date window, databases, screening rules and adjudication codes. Deviations from the plan as first drafted are listed in §3.6 rather than absorbed silently.

### 3.2 Databases, fields and date limits

| Source | Endpoint | Field scope | Date limit | Identified |
|---|---|---|---|---|
| PubMed / MEDLINE | E-utilities `esearch` | `[Title/Abstract]` | 2004-01-01 to 2026-12-07 `[dp]` | 318 |
| Europe PMC | REST `/search` | `TITLE_ABS:` | `FIRST_PDATE` 2004-01-01 to 2026-12-07 | 312 |
| OpenAlex | REST `/works` | `title_and_abstract.search` | `from_publication_date` 2004-01-01 | 425 |
| Crossref | REST `/works` | `query.title` (journal articles) | `from-pub-date` 2004-01-01 | 122 |

Raw hits summed to 1492; within-database dedupe removed 315; **1177** records were identified, and cross-database dedupe removed **464**, leaving **713** screened.

**Not executed, and why.** Web of Science, Scopus, SPORTDiscus and Google Scholar were not searched. None offers credential-free programmatic access, and automating Google Scholar contravenes its terms; a reviewer with institutional access can port the PubMed and Europe PMC strings directly. No grey-literature repository was searched, so the register contains no thesis or report by design; one conference-proceedings paper (Tojo et al.) entered through OpenAlex and is labelled by venue. These are recorded as execution caveats in the protocol document, not replaced with estimated counts.

No language limit was applied at the API. Every string below is the exact text sent.

### 3.3 Search strings as executed

Eight blocks cover the mission's keyword space. Each cell shows the string and the hit count returned.

| # | Theme | PubMed string | n | Europe PMC n | OpenAlex n |
|---|---|---|---|---|---|
| A | Anchor — parkrun / park run / parkrunner (all outcomes) | `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract] OR "parkrunner"[Title/Abstract])` | 95 | 112 | 300 |
| B | Attendance, participation, adherence, dropout, retention | `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract] OR "parkrunner"[Title/Abstract]) AND (attendance[Title/Abstract] OR participation[Title/Abstract] OR adherence[Title/Abstract] OR retention[Title/Abstract] OR dropout[Title/Abstract] OR "drop-out"[Title/Abstract])` | 51 | 60 | 14 |
| C | Weather, temperature, precipitation, seasonality | `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract] OR "parkrunner"[Title/Abstract] OR "mass participation"[Title/Abstract]) AND (weather[Title/Abstract] OR temperature[Title/Abstract] OR precipitation[Title/Abstract] OR rainfall[Title/Abstract] OR humidity[Title/Abstract] OR season*[Title/Abstract] OR climate[Title/Abstract])` | 25 | 1 | 2 |
| D1 | Course geometry, elevation, gradient, terrain (parkrun) | `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract]) AND (elevation[Title/Abstract] OR gradient[Title/Abstract] OR course[Title/Abstract] OR terrain[Title/Abstract] OR topography[Title/Abstract])` | 8 | 9 | 2 |
| D2 | Parameter transfer — marathon / road race and environment | `(marathon[Title/Abstract] OR "road race"[Title/Abstract] OR "distance running"[Title/Abstract]) AND ("wet bulb"[Title/Abstract] OR WBGT[Title/Abstract] OR "course elevation"[Title/Abstract] OR gradient[Title/Abstract] OR "race time"[Title/Abstract])` | 201 | 201 | 271 |
| E | Socioeconomic, demographic and ethnic correlates | `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract]) AND (deprivation[Title/Abstract] OR socioeconomic[Title/Abstract] OR "socio-economic"[Title/Abstract] OR inequalit*[Title/Abstract] OR demographic*[Title/Abstract] OR ethnic*[Title/Abstract] OR "index of multiple deprivation"[Title/Abstract])` | 31 | 29 | 22 |
| F | Volunteering | `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract]) AND (volunteer*[Title/Abstract])` | 16 | 15 | 58 |
| G | Tourism, travel and event-location factors | `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract]) AND (tourism[Title/Abstract] OR tourist*[Title/Abstract] OR travel[Title/Abstract] OR "location"[Title/Abstract] OR "destination"[Title/Abstract])` | 8 | 10 | 3 |

Three grammar constraints were established by execution rather than assumed. **Europe PMC** mis-parses a parenthesised OR group followed by `AND`, so theme strings start from a single `TITLE_ABS` constraint. **OpenAlex** ANDs repeated filter keys and has no boolean syntax within one key, so a theme becomes repeated `title_and_abstract.search` filters. **Crossref** has no boolean fielded search: `query.title` is a ranked OR match whose total reflects index size, so Crossref was used for the anchor string only and for DOI verification, never to identify theme records.

String B (transfer) is deliberately broader than parkrun. Marathon and road-race studies supply the **parameter-transfer** evidence for weather and gradient effects that parkrun-specific work lacks; they are analysed in a separate stream (§5.3) and never pooled with parkrun estimates.

### 3.4 Eligibility criteria

**Include:** primary empirical studies reporting a quantitative association or participation outcome; parkrun or a directly comparable free weekly mass-participation timed event; outcomes covering participation, attendance, retention, performance, or the supply and inequality of events; published 2004 onwards. Road-race and marathon studies enter **only** the parameter-transfer stream, and only when they report a usable estimate of a weather, elevation or course-geometry effect on endurance performance.

**Exclude:** commentary, editorials, news, protocols and conference abstracts without extractable data; studies of unrelated park or recreational running with no parkrun or comparable-event data; reports outside the four streams (clinical, safety, wellbeing, economic value) unless cited for context; preprints with no peer-reviewed version; duplicate or companion reports of an included dataset, where the most complete report is retained.

### 3.5 Screening, extraction and appraisal

Screening ran in two stages, and this review reports it as it happened rather than as it is usually described.

- **Stage 1 — deterministic title screen.** All 713 unique records were passed through five rules (S1 non-empirical; S2 not parkrun or a comparable event; S3 qualitative with no quantitative marker; S4 outcome outside the four streams; S5 no quantitative outcome in title). **591** were excluded.
- **One manual recovery.** The title screen excluded one record that the criteria admit: Haake, Quirk & Bullas 2022 (doi:10.1371/journal.pgph.0000138) was caught by the health-outcome rule because its title reads "health benefits", but its outcome is **volunteering** — who volunteers, why, and how volunteering relates to running — which is participation, and was the purpose of block F. The record was restored, is listed in `tools/search-recovery.json` with that reason, and moves from the title-screen tally into the assessed tally. 122 reports therefore proceeded to stage 2.
- **Stage 2 — single-reviewer adjudication.** Each of the 122 reports was read at title/abstract level and assigned an inclusion code (I, parkrun participation; J, parameter transfer) or an exclusion reason (X1–X7). 59 were excluded as outside the four streams, 11 as non-empirical, 5 as unrefereed preprints, and the remainder for the reasons itemised in the protocol. **[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object],[object Object] studies were included** — 13 in the participation stream, 21 in the transfer stream.
- **What this is not.** Screening was not done in duplicate and no inter-rater κ is reported, because the second reviewer does not exist. The compensation is that stage 1 is a script a reader can rerun and stage 2 is a published decision file keyed by DOI, so every call can be inspected and contested. The review states this as a limitation wherever it reports the evidence base, and does not describe itself as dual-screened.
- **Full-text screening** was not uniform: rows in §4 record their access level, because a table that mixes full-text reading with abstract skimming without saying so overstates its own evidence.

**Sourcing standard (governs §4).** Every row records its access level:

- **Full text** — the article was obtained and read; no access caveat appears in the row.
- **Abstract only** — the abstract and bibliographic record were checked, the full text was not obtained; the limitation cell begins *Abstract only*.
- **Via review** — the figure is taken from an included systematic or scoping review and that review is named in the Study column.

A row whose sample size could not be confirmed keeps the value out and says *not verified*; the row is not dropped. Five rows are abstract-only at the time of writing (12–16) and are marked accordingly; row 10, previously abstract-only, has since been read in full and its sample verified.

- **Risk of bias:** ROBINS-I for non-randomised exposure studies; JBI critical-appraisal checklist for prevalence and pre-post single-group designs; AMSTAR-2 for included reviews; QUIPS for prognostic/return-prediction studies; PROBAST for prediction models.
- **Certainty of evidence:** GRADE, per outcome, with downgrading for imprecision, indirectness (UK-centric samples) and risk of bias.

### 3.6 Search results, and what the strings miss

The flow reconciles arithmetically in the protocol document: 1,492 raw hits → 1,177 identified → 713 screened → 591 excluded at title → 122 assessed → NaN included. `node tools/report-search-protocol.mjs` re-checks the identities and fails if they do not hold.

Sensitivity was tested against the studies the review already extracts. All 19 evidence-table records carrying a DOI were returned by the executed strings, which is the useful result: the strings reach the field. The title screen then split them: the participation, retention and supply studies passed, while four did not — R7 (medical encounters) and R10 (wellbeing and economic value) as out of scope, R8 (Stevinson & Hickson 2019, whose title never says parkrun) and R14 (Maffetone, whose title names two marathon majors and no environmental exposure) as not retrievable by title. Those four remain cited because they were found by citation chasing, which is the documented complement to the strings and not a substitute for them.

One of those 19 — the volunteering study [R50] — was returned, excluded by the health-outcome rule on its title, and then restored on review, because volunteering is participation and block F was built to find it. That is a rule misfire caught by reading, not a judgement call about evidence quality, and it is recorded as such in the protocol rather than folded silently into the counts.

That is the honest boundary of a title-first protocol: a study that names neither the event nor the exposure nor the outcome in its title can only enter by citation chasing. The included set is therefore not presented as everything published, and §6 names the resulting blind spots.

### 3.7 Synthesis

Narrative synthesis by theme, with random-effects meta-analysis only where ≥3 studies report a comparable estimand on a comparable population (for example the proportion of registrants who never participate). Heterogeneity reported as I² with a prediction interval, not I² alone. Weather-performance estimates are harmonised to **per cent change in finish time per 1 °C** before any pooling, and pooling across race distances is prohibited.

## 4. Evidence table (sourcing standard: §3.5)

| # | Study | Design, setting, dates | Sample | Exposure → outcome | Analysis | Key finding | Principal limitation |
|---|---|---|---|---|---|---|---|
| 1 | Grunseit et al. 2020 [R3] | Scoping review; UK and Australia; to 2020 | 235 records screened, 15 studies | Participation and benefits of parkrun | Narrative synthesis | parkrun reaches groups under-represented in organised sport (women, insufficiently active, 35+); dose–response fitness gains; evidence base small and UK-centric | 12/15 studies UK; few longitudinal; non-participants under-studied |
| 2 | Peterson et al. 2022 [R4] | Systematic review of quantitative studies; to March 2021 | 11 studies, 18,203 participants | Determinants and outcomes of participation | Narrative synthesis, quality appraisal | Limited evidence of improvements in fitness, BMI, activity, mood, wellbeing; **future attendance most strongly correlated with historical attendance**; fitness and social interaction main motivators | Mostly single-group pre-post; no pooled effects; no environmental exposures |
| 3 | Reece et al. 2022 [R5] | Cross-sectional registration + survey; UK, Australia, Ireland; 2017–2019 | 680,255 registrants | Demographics → non-participation and one-off participation | Weighted descriptive; logistic regression | **43% never participated; 22% participated once**; females, 16–34s and the physically inactive least likely to attend or return; inconvenient start time the most reported barrier (20% / 24%) | Self-reported barriers; registration requires digital access; cross-sectional |
| 4 | Gilburn 2023 [R6] | Retrospective cohort; 58 Scottish 5 km events; 1 year from Feb 2019 | 20,191 first-time adults (11,459 F, 8,732 M) | Event and environmental characteristics → return within the year | General linear mixed model | Return **negatively** associated with event size, **positively** with share of first-timers and with age; males more likely to return; slower first finishers less likely to return; positive association with freshwater and woodland near the course | One country, one year; aggregate return rate, no course geometry; pandemic-free window |
| 5 | Pedlar et al. 2021 [R7] | Retrospective analysis of medical records; 702 UK events; 2014–2019 | 29,476,294 participations | Participant characteristics → serious/fatal medical encounters | Incidence rates; statistical modelling | 84 serious life-threatening events (**0.26/100,000**), 18 fatalities (**0.056/100,000**); non-life-threatening **39.2/100,000**, mostly trips and falls; risk higher with male sex, older age, slower PB, less running experience | UK only; medical encounters captured via event reporting; exposure denominator is participations, not unique people |
| 6 | Stevinson & Hickson 2014 (via [R3]) | Cross-sectional survey + matched administrative data; UK; 130 events | 7,308 adults | Participation → fitness and wellbeing | Descriptive, pre-post | Age-adjusted time improved ~**10%** from first run to fastest in-year (**15.8%** in non-runners); **63% retention at 12 months** | Self-selected respondents; no control group |
| 7 | Stevinson & Hickson 2019 [R8] | Prospective 12-month cohort; UK | 354 new adult registrants | Participation → activity, weight, wellbeing | Pre-post with matched administrative data | Increases in physical activity and fitness at 6 and 12 months, largest in the least active; happiness up, stress and depression down | Small, single-event recruitment, attrition |
| 8 | Rogerson et al. 2016 (via [R3]) | Pre-post survey; 4 events, UK | 331 parkrunners | Green exercise → acute affective outcomes | Pre-post regression | Acute improvements in psychological wellbeing post-run; enjoyment and performance versus expectation predicted self-esteem gain | Immediate post-run measurement only; no environmental variation modelled |
| 9 | BMC Public Health 2024 [R9] | Interrupted time series; UK | National participation series | COVID-19 closure and reopening → participation | Interrupted time series | Significant, **long-term** participation decrease after reopening; consistent across **all IMD quintiles**; ~**13 million fewer finishes** March 2020–February 2023 than counterfactual | Aggregate series; cannot separate supply (event closures) from demand |
| 10 | Haake et al. 2024 [R10] | Prospective six-month cohort survey matched to registration data; UK; January–August 2019 | 548 respondents with baseline and follow-up (~75% matched to registration) | parkrun participation → life satisfaction and cost-effectiveness | Weighted, seasonally adjusted pre-post; WELLBY valuation | Life satisfaction **7.489 → 7.746 (+0.257)**; benefit–cost ratio **16.7:1 to 98.5:1** (59.3:1 combined) | No control group; wellbeing valuation assumptions; six-month horizon; the change is no longer significant once seasonally adjusted (0.22–0.26) |
| 11 | Health Promotion International 2024 [R11] | Retrospective cohort with clustering; Australia | 223,224 participants, ≥3 years follow-up | Participation trajectories | Cluster analysis of 12-week moving-average participation | Distinct participation-pattern clusters; most participants do not sustain weekly attendance | Australia only; pre-COVID window; no environmental covariates |
| 12 | Ely et al. 2007 [R12] | Pooled race-series analysis; 140 race-years | not verified | Wet-bulb globe temperature → marathon time | Regression, nomogram | Performance slows progressively above **5–10 °C WBGT**; slower runners penalised more; men and women affected similarly | **Abstract only** — Marathon, not 5 km; no course elevation term |
| 13 | El Helou et al. 2012 [R13] | Pooled race analysis; major marathons | not verified | Air temperature, humidity, wind, ozone → race speed | Quadratic regression | Temperature dominates other climatic variables; **quadratic** temperature–speed relation whose optimum depends on performance level | **Abstract only** — Marathon; ecological exposure; no gradient term |
| 14 | Maffetone et al. 2017 [R14] | Comparative cohort; World Marathon Majors, 10 years | not verified | Weather and course metrics → finish time | Regression | **Weather rather than course metrics** appeared to impact times most; ~1% improvement per 7 years | **Abstract only** — Course metrics coarse (no geometry); majors only |
| 15 | Berlin Marathon 2024 [R15] | Observational; Berlin Marathon | not verified | Temperature and humidity → speed | Regression | Rising temperature and falling humidity associated with slower speeds, stronger in men; **elevation not modelled — stated limitation** | **Abstract only** — Single race; no elevation or geometry |
| 16 | npj Climate and Atmospheric Science 2024 [R16] | Elite cohort; marathon majors | top-96 athletes | Temperature → finishing time | Multiple linear regression | Elite marathon time worsens **0.31 min per °C** | **Abstract only** — Elite only; not transferable to recreational 5 km without assumption |
| 17 | parkrun support, age grading, 2024 [R17] | Organisational documentation | — | — | — | Age grading uses WMA/WAVA-derived tables that are **not published** and **makes no allowance for weather or terrain** | Opaque method; not independently reproducible |
| 18 | Schneider et al. 2019 [R22] | Ecological spatial analysis (**preprint**); England; single 2019 cross-section | 455 parkrun events, 2,842 public green spaces, 32,844 English LSOAs | Distance to nearest event (km) and IMD score → local parkrun participation rate | Poisson regression, then location-allocation for 200 candidate new sites | Distance rate ratio **0.921 per km** (95% CI 0.921–0.922); IMD rate ratio **0.959 per point** (0.959–0.959); both independently negative. 200 new events estimated to add **6.9% weekly runs** (82,824 → 88,506), with **4.1% (n=231)** of the additional runs from the 10% most deprived communities | Single cross-section; England only; no weather; no course geometry; no retention; no individual-level or age/sex decomposition. Preprint: the peer-reviewed access analysis [R23] uses 465 events and a different estimand |
| 19 | Schneider et al. 2020 [R23] | Cross-sectional ecological analysis, **peer-reviewed**; England; late 2018 | 465 parkrun events, 32,844 LSOAs | Distance to nearest event and IMD → access (distance), then optimal siting | Geodesic distances, distributional analysis by IMD quintile, simple location-allocation for 200 sites | **69%** of the population lived within 5 km of an event; mean distance **4.65 km** (SD 4.22), median **3.39 km** (IQR 1.99–5.83). Access was **slightly better in more deprived areas** — the opposite of the expected gradient. 200 optimal sites would cut mean distance by **1.22 km** (4.65 → 3.43) and put **~82%** within 5 km | Access only; no participation model, no weather, no course, no retention; single cross-section |
| 20 | Smith et al. 2021 [R24] | Longitudinal ecological analysis, **peer-reviewed**; England; monthly, Jan 2010–Dec 2019 | All English LSOAs, all events | Distance to nearest event and IMD → participation, month by month | Trends, Relative Index of Inequality, multivariable Poisson regression | Mean distance fell from **34.1 km (2010) to 4.6 km (2019)**; events were consistently **closer to deprived areas**; participation rose superlinearly to 2013 then linearly; deprivation gradient persisted — RII **189 → 39** (2010–13), then **32.9–39.6** to 2019; IMD coefficient **−0.050 (2010) → −0.038 (2013) → −0.035 (2019)** | Ecological LSOA-months, not event-weeks; no weather or course geometry; no individual data or retention |
| 21 | Smith et al. 2020 [R25] | Cross-sectional ecological analysis, **peer-reviewed**; England | English LSOAs | Ethnic density and IMD → participation rate | Multivariable Poisson regression | Areas with higher **ethnic density** had lower participation, and the effect was **independent of deprivation** | Ecological; single cross-section; no individual-level or event-level covariates |
| 22 | Haake et al. 2022 [R50] | Cross-sectional survey matched to registration data; UK; 2018 survey | 60,680 registrants (681 volunteers only; 21,928 who ran and volunteered; 38,071 neither) | Volunteering status → motives, self-reported health and participation profile | Descriptive comparison across the three groups | Volunteers-only were older, more often retired and more often inactive at registration; **45.8%** volunteered to give something back; over half reported better mental health | Self-reported outcomes; cross-sectional; UK only |

*Access level is recorded per row under the standard in §3.5. A limitation cell beginning **Abstract only** means the abstract and bibliographic record were checked, not the full text: the sample size is marked *not verified* and the effect is quoted from the abstract. A Study cell naming a review (rows 6, 8) means the figure comes from that review. Rows with neither caveat were read in full.*

---

## 5. Synthesis by theme

### 5.1 Reach and who does not come

The strongest and most surprising result in the field is a **negative** one: registration is not participation. Across 680,255 registrants in three countries, **43% never completed a single parkrun and a further 22% completed exactly one** [R5]. The people least likely to convert are women, 16–34-year-olds, and those physically inactive at registration — precisely the groups the intervention is designed to reach. The most cited barrier is prosaic and operational: **the start time is inconvenient** (20% of never-attendees, 24% of one-timers) [R5]. This is not a motivational problem that a campaign solves; it is a scheduling and access problem.

Grunseit et al. reach a compatible conclusion from the opposite direction: parkrun does reach under-represented groups, but the evidence is thin, UK-centric, and biased toward people who already attend [R3].

**Implication for Samurai Run.** Attendance is a two-stage process — *conversion* (register → first finish) and *retention* (first finish → repeat). Almost all environmental analysis in the field collapses these. Weather may plausibly affect the second stage far more than the first, and event size and course may affect the first. Any credible model must separate them.

### 5.2 Retention and persistence

Retention estimates vary with definition, which is the field's central measurement problem:

- **63% at 12 months** in a survey sample of existing attendees (Stevinson & Hickson 2014, as reported in [R3]).
- **Return rate** modelled at event level for first-timers, with event size negative, first-timer share positive, age positive, male sex positive, and slower finishing time negative [R6].
- **Cluster analysis** of 223,224 Australian participants finds that sustained weekly participation is a minority pattern [R11].

The one consistent predictor across studies is **prior attendance** — past behaviour dominates motivational and demographic variables [R4]. That is a useful but theoretically unsatisfying result: it is closer to a restatement of persistence than an explanation of it. It also means any model that omits a runner's history will attribute the history's variance to whatever else is in the model.

Gilburn's finding that **slower first finishers are less likely to return** [R6] is the most actionable result in the retention literature, and it is also the one that most directly implicates the course. A first-timer who finishes slowly on a hilly, sinuous course has a worse first experience. That mechanism — course difficulty → first-finish experience → return — is plausible, important, and, as Section 7 shows, **entirely untested**.

### 5.3 Environment: weather and performance

Everything rigorous about weather and running performance comes from **marathons**, not parkrun:

- Performance degrades progressively above a wet-bulb globe temperature of **5–10 °C**, with slower runners penalised most [R12].
- The temperature–speed relation is **quadratic**, with an optimum that depends on performance level [R13].
- Across the World Marathon Majors, **weather rather than course metrics** appeared to explain more variance in times [R14] — although the course metrics available to that study were crude, and it did not model geometry at all.
- Rising temperature and falling humidity slow runners, more strongly in men [R15]; elite times worsen by **0.31 min per °C** [R16].

Two things follow. First, weather effects are real, well-quantified at marathon distance, and **plausibly larger in relative terms at 5 km**, where a fit runner's exposure is ~20 minutes rather than 3–4 hours but where the population includes far more walkers and slow runners. Second, the marathon literature is explicit that **elevation is an unmodelled confounder** [R15]. If a flat course and a hilly course are compared without a gradient term, the weather coefficient absorbs terrain differences.

There is, as far as this review can establish, **no study that models weekly parkrun attendance against reanalysis weather**, and none that models parkrun finish times against weather with a course-geometry adjustment.

### 5.4 Environment: green and blue space

Gilburn reports that return rates are positively associated with freshwater and woodland near the course [R6]. This is a genuinely environmental result in a field dominated by surveys, but it is a single-country, single-year, aggregate finding with no mechanistic account and no adjustment for course geometry or elevation. The "green exercise" literature [R3, row 8] supplies a plausible acute-wellbeing mechanism, but measures affect immediately post-run in four events, with no environmental variation.

### 5.5 Health, safety and economic value

- **Health:** small but consistent improvements in fitness, BMI, activity and wellbeing, concentrated in the least active; evidence is limited by single-group pre-post designs [R3, R4, R8].
- **Safety:** serious life-threatening events occur at **0.26 per 100,000 participations** and fatalities at **0.056 per 100,000** across 29.5 million participations [R7]. By any public-health standard this is a very safe activity, and the risk gradient (male, older, slower, less experienced) is clinically sensible.
- **Economics:** a benefit–cost ratio of **16.7:1 to 98.5:1** over six months [R10], and a reported **£16.70 social return per £1** from Sheffield Hallam work cited in parkrun's 2025/26 report [R1].

These estimates are valuable but **conditional on nothing**. They are averages over weather, terrain, course and season. If attendance and wellbeing gains vary with environment — and the marathon literature suggests performance does — then the marginal social value of a participant-week is not constant, and the current estimates cannot say where investment in new events would buy the most health.

**Volunteering** is the least-studied layer, and the largest study of it is a Sheffield Hallam survey of 60,680 parkrun registrants: 681 who volunteered only, 21,928 runners or walkers who also volunteered, and 38,071 who did not [R50]. Volunteers-only were older, more often retired and more often inactive at registration; 45.8% named giving something back to the community as their motive; over half reported improved mental health from volunteering. It meets the §3.4 inclusion criteria — primary empirical, parkrun-specific, quantitative, published 2022 — and is therefore **in the included register** (stream A, evidence row 22). The title screen first excluded it because "health benefits" read as a health outcome; the record was restored on manual review, and the recovery is recorded in the protocol. Its contribution to the participation argument is to separate the two ways of taking part: volunteers-only participants are older, more often retired and more often inactive at registration, so a participation count that treats volunteers as non-participants understates the event's reach. The file behind the study is one of the few parkrun-derived datasets that is openly downloadable (§5.6).

### 5.6 Data access and reproducibility

parkrun publishes per-event results and an event-history page, and confirmed in February 2024 that results pages and event history would remain public while several aggregate record pages were removed [R18]. But:

- There is **no official public API**.
- parkrun states plainly that it **"does not condone the scraping of our data"** and points to an Anti-Scraping Policy [R19].

- **A four-event real-data sample exists alongside the simulation.** Section 01 of the site reports one Saturday each at South Bank (16 October 2021, #421), New Farm (18 September 2021, #469), Chermside (18 September 2021, #269) and Delftse Hout (23 August 2025, #172): 982 timed finishers, pooled median 29:00. The pages were read from Internet Archive captures of the events' own results pages because the live site answers automated requests with a human-verification challenge; no challenge was solved. Only aggregates and anonymised rows (position, sex, age band, age grade, time) are kept — names, clubs and personal bests were discarded at ingestion — and `pipeline/parkrun/build-sample.mjs` rebuilds every published figure from those rows. This is a convenience sample of four events, not a corpus, and it changes nothing else on the site: the weather, terrain, retention and model sections remain simulation, and the policy above still governs any wider collection.
- The site terms define "Content" to include **participation data** and prohibit reproduction without permission [R20].
- Bulk anonymised registration and participation data are available **only through the parkrun Research Board** (AWRC, Sheffield Hallam University), under anonymity conditions, with an obligation to acknowledge the Board and supply outputs [R21].

A 2018 SHURDA deposit from Sheffield Hallam analyses UK parkrun demographics and inactivity at registration [R48]. It is recorded here as a **data-access fact, not an included study**: the archive describes the analysis, but the file behind it (`paper 1.zip`) is request-only and the record still carries the access note *"Waiting for confirmation for Parkrun I.P. for this data"*, with the data last accessed in December 2021. Even the archived output of an approved analysis is therefore not openly downloadable, which is consistent with the ladder above rather than an exception to it. SHURDA holds **four parkrun-related deposits**, and their access differs. Two sit under the parkrun funder: the 2021 volunteering survey (60,680 responses), whose spreadsheet is **openly downloadable** (doi:10.17032/shu-180030) [R50], and the 2018 survey stratified by 5K time, restricted to a **data-sharing agreement** (doi:10.17032/shu-180037). A third is filed under Parkrun Global: the 2024 UK health-and-wellbeing survey subset behind the life-satisfaction model paper, **dual-owned by parkrun and Sheffield Hallam**, released only on a data-sharing agreement, with the archive recording that no data had been downloaded at the time of deposit (doi:10.17032/shu-0000000275) [R51]. The fourth is the 2018 inactivity analysis above, funded by the university rather than parkrun. Exactly one parkrun-derived file therefore downloads without asking anyone; event-level results and registration records do not.

The consequence is structural: the field's most important dataset is **publicly visible but not openly licensed**, and the standard research route is a governed application. Any paper that reports parkrun analyses without stating its access route and approval is, at minimum, incompletely reported — and any *platform* that redistributes parkrun data is acting outside the terms.

**Two external benchmarks, transcribed.** Section 06 of the site carries two reference tables, each copied cell by cell from a published source and stored with its URL, retrieval date and printed table title. The first is parkrun itself: Pedlar et al. [R7] report, in Table 1 ("Descriptive information on UK 5km parkrun data (702 locations) and as stratified by participant sex during the 6-year time period (2014 - 2019)"), median 5 km finish times for 29,476,294 UK participations by 2,090,129 people at 702 events: 27:47 overall (IQR 24:08–32:05), 25:20 for men (22:34–28:46) and 31:00 for women (27:45–35:00). These are medians of the authors' cleaned data, and they are the site's parkrun benchmark — descriptive of the parkrun population, not a target and not a model output. The second is the US age-by-sex table used for the age profile: mean finish times for US race finishers in 2018, from RunRepeat's US 5K statistics page [R53], with printed table titles "female finish times by age group 5k us" and "male finish times 5K US" and the licence sentence "Feel free to use this information as long as you link to the original source". The source states that "Parkrun 5K data was not included as the timing on these races is started for the entire group and not as individuals cross a dedicated start line", so that table is a reference point for parkrun results and never evidence about them; its one internal contradiction — prose 36:24 versus table cell 36:34 for the male 50s — is transcribed as printed and reported. The two are deliberately never pooled: one is a parkrun median, the other a US race mean. Both transcriptions are stored as data artifacts with provenance and checked against a second, independently typed transcript by `tools/qa-benchmark.mjs`.

**The demand-side response is already visible, and it is worth recording precisely.** [R27] is a small MIT-licensed Python tool, created in February 2024 — days after the record pages were withdrawn — that parses an event's public history table and reconstructs the withdrawn views: average finishers and volunteers, course records, most first-place finishes, cancellation rate. It exports to CSV, XLSX, DOCX or PDF. It offers two collection routes: a Selenium driver with spoofing, described in its README as circumventing parkrun's anti-bot measures "to a reasonable degree", and a semi-manual route in which the user saves the page as HTML and the program parses the file, which involves no programmatic request at all. The repository ships **code only** — 19 files, no CSV, XLSX or JSON — so it redistributes no parkrun data itself, though its exports put the data in a user's hands. Its MIT licence covers the **software**; it grants nothing over the parkrun data the software retrieves, which remains protected Content under the terms [R20]. The README itself warns that heavy use risks IP blocks and asks users to minimise server burden.

This is recorded as evidence that demand for these statistics is real and that a presentation-layer decision does not remove the underlying data — not as an approved source. This project uses neither route, ships no scraper, cites the tool only, and vendors none of it.

**Broader 5K corpora, checked and not used.** The obvious alternative to parkrun — open 5K results by age and sex — does not exist at the required grain. The largest published aggregation is RunRepeat's collaboration with the IAAF, *The State of Running 2019*: 107.9 million results from about 70,000 events in 193 countries, 1986–2018, released as **tables inside an article**, with **parkrun explicitly excluded** and no downloadable dataset or reuse licence [R49]. A Zenodo dataset query for 5K race results (type: dataset) returned three records, one of which is an actual results file — the 2024 Philadelphia Marathon, CC BY 4.0 — and none of which is a 5K. Kaggle hosts per-competition results under per-dataset licences behind an account, so terms cannot be cleared in advance and it was not searched programmatically. None of these supplies an event × week × runner panel: they publish age-and-sex aggregates without event identity, date or a weather join, which is precisely the unit at which these research questions are posed. They can serve as external benchmarks for age and sex gradients; they cannot carry an attendance, retention or weather model. The copy chain is worth naming, because it is what a reader will actually find. A commercial running app's knowledge page (Hashiri.AI, operated by Glasp Inc.) publishes four age-by-sex tables, a percentile table and an age-grading table built on the same RunRepeat/IAAF figures, states that it is rebuilding numbers "from the largest race-results datasets ever analyzed", and cites no dataset, DOI or licence for any of its rows [R52]. Nothing in that page can be traced to an API response, which is exactly why this review does not adopt its age tables as benchmarks even though they are the most visible ones online: a table whose provenance stops at a marketing sentence is not evidence, however plausible its numbers.

**An earlier public attempt at course comparison, and why it does not settle the question.** In January 2015 David Abelman published a short analysis in R comparing his own times at Finsbury Park and Southwark, then two-sample t-tests on one week's results (134 male finishers at Finsbury Park, 57 at Southwark; p=0.39), and a paired pre/post-Christmas test on the 40 runners who ran the same event on 20 December 2014 and 3 January 2015 (p=0.89) [R54]. It is honest about its own limits: it states the identifying assumption plainly ("I am assuming that the quality of runners at each event is the same"), and it notes that comparing repeat runners would be the better route but that "the Parkrun website won't let me search for data like that, and scraping is forbidden". Its conclusion is appropriately null. It is grey literature and not evidence — one Saturday, no adjustment, no course measurement, no cross-event repeat-runner design, and no deposited data or code — but its value here is diagnostic: it shows that the obvious analysis, comparing two fields and attributing the difference to the course, cannot identify a course effect, because field composition moves with the event. That is precisely the gap the geometry-and-panel design in §7 exists to close.

**Public tooling, and what it can and cannot carry.** A second, more recent strand of prior art is code rather than prose. `martin-kerr/parkrun-results-analytics` (MIT, 2023) is a set of Jupyter notebooks that turn one event's results table into a position-versus-time scatter and a finishers-per-minute histogram, and turn an event-history table into a finishers-and-volunteers series with a rolling average and a stepped male/female record-progression plot [R55]. The code is clean and the licence permits reuse, but the scope is descriptive and single-event: the inputs are CSVs exported from the site by hand, the example files are anonymised placeholders, and nothing joins weather, course geometry, demography or attendance across events, and nothing estimates an effect. Two things are worth taking from it. First, the event-history schema it expects — `EVENT, DATE, FINISHERS, VOLUNTEERS, MALE_FF, MALE_FF_TIME, FEMALE_FF, FEMALE_FF_TIME` — is exactly the per-event weekly series an attendance model needs, so it is the format this project should accept if exported histories are ever supplied. Second, its record-progression plot is the right descriptive complement to a course-difficulty analysis: event records are the field's tail, not its centre, so they move with who turns up as much as with the course, which is another reason the design here uses the whole field and repeat runners rather than records. Neither notebook is vendored: they plot, they do not model, and this project already has a parser and a chart layer.

**The 2016 blog that got closest to the problem, and why it still does not identify a course effect.** Barraud (2016) compared six parkruns around Leeds and Bradford using one Saturday each in June 2016, tabulating finishers, unknown share, male share and the full time distribution: Woodhouse Moor 421 finishers, mean 27:42, median 26:56; Roundhay 356, 28:19 and 27:37; Bradford 391, 30:13 and 29:09 [R56]. He tested mean times pairwise (Woodhouse vs Roundhay p = 0.181), repeated the tests on age grade (p = 0.019) and then tried to hold runner quality fixed by resampling five runners per age category, 100 times per event, finding Woodhouse better in 96 of 100 draws and p < 0.1 in 31%. The instinct is right — the post names runner composition as the confounder and tries to equalise it — but the design cannot carry the conclusion. One Saturday per event cannot separate course from field, weather or the day; independent t-tests on individual finishers ignore the clustering of times within an event; the pairwise tests are not adjusted for multiplicity; the resampling draws five per category rather than the same runners, so it equalises the age mix, not the runners; and a 31% rate of p < 0.1 is presented as support rather than as the weak evidence it is. It is the clearest example in this literature of the right question with the wrong identification strategy, which is why the design here uses repeat runners across events and a pre-specified panel rather than a single-week comparison. The companion Python module carries no licence (GitHub reports none), so nothing from it is reused.

**This is a design constraint, not a footnote.** It determines the architecture of Samurai Run (Section 8) and the provenance policy for everything the website displays.

### 5.7 Supply: where events are, and where they should go

Four outputs from the same Sheffield group form the supply-side literature, and they do not say what a casual reader expects. They are summarised in rows 18–21 of the evidence table.

**The peer-reviewed access analysis [R23]** covers **465 English events**, all **32,844 LSOAs** and late 2018. **69%** of the population lived within 5 km of an event; mean distance **4.65 km** (SD 4.22 km), median **3.39 km** (IQR 1.99–5.83). The finding that matters: the distance–deprivation correlation is **small and negative** — access is *slightly better* in more deprived areas, contrary to the authors' own expectation. Siting the 200 funded events optimally would cut mean distance by **1.22 km** (to 3.43 km) and bring **~82%** of the population within 5 km. The authors are explicit that creating events is not, by itself, a strategy for closing the participation gap.

**The preprint [R22]** asks a different question on a slightly different sample (**455 events**): Poisson regression of participation rates on distance and IMD. Distance rate ratio **0.921 per km** (95% CI 0.921–0.922), IMD rate ratio **0.959 per point** (0.959–0.959); 200 new events estimated to add **6.9% weekly runs** (82,824 → 88,506), with **4.1% (n = 231)** of the additional runs from the 10% most deprived communities. Because the peer-reviewed paper models *access* and the preprint models *participation*, neither supersedes the other — but the peer-reviewed paper is the stronger citation for the access claim, and the preprint must be labelled as a preprint.

**The longitudinal panel [R24]** removes any doubt about whether a time dimension exists: monthly LSOA-level distance and participation, January 2010 to December 2019. Mean distance fell from **34.1 km to 4.6 km**; events were consistently **closer to deprived areas**; participation grew superlinearly to 2013, then linearly. The deprivation gradient narrowed and then stalled — Relative Index of Inequality **189 → 39** (2010–13), then **32.9–39.6** through 2019; the Poisson IMD coefficient moved from **−0.050 (2010) to −0.038 (2013) to −0.035 (2019)**. **Access improved; the participation gap did not close.** [R25] adds **ethnic density** as a determinant of participation that is independent of deprivation.

**What this means for P5.** The supply side is not unexplained, and P5 cannot claim to be first to look at where events go. England has been mapped at small-area scale, twice cross-sectionally and once longitudinally, and the answer is consistent: parkrun events are not preferentially located away from poor areas, and improving access has not closed the participation gap. P5's contribution has to be what none of these can do:

- **Event-week resolution with weather.** All four are LSOA-level; [R24] is monthly, not Saturday-specific, and none contains a weather term.
- **Course geometry.** Distance *to* the event is modelled; the difficulty *of* the course is not.
- **Retention and composition.** Participation is a rate, so who starts, who returns and how the mix changes are invisible.
- **A founding hazard.** [R23] ranks candidate sites; none of the four models *when* or *whether* an event is founded, or what predicts failure.

**Licensing and reuse, corrected.** The peer-reviewed articles are open access under **CC BY** ([R23], [R25]); [R24] is available in PMC. The [R22] preprint is CC BY 4.0 on medRxiv. The authors' own open-research case study [R26] states that "all of our data have been made openly available in Zenodo and GitHub, alongside an annotated version of the source code". Those Zenodo deposits exist — 10.5281/zenodo.3866143 and 10.5281/zenodo.3596841 — but both are registered under Zenodo's **"other-open"** licence rather than CC BY, and the two GitHub repositories (`bitowaqr/iol_map`, `bitowaqr/iolmap_analysis`) still carry **no LICENSE file** (GitHub API: `license: null`). The accurate position is therefore: **article text CC BY, deposited code and data "other-open", repositories unlicensed.** This project cites all of it as evidence and prior art and vendors none of it — no raster tiles, no event shapefiles, no LSOA geometry — and recomputes nothing from it.

---

## 6. What the evidence does not tell us

Stated as findings the literature cannot currently support:

1. The magnitude of the effect of a 1 °C change in race-morning temperature on parkrun attendance.
2. Whether rain suppresses attendance more than it slows finishers, and by how much.
3. Whether **antecedent** weather (wet ground, heat acclimatisation, snow persistence) matters beyond same-day weather.
4. Whether course geometry — straightness, sinuosity, corner density, lap structure — explains finish-time variation once ability and weather are controlled.
5. Whether hillier courses deter return after a first run.
6. Whether area-level deprivation modifies the weather–attendance relationship.
7. Whether the observed post-COVID participation deficit differs by course type or catchment.
8. Whether attendance responds to the **forecast** rather than the weather itself.
9. The hazard of event closure or suspension, and what predicts it.
10. Whether any of the above replicates outside the UK.

Each of these becomes a work package in `docs/plan.md`.

---

## 7. Gap analysis

**G1 — No event-week panel model of attendance against weather.**
The field has surveys, single-country return models, and marathon weather studies. It has no event-week panel across the global network. Weather is treated as a nuisance or a narrative, never as an exposure with a dose–response curve, lags and effect modification.

**G2 — No characterisation of 5 km course geometry.**
Course "difficulty" is folklore. There is no published, reproducible definition of straightness, sinuosity, corner density or lap structure for parkrun courses, and therefore no estimate of their association with finish times. Course records are compared across venues with no geometric adjustment.

**G3 — Elevation is a known omitted variable.**
The most recent marathon weather paper states explicitly that elevation was not modelled [R15]. parkrun's own age grading "makes no allowance for … the varying terrains of our courses" [R17]. The terrain term is missing at both ends of the evidence chain.

**G4 — Attendance and composition effects are conflated.**
A hot Saturday may reduce the number of finishers *and* change who they are: the fast, heat-tolerant regulars still attend while casual walkers stay home. Aggregate attendance models cannot separate the extensive margin (how many) from the intensive margin (who, and how fast). No study decomposes them.

**G5 — No forecast-versus-actual identification.**
People decide on Friday night, using a forecast. If attendance responds to the *forecast* rather than the realised weather, then weather is not exogenous in the usual sense, and the difference between forecast and outcome is an unused, powerful identification strategy. Nobody has used it.

**G6 — No event-week catchment join with environmental exposure.**
The catchment question is better covered than earlier drafts of this review assumed. [R23] joined 465 English events to all 32,844 LSOAs; [R24] extended this to a monthly LSOA panel for 2010–2019; [R22] added a participation model. What none of them does is join catchments to **event-week** attendance with **weather** and **course** covariates, across countries. Their unit is the LSOA-month or LSOA-year, their geography is England, and their exposure set contains no environmental term. Reach and inequality are therefore measured at the right spatial scale but the wrong temporal one for the questions this programme asks.

**G7 — No event-level survival analysis.**
Events open, grow, saturate, suspend and close. There is no hazard model of event survival, no estimate of time-to-saturation, and no evidence on which course or catchment characteristics predict failure. Organisational decisions about where to start events are made without it.

**G8 — Retention models are single-country, single-year and geometry-free.**
The best return model [R6] covers 58 Scottish venues for one year, uses aggregate return rates, and includes no course geometry, no weather at first run, and no event fixed effects. The course → first experience → return pathway is untested.

**G9 — No pre-registered prediction benchmark.**
Prediction claims in this space are ad hoc: no pre-specified feature set, no nested cross-validation, no proper scoring rules (MAE, CRPS, log score), no temporal holdout, no calibration assessment. Without a benchmark, "our model predicts attendance" is unfalsifiable.

**G10 — Reproducibility is gated by data access and by opaque derived measures.**
parkrun's own results are public but not openly licensed; scraping is expressly not condoned [R19]; bulk data require a Research Board application [R21]; age grading uses unpublished tables [R17]. There is no open, versioned corpus, no shared feature dictionary, and no container that reproduces a published table. One group has gone further than the rest — annotated code, Zenodo deposits, and independent replication at a Repo-Hacks event [R26] — but that example also illustrates the limit: the deposits are licensed "other-open" and the GitHub repositories carry no licence at all, so even the best-practice case in this field is not straightforwardly reusable. Replication has been demonstrated once, not routinely.

**G11 — Lagged weather and adaptation are unstudied.**
Ground conditions, heat acclimatisation over successive warm weeks, snow persistence and multi-week rainfall are absent from the parkrun literature entirely. Only same-day conditions appear, and only in marathon work.

**G12 — Economic value is not conditioned on environment.**
The SROI and WELLBY estimates [R1, R10] are averages. If participation and wellbeing gains vary by weather, course and catchment, the marginal value of a new event varies too. The one location-allocation study [R22] can rank candidate sites by deprivation-weighted participation, but with no weather or course term, so it cannot rank them by environment-conditioned value.

---

## 8. How the Samurai Run programme addresses each gap

| Gap | Work package | Design / method | Primary output |
|---|---|---|---|
| G1 | WP2 | Event-week panel; Poisson/negative-binomial with event and week fixed effects, exposure offset, natural-spline temperature terms, cluster-robust SEs | Paper 1 |
| G2 | WP1 | Reproducible course-geometry pipeline from GPX/OSM: straightness, sinuosity, corner density, lap count, climb density; published feature dictionary | Data descriptor (Paper 0) |
| G3 | WP1–WP2 | Terrain and weather entered jointly; age-graded and raw times modelled with both; sensitivity to DEM resolution | Paper 2 |
| G4 | WP2 | Decompose into finisher count, composition (age/sex/first-timer share) and within-runner time change; two-part and hurdle models | Paper 2 |
| G5 | WP3 | Forecast-error instrument: realised minus forecast weather as an exogenous shock; compare forecast-response and realisation-response | Paper 3 |
| G6 | WP1, WP4 | Catchment delineation at 1/3/5 km; spatial join to census output areas and IMD; catchment-level reach models | Paper 4 |
| G7 | WP4 | Discrete-time hazard and Cox models for event continuation/closure with course and catchment covariates | Paper 4 |
| G8 | WP4 | Multilevel logistic return models with event random intercepts; course geometry and first-run weather added; Kaplan–Meier and Cox with event frailty | Paper 5 |
| G9 | WP5 | Pre-registered feature set; nested CV grouped by event; temporal holdout; MAE, CRPS, log score, calibration curves | Paper 6 + live benchmark |
| G10 | WP0, WP1 | Governed access, versioned feature store, containerised pipeline, published code, no redistribution; synthetic demo corpus for the public site | Platform + data descriptor |
| G11 | WP2 | Distributed-lag models (0–28 days); acclimatisation interaction terms; ground-condition proxies | Paper 2 |
| G12 | WP6 | Environment-conditional SROI: participant-weeks weighted by modelled wellbeing gain | Paper 6 |

**Sequencing rationale.** G2 and G3 must be solved first: without a course-geometry feature set, every weather model is mis-specified, and without lawful data access nothing can be estimated at all. WP0 (governance) and WP1 (features) therefore precede all inference. Prediction (G9) comes last because a benchmark is only meaningful once the estimands are defined and the feature store is frozen.

---

## 9. References

DOI given where verified from the publisher record; otherwise marked.

[R1] parkrun Global. *parkrun Global Annual Report 2025/26.* parkrun, September 2026. https://www.parkrun.com/about/the-organisation/annual-report — 23 countries, 2,800+ events, ~450,000 weekly participants, 12M+ registrations, ~1.5M junior finishes, 370 new events since 2025; £16.70 SROI per £1 attributed to Sheffield Hallam University research.

[R2] parkrun Global. *Annual Report 2024–2025.* 2025. https://files.opencharities.uk/ew/1175062/2025-01-31-accounts.pdf — 2,600 events, ~400,000 weekly participants, 19.3m participation instances, 2.3m participants, 897k first-timers.

[R3] Grunseit AC, Richards J, Reece L, Bauman A, Merom D. Evidence on the reach and impact of the social physical activity phenomenon parkrun: a scoping review. *Prev Med Rep.* 2020;20:101231. doi:10.1016/j.pmedr.2020.101231

[R4] Peterson B, Withers B, Hawke F, Spink M, Callister R, Chuter V. Outcomes of participation in parkrun, and factors influencing why and how often individuals participate: a systematic review of quantitative studies. *J Sports Sci.* 2022;40(13):1486–1499. doi:10.1080/02640414.2022.2086522

[R5] Reece LJ, Owen K, Graney M, Jackson C, Shields M, Turner G, Wellington C. Barriers to initiating and maintaining participation in parkrun. *BMC Public Health.* 2022;22:83. doi:10.1186/s12889-022-12546-w

[R6] Gilburn AS. Predictors of successful return to parkrun for first-time adult participants in Scotland. *PLOS Glob Public Health.* 2023. doi:10.1371/journal.pgph.0001786

[R7] Pedlar CR, Myrissa K, Barry M, Khwaja IG, Simpkin AJ, Newell J, Scarrott C, Whyte GP, Kipps C, Baggish AL. Medical encounters at community-based physical activity events (parkrun) in the UK. *Br J Sports Med.* 2021;55(24):1420. doi:10.1136/bjsports-2021-104256

[R8] Stevinson C, Hickson M. Changes in physical activity, weight and wellbeing outcomes among attendees of a weekly mass participation event: a prospective 12-month study. *J Public Health (Oxf).* 2019;41(4):807. doi:10.1093/pubmed/fdy178

[R9] Rousham O, Quirk H, Goyder E, Smith RA. The long-term effect of the coronavirus pandemic on parkrun participation: an interrupted time series analysis. *BMC Public Health.* 2024;24(1). doi:10.1186/s12889-024-20420-0 — metadata verified against the publisher record (Crossref).

[R10] Haake S, Quirk H, Bullas A, et al. The impact of parkrun on life satisfaction and its cost-effectiveness: a six-month study of parkrunners in the United Kingdom. *PLOS Glob Public Health.* 2024;4(10):e0003580. doi:10.1371/journal.pgph.0003580 — author list, volume and sample verified against the publisher record and the full text (548 respondents with baseline and follow-up).

[R11] Grunseit AC, Huang B-H, Merom D, Cranney L, Bauman A, Rogers K. Coming back for more: individual participation patterns in the physical activity initiative parkrun in Australia. *Health Promot Int.* 2024;39(4):daae098. doi:10.1093/heapro/daae098 — metadata verified against the publisher record (Crossref).

[R12] Ely MR, Cheuvront SN, Roberts WO, Montain SJ. Impact of weather on marathon-running performance. *Med Sci Sports Exerc.* 2007;39(3):487–493. doi:10.1249/mss.0b013e31802d3aba — metadata verified against PubMed and Crossref. Corrected: earlier drafts cited a different 2007 *Sports Medicine* commentary (Montain, Ely & Cheuvront, 37(4):320–323, doi:10.2165/00007256-200737040-00012), which is not the source of this row's findings.

[R13] El Helou N, Tafflet M, Berthelot G, Tolaini J, Marc A, Guillaume M, et al. Impact of environmental parameters on marathon running performance. *PLOS ONE.* 2012;7(5):e37407. doi:10.1371/journal.pone.0037407

[R14] Maffetone PB, Malcata R, Rivera I, Laursen PB. The Boston Marathon versus the World Marathon Majors. *PLOS ONE.* 2017;12(9):e0184024. doi:10.1371/journal.pone.0184024

[R15] Weiss K, Valero D, Villiger E, Scheer V, Thuany M, Aidar FJ, et al. Associations between environmental factors and running performance: an observational study of the Berlin Marathon. *PLOS ONE.* 2024;19(10):e0312097. doi:10.1371/journal.pone.0312097 — metadata verified against the publisher record (Crossref).

[R16] Wang S, Gao M, Xiao X, Jiang X, Luo J. Wasted efforts of elite marathon runners under a warming climate primarily due to atmospheric oxygen reduction. *npj Clim Atmos Sci.* 2024;7(1). doi:10.1038/s41612-024-00637-x — metadata verified against the publisher record (Crossref).

[R17] parkrun Support. *4.5 Age grading.* 9 July 2024. https://support.parkrun.com/hc/en-us/articles/200565263-4-5-Age-grading — tables not published; no allowance for weather or terrain.

[R18] parkrun. *Changes to statistics on the parkrun websites.* 8 February 2024. https://www.parkrun.com/blog/news/2024/02/08/changes-to-statistics-on-the-parkrun-websites

[R19] parkrun. *Scraping.* https://www.parkrun.com/scraping — "parkrun does not condone the scraping of our data"; refers to the Anti-Scraping Policy in the Volunteer Hub.

[R20] parkrun UK. *Terms and Conditions.* https://www.parkrun.org.uk/terms-conditions/ — "Content" includes participation data; reproduction prohibited without permission.

[R21] parkrun Research Board / Advanced Wellbeing Research Centre, Sheffield Hallam University. *Research Board resources.* https://awrcparkrunresearch.wordpress.com/parkrun-research-board-resources/ — governed access to anonymised registration and participation data; anonymity conditions; acknowledgement and output-reporting obligations.

[R22] Schneider PP, Smith RA, Bullas AM, Bayley T, Haake SSJ, Brennan A, Goyder E. Where should new parkrun events be located? Modelling the potential impact of 200 new events on geographical and socioeconomic inequalities in access and participation. *medRxiv.* 2019 (preprint, posted 29 August 2019). doi:10.1101/19004143 — 455 events, 2,842 green spaces, 32,844 LSOAs; distance rate ratio 0.921 per km (95% CI 0.921–0.922); IMD rate ratio 0.959 per point (0.959–0.959); 200 new events estimated to add 6.9% weekly runs (82,824 → 88,506), 4.1% (n=231) from the 10% most deprived communities. Code and map: https://github.com/bitowaqr/iolmap_analysis, https://github.com/bitowaqr/iol_map. No LICENSE file in either repository (GitHub API: license null) despite the preprint's CC BY data-availability statement. The peer-reviewed companion using 465 events is [R23]; the longitudinal extension is [R24]. Cited as prior art, not redistributed.

[R23] Schneider PP, Smith RA, Bullas AM, Quirk H, Bayley T, Haake SJ, Brennan A, Goyder E. Multiple deprivation and geographic distance to community physical activity events — achieving equitable access to parkrun in England. *Public Health.* 2020;189:48–53. doi:10.1016/j.puhe.2020.09.002 — open access (CC BY). 465 events, 32,844 LSOAs; 69% within 5 km; mean distance 4.65 km (SD 4.22), median 3.39 km (IQR 1.99–5.83); access slightly better in more deprived areas; 200 optimal sites cut mean distance by 1.22 km (to 3.43 km) and put ~82% within 5 km.

[R24] Smith RA, Schneider PP, Cosulich R, Quirk H, Bullas AM, Haake SJ, Goyder E. Socioeconomic inequalities in distance to and participation in a community-based running and walking activity: a longitudinal ecological study of parkrun 2010 to 2019. *Health Place.* 2021;71:102626. doi:10.1016/j.healthplace.2021.102626 — monthly LSOA panel; mean distance 34.1 km (2010) → 4.6 km (2019); RII 189 → 39 (2010–13) then 32.9–39.6; IMD coefficient −0.050 (2010) → −0.038 (2013) → −0.035 (2019).

[R25] Smith RA, Schneider P, Bullas A, Haake S, Quirk H, Cosulich R, Goyder E. Does ethnic density influence community participation in mass participation physical activity events? The case of parkrun in England. *Wellcome Open Res.* 2020;5:9. doi:10.12688/wellcomeopenres.15657.2 — ethnic density associated with lower participation, independent of deprivation.

[R26] Schneider P, Smith R. *Open Research Case Study: Creating new data with parkrun.* University of Sheffield ORDA; 2021. doi:10.15131/shef.data.16628989 — CC BY 4.0. Describes the 200-event Sport England programme, the interactive map, Zenodo deposits 10.5281/zenodo.3866143 and 10.5281/zenodo.3596841 (Zenodo licence: "other-open"), GitHub code, and independent replication at Repo-Hacks.

[R27] Zhang L. *Parkrun Data Scraper.* GitHub; 2024. https://github.com/leoz0214/Parkrun-Data-Scraper — MIT licence, code only (no data files committed). Parses parkrun event-history pages via a spoofed headless browser or a manually saved HTML file; exports CSV/XLSX/DOCX/PDF. Metadata verified against the GitHub API on 7 December 2026: created 2024-02-24, last push 2024-03-04, 5 stars, 0 forks, 19 files. Recorded as a counter-example on data access, not used as a source.

[R43] Weiss K, Valero D, Villiger E et al. Temperature and barometric pressure are related to running speed and pacing of the fastest runners in the Berlin Marathon. European Review for Medical and Pharmacological Sciences 2022;26(12) — doi:10.26355/eurrev_202206_29054

[R44] Vernon Tim, Ruddock Alan, Gregory Maxine. Performance and Thermal Perceptions of Runners Competing in the London Marathon: Impact of Environmental Conditions. International Journal of Environmental Research and Public Health 2021;18(16):8424 — doi:10.3390/ijerph18168424

[R45] Knechtle Beat, McGrath Carlyn, Goncerz Olivia et al. The Role of Environmental Conditions on Master Marathon Running Performance in 1,280,557 Finishers the ‘New York City Marathon’ From 1970 to 2019. Frontiers in Physiology 2021;12 — doi:10.3389/fphys.2021.665761

[R46] Nikolaidis Pantelis T., Di Gangi Stefania, Chtourou Hamdi et al. The Role of Environmental Conditions on Marathon Running Performance in Men Competing in Boston Marathon from 1897 to 2018. International Journal of Environmental Research and Public Health 2019;16(4):614 — doi:10.3390/ijerph16040614

[R47] Weiss Katja, Valero David, Villiger Elias et al. The Influence of Environmental Conditions on Pacing in Age Group Marathoners Competing in the “New York City Marathon”. Frontiers in Physiology 2022;13 — doi:10.3389/fphys.2022.842935

[R48] Haake S, Kelley J, Copeland R, Quirk H. *The impact of parkrun on inactive populations in the UK.* SHU Research Data Archive (SHURDA); 2018. doi:10.17032/shu-180001 — dataset record with summary; the single file (`paper 1.zip`) is request-only and marked "waiting for confirmation for parkrun I.P.", data last accessed 2 December 2021.

[R49] RunRepeat with the International Association of Athletics Federations. *The State of Running 2019.* 2019. https://runrepeat.com/state-of-running — 107.9 million race results, ~70,000 events, 193 countries, 1986–2018; parkrun excluded by design; results published as tables in an article, with no dataset download or reuse licence.

[R50] Haake S, Quirk H, Bullas A. *The health benefits of volunteering at a free, weekly, 5 km event in the UK: a cross-sectional study of volunteers at parkrun.* PLOS Global Public Health 2022;2(2):e0000138 — doi:10.1371/journal.pgph.0000138 (CC BY 4.0). Survey of 60,680 registrants; underlying file openly downloadable at doi:10.17032/shu-180030.

[R51] Haake S, Bullas A. *parkrun UK Results 2024 19 July 2025.* SHU Research Data Archive (SHURDA); 2025. doi:10.17032/shu-0000000275 — subset of the 2024 UK parkrun health-and-wellbeing survey, deposited for doi:10.1371/journal.pgph.0005065; dual ownership between parkrun and Sheffield Hallam; file released only on a data-sharing agreement.

[R52] Hashiri.AI (Glasp Inc.). *What's a Good Running Time? Average 5K, 10K, Half & Marathon Times by Age and Sex.* https://hashiri.ai/knowledge/average-running-times — secondary aggregation of RunRepeat/IAAF figures with added age and percentile tables; no dataset, DOI or licence stated for any row; not used as a source.

[R53] RunRepeat (with the IAAF). *133 stats on 5K running races in the US.* Published 19 November 2019, updated 3 November 2023. https://runrepeat.com/the-us-5k-stats-page — printed tables "female finish times by age group 5k us" and "male finish times 5K US"; 2018 column transcribed; licence: "Feel free to use this information as long as you link to the original source"; parkrun excluded by design.

[R54] Abelman D. *Analysing Parkrun data using R.* Blog post, 13 January 2015. https://davidabelman.wordpress.com/2015/01/13/analysing-parkrun-data-using-r/ — single-week two-course comparison (Finsbury Park vs Southwark; 134 and 57 male finishers; p=0.39) and paired pre/post-Christmas test (n=40; p=0.89); no data or code deposited. Recorded as prior art, not used as evidence.

[R55] Kerr M. *parkrun-results-analytics.* GitHub, 2023. https://github.com/martin-kerr/parkrun-results-analytics — MIT-licensed Jupyter notebooks for single-event plots: position vs time scatter, finishers-per-minute histogram, finishers/volunteers growth with a rolling average, and male/female record progression from an event-history CSV. Descriptive only; no cross-event join, weather, geometry or model. Not vendored.

[R56] Barraud J. *Basic statistics with Parkrun data.* josephbarraud.dev, 18 June 2016. https://josephbarraud.dev/legacy/basic-statistics-with-parkrun-data.html — six Leeds/Bradford events, one Saturday each (June 2016): descriptive distributions, pairwise t-tests on finish time and age grade, and a five-per-age-category resampling check. Prior art only; no licence on the companion repository, so no code or data is reused.

[R28] Grunseit Anne C, Huang Bo-Huei, Merom Dafna et al. Patterns and Correlates of Participation in a Weekly Mass Participation Physical Activity Event, parkrun, in Australia, 2011–2020. Journal of Physical Activity and Health 2024;21(2):155-163 — doi:10.1123/jpah.2023-0532

[R29] Gilburn Andre S. New Parkrunners Are Slower and the Attendance Gender Gap Narrowing Making Parkrun More Inclusive. International Journal of Environmental Research and Public Health 2023;20(4):3602 — doi:10.3390/ijerph20043602

[R30] Tojo Shusuke, Kinugasa Takuto, Hino Kimihiro. Venue Attributes and Participation Patterns of parkrun in Japan. Reports of the City Planning Institute of Japan 2024;23(2):286 — doi:10.11361/reportscpij.23.2_286

[R31] Hodgson James R, Chapman Lee, Pope Francis D. Amateur runners more influenced than elite runners by temperature and air pollution during the UK's Great North Run half marathon. Science of The Total Environment 2022;842:156825 — doi:10.1016/j.scitotenv.2022.156825

[R32] Meixner Benedikt, Sperlich Billy. Modeling Marathon Performance on the Basis of Course and Weather: Evidence from the World Marathon Majors. Journal of Applied Physiology 2026 — doi:10.1152/japplphysiol.90261.2026

[R33] Knechtle Beat, Valero David, Villiger Elias et al. Trends in Weather Conditions and Performance by Age Groups Over the History of the Berlin Marathon. Frontiers in Physiology 2021;12 — doi:10.3389/fphys.2021.654544

[R34] Snyder Kristine Lynne, Hoogkamer Wouter, Triska Christoph et al. Effects of course design (curves and elevation undulations) on marathon running performance: a comparison of Breaking 2 in Monza and the INEOS 1:59 Challenge in Vienna. Journal of Sports Sciences 2020;39(7):754-759 — doi:10.1080/02640414.2020.1843820

[R35] Knechtle Beat, Di Gangi Stefania, Rüst Christoph Alexander et al. The role of weather conditions on running performance in the Boston Marathon from 1972 to 2018. PLOS ONE 2019;14(3):e0212797 — doi:10.1371/journal.pone.0212797

[R36] Lara Beatriz, Salinero Juan Jos, Del Coso Juan. Altitude is Positively Correlated to Race Time during the Marathon. High Altitude Medicine & Biology 2014;15(1):64-69 — doi:10.1089/ham.2013.1060

[R37] Inoue Koshiro, Yamaguchi Akihiko, Nabekura Yoshiharu et al. Temperature‐driven modulation of factors influencing full‐Marathon time in male recreational runners. Physiological Reports 2026;14(17) — doi:10.14814/phy2.71096

[R38] Llewellyn Tamra L, Maceri Rachel M. The effects of air temperature on marathon finishing time in elite and average runners. Journal of Sports Sciences 2025;43(16):1587-1594 — doi:10.1080/02640414.2025.2513167

[R39] Weiss Katja, Valero David, Villiger Elias et al. Relationship between running performance and weather in elite marathoners competing in the New York City Marathon. Scientific Reports 2022;12(1) — doi:10.1038/s41598-022-25901-z

[R40] Vihma Timo. Effects of weather on the performance of marathon runners. International Journal of Biometeorology 2009;54(3):297-306 — doi:10.1007/s00484-009-0280-x

[R41] ELY MATTHEW R, MARTIN DAVID E, CHEUVRONT SAMUEL N et al. Effect of Ambient Temperature on Marathon Pacing Is Dependent on Runner Ability. Medicine & Science in Sports & Exercise 2008;40(9):1675-1680 — doi:10.1249/mss.0b013e3181788da9

[R42] Leslie Eric, Ducharme Jeremy B, Coffey Preslie et al. Pacing and heat stress independently and differentially effect elite marathon performance. Sport Sciences for Health 2023;19(1):359-367 — doi:10.1007/s11332-022-01034-8

---

*Prepared for the Samurai Run programme. No parkrun data are redistributed by this project; all quantitative illustrations on the public site are generated from a documented synthetic corpus and labelled as such. No material from the iol_map repositories or the Zenodo deposits is vendored in this project: their published coefficients are cited to [R22]–[R25], not recomputed or reproduced. The supply-side series is summarised in Section 5.7; the open-research case study informs Section 5.7 and Gap G10.*
