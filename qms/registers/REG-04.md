---
id: REG-04
title: Process map and RACI
version: 1.0
status: approved
owner: Project owner
approver: Project owner
effective: 2026-12-07
next_review: 2027-12-07
clauses: [4.4, 5.3]
related: [QM-01, REG-07, REG-12, QP-01]
---

# REG-04 — Process map and RACI

Twelve processes. Each has one accountable owner, named inputs and outputs, a
controlling procedure, and a KPI in `REG-07`.

| ID | Process | Inputs | Outputs | Procedure | KPI |
| --- | --- | --- | --- | --- | --- |
| P1 | Governance and decisions | Context, risks, external requests | Dated decisions, register updates | QP-03, QP-05 | Decisions dated and signed |
| P2 | Sampling frame and census | Country event lists, window, seed | Candidate list, census, inclusion log | QP-08, WI-01 | Coverage census complete for 100% of candidates |
| P3 | Capture acquisition | Census, terms check | Captures, manifest, batch log | QP-06, WI-02 | Requests within pacing and stop rule |
| P4 | Extraction and de-identification | Captures | Allowlisted extracts, keys | QP-09, WI-03–05 | Zero identifier fields |
| P5 | Panel construction and validation | Extracts, coverage states | Frozen panel, validation report | QP-10, WI-06, WI-08 | Validation rules all pass |
| P6 | Covariate assembly | Event table, provider | Weather join, cached responses | QP-07, WI-07 | Join rule applied to 100% of weeks |
| P7 | Analysis and diagnostics | Frozen panel, SAP | Coefficients, diagnostics, figures | QP-12, WI-09 | Diagnostics complete, negative control null |
| P8 | Publication and release | Frozen outputs, claims | Release record, live site | QP-13 | 100% of published numbers rebuilt by a gate |
| P9 | Document and record control | Changes, records | Controlled documents, register | QP-01 | Documents current within review date |
| P10 | Competence and communication | Roles, external parties | Induction records, correspondence | QP-04, QP-05 | Every role has evidence |
| P11 | Audit, review and improvement | Evidence, KPIs, findings | Audit reports, minutes, improvements | QP-15–17 | Findings closed within 30 days |
| P12 | Nonconformity and corrective action | Gate failures, incidents | NCRs, CAPAs | QP-14 | NCR to CAPA within 10 working days |

## RACI

Roles in this phase: **PO** project owner (accountable for all), **DL** data lead,
**AL** analysis lead, **RL** release lead, **IA** independent auditor.

| Activity | PO | DL | AL | RL | IA |
| --- | --- | --- | --- | --- | --- |
| Approve a controlled document | A/R | C | C | I | — |
| Approve a data source | A/R | R | — | — | — |
| Run the census and collection | A | R | — | — | — |
| Approve the de-identification method | A/R | R | C | — | — |
| Freeze the panel | A | R | C | — | — |
| Freeze the models | A | I | R | — | — |
| Approve a release | A/R | C | C | R | — |
| Conduct an internal audit | A | I | I | I | R |
| Chair management review | A/R | C | C | C | C |
| Open and close an NCR | A/R | R | R | R | C |

In this phase one person holds PO, DL, AL and RL. The concentration is recorded
as risk R28 and mitigated by independent audit (QP-15) and mechanical gates.

## Process interactions

Census (P2) gates acquisition (P3). Acquisition gates extraction (P4). Extraction
gates the panel (P5). The panel and covariates gate analysis (P7). Analysis gates
release (P8). A failure in any process opens P12, and a repeated failure feeds
P11.

## Revision history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 1.0 | 2026-12-07 | Project owner | Initial process map |
