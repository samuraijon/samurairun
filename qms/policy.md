---
id: QM-02
title: Quality policy
version: 1.0
status: approved
owner: Project owner
approver: Project owner
effective: 2026-12-07
next_review: 2027-12-07
clauses: [5.2]
related: [QM-01, REG-07, QP-02]
---

# Quality policy

Samurai Run exists to produce quantitative evidence about parkrun participation
that a sceptical reader can trace back to a source, reproduce from a published
method, and check for themselves. The project's quality objective is not
"more analysis"; it is **fewer claims, each of them defensible**.

The project commits to eight things, and measures itself against them.

1. **Every number is traceable.** Each published figure resolves to a dataset
   identifier, a source capture with a timestamp and digest, and a gate that
   rebuilds it. A number that cannot be traced is removed, not footnoted.

2. **Uncertainty is stated, not implied.** Every estimate carries an interval
   and its identifying assumptions. Where the design cannot support a claim, the
   site says so in the place a reader would look for the claim.

3. **Nothing is invented to fill a gap.** Missing values are recorded as
   missing. Simulated panels are labelled `simulated` wherever they appear and
   are never described as parkrun records.

4. **Data are minimised and de-identified at ingestion.** Names, clubs,
   personal bests and barcodes are discarded before a record is written. The
   working panel is pseudonymous; no person-level row is ever published.

5. **The source's terms are respected.** No live requests to parkrun, no
   circumvention of bot protection, no redistribution of result pages. Where the
   position is uncertain, it is recorded as a dated decision and treated
   conservatively.

6. **Changes are controlled.** A change to a protocol, a sampling rule, a
   schema, a model or a published claim is versioned, reviewed and recorded —
   including the changes that were convenient.

7. **Failures are found and fixed, not hidden.** A failed gate opens a
   nonconformity. The corrective action is verified at the next release. A
   project that reports zero failures is a project that is not looking.

8. **The system is auditable by a stranger.** Someone with no context can read
   the manual, follow the process map, open the records and see what happened,
   when, on whose authority, and what was done about it.

This policy is reviewed annually and after any incident that changes the
project's risk position. It is approved by the project owner, who is accountable
for it.

**This QMS is aligned to ISO 9001:2015; it is not certified.**

## Revision history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 1.0 | 2026-12-07 | Project owner | Initial policy |
