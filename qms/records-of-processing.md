---
id: REG-14
title: Records of processing activities
version: 1.1
status: approved
owner: Project owner
approver: Project owner
effective: 2026-12-19
next_review: 2027-12-18
clauses: [7.5, 8.5.3]
related: [QM-03, REG-02, REG-13, REG-15, QP-09, QP-18]
---

# REG-14 — Records of processing activities

Record kept under v7 Q and PRV-13 (UK GDPR Art. 30 style). One processing activity
covers the programme; positions are recorded, not legal advice.

## 1. Controller

| Field | Entry |
| --- | --- |
| Controller | Project owner (independent researcher), Samurai Run |
| Contact | Repository owner account (`samuraijon` on GitHub) |
| DPIA | `qms/dpia.md` (REG-13) |
| Record date | 2026-12-18 |
| Next review | 2027-12-18 |

## 2. Processing activities

| ID | Purpose | Data subjects | Personal data | Source | Recipients | Retention |
| --- | --- | --- | --- | --- | --- | --- |
| P1 | Build event-level history panel and archive caches | Parkrun finishers named as winners on archived event history pages; finishers on full-results pages | Recorded name (replaced at parse time by a 16-char salted hash), finishing time, event, date, run number; no club, age, barcode or contact data | Archived parkrun pages on the Internet Archive | None (local only; the cloud sweep branch holds page metadata only, no names or keys) | 12 months after final publication (`qms/retention-schedule.md`) |
| P2 | Full-results sweep for the Phase 1b panel | Parkrun finishers listed on archived full-results pages | Recorded name (hashed at parse), time, position, event, date, gender category as published | Archived parkrun pages on the Internet Archive | None (parsed rows local only; the cloud sweep branch holds page metadata only) | 12 months after final publication |
| P3 | Analysis and publication (paper, figures, site) | None beyond P1/P2; outputs are event-level aggregates | Aggregates only; no runner-level row, hash or identifier | Derived from P1/P2 | Public (paper, figures, docs, site) | Permanent (aggregates) |
| P4 | Quality, audit and provenance records | None (operational records) | Capture URLs, timestamps, content hashes, run logs | Derived from archive captures and crawl logs | Public (ledger, logs) | Permanent |

## 3. Lawful basis

Recorded position: legitimate interests (UK GDPR Art. 6(1)(f)) for research on
publicly published event results, with Art. 89(1) safeguards (minimisation,
pseudonymisation, no person-level publication). Legal review is pending in REG-02
(L4); the conservative reading is applied. No special-category data is processed;
no consent is relied on; no Research Board approval is claimed (D-001).

## 4. Processors, recipients and transfers

| Party | Role | Data seen | Location and safeguard |
| --- | --- | --- | --- |
| GitHub | Code, workflow and branch hosting | Repository content as pushed by the owner; sweep-cache branch holds page metadata only (no names, keys or rows); project secrets in Actions secrets; recent commits await push | GitHub terms; no clear-text names or personal data in pushed content |
| Cloud session provider | Ephemeral compute for analysis and cloud runs | Working copies during a session | Session destroyed at end; no secret in files |
| Internet Archive | Source only (not a processor) | None sent to it | Read-only requests |

No personal data is sold, shared with advertisers or sent to other third parties.
Where a hosting provider stores data outside the UK/EEA, the provider's standard
terms apply; this transfer position is recorded and legal review is pending.

## 5. Security measures

1. Names hashed at ingest; no clear-text names in files, logs or caches.
2. Local caches and key material git-ignored; salt file mode 600 since 18 December
   2026; secrets in project secrets or environment variables only; key custody
   template F-10 not yet filled (open gap). A secret scan
   (`qms/checks/secret_scan.py`) checks git index content (tracked and staged
   files) and fails on key-material file names; the pre-commit hook
   `qms/hooks/pre-commit` runs it on commit when enabled.
3. Export allowlist guard blocks runner-level fields; aggregates only in releases.
4. Access limited to the project owner; audit is read-only.
5. Deletion and key destruction under `qms/retention-schedule.md` and WI-14.
6. Open action: migrate salted SHA-256 keys to HMAC-SHA-256 with an environment
   key (PRV-09, SEC-07).

## 6. Data-subject rights and contact

Requests are handled under QP-05: the request is recorded, the person is not
contacted through parkrun, and a person-level lookup is declined under D-003
because keys are pseudonymous and never published. Erasure requests are handled by
deleting the matching local records where the key can be matched, with the action
logged in the next release note.

## Revision history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 1.0 | 2026-12-18 | Project owner | First record of processing activities (P1–P4) |
| 1.1 | 2026-12-19 | Project owner | Security measures note the secret scanner and pre-commit hook |
