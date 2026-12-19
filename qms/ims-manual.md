---
id: QM-03
title: Integrated management system manual
version: 1.1
status: approved
owner: Project owner
approver: Project owner
effective: 2026-12-19
next_review: 2027-12-18
clauses: [4.4, 5.2, 7.5, 8.1, 9.1]
related: [QM-01, QM-02, REG-01, REG-02, REG-05, REG-13, REG-14, REG-15, QP-15, QP-18]
---

# Integrated management system manual (v7 Q)

## 1. Purpose and scope

This manual sets out the integrated management system (IMS) for the Samurai Run
programme. It extends the quality management system in `qms/QM-01-quality-manual.md`
with information security, privacy and data-quality controls for the v3/v7
programme: the archive-derived parkrun panel, the paper (`paper/paper-v3.md`), and
the public site in `src/`.

In scope: acquisition of archived pages, local caches, derived datasets, analysis,
paper and site outputs, the QMS records, cloud jobs, and the secrets that protect
them. Out of scope: financial accounting, employment, and the parkrun Research
Board application (not pursued, D-001).

**This IMS is aligned with the frameworks named below; it is not certified to any
of them.** No accredited body has audited this system. Nothing in this repository
may be described as certified.

## 2. Alignment

| Framework | What it covers here | Where |
| --- | --- | --- |
| ISO 9001:2015 | Quality management: document control, design gates, competency, audit, review, improvement | `qms/QM-01-quality-manual.md`, `qms/policy.md`, REG-05, REG-12 |
| ISO/IEC 25012 | Data quality characteristics for every dataset | `qms/data-quality-scorecard.csv`, QP-10, QP-19 |
| ISO/IEC 27001:2022 Annex A | Proportionate subset of 93 information-security controls (31 adopted, 36 partly adopted, 26 excluded) | `qms/statement-of-applicability.csv` |
| ISO/IEC 29100 | Privacy framework: consent/legitimate basis, minimisation, purpose limitation, retention | `qms/dpia.md`, `qms/records-of-processing.md`, `qms/retention-schedule.md` |
| ISO/IEC 20889 | Terms for de-identification and pseudonymisation: hashes are pseudonymous, not anonymous | `docs/person-tracking.md`, `qms/records-of-processing.md` |
| FAIR | Findable, accessible, interoperable, reusable data and metadata | `docs/data-dictionary.md`, `data/paper/results.json`, `docs/results-v3.md` |

## 3. Information security policy statement

The project owner is accountable for protecting the confidentiality, integrity and
availability of project information. The controls are proportionate to a
single-operator, open-data research project with no server or database:

- the raw cache and key material stay local and out of version control;
- names never enter a file, log or cache in clear text; they are hashed at ingest;
- published outputs are event-level aggregates with no runner-level rows;
- secrets live only in the owner's password manager, project secrets, or workflow
  secrets, never in a file, log or chat message;
- every claim and number traces to a source and a check;
- failures are recorded as nonconformities and fixed, not hidden.

Risks are scored in REG-01 and reviewed yearly or when a new source or publication
route appears.

## 4. Roles and responsibilities

| Role | Who | Duty |
| --- | --- | --- |
| Project owner | Single owner (RACI REG-04) | Policy, risk, data handling, releases, records |
| Independent auditor | External reviewer, separate session | Audits (QP-15), findings, no edits |
| Data subjects | Parkrun participants named on archived pages | No contact; rights requests handled under QP-05 |

No employee, contractor or sub-processor handles data on the owner's behalf other
than hosting providers listed in REG-09.

## 5. Information assets and classification

Every store is listed in `qms/information-asset-register.csv` (17 assets, AST-01 to
AST-17). Each has an owner and one class:

| Class | Meaning | Assets |
| --- | --- | --- |
| Public | Safe to publish; aggregates, code, documentation | 6 |
| Internal | Working data not for release as is (open-source caches, page metadata, derived course files) | 7 |
| Confidential | Pseudonymous or raw archive rows; local only | 2 |
| Restricted | Secrets and key material; never in the repository or chat | 2 |

