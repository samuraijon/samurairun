---
id: REG-06
title: Records retention and destruction schedule
version: 1.0
status: approved
owner: Project owner
approver: Project owner
effective: 2026-12-07
next_review: 2027-12-07
clauses: [7.5.3, 8.5.3]
related: [QP-01, QP-18, QP-09, F-10]
---

# REG-06 — Records retention and destruction schedule

Two rules govern every row: records that prove the work are kept; data that
could identify a person is kept only as long as the analysis needs it.

| Record | Location | Retention | Destruction |
| --- | --- | --- | --- |
| Quality manual, policy, procedures, work instructions | `qms/` | Life of the project + 5 years | Delete with a note in `REG-05` |
| Registers | `qms/registers/` | Life of the project + 5 years | As above |
| Decision records | `qms/records/decisions/` | Permanent | Never destroyed |
| Audit reports and findings | `qms/records/audits/` | 6 years | Delete after the retention period |
| Management review minutes | `qms/records/reviews/` | 6 years | Delete after the retention period |
| NCR and CAPA records | `qms/records/ncr/` | 6 years | Delete after the retention period |
| Release records | `qms/records/releases/` | Permanent | Never destroyed |
| Training and competence records | `qms/records/training/` | Employment + 6 years | Delete after the retention period |
| Capture manifest and coverage reports | `data/parkrun/year/` | Life of the dataset | Deleted with the dataset |
| Extracted rows (allowlisted) | `data/parkrun/year/extract/` | 12 months after final publication | Secure delete, logged |
| Panel (Parquet, pseudonymous) | `data/parkrun/year/panel/` | 12 months after final publication | Secure delete, logged |
| Key salt | Outside the repository | Until dataset destruction | Destruction recorded in F-10 |
| Weather cache | `data/parkrun/year/weather/` | Life of the dataset | Deleted with the dataset |
| Published aggregates and site build | `data/parkrun/`, `dist/` | Permanent | Never destroyed |
| Claim audit | `docs/claim-audit.md` | Permanent | Never destroyed |

## Rules

1. A record is retained from the date it is created, not the date of the event it
   describes.
2. Destruction is an action with a record: who, what, when, method.
3. The salt and the panel are destroyed together. Destroying one without the
   other leaves a re-identification risk or an unusable dataset.
4. Published aggregates are permanent. If a published number is found wrong, it
   is corrected in a new release, and the old release record is kept.
5. Nothing in this schedule overrides a legal hold.

## Revision history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 1.0 | 2026-12-07 | Project owner | Initial schedule |
