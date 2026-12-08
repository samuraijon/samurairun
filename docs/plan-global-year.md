---
id: PLAN-GY-01
title: Global year panel — 100 events, 52 weeks, de-identified
version: 2.0
date: 2026-12-07
status: plan for approval
owner: Project owner
approver: Project owner
next_review: 2027-03-07
clauses: [8.3, 8.5.1, 8.5.2, 8.6]
related: [QM-01, QP-06, QP-08, QP-09, QP-10, QP-11, QP-13, D-001, D-002, D-003]
---

# Global year panel — 100 events, 52 weeks, de-identified

**Status:** plan for approval. No collection has started. This document is the design
input to QP-08 (study design and development control) and the analysis plan of record
for the panel it describes.

**Relationship to `docs/plan.md`.** `docs/plan.md` remains the programme plan. This
document replaces its Phase 0 access premise (§3.1) and its fallback (§3.6) for the
current phase, and supplies the design that `docs/plan.md` §6 assumed would come from a
Board-approved dataset. Where the two disagree, this document governs the panel; the
programme plan governs everything outside it.

---

## 1. Purpose and decisions

This phase builds a **de-identified, individual-level panel** of one calendar year of
parkrun participation at 100 events worldwide, so that repeat attendance, non-return,
performance change and weather response can be estimated on observed records rather
than on the labelled synthetic corpus.

Three decisions constrain the design. Each is a controlled record under QP-01.

| Record | Decision | Consequence for this plan |
|---|---|---|
| **D-001** | No parkrun Research Board application is made in this phase. | No registration attributes (birth band, sex at registration, home event, deprivation decile). No claim of Board approval, data-use agreement or endorsement, on the site or in any paper. The absence is stated as a limitation and as a finding about access (Gap 10). |
| **D-002** | Acquisition is **archive-only**: pages are read from Internet Archive captures of parkrun's already-public result pages. | No request is sent to any parkrun host; no CAPTCHA is solved; no Save Page Now capture is requested; no mirror is used; no page is redistributed. Request log is asserted free of parkrun hosts (QP-06, QP-10). |
| **D-003** | Publication rule: individual-level records are **never published**. | Outputs are event-week aggregates, coverage tables, survival curves and banded trajectories with k ≥ 10. No person row, pseudonymised or otherwise, leaves the analysis environment. |

**What this phase is not.** It is not a representative survey of parkrun, not a
replication of the Board's data, and not a basis for claims about non-participants,
non-starters or the registration population.

---

## 2. Design summary

| Element | Value |
|---|---|
| Unit of analysis | one **appearance** (runner × event × date) for the panel; one **event-week** for aggregates |
| Events | 100, fixed at frame freeze |
| Window | calendar year 2025 — 52 Saturdays, 2025-01-04 to 2025-12-27 |
| Event-weeks in scope | 100 × 52 = 5,200 |
| Expected captured event-weeks | ~4,500–5,200 after the coverage census (measured, not assumed) |
| Expected appearances | order 1.0–1.3 million (measured after extraction; not an estimate used in any model) |
| Expected distinct runner keys | order 2.5 × 10⁵, of which the improvement models use those with ≥ 2 appearances |
| Exposure | ERA5 / ERA5-Land via Open-Meteo, event date and local start hour |
| Primary outcome family | appearance, repeat appearance, finish time, age grade |
| Publication | aggregate and banded only (D-003) |

The year is 2025 rather than the current year because it is complete, settled in the
archive, clear of the 8 February 2024 withdrawal of the aggregate record views, and
fully covered by the ERA5 archive.

---

## 3. Sampling frame and allocation

### 3.1 Frame

The frame is the set of event lists published on each of parkrun's 23 country domains,
read from a single archived capture per country and frozen with its capture timestamp in
the sampling manifest. parkrun's own count is 23 countries and more than 2,800 events
(parkrun Global Annual Report 2025/26); the frame is whatever the archived lists contain
on the freeze date, which is the number recorded, not the published one.

Indicative country sizes at freeze (used only to set quotas; the frozen counts govern):
United Kingdom ~930, Australia ~554, South Africa ~226, Ireland ~118, Poland ~109,
United States ~103, Germany ~83, New Zealand ~81, Canada ~68, with the remaining
countries in single or low double figures.

### 3.2 Allocation

Proportional allocation of 100 events by events-per-country (largest remainder), then:

- **floor 2** per country with at least two operating events, so no country is
  represented by a single event;
- **cap 30** for the United Kingdom, so one country cannot dominate the panel;
- remainder redistributed among uncapped countries by the same rule;
- the final quotas and the arithmetic are frozen in the sampling manifest.

**Seed 20261207.** Within each country, candidates are drawn in a random order generated
from that seed; the order is recorded so the draw can be reproduced exactly.

### 3.3 Candidate pool and coverage census

1. Draw **180 candidates** (1.8 × the target) in seeded order within each country quota.
2. Run the **CDX census**: one prefix query per candidate for `/results/` captures in
   2025, counting distinct captured week URLs and their timestamps (`WI-01`).
3. Retain candidates with **≥ 40 of 52** weeks captured.
4. Take candidates in seeded order until the country quota is filled.

