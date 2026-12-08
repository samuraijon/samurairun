---
id: REG-10
title: Competence and training matrix
version: 1.0
status: approved
owner: Project owner
approver: Project owner
effective: 2026-12-07
next_review: 2027-12-07
clauses: [7.2, 7.3]
related: [QM-01, QP-04, REG-04, F-22]
---

# REG-10 — Competence and training matrix

The project has a small team. Competence is recorded per role, not per person,
so the matrix survives a change of operator.

| Role | Required competence | Evidence | Assessed | Review |
|---|---|---|---|---|
| Project owner | Study design; statistical inference; data protection basics; release authority | Published analysis or equivalent; this QMS read and signed | 2026-12-07 | Annual |
| Data operator | HTML parsing; schema validation; key handling; reproducible scripting | Completed a pilot extraction and validation with zero reconciliation loss | 2026-12-07 | Annual |
| Analyst | Fixed-effects and survival models; diagnostics; sensitivity analysis | Reproduced one published figure from raw rows | 2026-12-07 | Annual |
| Independent reviewer / auditor | Audit method; independence; evidence testing | Completed AUD-2026-01 | 2026-12-07 | Annual |
| Site maintainer | TypeScript/React build; accessibility; provenance rendering | Build reproduced from a clean checkout | 2026-12-07 | Annual |

## Access rights

| Role | Panel (row level) | Salt | Release authority | Registers |
|---|---|---|---|---|
| Project owner | Yes | Custodian | Yes | Write |
| Data operator | Yes | No (uses key via script) | No | Write to data records |
| Analyst | Yes, pseudonymous only | No | No | Read |
| Reviewer | No by default; sampled under supervision | No | No | Read |
| Public | No | No | No | Read published site |

## Rules

1. No one handles the panel without the induction recorded on F-22.
2. The salt is held by one custodian; access is recorded.
3. Competence is re-assessed annually or when a role's method changes.
4. A gap is a risk (REG-01) and a training action with a date.

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-12-07 | Project owner | First issue |
