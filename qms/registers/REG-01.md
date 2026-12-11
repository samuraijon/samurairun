---
id: REG-01
title: Risk and opportunity register
version: 1.1
status: approved
owner: Project owner
approver: Project owner
effective: 2026-12-07
next_review: 2027-12-07
clauses: [6.1]
related: [QP-03, QM-01, REG-02, docs/plan.md]
---

# REG-01 — Risk and opportunity register

Scoring: likelihood 1–5 × impact 1–5. Impact 5 is reserved for a terms breach, a
re-identification, or a published false claim. Risks R1–R14 continue the
numbering in `docs/plan.md` §10 so a reader can follow them across documents.

## Legal and ethical

| ID | Risk | L | I | Score | Owner | Control | Procedure |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R2 | Archive retrieval is read as circumventing parkrun's anti-scraping terms | 2 | 5 | 10 | Project owner | No live parkrun requests; archive-only; no CAPTCHA; rate limit; dated decision D-002 | QP-06 |
| R3 | Re-identification of a participant from the panel or a published aggregate | 2 | 5 | 10 | Project owner | Allowlist ingestion; HMAC keys; no person rows published; k≥10; salt custody | QP-09, D-003 |
| R15 | Salt or panel leaked through a log, commit or build artefact | 1 | 5 | 5 | Project owner | Salt outside repo; build excludes `data/`; secret scan before release | QP-18, QP-13 |
| R16 | No Research Board approval; papers imply otherwise | 3 | 4 | 12 | Project owner | Decision D-001; every paper states no approval was sought; site copy checked | QP-05, QP-13 |
| R17 | Copyright claim over derived tables from parkrun's pages | 2 | 4 | 8 | Project owner | Aggregates only; no page reproduction; recorded position, legal review pending | REG-02 |
| R18 | ODbL share-alike triggered by a published course table | 2 | 4 | 8 | Project owner | No OSM-derived table published in this phase | QP-13 |

## Methodological

| ID | Risk | L | I | Score | Owner | Control | Procedure |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R19 | Availability screening mistaken for random sampling | 4 | 4 | 16 | Project owner | Census published; inclusion logit; no "representative" claim | QP-08 |
| R20 | Archive gaps read as dropout | 4 | 4 | 16 | Project owner | Week states; unknown ≠ absence; return hazard conditioned on observed window | WI-06, WI-09 |
| R21 | Weather precision overstated by clustering on events, not countries | 4 | 3 | 12 | Project owner | Country clusters; effective cluster count reported | WI-09 |
| R22 | Within-person improvement confounded by course and season | 3 | 3 | 9 | Project owner | Person and event fixed effects; layoff and season terms; association language | WI-09 |
| R23 | Multiple testing across many event-level results | 4 | 3 | 12 | Project owner | Declared family; BH FDR; pre-registration | QP-08 |
| R9 | False positives from repeated specification search | 3 | 4 | 12 | Project owner | Deviation log; frozen SAP; no post hoc rescue | QP-08 |

## Technical and supply

| ID | Risk | L | I | Score | Owner | Control | Procedure |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R24 | Internet Archive throttles or blocks the bulk run | 4 | 3 | 12 | Project owner | Pacing; backoff; stop rule; 40-event fallback; contact recorded | WI-02 |
| R25 | Results page structure changes mid-window | 3 | 3 | 9 | Project owner | Parser version per capture; exceptions logged; no silent adaptation | WI-03 |
| R26 | Weather API shape or reanalysis revision changes a coefficient | 2 | 3 | 6 | Project owner | Cached responses; pinned request shape; re-run offline | WI-07 |
| R27 | Site publishes a number that the gate cannot rebuild | 3 | 4 | 12 | Project owner | Release gate rebuilds every published figure; claim audit | QP-13 |
| R28 | Single-operator concentration: no independent check | 4 | 3 | 12 | Project owner | Independent internal audit twice a year; mechanical gates | QP-04, QP-15 |

## Reputational

| ID | Risk | L | I | Score | Owner | Control | Procedure |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R14 | Brand or legal issue in using the parkrun name | 2 | 3 | 6 | Project owner | Non-affiliation statement; lower-case brand rule; no logo | REG-02 |
| R29 | Findings read as criticism of individual events or volunteers | 3 | 3 | 9 | Project owner | Framing at system level; no event league table; limitations stated | QP-13 |

## v3 programme (11 December 2026)

Added when the backbone moved to archived event-history pages and the paper was
rebuilt on real data only.

| ID | Risk | L | I | Score | Owner | Control | Procedure |
| --- | --- | --- | --- | --- | --- | --- | --- |
| R30 | Cross-event matching of salted name keys re-identifies a repeat winner | 2 | 5 | 10 | Project owner | Aggregate release only; collision rate reported as an upper bound; k≥10; no person record published | QP-09, QP-13 |
| R31 | A published route is read as redistribution of a Google My Maps file | 2 | 4 | 8 | Project owner | Only the derived 10 m-resampled line and its metrics are published; raw KML never committed or exported | QP-13 |
| R32 | OSM-derived course geometry triggers ODbL share-alike in the released atlas | 3 | 4 | 12 | Project owner | Licence position recorded per course source; OSM-derived lines flagged in the release note; legal read before publication | REG-02, QP-13 |
| R33 | Archive refusals bias the panel towards events whose captures succeed | 4 | 3 | 12 | Project owner | Retry pass; failure counts in the coverage funnel; no imputation; no representativeness claim | QP-10, QP-13 |
| R34 | One bad history capture poisons an event's whole series | 3 | 4 | 12 | Project owner | Event-number continuity check; cross-check against the event statistics block; older captures merged | QP-10 |
| R35 | ERA5 grid resolution misstates weather at coastal or urban courses | 3 | 3 | 9 | Project owner | Station validation at 50 events; bias and correlation reported; stated as a limitation | QP-10 |
| R36 | Events with no capture read as missing attendance | 4 | 4 | 16 | Project owner | Coverage reported per country; captured-subset sensitivity; "unknown" never coded as zero | QP-10, QP-13 |
| R37 | The interactive simulator reads as a prediction of real attendance | 3 | 4 | 12 | Project owner | 80% intervals; extrapolation greyed and labelled; exploratory label on every view | QP-13 |
| R38 | Draft front-page numbers published before the panel is complete | 2 | 4 | 8 | Project owner | v3 draft stays on a non-linked route; no release until the audit passes | QP-13 |

## Opportunities

| ID | Opportunity | Owner | Decision |
| --- | --- | --- | --- |
| O1 | The off-panel detector (`Δruns_to_date`) turns a weakness into a measured quantity | Project owner | Adopt in SAP |
| O2 | Coverage grid doubles as a data-quality diagnostic and a site panel | Project owner | Adopt |
| O3 | QMS gates reusable for any future archival panel | Project owner | Hold |

## Review record

| Date | Reviewer | Change |
| --- | --- | --- |
| 2026-12-07 | Project owner | Register created with R2, R3, R9, R14 carried forward from `docs/plan.md` and R15–R29 added |

## Revision history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 1.0 | 2026-12-07 | Project owner | Initial register |
| 1.1 | 2026-12-11 | Project owner | Added R30–R38 for the v3 brief: cross-event linkage, derived geometry, ODbL, archive refusal bias, capture quality, ERA5 resolution, missing events, simulator over-claim, premature release |
