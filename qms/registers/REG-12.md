---
id: REG-12
title: Traceability matrix
version: 1.0
status: approved
owner: Project owner
approver: Project owner
effective: 2026-12-07
next_review: 2027-06-07
clauses: [8.5.2, 9.1]
related: [QM-01, QP-11, QP-13, REG-05, REG-07]
---

# REG-12 — Traceability matrix

One row per requirement. **Requirement → control → evidence → gate.** If a row
has no evidence, the requirement is not met, however good the prose is. The
matrix is the checklist the internal audit is generated from (QP-15) and the
list `tools/qa-qms.mjs` validates.

| # | Requirement | Source | Control | Evidence | Gate |
|---|---|---|---|---|---|
| T1 | No automated request to any parkrun host | D-002, parkrun ToU | QP-06, WI-02 | Request log with host list (F-05) | planned gate qa-parkrun-year; host assertion |
| T2 | No CAPTCHA solving, spoofing or Save Page Now | D-002 | WI-02 | Method statement in `plan-global-year` §4 | Audit check |
| T3 | Every capture has URL, timestamp and digest | QP-06, D-004 #4 | WI-02, QP-11 | Capture manifest (F-06) | planned gate qa-parkrun-year |
| T4 | Names, clubs and barcodes never written | D-003, QP-09 | WI-03, QP-09 | Field allowlist in parser; key custody (F-10) | `qa-qms` artefact scan |
| T5 | No person-level row published | D-003 | QP-13, export guard | Recursive allowlist in `pipeline/src/export_web.py` | `qa-qms` |
| T6 | Published cells at k ≥ 10 | `docs/data-dictionary.md` §7 | QP-10, QP-13 | Suppression counts in bundle | `qa-qms`, `qa-parkrun` |
| T7 | Missing archive week is unknown, never absence | `plan-global-year` §6 | WI-06, QP-10 | Coverage grid (F-08) | planned gate qa-parkrun-year |
| T8 | Return hazard conditions on fully observed windows | E1 | QP-08, WI-08 | Estimand table; sensitivity outputs | Design review (F-13) |
| T9 | Every dataset carries source, licence, attribution and an openness tag | D-004 #4, `plan` §15.6 | QP-13, provenance policy | `data/provenance.json`; `qa/provenance.json` | `qa-provenance` |
| T10 | No unregistered or restricted data reaches `src/` or a published figure | D-003, D-004 | QP-13, export guard | Coverage and leak report | `qa-provenance` |
| T12 | Published real results are aggregates at k >= 10 with coverage stated | D-003, D-005, plan §15.11 | QP-11 | `data/real/panel-2025.json` `release_rules`; section 02 copy | `qa:panel` |
| T13 | No course geometry is published unless it passes the 5 km band | plan §15.5 | QP-12 | `data/courses/index.json` verdicts | `qa:courses` |
| T11 | Environmental covariates are computed by tested code, not merely inspected data | D-004 #4, `plan` §15.10 | QP-11, QP-13 | `pipeline/tests/test_environment.py` (22 offline tests) | `qa:environment` |
| T9 | Off-panel attendance separated from stopping | E2 | WI-08 | `off_panel_runs` derivation and validation | Design review |
| T10 | Weather clustered at country level, effective count reported | E3 | QP-08, WI-09 | Model output with effective clusters | Design review |
| T12 | Published real results are aggregates at k >= 10 with coverage stated | D-003, D-005, plan §15.11 | QP-11 | `data/real/panel-2025.json` `release_rules`; section 02 copy | `qa:panel` |
| T13 | No course geometry is published unless it passes the 5 km band | plan §15.5 | QP-12 | `data/courses/index.json` verdicts | `qa:courses` |
| T11 | Within-person change uses age grade as primary | E4, E5 | QP-08, WI-09 | Specification and diagnostics | Design review |
| T12 | Every published number rebuilt by a gate | D-004 #2 | QP-10, QP-13, WI-12 | Gate log with exit status | `qa-parkrun`, `qa-claims`, `qa-coverage` |
| T13 | dataset_id → panel_id → release_id chain | QP-11 | WI-05, WI-13, QP-11 | `run_manifest.json`, bundle meta, site module | design review (F-13); planned gate qa-provenance |
| T14 | No identifier field in any release artefact | D-003, D-004 #3 | QP-09, QP-13 | `qa-qms` scan of published JSON/TS | `qa-qms` |
| T15 | Every claim has a source and a status | QP-13, WI-10 | `docs/claim-audit.md` | Claim table row | `qa-claims` |
| T16 | Every blocked mission row states why | QP-08, `mission-coverage.md` | QP-13 | Coverage table reason | `qa-coverage` |
| T17 | No false certification claim | QM-01, QP-01 | QP-01 | "aligned … not certified" statement | `qa-qms` |
| T18 | NCR opens on every gate failure, CAPA closes it | QP-14 | QP-14 | NCR and CAPA records | `qa-qms` |
| T19 | Two internal audits per year | QP-15, REG-08 | QP-15, WI-17 | Audit reports | `qa-qms` |
| T20 | Management review each quarter with fixed agenda | QP-16 | QP-16, WI-18 | Minutes | `qa-qms` |
| T21 | Documents have owner, approver, version, review date | QP-01, D-004 #7 | QP-01 | Front matter in every document | `qa-qms` |
| T25 | Every published paper number is rebuilt from a data artefact, and Results contains no simulated figure | D-007, plan §16.5 | QP-13 | `data/real/analysis-2025.json`, `model-benchmark.json`, figure captions | `qa-paper` |
| T26 | Repeat-runner linkage is local only; no runner-level estimate is published | D-003, D-007 | QP-09 | Aggregates at k ≥ 10; salt custody | `qa-qms`, `qa-panel` |
| T22 | Panel and salt destroyed 12 months after publication | REG-06 | QP-18, WI-14 | Destruction certificate (F-23 attachment) | Audit check |
| T23 | No redistribution of results pages | D-002, D-003 | QP-13 | Release artefact list | `qa-qms` |
| T24 | Papers state that no Board approval was sought | D-001 | QP-13, QP-16 | Data statement | Audit check |
| T27 | IMS aligned with ISO 9001, ISO/IEC 25012, ISO/IEC 27001:2022 Annex A subset, ISO/IEC 29100, ISO/IEC 20889 and FAIR; never certified | SEC-01 | QM-03 | `qms/ims-manual.md` | `qa-qms` |
| T28 | Statement of applicability lists all 93 Annex A controls with status and reason | SEC-02 | QM-03 | `qms/statement-of-applicability.csv` | `ims_check.py`, inspection |
| T29 | Asset register classifies raw cache Confidential and derived release Public, with owner per asset | SEC-03 | QM-03 | `qms/information-asset-register.csv` | `ims_check.py` |
| T30 | Access to raw cache and key limited to the owner; secrets never in files or chat | SEC-04, SEC-05, SEC-07 | QP-09, QP-18 | Asset register AST-03, AST-15; `docs/environment.md` | `ims_check.py`, inspection |
| T31 | Deletion and masking: no cleartext names; cache deletion date and key destruction recorded | SEC-06 | QP-18, WI-14 | `qms/retention-schedule.md`, F-10 | inspection |
| T32 | Backups, pinned dependencies and no secrets in code | SEC-08 | QP-11 | GitHub remote; lockfile; `docs/environment.md` | inspection |
| T33 | Data-quality scorecard scores each dataset against the ISO/IEC 25012 characteristics that apply | DQ-01 | QP-10, QP-19 | `qms/data-quality-scorecard.csv` | `ims_check.py` |
| T34 | DPIA, records of processing, retention schedule and key destruction present and current | PRV-13, PRV-15 | QP-18 | REG-13, REG-14, REG-15 | inspection |
| T35 | Coverage reported per dataset; missing data never filled or zero | DQ-03 | QP-10 | Coverage docs, `data/paper/results.json` | `qa-paper` |
| T36 | Random re-fetch sample matches source at 99% or better, mismatches explained | DQ-02 | QP-15 | AUD-2026-02 plan | Audit check |

## Coverage of ISO 9001:2015 clauses

| Clause | Covered by |
|---|---|
| 4.1–4.4 | QM-01 §2–§4, REG-03, REG-04 |
| 5.1–5.3 | QM-01 §5, `qms/policy.md`, REG-04 |
| 6.1–6.3 | QP-03, REG-01, QP-08 |
| 7.1–7.4 | QP-04, REG-10, QP-05 |
| 7.5 | QP-01, REG-05, REG-06 |
| 8.1–8.3 | QP-06, QP-07, QP-08, REG-09 |
| 8.4 | QP-07, REG-09 |
| 8.5 | QP-09, QP-10, QP-11, QP-12 |
| 8.6 | QP-13, F-15 |
| 8.7 | QP-14, F-16 |
| 9.1 | QP-02, REG-07, F-25 |
| 9.2 | QP-15, REG-08, F-18–F-20 |
| 9.3 | QP-16, F-21 |
| 10.1–10.3 | QP-17, F-24, QP-14 |

## Revision history

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-12-07 | Project owner | 24 requirements mapped; clause coverage recorded |
