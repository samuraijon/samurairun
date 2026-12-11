# Research site audit: reusable prompt

Copy everything below the line into a new chat and fill in the `[brackets]`.

---

## Task

Audit an AI-generated research paper or data site, then write a rewrite brief that another coding/writing agent can carry out on its own.

**Current version:** [URL]
**Earlier version(s), if any:** [URL(s)]
**Agent that will carry out the brief:** [e.g. DeepSeek in Freebuff]
**Topic in one line:** [e.g. a census of X, and how uncontrollable factors affect Y]
**What I care about most:** [e.g. how environmental and socioeconomic factors affect outcome Z; showing as much real data as possible; interactive models]
**Figures or sections I like and want kept:** [list, or "none yet"]
**Known data problems:** [e.g. the crawler misses half of the X pages; no validation; missing elevation]

## How to read the site (keep token use low)

1. **Don't read the dataset.** Skip data tables, downloads, JSON and raw rows. Never page through data.
2. The pages are probably JavaScript apps, so a plain web fetch may return only metadata. Open them in a browser, then pull out the structure with one script:
   - every heading (h1–h4)
   - every figure and table caption (number, title, first ~200 characters)
   - the total word count and the figure count
3. Then read only these sections, truncated to about 2,000 characters each: abstract; aims, objectives and hypotheses; data sources; variable selection; the key results sections; hypothesis verdicts; limitations.
4. For each earlier version, do the same, and look specifically for:
   - **Simulated, demo or "sandbox" content.** Check appendices, colophons and labels such as "simulated", "seeded", "demo" or "not evidence", and any fictional place names. Say clearly which figures are built on real data and which aren't.
   - Figures I said I liked: their design, and whether their data is real.
5. Take a screenshot only if a figure's visual design matters to the brief. Use a reduced scale.

## What to tell me in the chat (short)

- **Overall verdict:** what the paper is really about versus what its title claims, and whether the data can answer its questions.
- **The biggest single improvement**, especially a better data source that changes what the paper can claim.
- **Real versus simulated content** in each version.
- **Peer-review critique:** 6–10 points a referee would raise (representativeness, causal identification, circular variables, measurement validity, multiple testing / forking paths, ethics and law, novelty, practical meaning, reproducibility, length and presentation).
- **How to raise impact:** target journals, whether to split into a data paper plus a findings paper, preregistration, preprint, data DOI, partnerships with the data owner, and one shareable interactive feature.

## What to deliver: `[topic]-rewrite-brief.md`

The brief is for an agent working alone, so it must hold everything the agent needs. Structure:

0. **Ground rules**
   - no simulated data in the paper; keep the designs, rebuild them on real data
   - every number comes from code (`results.json`)
   - don't load the full dataset into context
   - crawl thoroughly with adaptive speed (start fast, back off on 429/503, cache everything, resumable)
   - sources: archives and open data first; respect the data owner's terms on pages that list people
   - privacy: no names; salted keys; aggregates only; suppress cells with fewer than 10 people
   - circular variables named and banned as predictors
   - within- versus between-unit labelling
1. **Audit summary:** a problem → fix table; what to keep from each version; what to drop.
2. **Framing:** working title, problem statement, aim, numbered objectives.
3. **Research questions and hypotheses:** a table with question, directional hypothesis, level, estimand and data. Split into core, secondary and exploratory ("variable soup") questions, with named pre-stated checks. Preregister them before analysis. BH correction, effect sizes with CIs.
4. **Data source audit:** a numbered table (S1…Sn) of every source worth crawling, with what each gives, how to get it, and its priority. Include complementary open data: census or small-area statistics, health, income, deprivation, safety, land cover, climate and weather, elevation, transport, OSM amenities, country context, and the data owner's own summary statistics for validation. Every source gets a row in `sources.csv` with its status.
5. **Phases**, each with acceptance checks:
   1. build and validate the data, with the coverage funnel and validation against the owner's published statistics (Bland–Altman, equivalence tests; never "not significant = validated")
   2. variable audit (`variables.csv`)
   3. descriptives
   4. analysis (models matched to each research question, sensitivity analyses, power curve, a guarded exploratory model with spatial/grouped CV, variable clustering, bootstrap stability and held-out confirmation)
   5. figures (each title is a question; combine simple plots into about 8 multi-panel main figures; up to 4 tables: data sources, sample characteristics, hypothesis verdicts, main models; supporting figures in appendices; an interactive strip with a simulator, an explorer per unit, and calculators)
   6. writing (structure with word budgets; verified literature only; style rules)
6. **Working protocol** so the agent doesn't stop early: a `STATUS.md` checklist, background crawls that can resume, no summaries until a phase's checks pass, state saved to files before its memory fills, a git commit per step.
6b. **QMS and audit loop:** attach `qms-audit-loop.md` and point to it. It covers: a requirements register derived from the brief; SOPs; risk register; traceability; an independent audit of the entire site and dataset each phase; NCR/CAPA with QMS updates; re-audit until no majors are open; then carry on.
7. **Self-review against a referee:** `referee_response.md`.
8. **Things to stop doing.**
9. **Parallel tasks** (e.g. a data request to the data owner; a draft only, not sent).
10. **Deliverables** and what to report back.

Send the brief as a downloadable .md file. Keep the chat reply short: verdict, critique, impact, and what's in the brief.

## Follow-up rounds

When I add ideas, fold them into the same brief as a new version (v2, v3…), resend the file, and summarise only what changed.