The raw history cache (AST-01) is **Confidential** and held locally; the derived
release (`data/paper/results.json`, paper, figures, docs) is **Public** (SEC-03).

## 6. Acceptable use and access control

1. Only the project owner accesses confidential and restricted assets, through the
   owner's own accounts.
2. No automated requests to parkrun hosts; archive access is paced, one crawler at
   a time (D-002, WI-02).
3. No clear-text names, clubs or barcodes are written to any file, log or cache.
4. Secrets are passed through environment variables or project secrets, and token
   values are never printed.
5. No runner-level row, hash or lookup leaves the internal stores; the export
   allowlist guard (`pipeline/src/export_web.py`) enforces this at release.
6. Cloud jobs (GitHub Actions sweep, cloud VM) run the same rules as local work and
   keep secrets out of workflow files; the sweep-cache branch holds page metadata
   only, with no names, keys or rows.

## 7. Data lifecycle and privacy

1. **Collect**: archived pages only, minimum fields (WI-04, WI-03).
2. **De-identify**: names replaced at parse time by a keyed hash; the local salt
   file is mode 600 since 18 December 2026, custody template F-10 is not yet
   filled (open gap), and `docs/person-tracking.md` explains the limits.
3. **Store**: local caches and parquet files under the retention schedule.
4. **Use**: event-level analysis; aggregates in every output.
5. **Release**: results, figures and paper after checks pass (QP-13).
6. **Dispose**: at the dates in `qms/retention-schedule.md`; key destroyed with the
   panel.

The DPIA is `qms/dpia.md`; the record of processing is
`qms/records-of-processing.md`; retention rules are `qms/retention-schedule.md`
(which extends REG-06).

## 8. Data quality

`qms/data-quality-scorecard.csv` scores eight datasets (DS-01 to DS-08) against the
ISO/IEC 25012 characteristics that apply, on this 1–4 scale: 4 met with evidence,
3 met with a minor gap, 2 partly met with an open action, 1 not met. Ratings are
supported by evidence and each gap names an action.
Known weak spots are stated, not hidden:

- history panel completeness 24.0% of the frame (rating 2) and provenance hash
  backfill pending (rating 2);
- full-results sweep partial, with a row-filter question open (rating 1–2);
- solar geometry assumes a 09:00 start (rating 2);
- course geometry covers 93 courses, 92 valid (rating 2–3).

## 9. Statement of applicability

`qms/statement-of-applicability.csv` lists all 93 ISO/IEC 27001:2022 Annex A
controls, each with a status and a one-line reason: **31 adopted, 36 partly
adopted, 26 excluded**. Exclusions cover controls that need staff, premises or
infrastructure the project does not have (for example A.5.3 segregation of duties,
A.6.4 disciplinary process, A.7.1 physical security perimeter, A.8.20 network
security). Partly adopted controls name their open action; one is the HMAC
migration (A.8.24, SEC-07). The statement is reviewed yearly and after any change
of scope, supplier or data source.

## 10. Suppliers and cloud services

Suppliers are listed in REG-09: Internet Archive (source), NASA POWER and Meteostat
(weather), Open-Meteo (paused: weighted API quota, free tier allows about 34 events
a day), GitHub (code and workflow host) and the cloud session provider. Terms and licences are in REG-02. Cloud jobs handle archive
pages and page metadata only (no names or keys); secrets come from project or
workflow secrets.

## 11. Incidents, nonconformities and improvement

Incident response follows QP-18 and WI-16 with record F-23. Nonconformities and
corrective actions follow QP-14; the CAPA log is `qms/capa-log.csv`. Internal audit
follows QP-15 and REG-08; management review follows QP-16. No security incident has
occurred to date.

## 12. Legal and compliance

Positions per legal instrument are recorded in REG-02; they are recorded positions,
not legal advice, and legal review is pending for the parkrun terms and copyright
rows. Data protection positions use UK GDPR terms; the controller is the project
owner.

## 13. Monitoring, audit and review

- `node tools/qa-qms.mjs` checks document control, front matter, register
  reconciliation and the privacy guard.
