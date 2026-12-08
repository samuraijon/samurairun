---
id: CAPA-002
title: Implement the dataset_id to release_id provenance chain
version: 1.0
status: open
owner: Project owner
approver: Project owner
effective: 2026-12-07
next_review: 2027-01-31
clauses: [8.5.2, 10.2]
related: [NCR-002, QP-11, WI-13, REG-12]
---

# CAPA-002 — Implement the provenance chain

| Field | Entry |
| --- | --- |
| NCR | NCR-002 |
| Date opened | 2026-12-07 |
| Due | 2027-01-31 |
| Status | Open |

## Root cause statement

Provenance was specified in prose and never assigned to a stage in the pipeline,
so no artefact carried an identity.

## Action plan

1. Add a capture manifest (F-06) with `url`, `capture_timestamp`,
   `content_digest`, `parser_version`, `salt_key_id`.
2. Compute `dataset_id` over those fields; write it to `run_manifest.json`, the
   bundle `meta`, and the site data module.
3. Compute `panel_id` over the dataset ids and `release_id` over `panel_id`,
   method version and site build commit.
4. Add `tools/qa-provenance.mjs` asserting that the three artefacts agree, and
   add it to the release gate list in QP-13.

## Verification

Planned: gate assertion plus a manual recomputation of one `dataset_id` from the
manifest. Not yet run.

## Effectiveness review

At the release that ships the ids. Success criterion: `qa-provenance` passes and
the 982-finisher sample resolves to a `dataset_id` and a `release_id`.

## Revision history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 1.0 | 2026-12-07 | Project owner | Opened |
