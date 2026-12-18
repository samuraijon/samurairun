---
id: QMS-README
title: Samurai Run quality management system — how it works
version: 1.0
status: approved
owner: Project owner
approver: Project owner
effective: 2026-12-07
next_review: 2027-12-07
clauses: [4.4, 7.5]
related: [QM-01, QP-01]
---

# Samurai Run — quality management system

This directory is the controlled quality management system (QMS) for the Samurai
Run programme: the parkrun participation panel described in
`docs/plan-global-year.md`, and the public site in `src/` that renders it.

**Status: aligned to ISO 9001:2015; it is not certified.** No accredited
certification body has audited this system. Nothing in this repository may be
described as "ISO 9001 certified".

## The four document levels

| Level | What it is | Where |
| --- | --- | --- |
| 1 | Quality manual and quality policy | `qms/QM-01-quality-manual.md`, `qms/policy.md` |
| 2 | Procedures — who does what, when, and what record proves it | `qms/procedures/QP-01.md` … `QP-18.md` |
| 3 | Work instructions — the executable steps | `qms/work-instructions/WI-01.md` … `WI-18.md` |
| 4 | Forms, registers and records — the evidence | `qms/forms/`, `qms/registers/`, `qms/records/` |

## Start here

1. `QM-01-quality-manual.md` — scope, interested parties, process model, RACI,
   design gates, review cadence.
2. `policy.md` — the eight commitments the project is measured against.
3. `registers/REG-04.md` — the process map: twelve processes, each with an owner
   and a controlling procedure.
4. `registers/REG-12.md` — the traceability matrix: every requirement, the
   control that satisfies it, the evidence that proves it, the gate that fails
   if it stops being true.

## How the system is kept honest

The QMS is machine-checked, not just written down. `tools/qa-qms.mjs` fails
when a controlled document lacks front matter or a revision history, when a
procedure named in the process map or traceability matrix does not exist, when
an objective has no KPI and target, when a release record lacks a gate log or
an approver, when a nonconformity lacks a corrective action or an effectiveness
check, when a decision record lacks a date and signatory, or when the "not
certified" statement has been removed.

Run it with:

```bash
node tools/qa-qms.mjs
```

It runs alongside the existing gates: `qa-claims`, `qa-coverage`,
`qa-prior-art`, `qa-github-scan`, `qa-parkrun`, `qa-render`, `qa-benchmark`.

## Records

| Folder | Contents |
| --- | --- |
| `records/decisions/` | Dated management decisions (D-xxx) |
| `records/audits/` | Audit plans, reports and findings |
| `records/reviews/` | Management review minutes (MR-xxx) |
| `records/ncr/` | Nonconformity reports and CAPA (NCR-xxx, CAPA-xxx) |
| `records/releases/` | Release records (REL-xxx) |
| `records/training/` | Competence and induction records |

Records are created when a process runs. An empty folder is a statement that
the process has not yet run, not a gap in the documentation.

## Integrated management system (v7 Q)

| Document | What it covers |
| --- | --- |
| `ims-manual.md` (QM-03) | Scope, alignment with ISO 9001, ISO/IEC 25012, ISO/IEC 27001:2022 Annex A subset, ISO/IEC 29100, ISO/IEC 20889 and FAIR; never certified |
| `statement-of-applicability.csv` | All 93 Annex A:2022 controls with status (31 adopted, 36 partly adopted, 26 excluded) and reason |
| `information-asset-register.csv` | 17 assets with owner, class, retention and backup |
| `dpia.md` (REG-13) | Data protection impact assessment and open HMAC action |
| `records-of-processing.md` (REG-14) | Controller, activities P1-P4, lawful basis, recipients |
| `retention-schedule.md` (REG-15) | Retention and destruction rules for v3/v7 stores; extends REG-06 |
| `data-quality-scorecard.csv` | Eight datasets scored against ISO/IEC 25012 with evidence and gaps |
| `checks/ims_check.py` | Automated check of the IMS files |

## Cadence

| When | What | Procedure |
| --- | --- | --- |
| Weekly, 15 minutes | Operations check: queue state, gate failures, open NCRs | QP-02 |
| Monthly | Quality meeting: KPIs, deviations, risks | QP-02, QP-03 |
| Quarterly | Management review, fixed agenda | QP-16 |
| Twice a year | Internal audit | QP-15 |
| Annually | Document, risk and objective review | QP-01, QP-03, QP-02 |

## Change control

Every change to a controlled document, a dataset, the analysis plan or the site
goes through `QP-01` (documents) or `QP-11` (data and configuration). A change
that alters an estimand, a sampling rule or a published claim also requires a
design review (`QP-08`, F-13) and, where the change is a departure from the
approved plan, a deviation record (F-12).

## Revision history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 1.0 | 2026-12-07 | Project owner | Initial QMS structure and navigation |
