---
id: CAPA-003
title: Route collection through the measured archive access path
version: 2.0
status: open
owner: Project owner
approver: Project owner
effective: 2026-12-07
next_review: 2027-01-31
clauses: [8.4, 10.2]
related: [NCR-003, QP-05, QP-06, WI-01, WI-02]
---

# CAPA-003 — Measured archive access path

| Field | Entry |
| --- | --- |
| NCR | NCR-003 |
| Date opened | 2026-12-07 |
| Date of method test | 2026-12-07 |
| Due | 2027-01-31 |
| Status | Open — route chosen, yield insufficient for the panel |

## Root cause statement

Collection depended on archive query shapes that are now refused, and the design
was fixed before any of them were tested. The first run also inferred the event
date from the capture timestamp, which silently classified 2018–2024 pages as
2025 data.

## What was measured (2026-12-07)

| Element | Finding |
| --- | --- |
| Prefix enumeration | CDX `matchType=prefix&output=cdx` returns 200 on retry (1–2 attempts, 12 s backoff). The JSON form, `page`/`pageSize`, `showResumeKey` and `timemap/json` all return 503. |
| Timemap | `web/timemap/link/` does not expand prefixes; 42 mementos of the exact URL only. |
| Page replay | Exact-timestamp `id_` returns 200; a year-only timestamp returns 202 with an empty body. |
| Replay throttling | None observed: 6 of 6 pages fetched at 1.4 s pacing. |
| Event date | The page carries `<span class="format-date">dd/mm/yyyy</span>`. This is authoritative and replaces the capture-date inference. |
| 2025 yield, bushy | 6 captured pages, **2 dated 2025** (4%), 3,141 de-identified rows. |
| Full-season attempt, bushy | All 61 captured week URLs replayed: **2 dated 2025**, 8 from other years, 51 without a date span (excluded), **50 of 52 Saturdays missing**. Evidence: `data/parkrun/archive/bushy-2025-season.json`; plan §18.8. |
| Frame-wide harvest (final) | **14 events, 24 weeks, 12,688 de-identified rows.** Reading 6 weeks (two consecutive pairs), finsbury 3, bushy 3 (two from the §18.8 season run, merged), stpeters 2, and one each for amager, banstead, bromley, brockwell, hackneymarshes, kingston, plymvalley, richmond, southampton, townmoor. Evidence: `data/parkrun/archive/harvest-2025-summary.json`; plan §18.9. |
| Known data loss | stpeters 2025-02-08 (537 rows) was overwritten by a later pass before per-event records merged by date. One scheduled retry was refused by the archive, so it is **not recovered**; the totals exclude it and are not a complete season. The loss regenerates from `finalize-harvest.mjs`. |
| Access route | Prefix CDX where it answered; otherwise the Wayback availability API on `latestresults`, which stayed responsive on a different backend. Exact-timestamp replay, page `format-date` only. |
| Spaced schedule | One request at a time, ≥500 ms apart, 10 s cooldown after every 40 requests, 240 s per pass, five passes; only `enumeration-failed` re-queued. ~4.4 s per event while responsive; fifth pass added 0 events, so attempts stopped. |
| 2025 yield, six other events | 0–5 captured pages each; capture-year counts, so true 2025 figures are lower. |

## Action plan

1. Send the archive bulk/collection access request (QP-05) and log request and
   reply in F-05. Status: **not yet sent**.
2. Do **not** run the 3,029-event census as a panel. The measured yield (≈2 weeks
   per event, 4% temporal coverage) cannot support E3/E4/E6, and the registered
   inclusion threshold (≥40/52) would admit zero events. Status: decided.
3. Choose between: (a) re-scope 2025 to a cross-section and relabel the estimands;
   (b) build the retention panel on a year whose event-history pages are captured
   (through 2022); (c) seek Research Board approval for direct access. Status:
   awaiting owner decision.
4. Keep the collector's method fixed: prefix CDX with retry, exact-timestamp
   replay, page `format-date` as the only accepted event date. Any future run
   must reject pages whose date is outside the study year and log them. Status:
   implemented in `pipeline/parkrun/archive/collect-year.mjs`.

## Verification

Method test completed and reproducible: 9 prefix enumerations, 61 page replays
for the season attempt, 2 in-year weeks identified. The date rule is enforced:
pages without `format-date` are excluded, never inferred. Evidence in
`data/parkrun/archive/bushy-2025-season.json` and plan §18.5–18.8.

Season-validation gate: **not met** (2 of 52 weeks). It cannot be met from
Internet Archive captures for 2025.

## Effectiveness review

At the first release that includes panel data. Success criterion: ≥40 of 52 weeks
for at least one event, or an explicit, documented re-scoping of the estimand.
Neither has happened yet.

## Revision history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 1.0 | 2026-12-07 | Project owner | Opened |
| 2.0 | 2026-12-07 | Project owner | Replaced the planned route with the measured endpoint matrix and yield |
| 2.1 | 2026-12-07 | Project owner | Recorded the full-season attempt: 2/52 weeks, 50 missing; season gate unmet |
| 2.2 | 2026-12-08 | Project owner | Recorded the frame-wide harvest: 6 events / 14 weeks before an archive-side block |
| 2.3 | 2026-12-08 | Project owner | Harvest: 13 events / 22 weeks / 11,985 rows via spaced schedule and availability API; bushy season weeks merged |
| 2.4 | 2026-12-08 | Project owner | Further pass: 14 events / 23 weeks / 12,294 rows; per-event records now merge instead of overwriting |
| 2.5 | 2026-12-08 | Project owner | Recovered a second stpeters week (2025-04-19): 14 events / 24 weeks / 12,688 rows; 2025-02-08 loss documented as unrecovered; not a panel, nothing published |
