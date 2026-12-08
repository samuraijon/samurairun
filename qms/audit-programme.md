---
id: QMS-AP
title: Internal audit programme
version: 1.0
status: approved
owner: Project owner
approver: Project owner
effective: 2026-12-07
next_review: 2027-11-07
clauses: [9.2]
related: [QP-15, WI-17, REG-08, REG-12, F-18, F-19, F-20]
---

# Internal audit programme

REG-08 holds the dated schedule. This document holds the rules by which the
programme is run.

## 1. Principle

An audit tests evidence, not intentions. The question is always: *show me the
record that proves this control operated on this artefact*. A procedure that
cannot be evidenced by a record is not implemented, whatever the document
says.

## 2. Independence

- The auditor does not audit work they performed.
- With one operator, an independent reviewer — a person or an agent with no
  part in the work — conducts the audit.
- The report states the relationship and any access limitation.
- The auditor may read code, data and records and may run read-only checks, but
  must not modify the system or fix what they find.

## 3. Scope rotation

Two audits per year across the cycle in REG-08. Scope is defined by process
group and clause, not by document list, so that document renumbering does not
create gaps. Each audit includes:

1. one end-to-end trace of a published figure (capture → row → aggregate →
   site → rendered text);
2. one release package;
3. one NCR to CAPA to effectiveness chain;
4. the mandatory document-control probes (owner, approver, dates, revision
   history);
5. any process changed since the previous audit (REG-11).

## 4. Findings

| Severity | Definition | Response |
|---|---|---|
| Major | A required control absent or not operating; a published claim unsupported; identifiers or person-level data in output; gate bypassed | NCR within 1 working day; CAPA within 10; out-of-cycle review within 30 |
| Minor | Control operates but record is incomplete; document out of date; metric not defined | Corrective action with a date |
| Observation | Improvement with no current nonconformity | F-24 improvement register |

## 5. Reporting and follow-up

Report issued within five working days (F-19). Findings logged on F-20 with
owner and due date. Follow-up is verified at the next audit; a finding not
verified closed is escalated to the management review and recorded as a repeat
finding.

## 6. Records

Audit plan (F-18), report (F-19), findings (F-20), NCRs. Retained five years.

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-12-07 | Project owner | First issue |
