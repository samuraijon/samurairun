---
id: QMS-REC
title: Records structure and naming
version: 1.0
status: approved
owner: Project owner
approver: Project owner
effective: 2026-12-07
next_review: 2027-12-07
clauses: [7.5.3]
related: [QP-18, REG-06, F-14, F-15, F-16, F-17, F-19, F-21, F-23]
---

# Records structure and naming

## 1. Directories

```
qms/records/
  decisions/    D-<nnn>-<slug>.md          decision records (QP-01, QP-13)
  audits/       AUD-<yyyy>-<nn>/           plan, report, checklist, evidence index
  ncr/          NCR-<nnn>.md               nonconformity reports (F-16)
  capa/         CAPA-<nnn>.md              corrective actions (F-17)
  reviews/      MR-<yyyy>-Q<n>.md          management review minutes (F-21)
  releases/     REL-<yyyy-mm-dd>-<n>/      release packages (WI-13)
  training/     TRN-<nnn>.md               competence records (F-22)
  incidents/    INC-<yyyy>-<nn>.md         incident and breach records (F-23)
  destruction/  DST-<yyyy-mm-dd>.md        destruction certificates (WI-14)
```

## 2. Naming

- Identifier prefix in capitals, zero-padded sequence, slug in lower case:
  `NCR-001-export-guard.md`, `AUD-2026-01/report.md`.
- A record's identifier never changes. A correction to a record adds a
  revision row and a new date; it does not create a new identifier and does not
  delete the old text.
- Dates are ISO 8601.

## 3. Immutability

1. Records are append-only. Editing a closed record is prohibited; corrections
   are made by a superseding record that names the one it replaces.
2. Release packages (WI-13) are frozen at signature.
3. A record may be redacted only where it contains personal data, and the
   redaction is noted in the record itself.

## 4. Index

Each directory has an `INDEX.md` listing identifier, date, subject, status and
owner. The index is regenerated, not hand-maintained, where a script exists.

## 5. Retention

Retention periods are set in REG-06 and applied in QP-18 §3. Destruction is
recorded on a certificate; the register entry stays after the record is gone.

## 6. What records are not

Records are not a narrative of effort. A record exists to prove a control
operated on an artefact, at a time, by a named person. If it cannot do that, it
is a note, not a record.

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-12-07 | Project owner | First issue |
