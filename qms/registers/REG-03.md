---
id: REG-03
title: Interested parties and their requirements
version: 1.0
status: approved
owner: Project owner
approver: Project owner
effective: 2026-12-07
next_review: 2027-12-07
clauses: [4.2]
related: [QM-01, REG-02, QP-05]
---

# REG-03 — Interested parties and their requirements

| Party | Interest | Requirement of the project | How it is met | Conflict or tension |
| --- | --- | --- | --- | --- |
| parkrun Global | Its data and brand are used appropriately | No scraping; no reproduction; brand rules; no implied affiliation | Archive-only; aggregates; non-affiliation statement; lower-case brand | Openness of the site vs. the terms; resolved conservatively |
| Participants | Not to be identified or harmed | No names, no barcodes, no person rows published | Allowlist ingestion; HMAC; aggregate release | Granular analysis is retained locally, which narrows but does not remove the tension |
| Readers and reviewers | To check the work | Traceable numbers; stated methods; stated limitations | Dataset ids; claim audit; provenance labels | Simplicity of the site vs. the depth of the record |
| Internet Archive | Polite automated use | Pacing; identification; stop rule | WI-02; F-05 | A 100-event panel needs volume; the stop rule caps it |
| Open-Meteo | Licence compliance | Attribution; non-commercial use; quota | Attribution; cache; pinned requests | Reanalysis error is a limitation, not a compliance issue |
| Hosting provider | Lawful static content | No secrets; no personal data; no server processing | Static build; no analytics | None material |
| Future collaborators | To inherit a working system | Documented, auditable, reproducible | This QMS; records; gates | Single-operator concentration (R28) |
| Publishers and reviewers of papers | Honest data statements | State access route and approvals truthfully | D-001 recorded; papers must say no Board approval was sought | Tension between novelty of the panel and the missing approval |

## Monitoring

Requirements are reviewed at management review and whenever a party's terms
change. A change in a requirement is a risk-register entry (QP-03) and, if it
affects the design, a design change (QP-08).

## Revision history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 1.0 | 2026-12-07 | Project owner | Initial register |
