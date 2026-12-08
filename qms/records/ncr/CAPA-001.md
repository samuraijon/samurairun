---
id: CAPA-001
title: Behavioural gate for the individual-record guard
version: 1.0
status: closed
owner: Project owner
approver: Project owner
effective: 2026-12-07
next_review: 2027-06-07
clauses: [10.2]
related: [NCR-001, QP-14, QP-09, REG-12]
---

# CAPA-001 — Behavioural gate for the guard

| Field | Entry |
| --- | --- |
| NCR | NCR-001 |
| Date opened | 2026-12-07 |
| Date closed | 2026-12-07 |

## Root cause statement

A safety control was verified by reading its source rather than by exercising
it, so a boundary error (list length five) was invisible to review.

## Action taken

1. Guard rewritten as a recursive walk with an allowlist (NCR-001 correction).
2. `qa-qms.mjs` invokes the guard with a seventh-element identifier and fails on
   any exit other than the expected refusal.
3. The same pattern is required of future export checks in QP-09 §5.

## Verification

Probe executed 2026-12-07: identifier on the seventh item raises `ValueError`;
clean payload accepted; `event_name` exemption still works. Gate result recorded
in the release log for REL-2026-12-07.

## Effectiveness review

Due at the next release. If any later export check is added without a
behavioural test, this CAPA is reopened.

## Revision history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 1.0 | 2026-12-07 | Project owner | Opened and verified |
