# QMS and audit loop for a research data site

A self-contained module. Give it to the agent together with the site's rewrite brief. It sets up a lightweight quality management system (QMS) for the project. The agent audits the entire site and dataset against it, raises nonconformities, fixes them (updating the QMS itself where the root cause is a process gap), re-audits, and carries on. The structure follows ISO 9001 / ISO 13485 practice, scaled down for a one-person research site.

---

## 1. Set up the QMS (once, before Phase 1 ends)

Create a `qms/` folder at the repo root, under version control. All files are plain Markdown or CSV.

| File | Contents |
|---|---|
| `quality-manual.md` | Scope (what the site and dataset are and are not); quality policy (one paragraph); quality objectives with measurable targets (see §2); roles (builder, auditor; see §5 on independence); list of controlled documents |
| `requirements.csv` | One row per requirement: `req_id, clause, requirement, source (brief section or standard), verification_method (inspection / test / script / sample), acceptance_criterion, owner_file(s)`. Derive these from **every** ground rule, acceptance check, privacy rule, style rule and deliverable in the brief, plus the standards in §3. Number them by area: `DAT-` data, `SRC-` sources and licences, `PRV-` privacy, `ANA-` analysis, `FIG-` figures and tables, `TXT-` writing, `WEB-` website, `REP-` reproducibility |
| `sops/` | One short standard operating procedure each: `SOP-01 data acquisition`, `SOP-02 data validation`, `SOP-03 variable audit`, `SOP-04 analysis`, `SOP-05 figures and tables`, `SOP-06 writing and numbers`, `SOP-07 website build and release`, `SOP-08 change control`, `SOP-09 internal audit`, `SOP-10 nonconformity and CAPA`. Each one lists its purpose, inputs, steps, outputs, records and the requirements it satisfies |
| `risk-register.csv` | Risks to correctness and trust, in ISO 14971 style: `risk_id, hazard, harm, cause, severity (1–5), likelihood (1–5), score, controls (req_ids), residual score`. At minimum: wrong number published, privacy leak or re-identification, unlicensed data, simulated data shown as real, causal over-claiming, a biased sample presented as representative, broken or misleading figures, an unreproducible result, an archive or source outage |
| `traceability.csv` | One row per published item: every number in the text, every figure, every table and every downloadable file. Columns: `item_id, location (page/section), value or file, results.json key or data file, generating script, commit, req_ids, last_verified (audit id)` |
| `capa-log.csv` | `ncr_id, date, req_id, grade, summary, root_cause, correction, corrective_action, qms_change (y/n + file), verification, status (open / fixed / verified / closed)` |
| `audits/` | One `AUDIT-NNN.md` report per audit |
| `ncr/` | One `NCR-NNN.md` per nonconformity |
| `management-review.md` | A short review after each audit cycle: objectives against targets, open NCRs, trends, risks that changed, decisions |

## 2. Quality objectives (measurable)

Start with these targets and adjust them only through change control:

- **Numbers:** 100% of numbers in the text and tables trace to `results.json` (verified by script).
- **Figures:** 100% of figures and tables have a traceability row, n, a level label (within/between) and a generating script.
- **Data accuracy:** in a random re-fetch sample (§4), ≥ 99% of sampled records match the source exactly; 100% of mismatches explained.
- **Validation:** owner's published statistics reproduced as specified in the brief (count ratios, Bland–Altman, equivalence tests).
- **Privacy:** zero names, barcodes or other direct identifiers in any released file or page; zero cells below the suppression threshold.
- **Licences:** 100% of sources have a recorded licence and the attribution required by it, shown on the site.
- **Website:** zero broken internal links, zero console errors, WCAG 2.2 AA on automated checks, every figure with alt text, page weight within the budget in the brief.
- **Reproducibility:** one command rebuilds data → results → site from a clean checkout, with results matching to the stated precision.
- **Data integrity (ALCOA+):** every record is attributable (source + fetch time), legible, contemporaneous (fetch logs), original (raw cache kept internally), accurate, complete (coverage reported), consistent, enduring (versioned) and available (released files with checksums).

## 3. Standards and checklists to audit against

Add a requirement row for each item you adopt:

- **Brief:** every ground rule, acceptance check, style rule and deliverable.
- **Reporting:** STROBE (observational studies) items relevant to the design; RECORD for routinely collected data where applicable; the FAIR principles for the released dataset.
- **Statistics:** preregistration followed or deviations logged; multiplicity correction applied; effect sizes with CIs; sensitivity analyses reported.
- **Website:** WCAG 2.2 AA; working links; no console errors; mobile layout; captions and alt text; figures readable in light and dark mode if both are offered; downloads with checksums; licence and attribution page.
- **Privacy:** GDPR principles (data minimisation, purpose limitation, a documented legal basis), the disclosure check and small-cell suppression.

## 4. The audit (SOP-09)

**Scope:** the entire site (every page, figure, table, interactive, download) and the entire dataset. "Entire" means every item is covered either by an **automated check over all of it** or by a **documented random sample**. Never read the full dataset into your context; use scripts that report results.

