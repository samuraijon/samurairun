---
id: QM-01
title: Quality manual
version: 1.0
status: approved
owner: Project owner
approver: Project owner
effective: 2026-12-07
next_review: 2027-12-07
clauses: [4.1, 4.2, 4.3, 4.4, 5.1, 5.3, 6.1, 7.5, 8.1, 9.1, 9.2, 9.3, 10.3]
related: [QM-02, REG-03, REG-04, REG-12, QP-01, QP-08, QP-15, QP-16]
---

# Quality manual

## 1. Purpose

This manual defines the quality management system for the Samurai Run
programme: a de-identified panel of parkrun participation built from Internet
Archive captures, the statistical analyses run on it, and the public site that
reports them.

**This QMS is aligned to ISO 9001:2015; it is not certified.** No accredited
certification body has audited the system. Claims of certification would be
false and are prohibited by `QP-01`.

## 2. Scope

In scope:

- acquisition, validation and de-identification of parkrun result pages from
  Internet Archive captures (`QP-06`, `QP-09`, `WI-01`–`WI-08`);
- the de-identified panel, its schema, provenance and retention (`QP-11`,
  `QP-18`, `REG-06`);
- analysis, from specification to frozen outputs (`QP-08`, `QP-12`);
- the public site, its claims and its releases (`QP-13`);
- support processes: documents, competence, risk, suppliers, audit, review.

Out of scope: financial accounting, employment, and the parkrun Research Board
application process. The Board route is recorded as not pursued for this phase
in decision D-001; its absence is a stated limitation, not an exemption from
this QMS.

No clause of ISO 9001:2015 is excluded. Clause 8.5.3 (property belonging to
customers or external providers) applies directly: result pages and the data
they contain belong to parkrun, are held as third-party property, and are
protected accordingly.

## 3. Context of the organisation (4.1)

| Issue | Type | Effect on the QMS |
| --- | --- | --- |
| No live access to parkrun; bot protection and a stated anti-scraping policy | External, legal | Acquisition through the Internet Archive only; stop rule on throttling; decision D-002 |
| Archive coverage is incomplete and unevenly distributed | External, technical | Coverage is measured and published; missing weeks treated as unknown (`WI-06`) |
| No Research Board approval in this phase | Internal, governance | Individual-level data held locally, never published; decision D-001 |
| Single-operator project | Internal, resource | RACI names one person per role; independent internal audit is commissioned, not self-certified |
| Public, static site with no server-side data | Internal, technical | Release control includes the built bundle, not only the source |
| Open-source dependencies and public data providers | External, supply | Supplier register `REG-09`; pinned versions; licence checks |

## 4. Interested parties (4.2)

| Party | Requirement | How it is met | Record |
| --- | --- | --- | --- |
| parkrun Global (data owner) | Terms respected; no redistribution; brand rules followed | Archive-only access; no page reproduction; lower-case "parkrun" | D-002, `REG-02` |
| Participants (data subjects) | No identification; no publication of person rows | Allowlist ingestion, HMAC keys, aggregate release | D-003, `F-10` |
| Readers and peer reviewers | Traceable numbers; stated limitations | Dataset ids, claim audit, provenance chips | `REG-12`, `QP-13` |
| Internet Archive | Polite automated access | Pacing, backoff, stop rule, contact recorded | `WI-02`, `F-05` |
| Open-Meteo / OSM / ONS | Attribution and licence terms | Attribution on every figure; licence register | `REG-02` |
| Future collaborators | A system they can audit and inherit | This manual, records, `qa-qms.mjs` | `REG-05` |

## 5. Process model (4.4)

Twelve processes. Full map, inputs, outputs and RACI in `REG-04`.

| ID | Process | Owner role | Controlling procedure |
| --- | --- | --- | --- |
| P1 | Governance and decisions | Project owner | QP-03, QP-05 |
| P2 | Sampling frame and census | Data lead | QP-08, WI-01 |
| P3 | Capture acquisition | Data lead | QP-06, WI-02 |
| P4 | Extraction and de-identification | Data lead | QP-09, WI-03, WI-04, WI-05 |
| P5 | Panel construction and validation | Data lead | QP-10, WI-06, WI-08 |
| P6 | Covariate assembly (weather) | Data lead | QP-07, WI-07 |
| P7 | Analysis and diagnostics | Analysis lead | QP-12, WI-09 |
| P8 | Publication and release | Project owner | QP-13 |
| P9 | Document and record control | Project owner | QP-01 |
| P10 | Competence and communication | Project owner | QP-04, QP-05 |
| P11 | Audit, review and improvement | Project owner | QP-15, QP-16, QP-17 |
| P12 | Nonconformity and corrective action | Project owner | QP-14 |

## 6. Leadership and responsibilities (5.1, 5.3)

The project owner is accountable for the QMS, approves controlled documents and
release records, chairs management review, and signs decision records. The
project owner also performs the data and analysis roles in this phase; that
concentration is a known risk (REG-01, R-13) and is mitigated by independent
internal audit and by gates that fail mechanically.

RACI summary:

- **Responsible:** the role named in `REG-04` for each process.
- **Accountable:** project owner for every process.
- **Consulted:** independent auditor (QP-15), data providers (QP-05).
- **Informed:** readers, via the site's provenance and limitations panels.

## 7. Documented information (7.5)

Four levels, described in `qms/README.md`. Every controlled document carries
front matter (id, title, version, status, owner, approver, effective date, next
review, clauses, related) and a revision history. Uncontrolled copies are
anything printed or copied outside the repository; they are valid only on the
day printed.

## 8. Design gates (8.3)

| Gate | Question | Evidence required | Approver |
| --- | --- | --- | --- |
| G0 | Is the protocol and SAP fixed and pre-registered? | `docs/plan-global-year.md` v2.0, F-13 review | Project owner |
| G1 | Does the pilot parse, link and validate? | Pilot coverage, F-08, F-09 | Project owner |
| G2 | Is the panel frozen and traceable? | Dataset id, manifest, `REG-12` row | Project owner |
| G3 | Are the models frozen with diagnostics? | Run manifest, diagnostics, F-12 deviations | Project owner |
| G4 | Is the release traceable and claim-audited? | F-11, release checklist, gate logs | Project owner |

A gate cannot be passed by assertion. Each requires the named record, and
`qa-qms.mjs` fails a release record whose gate log is absent.

## 9. Performance evaluation (9.1–9.3)

Objectives and KPIs are in `REG-07`; performance is reviewed monthly and at the
quarterly management review (`QP-16`). Internal audit (`QP-15`) runs twice a
year against a checklist generated from `REG-12`. Customer satisfaction is not
measured; there are no customers in the contractual sense, and the QMS does not
invent a metric to satisfy a clause.

## 10. Improvement (10.3)

Nonconformities open a record (`QP-14`). Improvements are logged whether or not
they follow a failure; the distinction matters at review, because a system that
only improves after failure is a system that is not looking ahead.

## 11. Certification status

Aligned, not certified. A certification claim requires a successful audit by an
accredited certification body and a certificate number. Neither exists. The
statement in this section is checked by `tools/qa-qms.mjs`, which fails if it is
removed.

## Revision history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 1.0 | 2026-12-07 | Project owner | Initial manual |