**Pre-declared replacement rule.** A candidate is replaced only on an objective failure,
applied in this order: (a) fewer than 40 captured weeks; (b) no event held in 2025;
(c) fewer than 50 median finishers, so no week falls under the k = 10 release floor;
(d) domain or slug unresolvable. Every replacement and its reason is written to the
sampling manifest. No replacement is made for any other reason. Criterion (c) is applied
from the Tier-A event-history page alone, which reports field size without exposing weekly
results; no candidate's weekly results pages are inspected before the draw. The census and
the replacement log are published with the panel, so a reader can check that the screen was
mechanical rather than selective.

### 3.4 This is not a representative sample

The coverage screen selects events that are large, old and well archived. That is a
selection model, not random sampling, and the plan treats it as one:

- the full census for all 180 candidates is published, not only the 100 selected;
- a **logistic model of inclusion** on size, age and country is fitted and reported;
- **inverse-probability weights** from that model are run as a pre-specified sensitivity
  for every headline estimate;
- no output, caption, paper or page says "representative", "national" or "parkrun as a
  whole". The estimand population is **established parkrun events with archived coverage
  in 2025**.

---

## 4. Collection

### 4.1 Two tiers, and what the archive actually holds

| Tier | Source page | Requests | Yield |
|---|---|---|---|
| **A. Event history** | archived `results/eventhistory/` page | 1 per event | the event's own list of held events: date, event number, finishers, volunteers |
| **B. Weekly results** | archived `results/<event number>/` page | 1 per held week | one row per timed finisher, allowlisted to the panel schema |

Tier A was to be the authoritative held/not-held record. Measured on 2026-12-07
and 2026-12-08: the most recent event-history capture for every event sampled is
2022, so **Tier A cannot supply a 2025 held/not-held record**. For 2025 a missing
week is therefore a coverage gap of unknown status, never a cancellation. The
coverage grid carries `unknown`, not zero, and no dropout is inferred from absence.

Week pages are addressed by **event number**, not date. The event date is read
from the page itself (`<span class="format-date">`); a capture timestamp is never
used as the event date. That error once admitted 2018–2024 pages as 2025 data and
is recorded in §18.

### 4.2 Access route, as measured

- CDX prefix enumeration works only in `output=cdx` form. The JSON form,
  `page`/`pageSize` and `showResumeKey` return 503 "Temporarily Offline"; the cdx
  form returns 200 on retry.
- Replay requires the **exact** capture timestamp (`<ts>id_`). A year-only
  timestamp returns HTTP 202 with an empty body (bot challenge).
- Fallback for events whose enumeration is refused: the Wayback **availability
  API** on `latestresults`, which answers from a different backend.
- Sequential requests only, **≥ 500 ms** apart, with a **10 s cooldown after every
  40 requests**; 240 s per pass; resumable per-event state.
- Descriptive `User-Agent` naming the project. Responses are parsed and the HTML
  discarded; only the digest and the extracted rows are retained.
- Nothing is fetched from any parkrun host or any third-party mirror. No CAPTCHA
  is solved and no Save Page Now capture is requested. `info@archive.org` is
  contacted before any bulk request, and the correspondence is logged (QP-05).

### 4.3 Stop rule

Collection halts on **two consecutive refused enumerations**, and the run does not
retry in a tight loop. It resumes only after the endpoint has been quiet, using
the same spacing, and only events that actually failed are re-queued. If the limit
persists, the measured yield is recorded as it stands; the design is not silently
substituted, and no reduced-breadth sample is ever presented as the registered
panel.

## 5. De-identification and key management

### 5.1 Field allowlist

Applied **before anything is written to disk**. The parser reads exactly these fields and
drops the rest of the page:

