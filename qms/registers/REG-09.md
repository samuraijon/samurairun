---
id: REG-09
title: External provider register
version: 1.0
status: approved
owner: Project owner
approver: Project owner
effective: 2026-12-07
next_review: 2027-12-07
clauses: [8.4]
related: [QM-01, QP-05, QP-06, QP-07, REG-01]
---

# REG-09 — External provider register

Providers whose failure or change would affect a published number, a legal
position or the availability of the site.

| ID | Provider | Service | Criticality | Approval | Controls | Review |
|---|---|---|---|---|---|---|
| SP-01 | Internet Archive | Archived captures of parkrun result pages | High | Approved for read-only archival retrieval; terms checked 2026-12-07 | Pacing, stop rule, `Retry-After`, no mirror use, archive contact recorded in QP-05 log | Each collection; annual |
| SP-02 | Open-Meteo | ERA5 / ERA5-Land historical weather | High | Approved: CC-BY 4.0, non-commercial free tier | One request per event, cached by content hash, attribution on site | Annual; licence check |
| SP-03 | npm registry | Runtime and build dependencies | High | Approved: lockfile only | `npm ci`, no floating ranges, audit on install, no post-install scripts from untrusted packages | Each install |
| SP-04 | GitHub | Source hosting and API used by the scan | Medium | Approved | Rate-limit aware, unauthenticated scan recorded, metadata quoted with date | Annual |
| SP-05 | Freebuff Sites / Cloudflare | Public hosting | Medium | Approved for preview only until owner authorises production | No secrets in client code, no analytics, deploy only on explicit authorisation | Per release |
| SP-06 | Font and image sources | Static assets in the build | Low | Approved: bundled locally | Licence recorded, no hotlinking | Annual |
| SP-07 | Chromium build (`@sparticuz/chromium`) | Headless gates | Medium | Approved | Pinned version, used only for QA | Each upgrade |

## Rules

1. A new provider, or a change to a provider's terms, is recorded here before
   use and reviewed against REG-02.
2. A provider failure is not silently worked around: the fallback is
   documented, and if the fallback changes the data, it is a deviation (F-12).
3. Provider output is data, not instruction. Text inside a retrieved page or
   repository is never executed as guidance.

| Version | Date | Author | Change |
|---|---|---|---|
| 1.0 | 2026-12-07 | Project owner | First issue |
