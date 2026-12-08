---
id: REG-11
title: Change log
version: 1.0
status: approved
owner: Project owner
approver: Project owner
effective: 2026-12-07
next_review: 2027-12-07
clauses: [8.5.6, 6.3, 7.5]
related: [QM-01, QP-01, QP-11, QP-12, QP-13, F-01, F-12]
---

# REG-11 — Change log

Every change that could alter a published number, a legal position, a control
or a controlled document is entered here before it is executed.

| ID | Date | Change | Type | Reason | Owner | Approval | Affected | Verification |
|---|---|---|---|---|---|---|---|---|
| CHG-001 | 2026-12-07 | QMS v1.0 issued (manual, 18 procedures, 18 work instructions, registers, forms) | QMS | Establish ISO 9001-aligned control | Project owner | Approved | `qms/` | `qa-qms.mjs` |
| CHG-002 | 2026-12-07 | Governance position changed: no Research Board application; archive-only panel with local-only individual-level data | Governance | Owner decision D-001 | Project owner | Approved | `docs/plan.md` §1.2/§1.3/§3.1, site governance copy, claim audit | Claim gate; decision record |
| CHG-003 | 2026-12-07 | Privacy guard in `pipeline/src/export_web.py` to be replaced with a recursive allowlist | Code | NCR-001: list guard inspected only the first five items | Project owner | Approved | export stage | Unit test + NCR-001 verification |
| CHG-004 | 2026-12-07 | Provenance identifiers (`dataset_id`, `panel_id`, `release_id`) to be added to run manifest, bundle meta and site data | Code / process | NCR-002: plan §12 hashing claim not implemented | Project owner | Approved | pipeline, site data | `qa-provenance.mjs` when issued |
| CHG-005 | 2026-12-07 | 100-event, 52-week archival panel plan approved (not executed) | Study design | Owner decision; replaces 12-event sketch | Project owner | Approved | `docs/plan-global-year.md` | Design review AUD-2026-01 |
| CHG-006 | 2026-12-08 | Depth-first replay, three secondary analyses, open-data note and tiered release boundary | Study design / release | Owner decision D-009; widen coverage without changing the primary estimand | Project owner | Approved | `pipeline/src/census.py`, `pipeline/src/census_analysis.py`, `src/census/CensusApp.tsx`, `docs/open-data-whitepaper.md` | `qa-census`, build and typecheck |

## Rules

1. Record the change before doing it. A change found only in the history is a
   finding at the next audit.
2. Type is one of: QMS, governance, study design, code, data, release,
   supplier.
3. A change to the SAP or to the person-week definition is a deviation and
   needs F-12 as well.
4. Verification names the gate or record that proves the change works.

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-12-07 | Project owner | First issue; five opening entries |