- `python3 qms/checks/ims_check.py` checks this IMS: files present, 93 Annex A
  controls, every asset has an owner and a class, scorecard ratings in range.
- `qms/checks/privacy_scan.py`, `licence_check.py`, `numbers.py` and
  `traceability.py` guard outputs.
- `python3 qms/checks/secret_scan.py` (PRV-09, SEC-05) scans git index content
  (tracked and staged files) for secrets and never prints a matched value;
  `qms/hooks/pre-commit` runs it on commit when `core.hooksPath` is set. Run
  logs are written by hand in `logs/secret-scan-YYYY-MM-DD.md`.
- The IMS gap audit is planned; open gaps are listed below and carried in STATUS.md.

Review triggers: a new data source, a new publication route, a security incident,
a change to parkrun terms, or the yearly review date.

## 14. Open gaps (19 December 2026)

| Gap | Requirement | Action | Owner |
| --- | --- | --- | --- |
| Salted SHA-256 name keys in parsers; HMAC-SHA-256 with environment key not yet implemented | PRV-09, SEC-07 | Re-key hashes in one controlled run; add key_id | Project owner |
| Provenance hash backfill: 29,025 of 94,896 rows carry a hash | DAT-33, DAT-34 (v7 5d) | Run backfill when archive is idle | Project owner |
| Local cache and `.salt` permissions were default (644); salt set to mode 600 on 18 Dec 2026, cache directories not yet restricted | SEC-04 | Record modes in F-10 and asset register; restrict cache directory | Project owner |
| Secret scanner (`qms/checks/secret_scan.py`) and pre-commit hook (`qms/hooks/pre-commit`) added 19 Dec 2026; hook not enabled in the cloud clone (`core.hooksPath` unset), so commits there rely on running the scan by hand. The scan covers git index content only (not unstaged edits, untracked files, git history or chat logs) | SEC-05 | Enable `git config core.hooksPath qms/hooks` on each clone; run the scan before each commit or release | Project owner |
| DPIA written 18 Dec 2026 after the v3 analysis ran; PRV-13 asks for a DPIA before analysis | PRV-13 | Recorded as NCR-004; DPIA reviewed before each new data source or phase | Project owner |
| Key custody record F-10 is an unfilled template; key sits in a local salt file | SEC-07, PRV-15 | Fill F-10 (key id, dates, custody); move key to password manager with HMAC migration | Project owner |
| Recent git commits are local only and await the owner's push to GitHub | SEC-08 | Push when the owner asks | Project owner |
| Full-results sweep partial; whole-frame two-parser release not built | DAT-08, DAT-30 | Finish cloud sweep; run results_weeks | Project owner |
| Row-filter question: 1,114 of 1,240 parsed pages short of markers | DAT-08 | Check one archived page after sweep | Project owner |
| ERA5 comparison and hourly weather not fetched: Open-Meteo weighted quota (about 292 calls per event; free tier allows about 34 events/day), so a full-panel ERA5 check is not feasible there | v7 1d | Keep recorded as not estimated; small sample only if needed | Project owner |
| Start time assumed 09:00, not parsed | v7 N, S41 | Parse start time per event and date | Project owner |
| Retention end dates wait on final publication date | SEC-06, PRV-15 | Set dates at publication; log destruction | Project owner |
| IMS gap audit, CAPA and re-audit | v7 Q | Independent audit pass, then close majors | Project owner |

## 15. Related documents

`qms/QM-01-quality-manual.md`, `qms/policy.md`, `qms/statement-of-applicability.csv`,
`qms/information-asset-register.csv`, `qms/dpia.md`,
`qms/records-of-processing.md`, `qms/retention-schedule.md`,
`qms/data-quality-scorecard.csv`, `qms/registers/REG-06.md`,
`qms/registers/REG-12.md`.

## Revision history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 1.0 | 2026-12-18 | Project owner | First IMS manual with v7 Q alignment, asset classes, SoA summary, scorecard and open gaps |
| 1.1 | 2026-12-19 | Project owner | Secret scanner and hook recorded (SEC-05); Open-Meteo quota wording; open gaps dated 19 Dec 2026 |
