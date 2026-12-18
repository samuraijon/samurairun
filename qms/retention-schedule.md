---
id: REG-15
title: Data retention and destruction schedule (v3/v7 stores)
version: 1.0
status: approved
owner: Project owner
approver: Project owner
effective: 2026-12-18
next_review: 2027-12-18
clauses: [7.5.3, 8.5.3]
related: [QM-03, REG-06, REG-13, REG-14, QP-18, WI-14]
---

# REG-15 — Data retention and destruction schedule (v3/v7 stores)

Extends the general schedule in `qms/registers/REG-06.md` to the stores created by
the v3/v7 programme. Where the two differ, the stricter rule (this schedule for
these stores) applies. Retention is counted from the **final publication date** of
the dataset or paper concerned; that date is not yet set, so the end dates below are
rules, not calendar dates.

## 1. Schedule

| Asset | Location and class | Retention | Trigger | Destruction method | Record |
| --- | --- | --- | --- | --- | --- |
| AST-01 Raw history cache | `data/history/cache/` (Confidential, local) | 12 months after final publication | Publication date + 12 months | Secure delete of directory; verify no copy remains | Deletion entry in CHANGES and release note (F-23 attachment) |
| AST-02 History extracts and parquet | `data/history/` (Confidential) | 12 months after final publication | Publication date + 12 months | Secure delete of parquet, csv and derived JSON | Same entry as AST-01 |
| AST-03 Pseudonym salt / key | `data/history/.salt`; HMAC key in environment (Restricted) | Until dataset destruction; never after AST-01/AST-02 | Same day as AST-01/AST-02 deletion | Overwrite salt file; remove key from password manager and project secrets | F-10 key custody record, destruction section |
| AST-04 Results sweep cache | `data/results/cache/` and sweep-cache branch (page metadata, Internal; branch copy public); `weeks-cache/` parsed rows, if built (Confidential, local) | Page metadata: life of dataset. Parsed rows: 12 months after final publication | Final publication of results_weeks + 12 months | Delete local parsed caches and clear the branch; keep aggregates | CHANGES entry; branch clean-up commit |
| AST-05 Crawl ledger and logs | `data/crawl_ledger/`, `logs/` (Public) | Permanent | None | Not destroyed | Release record |
| AST-06 Weather caches | `data/history/weather/`, `weather_era5/`, `meteostat/` (Internal) | Life of dataset | End of project | Delete local caches; keep validation JSON | CHANGES entry |
| AST-07 Paper panel files | `data/paper/*.parquet` (Internal) | 12 months after final publication | Publication date + 12 months | Delete local parquet files | CHANGES entry |
| AST-08 Paper results, figures, manuscript | `data/paper/results.json`, `paper/`, `figures/v3/`, `docs/results-v3.md` (Public) | Permanent | None | Not destroyed; errors corrected in a new release | Release record |
| AST-09 Course geometry working files | `data/routes/`, `data/courses/`, `data/course_geo/` (Internal) | Life of dataset | End of project | Delete working files; derived metrics stay in results.json | CHANGES entry |
| AST-10 to AST-11 Other open-data working stores | `data/census/`, `demography/`, `places/`, `geo/`, `parkrun/`, `environment/`, `real/`, `benchmarks/` (Internal) | Life of dataset | End of project | Delete raw downloads and joins not needed for release | CHANGES entry |
| AST-12 to AST-14 Code, QMS records, site build | repository (Public) | Permanent, per REG-06 for QMS records | None | Not destroyed | Release record |
| AST-15 Secrets and credentials | Password manager; project secrets; Actions secrets (Restricted) | Life of project | End of project or on exposure | Rotate then delete; never in repository | F-10 and incident record if any |
| AST-16 Backups and environments | Git remote; `.venv/`, `node_modules/` (Internal) | Git: permanent. Environments: rebuildable | Any time | Delete and rebuild from lockfile | None needed |

## 2. Rules

1. **Start date.** A retention period starts on the final publication date of the
   dataset it protects, not on the date of a capture. Until that date the local
   caches are needed for rebuilds and checks.
2. **Salt with panel.** The salt or key is destroyed on the same day as the cache
   and panel; one without the other leaves a risk or an unusable dataset (REG-06
   rule 3).
3. **Recording a deletion.** Each destruction writes who, what, when and method
   into CHANGES.md and the release note; the salt destruction also goes in F-10.
   The date field is left as "not yet set" until the event happens (SEC-06).
4. **Current status (18 December 2026).** No destruction has taken place; the
   project is active and the final publication date is not set. This is recorded
   here so the absence of a deletion record cannot be read as an omission.
5. **Legal hold.** Nothing in this schedule overrides a legal hold or a breach
   investigation; resuming destruction after a hold is recorded.

## 3. Review

Reviewed yearly, at final publication (when dates are fixed), and after any data
source change. End dates are copied into the release note when a version is
published.

## Revision history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 1.0 | 2026-12-18 | Project owner | First data retention schedule for v3/v7 stores; status and deletion-record rule set |
