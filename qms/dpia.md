---
id: REG-13
title: Data protection impact assessment
version: 1.1
status: approved
owner: Project owner
approver: Project owner
effective: 2026-12-19
next_review: 2027-12-18
clauses: [6.1, 8.5.3]
related: [QM-03, REG-02, REG-14, REG-15, QP-09, QP-18]
---

# REG-13 — Data protection impact assessment (DPIA)

Written 18 December 2026 under v7 Q and PRV-13. Positions are recorded, not legal
advice; where REG-02 marks a legal question as pending, the conservative reading is
applied. The DPIA was written after the v3 analysis ran on aggregate event-level
rows; that timing departure from PRV-13 is recorded as NCR-004, and this DPIA sets
the conditions for any person-level work.

## 1. What the processing is

Samurai Run reads archived parkrun results and history pages from the Internet
Archive. From these it builds:

1. **Event-level rows** (event-date, finishers, volunteers, winning times, weather,
   course metrics) used by paper v3 and the public site. These carry no personal
   data.
2. **Pseudonymous name keys** for winners named on history pages (and for finishers
   on full-results pages when the sweep release is built): a keyed hash of the
   recorded name, kept locally with event-date and time. The raw name is not
   stored. A cross-event key can link repeat appearances, so it is pseudonymous,
   not anonymous (ISO/IEC 20889 sense). The cloud sweep branch holds page metadata
   only (no names, keys or rows); parsed rows stay local.

No special-category data is sought. No person is contacted. No attempt is made to
identify a runner behind a key.

## 2. Necessity and proportionality

| Question | Position |
| --- | --- |
| Purpose | Research on attendance, performance and event survival at parkrun; public interest research |
| Why personal data at all | Only winner names on history pages (hashed at ingest) for winning-time and repeat-winner checks; v3 paper uses aggregates only |
| Minimisation | No clubs, barcodes, ages or full result lists kept outside the local sweep cache; allowlist at ingest and at export |
| Lawful basis | Recorded position: legitimate interests, UK GDPR Art. 6(1)(f), with Art. 89 research safeguards; legal review pending (REG-02 L4) |
| Transparency | Public site explains method and limits; no Research Board approval claimed (D-001) |
| Retention | Caches and keys deleted under `qms/retention-schedule.md`; aggregates kept |
| Publication | Event-level aggregates only; no runner-level row, hash or trajectory ever published (D-003) |

## 3. Consultation

No data subjects or regulators were consulted. An independent auditor reviews the
method and the privacy guard. Because no person-level data are published, the
residual risk is judged low; consultation can be revisited if a person-level
release were ever proposed, which D-003 forbids.

## 4. Risks to data subjects

Likelihood and severity scored 1–5; score = L × S.

| ID | Risk | L | S | Score | Mitigation | Residual |
| --- | --- | --- | --- | --- | --- | --- |
| DP-1 | Re-identification of a repeat winner from cross-event name keys | 2 | 5 | 10 | Keys never released; aggregates only; collision rate stated as an upper bound; k rule history recorded | Low (2) |
| DP-2 | Small-event aggregate points to one person (for example a unique winning time) | 2 | 4 | 8 | No person rows; paper reports distributions not individuals; a site winners board with random per-event UUIDs (v7 X) is planned but not yet built, and no hash or key is shown | Low (2) |
| DP-3 | Clear-text names or keys leak through a log, commit, cache or chat | 2 | 5 | 10 | Names hashed at parse time; caches and `.salt` git-ignored; token values never printed; automated secret scan (`qms/checks/secret_scan.py`) checks git index content (tracked and staged files) and fails on key-material file names; pre-commit hook added 19 Dec 2026 (enable once per clone) | Low–medium (4); unstaged edits, history and chat not scanned |
| DP-4 | Local cache or salt lost in a breach or copied off the machine | 2 | 4 | 8 | Cache kept local and confidential; no cleartext names; key destruction rule; no removable media | Low (2) |
| DP-5 | A hashed key is reversed by hashing a name list (plain salted SHA-256) | 3 | 4 | 12 | Salt kept local; keys 16 hex chars; v7 P requires HMAC-SHA-256 with an environment key; migration is an open action (A.8.24) | Medium (6) until migration |
| DP-6 | Function creep: a later analysis publishes runner-level rows | 2 | 5 | 10 | D-003 forbids it; export allowlist guard tested; release gate QP-13 | Low (2) |
| DP-7 | Wrong linkage: two runners share a name, or a name changes, and are treated as one | 3 | 2 | 6 | Collision and name-change limits stated in `docs/person-tracking.md`; no per-person claim | Low (3) |
| DP-8 | Retention runs past the stated date | 2 | 3 | 6 | Destruction dates in `qms/retention-schedule.md`; review at final publication; log when done | Low (2) |
| DP-9 | Lawful basis challenged (research without consent) | 2 | 4 | 8 | Archive-only public pages; aggregates only; stated position and legal review pending (REG-02 L4) | Low–medium |

## 5. Measures and outcomes

- The v3 paper and site use event-level aggregates only; step 1 of section 1 is the
  only processing in published outputs.
- Pseudonymous keys stay in local confidential stores; the export guard blocks
  runner-level fields.
- The open actions are: migrate name hashing to HMAC-SHA-256 with an environment
  key (PRV-09, A.8.24), set retention end dates at final publication, and complete
  the legal read on lawful basis and terms (REG-02).

**Outcome: processing may continue** under the measures above; residual risk is low
for published outputs and medium for the local key store until the HMAC migration
is done.

## 6. Sign-off and review

Approved by the Project owner, 18 December 2026. Reviewed yearly, or when a new data
source, a person-level release proposal, or a change to parkrun terms appears.

## Revision history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 1.0 | 2026-12-18 | Project owner | First v7 DPIA: processing map, 9 risks, outcome and open HMAC action |
| 1.1 | 2026-12-19 | Project owner | DP-3 mitigation updated: secret scanner and pre-commit hook added; index content checked, unstaged edits, history and chat remain unscanned |
