---
id: REG-07
title: KPI and objectives register
version: 1.0
status: approved
owner: Project owner
approver: Project owner
effective: 2026-12-07
next_review: 2027-12-07
clauses: [6.2, 9.1]
related: [QM-01, QP-02, QP-10, QP-13, QP-14, QP-15, F-25]
---

# REG-07 — KPI and objectives register

Each objective is measurable, has one owner, a source record and a review
frequency. Targets are changed only by a management-review decision (QP-16).
Current values are recorded on the KPI snapshot (F-25); this register holds the
definition and the target.

| ID | Objective | Metric | Target | Freq. | Source | Current (2026-12-07) |
|---|---|---|---|---|---|---|
| KPI-01 | Archive coverage is adequate for a panel | Captured weeks per event, of 52 | ≥ 40 for every included event | Per collection | Coverage grid (F-08) | Not exercised — no panel collected |
| KPI-02 | Every published number reproduces | Published figures rebuilt by a gate | 100% | Per release | `qa-parkrun`, panel gate | 100% of the 4-event sample (all figures rebuilt) |
| KPI-03 | No identifiers reach a release | Identifier fields or person-level rows in published artefacts | 0 | Per release | Allowlist check (QP-10 DQ-06) | 0 known; guard defect open (NCR-001) |
| KPI-04 | Every source is dated and frozen | Sources with a capture timestamp and content digest | 100% | Per release | Capture manifest | 100% (4/4 archived captures) |
| KPI-05 | Nonconformities are corrected promptly | Working days from NCR raised to CAPA plan | ≤ 10 | Per NCR | F-16, F-17 | 0 open CAPA plans overdue |
| KPI-06 | Audit findings are closed | Days from finding to verified closure | ≤ 30 | Per finding | F-20 | Open findings tracked in AUD-2026-01 |
| KPI-07 | Documents are controlled | Procedures with owner, approver, effective date and review date | 100% | Monthly | `qa-qms.mjs` | 100% of issued procedures |
| KPI-08 | Gates pass first time | Releases with no gate failure | ≥ 90% | Quarterly | Gate logs | Baseline to be set |
| KPI-09 | Claims are evidenced | Rendered claims with a source and status in `docs/claim-audit.md` | 100% | Per release | Claim audit | 120/120 rows carry a status |
| KPI-10 | Provenance is complete | Releases whose dataset/panel/release ids agree across manifest, bundle and site | 100% | Per release | QP-11 check, `qa-provenance` | Not met — NCR-002 |
| KPI-11 | Backups restore | Quarterly restore tests passed | 100% | Quarterly | WI-15 record | Not exercised |
| KPI-12 | Records are destroyed on schedule | Panel datasets past retention without a destruction certificate | 0 | Quarterly | REG-06, WI-14 | 0 (no panel held) |
| KPI-13 | Documents are current | Controlled documents past `next_review` | 0 | Monthly | Document register (REG-05) | 0 on issue |

## Rules

1. A target that has never been exercised is marked *not exercised*, not
   *met*.
2. A missed target produces either a recovery action or a re-planned target,
   decided at the management review and recorded in the minutes.
3. Metrics are reported from the named source, never computed for the report.

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-12-07 | Project owner | First issue |