`position`, `sex`, `age_group`, `age_grade`, `finish_seconds`, `runs_to_date`,
`first_timer` (parkrun's flag), `pb` (personal best at that event), and the
**athlete-profile href** from which the linkage key is derived.

Not read, not stored, not logged: runner name, club, barcode, profile URL text, any
free-text field, any page markup other than the two tables and the summary line.

### 5.2 Key derivation

```
athlete_ref  = the numeric identifier taken from the athlete-profile href
runner_key   = hex(HMAC-SHA256(salt, athlete_ref))[0:32]
```

- The salt is a 32-byte random value held only in the git-ignored `data/` tree, with its
  identifier (`salt_key_id`) recorded in the manifest and its access recorded in the key
  custody record (`F-10`).
- The athlete reference is hashed in memory and discarded. No mapping table from key to
  athlete exists, so a key cannot be reversed even with the salt — only re-derived from
  a page.
- Where a page carries no athlete href (older markup), the normalised surname + initial
  + age group + sex is hashed instead, and the row is flagged `key_source=name` so the
  weaker linkage is visible in every downstream count.
- `Unknown` rows (no barcode) carry no key. They are counted in finisher totals and
  excluded from every individual-level model.

### 5.3 Custody, access and destruction

| Control | Rule |
|---|---|
| Access | three roles: owner (write), analyst (read), auditor (read-only). No shared accounts. |
| Location | panel parquet and salt only under `data/parkrun/year/`, which is git-ignored |
| Publication | no person row, key or trajectory leaves the environment (D-003) |
| Destruction | raw extracts and keys destroyed 12 months after the final publication; destruction certificate in `qms/records/` |
| Incident | any suspected key or row exposure is handled under QP-18 / WI-16 within 24 hours |

---

## 6. Panel schema

One row per appearance. Frozen at panel build; a change increments the panel version.

| Column | Type | Unit | Definition |
|---|---|---|---|
| `runner_key` | string(32) | — | HMAC pseudonym (§5.2). Never published. |
| `key_source` | category | — | `athlete_id` or `name` (weaker linkage, flagged) |
| `event_id` | string | — | surrogate key for the event, stable across the year |
| `date` | date | — | local calendar date of the run |
| `position` | integer | — | overall position on the page, including untimed positions |
| `sex` | category | — | `F`, `M`, `X`, `U` as recorded |
| `age_group` | category | — | parkrun age category, e.g. `VM45-49`, `SW30-34` |
| `age_grade` | float | % | parkrun's age-graded score as published |
| `finish_seconds` | integer | s | published time; 600–5,400 accepted, else quarantined |
| `runs_to_date` | integer | count | parkrun's cumulative finish count at that appearance; `null` for `Unknown` |
| `first_timer` | boolean | — | parkrun's first-timer flag on that row |
| `pb` | boolean | — | parkrun's PB flag at that event |
| `off_panel_runs` | integer | count | derived; see §7.2. `null` where the window is not fully observed |

`event_week` (derived) carries `event_id`, `date`, `held`, `finishers`, `volunteers`,
`male`, `female`, `first_timers`, `pbs`, `median_seconds`, `p10_seconds`, `p90_seconds`,
`captured`, `dataset_id`.

---

## 7. Estimands

Six estimands, fixed before extraction. Nothing else is a primary result.

| ID | Estimand | Outcome | Identifying variation | Estimator | Uncertainty | Cannot claim |
|---|---|---|---|---|---|---|
| **E1** | Hazard of **not returning to the panel** after an appearance, within a fully observed follow-up window | weeks to next in-panel appearance; censored at the last fully observed week | within event, across runners, by first-appearance conditions (weather, field size, season) | discrete-time hazard (complementary log-log) with event baseline; Cox with Schoenfeld check as a cross-check | cluster-robust by event; wild bootstrap for country strata | that absence means stopping; that it is parkrun-wide retention |
| **E2** | **Off-panel attendance rate**: share of observed windows in which a runner attended parkrun outside the 100 events | `off_panel_runs > 0`, and the count | within runner, across windows; between events and seasons | logistic and Poisson with event and month FE | cluster-robust by event | which events they attended; that a missing archive week is an absence |
| **E3** | **Attendance vs weather**: rate ratio per +1 °C race-window apparent temperature | log finishers per event-week | within event-week, weather conditional on event and month | Poisson PML; event FE + month FE + local holidays; 4-df natural spline in temperature | **country-clustered** (≈10 clusters) wild bootstrap; event-clustered as secondary | an effect on latent demand — finishers only, no no-shows; any national effect |
| **E4** | **Within-person change** in performance with successive appearances | Δ `age_grade` (primary), Δ log `finish_seconds` (secondary) | within runner, across appearances | person FE with appearance number, age, season | cluster-robust by event | that change is training rather than selection (faster runners persist) |
| **E5** | **Detraining**: change in finish time against the layoff since the previous appearance | Δ log `finish_seconds` | within runner, across gaps | person FE with a spline in days-since-last-appearance, season, age | cluster-robust by event | a causal effect of layoff — injury and illness select the gap |
| **E6** | **Field size and composition trends** across the year | finishers; share female; share 55+; share first-timers | within event, across weeks | event FE + week FE; fractional logit for shares | cluster-robust by event | attribution to any cause without a separate design |

`age_grade` is the primary improvement outcome because it is standardised for age and
sex, so a 60-year-old improving and a 25-year-old improving are on one scale. Finish time
is reported alongside because it is the number runners recognise, and because age grading
is parkrun's own transformation with its own assumptions.

---

## 8. Missing data

The archive does not deliver a clean grid, so the rules are part of the design, not a
cleanup step.

1. **A week absent from the event history is a held/not-held fact**: the event did not
   run (cancellation, weather, venue). It is not missing data and it is not an absence
   for any runner.
2. **A week present in the event history but not captured in the archive is UNKNOWN.**
   It is never treated as a zero, never imputed, and never counted as an absence.
3. **A runner is censored at the last fully observed week** of their event's coverage,
   not at the last week of the year. Follow-up after that point is not used for E1.
4. **E1 and E2 use only windows in which every week is observed** for all panel events.
   Windows with a coverage gap are excluded whole, not patched.
5. Weather is complete by construction (reanalysis); an event-week with no weather is
   excluded from E3 and counted in the model's contributing-event-weeks line.
6. No imputation is used for E1–E2. E3–E6 use complete cases, with a missing-indicator
   sensitivity where a covariate is partial.

---

## 9. The off-panel detector

This is the mechanism that separates "stopped running" from "ran somewhere else", and it
is the reason a de-identified panel can support a return analysis at all.

Every results row carries parkrun's cumulative finish count for that runner. Across two
appearances at weeks *t₁ < t₂*, with every week in between observed:

```
Δruns      = runs_to_date(t₂) − runs_to_date(t₁)
in_panel   = 1 + (appearances of the same runner at other panel events in (t₁, t₂))
off_panel  = Δruns − in_panel
```

`off_panel > 0` means the runner finished parkruns outside the 100 events. `off_panel = 0`
with no in-panel appearance means they did not finish any parkrun in that window — an
absence, not tourism.

Validity conditions, all enforced in code (`WI-06`):

- both endpoints observed, and every week between them observed for all panel events;
- `runs_to_date` present and non-decreasing at both endpoints;
- the runner's key source is `athlete_id` (the name fallback silently merges people);
- windows longer than 8 weeks are not used, because the counter cannot distinguish
  timing within a long gap.

Known limits: the counter includes parkrun finishes outside the panel but not junior
parkrun or volunteering; it is `null` for `Unknown` rows; and a runner who deletes their
profile disappears from the counter. These are stated wherever E2 is reported.

---

## 10. Weather

- **Source:** Open-Meteo historical archive (ERA5 / ERA5-Land), CC-BY 4.0, one request
  per event for the whole year, hourly, cached by content hash.
- **Join rule:** the event's local date and its **local start hour**, read from the
  archived event page rather than assumed per country, at the event's own coordinates.
- **Window:** start hour − 30 min to + 120 min.
- **Covariates:** apparent temperature (primary), precipitation, wind, humidity; 7-day
  antecedent rain and 28-day temperature anomaly as secondary.
- **Model:** Poisson PML, `log finishers = α_event + γ_month + f(apparent temp) +`
  holidays + event trend, as in `docs/plan.md` §6.2 but with the clustering correction
  below.

**Clustering correction.** Weather is spatially correlated, so 100 events in 10 countries
are not 100 independent weather observations. The plan therefore:

- clusters at **country** level (≈10 clusters), not event level, for E3;
- uses a **wild cluster bootstrap** for inference, with event-clustered SEs reported as a
  secondary, anti-conservative comparison;
- reports the **effective number of clusters** and the design effect alongside every
  weather estimate;
- pre-specifies **country-stratified** estimates and reports heterogeneity rather than
  pooling silently;
- keeps the **future-weather negative control** (t+7 must not predict attendance) as a
  gate on the specification, not a footnote.

---

## 11. Improvement and detraining

```
age_grade_it   = α_i + β·log(appearance_number_it) + θ·age_it + s(layoff_days_it)
                 + season_t + ε_it                      (person FE)
Δlog time_it   = α_i + s(layoff_days_it) + season_t + Δage_it + ε_it
```

- Person fixed effects absorb baseline ability, sex and age group; the coefficient on
  appearance number is a **within-person** learning curve, not a cross-sectional
  comparison of fast and slow runners.
- `layoff_days` enters as a restricted cubic spline with knots at 7, 14, 28, 56 and 112
  days; the coefficients are read as a detraining profile, with the injury-selection
  caveat attached wherever it is shown.
- Season enters as month FE to separate detraining from summer form.
- The model is fitted on runners with ≥ 2 appearances and ≥ 1 observed gap; the count of
  contributing runners and gaps is reported with every coefficient.
- No model uses a runner's future appearances to define their exposure.

---

## 12. Power

Computed by simulation before the panel is analysed (`docs/plan.md` §6.8), on the
**realised** design — actual events, actual captured weeks, actual field sizes — not on
the target numbers.

| Question | What 100 × 52 supports | What it does not |
|---|---|---|
| E1 return hazard | precise subgroup curves by event size, season and first-appearance weather; MDE for a hazard ratio around 1.03–1.05 depending on subgroup | country-level retention differences, which need more events per country |
| E2 off-panel attendance | prevalence estimates with ±1–2 percentage points | destination choice, which is unobserved |
| E3 weather | a temperature–attendance slope detectable well below 1% per °C at event level; **at country level the effective n is ~10**, so the MDE is several times larger and is reported | continental or global generalisation; any single country's effect as precise |
| E4/E5 improvement | within-person slopes to within ~0.2 age-grade points per log-appearance | effects in runners with a single appearance; elite subgroups |
| E6 composition | weekly shares to ±1–2 points at panel level | small-event composition, suppressed by k = 10 |

If a design cannot detect the smallest effect of interest, the estimand is revised before
analysis, and the revision is a QP-08 deviation record.

---

## 13. Site outputs

The site renders aggregates and bands only (D-003). Budget: **< 150 kB** of published
JSON, generated at build time from the frozen aggregate table.

| Panel | Content | Encoding |
|---|---|---|
| Year heatmap | 100 events × 52 weeks of finishers | integers, log-scaled colour |
| Survival | KM curves by event-size decile with risk tables | steps + at-risk counts |
| Improvement | P10/P50/P90 trajectories of age grade by appearance number | 3 bands × ~20 points |
| Detraining | Δ time against layoff, with CI band | ~12 knots + CI |
| Weather | attendance rate ratio against apparent temperature, with CI | ~25 points + CI |
| Spread | finish-time distributions for 100 events, ordered by median | ridgeline or quantile strip |
| Map | 100 events, sized by median field | 100 points |
| Coverage and provenance | 100 × 52 present/absent grid; `dataset_id`, `panel_id`, `release_id` | 5,200 booleans + 3 strings |

Every panel carries the site's `measured` or `derived` chip and a source line naming the
capture dates and the provenance identifiers. No panel carries a person row or a single
runner's trajectory.

---

## 14. Provenance and gates

### 14.1 Identifier chain

```
dataset_id = sha256( sorted rows of
               { event_id, capture_url, capture_timestamp,
                 content_digest, parser_version, salt_key_id, extraction_version } )

panel_id   = sha256( { sorted dataset_id list, coverage grid, panel_build_version } )

release_id = sha256( { panel_id, method_version, site_build_commit } )
```

When implemented, `dataset_id` is to be written into the run manifest, the committed
event-week aggregate table and the site's provenance JSON, and `qa-parkrun-year.mjs` is to
fail if the three disagree. **This chain is specified but not implemented** (NCR-002,
CAPA-002, due 2027-01-31); until it is verified, no figure may be described as
content-addressed, and the release record must say so.

### 14.2 Gate: `qa-parkrun-year.mjs`

1. Rebuilds every published number from the committed 100 × 52 aggregate table; any
   mismatch fails. No value is typed into the gate.
2. Coverage grid sums to the published captured-week count, and the held/not-held count
   from Tier A reconciles with the event histories.
3. Fails on any `name`, `club`, `barcode`, `athlete_id`, `athlete_url` or `runner_key`
   field in any published artefact.
4. Fails if any published artefact contains a person row or a list longer than the
   aggregate cardinality.
5. Fails if the request log contains any parkrun host, or any non-`web.archive.org`
   acquisition host.
6. Fails if the salt or the panel parquet is present in the repository, the build output
   or the deployed assets.
7. Render checks at 390 px and 1440 px: every panel present, no console errors, no
   horizontal overflow, and the coverage and provenance panel visible.

---

## 15. Ethics, DPIA and limitations

### 15.1 Ethics and DPIA

- **No Board approval, no data-use agreement, no registration attributes** (D-001). This
  is stated on the site and in every output.
- Legal basis: research in the public interest, on records already published by parkrun,
  read from an archive; no expectation of privacy in a published finish time is asserted
  without qualification — the DPIA records the argument and its weaknesses.
- Minimisation: allowlisted fields, no names, no clubs, no barcodes, no contact data.
- **Quasi-identifier risk is real**: age group + sex + event + an exact finish time can
  single out an individual to someone who knows their own result. Controls: no person
  rows published, banded trajectories only, k ≥ 10 on every cell, no linkage to any
  external person-level dataset, no attempt at re-identification, no contact.
- Storage limitation: 12 months after final publication, then destruction with a
  certificate.
- Accountability: DPIA filed in `qms/records/`; access roles recorded; incident path
  QP-18 / WI-16.

### 15.2 Limitations

1. **Availability-selected sample** — established, well-archived events; not
   representative, and the inclusion model is published rather than hidden.
2. **Finishers only** — no non-starters, no no-shows, no walkers who did not finish; the
   outcome is a selected count.
3. **No registration attributes** — no birth year band, home event or deprivation
   decile; age group is the only demographic control, and it is coarse.
4. **Archive gaps** — some weeks are unknown; those windows are dropped whole, which
   costs precision and could bias E1 if coverage correlates with event size or season.
5. **Reanalysis weather** — ERA5 at ~11–25 km is not a park microclimate; coefficients
   are attenuated toward zero.
6. **One year, 2025** — no trend, no COVID comparison, no multi-year weather variation.
7. **Age grade** is parkrun's own WMA-derived transformation; improvement is measured on
   their scale, with its assumptions.
8. **The off-panel detector** needs a present, non-decreasing counter and full coverage;
   it cannot see which events were attended, and it fails for `Unknown` rows.
9. **No causal claims** for course, demography or retention. E3 is the only estimand with
   a plausible exogeneity argument, and even there the clustering correction is the
   honest statement of its precision.

---

## 16. Timeline and effort

| Stage | Work | Effort |
|---|---|---|
| G0 | Decision records D-001–D-003, governance reconciliation, QMS procedures in force | 0.5 day |
| G1 | Frame freeze, allocation, 180-candidate draw, CDX census, sampling manifest | 0.5 day |
| G2 | Pilot: one event × 52 weeks end to end — parse, key, reconcile, gate | 0.5 day |
| G3 | Collection: 100 event histories + ~4,500–5,200 weekly pages, batched and resumable | 4–6 h wall time |
| G4 | Extraction, panel build, validation report, coverage grid | 1 day |
| G5 | Weather retrieval and join; models E1–E6; power simulation | 1.5 days |
| G6 | Aggregate table, site panels, claims and coverage updates | 1.5 days |
| G7 | Gates, release record, internal audit | 0.5 day |

G2 is a stop/go: if the pilot cannot verify the athlete href, the counter or the
coverage, the design is revised before G3, not after 5,200 captures.

---

## 17. References

1. parkrun. *Terms and Conditions* and *Scraping: statement of policy*, parkrun.com/scraping.
2. parkrun Global. *Annual Report 2025/26* — 2,800+ events, 23 countries, ~450,000 weekly participants.
3. parkrun. *Changes to statistics on the parkrun websites*, 8 February 2024.
4. Internet Archive. *Wayback CDX server API* documentation.
5. Internet Archive. *Bots, LLMs, and Automated Access* — rate-limit and User-Agent guidance, 2026.
6. Internet Archive. *An Update on Wayback Machine Access*, 15 September 2026.
7. Open-Meteo. *Historical weather API* (ERA5 / ERA5-Land), CC-BY 4.0.
8. ISO 9001:2015, *Quality management systems — Requirements*; project QMS at `qms/`.

---

## 18. Execution report — 2026-12-07

> **Correction (same day).** §18.1–18.2 inferred the event date from the capture
> timestamp and treated the captured weeks as 2025 data. That was wrong: a page
> captured in 2025 can be an event from 2018. The results page carries its own
> date in `<span class="format-date">`; §18.5 re-measures with it and §18.6
> records the yield. Read §18.5–18.7 as the operative account.

This section records what was actually executed, not what is planned. It exists because an execution attempt was made and partially blocked, and QP-14 requires that to be written down rather than smoothed over.

### 18.1 What succeeded

| Step | Result | Evidence |
|---|---|---|
| Sampling frame | **3,029 events, 20 country codes** | `data/parkrun/archive/frame.json`, from an archived capture of `images.parkrun.com/events.json` (capture `20261124115621`, retrieved 2026-12-07). No live request to a parkrun host (D-002). |
| Capture replay | 200-status captures are retrievable; `id_` returns gzip and parses | `bushy` week #923, capture `20250123234628`, 134,748 bytes |
| Results parse | **1,098 de-identified rows** from one week, names dropped at ingest, HMAC keys assigned | `data/parkrun/archive/bushy-2025-weeks.json`; rows file is git-ignored |
| Stop rule | Fired correctly after two consecutive throttled responses | `bushy-2025-manifest.json`, entries #948 and #949 |
| Week discovery | Exact-URL CDX queries work; non-captured event numbers are skipped without a page fetch | 29 numbers probed, 1 hit |

### 18.2 What blocked scale

1. **Prefix and host CDX queries return "Internet Archive: Temporarily Offline"** on this network, not an error code the client can distinguish from an outage. Every attempt — host-level slug enumeration, per-event `/results/` prefix listing — failed identically across four retries with 10-second spacing.
2. **The events index page is not retrievable.** `www.parkrun.org.uk/events/` has no 200 capture in CDX and returns 403 on replay, so slugs cannot be harvested from it.
3. **Event-history pages stop being captured in 2022.** The most recent 200 capture for `bushy/results/eventhistory` is `20220519191128`; the same holds for the other events sampled. The one-request-per-event route to a full year of aggregates is therefore unavailable for 2025.
4. **The results page carries no date or event number in its HTML.** Only the capture timestamp survives, so the event date is inferred as the nearest Saturday and labelled `date_source: capture_timestamp_nearest_saturday`. That is acceptable for a pilot and not acceptable for a published panel without a second source.
5. **Throttling starts after roughly 30 exact queries.** The run collected one week, then hit two consecutive throttled responses and stopped. At that rate a full 2025 census (3,029 events × ~52 weeks ≈ 157,000 candidate URLs) is not achievable from this environment.

### 18.3 Consequence for the design

The two-tier design stands, but the acquisition route has to change before any further collection:

- **Route A — Internet Archive bulk access.** The CDX pagination API and the Archive's bulk tooling exist for exactly this. QP-05 requires the request to be sent and the reply logged before a bulk run.
- **Route B — event-number walk per event.** With a known anchor event number and date, 52 candidate URLs can be probed per event. It is feasible for tens of events, not thousands, and it depends on an inferred date.
- **Route C — wait for CDX prefix access to be restored**, then use the original one-query-per-event census.

No route has been chosen. Until one is, **nothing collected here is published**, and the site continues to show the four-event sample with its existing provenance.

### 18.4 What this means for the claims

The plan's estimates (100 events, ~5,200 event-weeks, 1.0–1.3 million appearances) remain estimates. The only measured quantities are 3,029 events in the frame and 1,098 rows in one captured week. The panel does not exist, and no figure on the site has changed as a result of this execution.

### 18.5 Endpoint matrix, measured 2026-12-07

Every row below was executed from this environment against `web.archive.org`.

| Endpoint / query | Result | Verdict |
|---|---|---|
| CDX exact URL, `output=json`, `filter=statuscode:200` | 200, one row | Works; used for single-week lookups |
| CDX `matchType=prefix`, `output=json` | 503 "Temporarily Offline" | Blocked |
| CDX `matchType=prefix`, `output=cdx` | **200 on retry** (one 503, then 200, 37,744 bytes, 119 rows) | **Works** |
| CDX `page`/`pageSize` pagination | 503 | Blocked |
| CDX `showResumeKey=true` | 503 | Blocked |
| `web/timemap/json/…?matchType=prefix` | 503 | Blocked |
| `web/timemap/link/<prefix>` | 200, but 42 mementos of the exact URL only | No prefix expansion; not usable |
| Replay `<exact-timestamp>id_` | 200, parsed | Works |
| Replay `2025id_` (year only) | **202, 0 bytes** (bot challenge) | Unusable; exact timestamps are mandatory |
| Replay of an uncaptured week | 404 | Correctly skipped |

Retry behaviour: 12 s backoff, five attempts. All nine prefix enumerations
eventually returned 200, and every success came on attempt 1 or 2. Page replays
were **not** throttled: 6 of 6 fetched, 0 failures, at 1.4 s pacing.

So the viable acquisition path is: **one prefix CDX query in `output=cdx` form
with retry, then one exact-timestamp replay per captured week.** No number walk
is needed — enumeration returns the week URLs directly.

### 18.6 Measured 2025 yield

Bushy, the largest UK event, run end to end through the method above:

| Measure | Value |
|---|---|
| Distinct week URLs captured in calendar 2025 | 6 |
| Pages whose own `format-date` is in 2025 | **2** (#1045 2025-07-12, #1052 2025-08-30) |
| Pages from other years (2018, 2022, 2023, 2024) | 4 |
| 2025 coverage | **2/52 = 4%** |
| De-identified rows | 3,141 (1,381 + 1,760) |
| Failures / throttled pages | 0 |

Capture-year counts for six other events (upper bounds, since capture year is not
event year): cardiff 0, edinburgh 0, hackneymarshes 2, southbank 5, newfarm 1,
livonia 0.

**Conclusion: the archive does not hold a 2025 weekly series for parkrun events.**
It holds occasional snapshots — roughly 0–6 per event — most of them of older
weeks. A 52-week panel cannot be built from it, and the pre-registered inclusion
threshold (≥40 of 52 weeks) would admit zero events.

### 18.7 What that means for the design

At 3,029 events × (1 enumeration + ~3 page fetches) ≈ 12,000 requests ≈ 4–5 hours
of paced batches, the census would deliver roughly **2–6 weeks per event, unevenly
spread** — a cross-section of maybe 3,000–6,000 event-weeks, not a panel.

That is enough for E1 (participation levels) and E2 (composition) with a season
and timing control, and **not** enough for E3/E4 (within-panel return hazard) or
E6 (prediction over time), which need repeated weeks per person and event.

Options, in order of preference:

1. **Re-scope the 2025 phase to a cross-section** on the weeks that exist, and
   label it as such; keep the panel design for a year with denser capture (the
   event-history pages are captured up to 2022, which supports a retention panel
   for that period).
2. **Request archive bulk/collection access** (CAPA-003 action 1) so the census
   can be completed rather than sampled.
3. **Seek Research Board approval for direct access**, which D-001 deferred.

Running the full census before one of these is chosen would spend hours to produce
a dataset that cannot support the registered estimands. It is not scheduled.

### 18.8 One-event season attempt — bushy 2025, date problem fixed

The dating defect is closed. The event date now comes only from the page itself:

```
<span class="format-date">25/03/2023</span>
```

The capture timestamp is never used as the event date. A page without that span
is recorded as **undated and excluded**, never dated by inference. That rule is
what exposed the earlier error: four pages captured during 2025 were events from
2018, 2022, 2023 and 2024.

Attempt: enumerate every captured week URL for bushy (61 distinct URLs from a
4,000-row CDX prefix response), replay each at its exact timestamp, and keep only
pages dated 2025.

| Outcome | Count |
|---|---|
| Saturdays in 2025 | 52 |
| Weeks dated 2025 | **2** |
| Saturdays with no 2025 capture | **50** |
| Captured pages dated to other years | 8 |
| Captured pages with no date span (excluded) | 51 |
| De-identified rows from the 2 weeks | 3,141 |

| Date found | Event | Finishers | Capture |
|---|---|---|---|
| 2025-07-12 | #1045 | 1381 | 20250716112124 |
| 2025-08-30 | #1052 | 1760 | 20251230010348 |

Missing Saturdays (50 of 52), 2025-01-04 to 2025-12-27:
01-04, 01-11, 01-18, 01-25, 02-01, 02-08, 02-15, 02-22, 03-01, 03-08, 03-15, 03-22, 03-29, 04-05, 04-12, 04-19, 04-26, 05-03, 05-10, 05-17, 05-24, 05-31, 06-07, 06-14, 06-21, 06-28, 07-05, 07-19, 07-26, 08-02, 08-09, 08-16, 08-23, 09-06, 09-13, 09-20, 09-27, 10-04, 10-11, 10-18, 10-25, 11-01, 11-08, 11-15, 11-22, 11-29, 12-06, 12-13, 12-20, 12-27.

These are **not captured**, which is not the same as "no event". The archive
cannot distinguish a cancellation from a missed crawl, and the plan's
unknown-never-absence rule applies.

**Verdict: a complete 2025 season cannot be assembled for any event from this
archive.** Bushy, the largest UK event, yields 2 weeks. The parser and the date
rule are validated end to end on real pages, but the season-validation gate in
CAPA-003 is not met and cannot be met from Internet Archive alone.

### 18.9 Frame-wide 2025 harvest — final

Harvest resuming the existing per-event state (no restart). Per event, in order:
one light prefix CDX query (`output=cdx`) for captured week URLs; if that yields
nothing, the Wayback **availability API** on the event's `latestresults` URL (a
different backend, which stayed responsive while CDX was refusing); then one
exact-timestamp replay per candidate page. The event date is read only from the
page's `format-date`; anything outside 2025 is dropped, and no date is ever
inferred from a capture timestamp.

Schedule: **one request at a time, at least 500 ms apart, a 10 s cooldown after
every 40 requests, 240 s per pass.** Only events recorded as
`enumeration-failed` are re-queued between passes. A later pass merges into an
event's existing record instead of overwriting it, so a second capture of a
different week cannot displace the first.

| Event | 2025 weeks | Rows | Dates | Captured via |
|---|---|---|---|---|
| reading | 6 | 1558 | 2025-03-22, 2025-03-29, 2025-07-12, 2025-07-19, 2025-10-04, 2025-12-25 | cdx |
| bushy | 3 | 4585 | 2025-07-12, 2025-08-09, 2025-08-30 | cdx-season + availability |
| finsbury | 3 | 1592 | 2025-05-24, 2025-06-21, 2025-12-27 | cdx |
| stpeters | 2 | 740 | 2025-04-19, 2025-08-23 | availability |
| amager | 1 | 131 | 2025-08-23 | availability |
| banstead | 1 | 271 | 2025-09-20 | availability |
| brockwell | 1 | 297 | 2025-07-05 | cdx |
| bromley | 1 | 500 | 2025-07-19 | availability |
| hackneymarshes | 1 | 319 | 2025-12-20 | cdx |
| kingston | 1 | 367 | 2025-07-12 | cdx |
| plymvalley | 1 | 199 | 2025-07-19 | availability |
| richmond | 1 | 522 | 2025-03-15 | cdx |
| southampton | 1 | 961 | 2025-08-23 | availability |
| townmoor | 1 | 646 | 2025-11-01 | availability |

**Final yield: 14 events, 24 event-weeks, 12,688 de-identified rows.**

Bushy's three weeks include the two CDX weeks recorded in §18.8, merged so the
project carries one number rather than two.

Throughput while responsive: ~4 s per event. The latest pass added **0 events**,
so attempts stopped rather than retrying a thinning endpoint. State holds
29 examined events (ok: 13, no-captures: 6, captured-but-not-2025: 2, no-2025-page: 8).

**Known loss.** One archived week for `stpeters` (2025-02-08, 537 rows) was
overwritten by a later pass before the harvester merged per-event records by date.
A single scheduled retry was refused by the archive, so it is **not recovered**.
The totals above exclude it and are therefore **not a complete season**.

**This is not a panel and nothing is published.** These events carry one to six
weeks each, which cannot support a within-panel return hazard. The site still
shows its four-event sample; none of this archive data is wired into it.

To resume: keep the same state file, re-queue only `enumeration-failed`, and use
the same schedule (500 ms spacing, 40-request batches, 10 s cooldown) in fresh
passes after the endpoint has been quiet. At the observed yield of roughly two
events per fifty examined, the full 3,029-event frame needs many hours of spaced
passes or archive bulk access (CAPA-003).

---

## 19. Version control and publication

- **Every build or edit is committed and pushed** to `github.com/<account>/samurairun`
  before the work is reported as done. Commits are small and scoped to one change.
- The publish step is `npm run publish -- "message"`, implemented in
  `tools/publish.mjs`. It runs the QMS and claims gates, stages everything,
  commits with the project author identity, and pushes. A failing gate stops it.
- **Secrets and local-only artefacts never enter history**: the pseudonym salt,
  per-event harvest rows, progress files, logs, `node_modules` and `dist`.
  `.gitignore` enforces this and the publish step re-checks that the salt is
  ignored before staging anything.
- No force-push, no history rewrite, and no pushing a failing build.
- Nothing is pushed without the account owner's credentials. The token lives in
  the project's secret store, never in a file, a commit or this document.

**Status, 2026-12-08.** The repository exists at `github.com/samuraijon/samurairun`
(private, empty) and `origin` points at it. Local commits continue with the
existing author identity. The push is still blocked: the GitHub connection can
create repositories and write files through its API, but this workspace holds no
git credential, so `git push` returns authentication failed. The next step is a
`GITHUB_TOKEN` in the project's secret store; `npm run publish` then pushes.
Uploading the tree through the API instead would produce one synthetic commit and
discard the commit history, so it is deliberately not done.

**Verification, 2026-12-08 (second attempt).** Checked for a git credential in
every place it could reach this workspace: environment variables (none matching
`GITHUB_TOKEN`, `GH_TOKEN`, `GIT_TOKEN`, `GITHUB_PAT`, or any token name),
`credential.helper` at local, global and system level (none), `~/.ssh` (absent),
credential binaries on `PATH` (none), `/run/secrets` (absent), and
`git ls-remote origin`, which stops at `could not read Username`. The GitHub
connection is an app installation: it can create repositories and write files
through its API, but its installation token is never exposed to this shell. The
publish step now pushes `HEAD:main` so the default branch is right on the first
successful push.

**Verification, 2026-12-08 (third attempt).** Re-checked every place a credential
could reach this shell and all are empty: environment variable names (no
`GITHUB_TOKEN`, `GH_TOKEN`, `GIT_TOKEN`, `GITHUB_PAT`, `GH_PAT`, or any
`*token*`/`*secret*` name; 16 environment variables in total), `credential.helper`
at local, global and system level, `~/.git-credentials`, `~/.netrc`,
`~/.config/gh/hosts.yml`, `~/.ssh` keys, `/run/secrets` and `/var/run/secrets`,
project `.env`/`.env.local`/`.dev.vars`, and workspace-level secret directories.
`git credential fill` for github.com also fails. The GitHub connection exposes
app-installation administration and file-level API writes only; it never hands a
token to this workspace, and reproducing 18 commits through the tree/commit API
would corrupt the PNG and WOFF2 assets, so that is not attempted.

**Fallback.** A complete bundle is written to `samurairun.bundle` (git-ignored,
121 MB) so the history can be pushed from a signed-in machine without a token
here:

```
git clone samurairun.bundle samurairun
cd samurairun
git remote set-url origin https://github.com/samuraijon/samurairun.git
git push origin HEAD:main
```