**Automated, full coverage** (scripts in `qms/checks/`, each mapped to req_ids):
- numbers check: every number on the site against `results.json`
- traceability completeness: every figure, table and download has a row
- privacy scan of all output files and the site build (names, barcodes, small cells)
- schema and range checks on every data file (types, units, plausible ranges, duplicates, missing-value rates against expected coverage)
- licence check: every source in `sources.csv` has a licence and attribution
- link checker, console-error capture, an accessibility scanner (e.g. axe-core via Playwright), and a page-weight report
- rebuild test from a clean checkout

**Sampled, by hand or by re-fetch** (sampling plan recorded in the audit report):
- **Data accuracy:** draw a random sample of records stratified by source and country (e.g. 200 event-dates, 50 courses, 50 place joins). Re-fetch or re-derive each from the original source and compare field by field. If the mismatch rate is above target, widen the sample before concluding.
- **Figures:** check every main figure, and a random 25% of supporting and interactive views, against the brief (title is a question, n present, level labelled, colours consistent, no simulated data) and against the underlying data (spot-check 3 values per figure).
- **Text:** read the paper section by section against the writing requirements (budgets, claims matched to the evidence level, no causal language for between-unit results, limitations stated once, verified citations). Resolve every DOI by script.
- **Interactives:** exercise each one: extreme slider values, the extrapolation warning, an empty filter, mobile width.

**Grading** (record every finding):
- **Major:** a requirement is not met in a way that could make a published result, privacy protection or licence position wrong. Examples: a wrong number, simulated data shown as real, a leaked identifier, an unlicensed source, a missing validation. **Blocks release and blocks moving to the next phase.**
- **Minor:** a requirement is partly met, with no effect on correctness. Examples: a missing caption n, one broken link, an over-budget section, a missing alt text.
- **Observation / opportunity for improvement:** not a nonconformity, but worth considering.

**Audit report** (`audits/AUDIT-NNN.md`):
- scope and date
- commit audited
- requirements covered
- sampling plan and sample sizes
- automated check results
- findings table (`finding_id, req_id, grade, objective evidence, location`)
- objectives against targets
- conclusion: **pass** (no open majors, minors at or below the threshold in §6), **conditional** or **fail**

## 5. Independence of the auditor

The builder must not grade its own work from memory.

- Run each audit as a **separate session or sub-agent** that is given only the QMS files, the brief, the repo and the live site. It is not given the build conversation.
- The auditor writes findings only. It does not fix anything during the audit.
- If a separate session isn't possible, start the audit by clearing working context: read `qms/` and the brief fresh, and audit from the evidence alone. Record which method was used in the report.

## 6. Nonconformity, CAPA and the loop (SOP-10)

For each finding graded major or minor, open `ncr/NCR-NNN.md` and a row in `capa-log.csv`, then:

1. **Correction:** fix the instance: the number, the page, the figure, the data row.
2. **Root cause:** ask why until you reach a process cause (5 whys). Name the category: requirement missing or unclear, SOP gap, check missing, tool or script bug, source changed, human (agent) error.
3. **Corrective action:** fix the cause so it can't recur. **If the root cause is a process gap, change the QMS:**
   - add or reword the requirement in `requirements.csv`
   - update the SOP
   - add an automated check in `qms/checks/`
   - update the risk register if a new hazard appeared

   Record the QMS change in the CAPA log, and apply change control (SOP-08: version bump, `CHANGES.md` entry, impact assessment of which pages and results the change touches).
4. **Update the site:** regenerate the affected data, results, figures and pages from code (never hand-edit a published number), and update their `traceability.csv` rows.
5. **Verify effectiveness:** re-run the specific check that failed, **plus a regression sample** across everything the change could affect. Close the NCR only when the check passes and the evidence is linked.

**The loop:**

```
build phase → AUDIT → findings → NCRs → correct + CAPA (+ QMS update) → update site
     ↑                                                                      |
     └───────── re-audit (failed clauses + regression sample) ←─────────────┘
```

- Repeat until the audit passes: **zero open majors and at most 5 open minors**, each with a planned fix.
- Then write `management-review.md` and **carry on with the next phase of the brief.**
- **Stage gates:** run an audit at the end of every brief phase (data, variables, analysis, figures, writing), and a **full audit of the entire site and dataset before every release**.
- Run a **surveillance audit** after any change to data sources, models or the site template: scope it to the change plus a regression sample.
- Stop the loop and report to the author only if:
  - a finding needs the author's decision (licence, ethics, a requirement conflict in the brief)
  - the same major recurs after two CAPA cycles (meaning the corrective action isn't working)

  Record either case in `STATUS.md` and continue with the unblocked work.

## 7. Working-protocol hooks

- `STATUS.md` shows the current audit number, its result, and open NCR counts by grade.
- Every commit message that fixes a finding names its NCR id.
- Each phase's report to the author includes the latest audit conclusion, objectives against targets, and the open NCR list.

## 8. Deliverables

`qms/` complete (manual, requirements, SOPs, risk register, traceability, CAPA log, audits, NCRs, management reviews, checks), plus a public **"Quality and validation" page** on the site. That page summarises:
- the quality objectives and how they were met
- the validation results
- the latest audit date and its result
- the open known issues
- how to report an error

It's a credibility asset for reviewers and readers.
