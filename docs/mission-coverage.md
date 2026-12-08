# Mission coverage — every explicit ask, where it lives, what proves it

This table is the contract between the mission brief and the shipped site. One row per
concrete ask. `Where` gives the section anchor(s); `Status` is one of **shipped** (real,
sourced data), **shipped (simulated)** (the mechanism exists and runs, but on the labelled
synthetic corpus, because the open data does not provide the input), or **blocked** (not
built, with the reason on the page and recorded in `Evidence`). `Gate` is the check that
fails if the row stops being true; `tools/qa-coverage.mjs` parses this file and enforces
sections, gate existence and the presence of every "Blocked:" reason in the built page.

| Ask | Where | Status | Evidence | Gate |
| --- | --- | --- | --- | --- |
| Is parkrun data open source, and under what terms | `#open` | shipped | Access ladder from bulk request to licensed researcher access; policy quotes and licence column | `qa-claims` |
| Literature review — has similar work been done | `#programme` | shipped | Gap analysis table: eight gaps, each with what exists and what this programme adds; 55 references | `qa-claims` |
| Literature review — where the gaps are | `#programme` | shipped | Same gap table, each row naming the paper and the missing design | `qa-claims` |
| Systematic PubMed search with keywords and flow | `#programme` | shipped | Eight published strings, 1,177 identified / 713 screened / 122 assessed / 34 included; protocol JSON + PRISMA | `qa-claims` |
| Systematic Google search | `#programme` | blocked | Blocked: Google Scholar has no credential-free API and automating it breaches its terms; the exact strings are published so a reader with access can run them | `qa-claims` |
| Written analysis plan | `#programme` | shipped | Statistical analysis plan panel (estimands, models, pre-registered weights) plus `docs/plan.md` | `qa-claims` |
| Per-Saturday weather joined to each run | `#sample` | shipped | Four real events joined to ERA5 at the event date and local start hour, with API, retrieval date and join rule | `qa-parkrun` |
| Historical weather and climate covariates | `#weather` | shipped (simulated) | Temperature response with 95% CI, within-event R², event fixed effects, annual harmonics; ERA5 is the named source | `qa-render` |
| Location and demographic context | `#people` | shipped (simulated) | Deprivation gradient, age×sex composition, field size by country | `qa-render` |
| Real demographic join at event level | `#people` | blocked | Blocked: event-level catchment and participant data are not openly published; using them needs approved access, so the demographic joins are modelled and labelled | `qa-render` |
| Parkruns plotted on a map | `#terrain`, `#sample` | shipped | World map of the composite network at city coordinates, plus a second map of the four real sampled events | `qa-parkrun` |
| Courses plotted on a map | `#terrain` | shipped (simulated) | Per-event course outline drawn from the course model, with elevation profile | `qa-render` |
| Course geometry scores — loop/laps, straightness, elevation | `#terrain` | shipped (simulated) | Topology, lap count, straightness, climb, maximum grade and the weighted Course Demand Score, with perturbation sensitivity | `qa-render` |
| Real course geometry for the sampled events | `#terrain` | blocked | Blocked: parkrun publishes no machine-readable route geometry and the course pages are not open to automated access, so real bends and climbs cannot be reconstructed | `qa-render` |
| Scatter plots | `#terrain`, `#model` | shipped (simulated) | Course demand against finish time; partial-dependence and scenario scatter in the model | `qa-render` |
| Bar charts | `#people`, `#variables` | shipped (simulated) | Field size by country; variable-by-variable table and coverage bars | `qa-render` |
| Survival curves | `#retention` | shipped (simulated) | Kaplan–Meier retention curves with censoring and a hazard model | `qa-render` |
| Trend and progression charts | `#retention`, `#model` | shipped (simulated) | Retention decay over visits; scenario projection series | `qa-render` |
| Multivariate model producing a prediction | `#model` | shipped (simulated) | Interactive prediction with uncertainty interval, from the fitted multivariate model | `qa-render` |
| Real weather effect on attendance | `#sample` | blocked | Blocked: the real sample is four events, so the page shows the join and explicitly declines to infer an effect; the effect estimate remains on simulated data | `qa-parkrun` |

## What "shipped (simulated)" means on the page

Every simulated panel carries a `simulated` chip and a one-line note saying the corpus is
synthetic. Nothing simulated is presented with a `measured` chip. The one real-data section
(`#sample`) carries only `measured` values, and the weather join there is labelled as a
reanalysis cell rather than a park measurement.
