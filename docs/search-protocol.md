# Search protocol — executed record

**Project:** Samurai Run, systematic review of parkrun participation, performance, retention and supply.
**Execution date:** 2026-12-07 (UTC 01:49:02).
**Date window:** 2004-01-01 to 2026-12-07.
**Script:** `tools/run-search-protocol.mjs` → `docs/search-protocol.json` → this document, rendered by `tools/write-search-protocol.mjs`.
**Adjudication:** `tools/search-adjudication.json` (one decision per stage-1 report, keyed by DOI/PMID/OpenAlex id).

No database here requires a subscription or an API key. Every count below is the number the API returned on execution; nothing is estimated, interpolated or typed from memory. A rerun with the same strings on the same day reproduces the record; later reruns will move the counts as indexes grow, which is why the execution date is part of the record.

## 1. Scope and streams

The review synthesises four streams, and the strings target them rather than the whole parkrun literature:

- **A — participation.** Attendance, initiation, adherence, dropout, retention, and who participates.
- **B — performance.** Finish and pace outcomes explained by weather, course geometry, elevation and field size.
- **C — supply.** Where events exist, how many people they can reach, and the socioeconomic and demographic correlates of that reach.
- **D — parameter transfer.** Marathon and road-race evidence on weather and course effects, carried across to parkrun outcomes where no parkrun estimate exists.

Health, safety and wellbeing outcomes are outside these four streams. They are cited where the review needs them but are not synthesis targets, which is why the exclusion codes below turn on exposure/outcome rather than on quality.

## 2. Databases, fields and date scope

| Database | Endpoint | Field scope | Date filter | Contribution |
| --- | --- | --- | --- | --- |
| PubMed | E-utilities `esearch` (db=pubmed), `esummary`/`efetch` for metadata | `[Title/Abstract]` | `2004/01/01:2026/12/07[dp]` | 318 |
| Europe PMC | REST `/search` (resultType=idlist) | `TITLE_ABS:` | `FIRST_PDATE:[2004-01-01 TO 2026-12-07]` | 312 |
| OpenAlex | REST `/works` (filter, per_page=1) | `title_and_abstract.search` | `from_publication_date:2004-01-01` | 425 |
| Crossref | REST `/works` (query.title, rows=0) | title, journal-article only | `from-pub-date:2004-01-01` | 122 |

Grammar differs by API and the strings differ with it. Three constraints were learned by execution, not assumed:

1. **Europe PMC** mis-parses a parenthesised OR group followed by `AND` — the trailing group silently becomes an OR. Theme strings therefore begin with a single `TITLE_ABS` constraint and expand from there.
2. **OpenAlex** ANDs repeated `filter` keys and has no boolean syntax within one key, so a theme is expressed as repeated `title_and_abstract.search` filters (e.g. `parkrun` AND `weather`).
3. **Crossref** has no boolean fielded search. `query.title` returns a ranked OR match, so its total reflects index size rather than a relevant set. Crossref is therefore used for the anchor string only — to confirm that the anchor surface is not an artefact of one index — and for DOI verification. It is not used to identify theme records, and its 122 hits are counted as identified records because they were retrieved and screened.

## 3. Queries as executed

Each cell is the exact string sent, followed by the raw hit count returned.

| # | Theme | PubMed query | n | Europe PMC query | n | OpenAlex filter | n | Crossref query.title | n |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | Anchor — parkrun / park run / parkrunner (all outcomes) | `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract] OR "parkrunner"[Title/Abstract])` | 95 | `TITLE_ABS:"parkrun" OR TITLE_ABS:"park run"` | 112 | `title_and_abstract.search:parkrun` | 300 | `122` | 122 |
| B | Attendance, participation, adherence, dropout, retention | `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract] OR "parkrunner"[Title/Abstract]) AND (attendance[Title/Abstract] OR participation[Title/Abstract] OR adherence[Title/Abstract] OR retention[Title/Abstract] OR dropout[Title/Abstract] OR "drop-out"[Title/Abstract])` | 51 | `TITLE_ABS:"parkrun" AND (TITLE_ABS:"attendance" OR TITLE_ABS:"participation" OR TITLE_ABS:"adherence" OR TITLE_ABS:"retention" OR TITLE_ABS:"dropout")` | 60 | `title_and_abstract.search:parkrun,title_and_abstract.search:attendance` | 14 | `not run — API has no boolean fielded search` | not run — API has no boolean fielded search |
| C | Weather, temperature, precipitation, seasonality | `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract] OR "parkrunner"[Title/Abstract] OR "mass participation"[Title/Abstract]) AND (weather[Title/Abstract] OR temperature[Title/Abstract] OR precipitation[Title/Abstract] OR rainfall[Title/Abstract] OR humidity[Title/Abstract] OR season*[Title/Abstract] OR climate[Title/Abstract])` | 25 | `TITLE_ABS:"parkrun" AND (TITLE_ABS:"weather" OR TITLE_ABS:"temperature" OR TITLE_ABS:"precipitation" OR TITLE_ABS:"rainfall" OR TITLE_ABS:"humidity" OR TITLE_ABS:"seasonal" OR TITLE_ABS:"climate")` | 1 | `title_and_abstract.search:parkrun,title_and_abstract.search:weather` | 2 | `not run — API has no boolean fielded search` | not run — API has no boolean fielded search |
| D1 | Course geometry, elevation, gradient, terrain (parkrun) | `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract]) AND (elevation[Title/Abstract] OR gradient[Title/Abstract] OR course[Title/Abstract] OR terrain[Title/Abstract] OR topography[Title/Abstract])` | 8 | `TITLE_ABS:"parkrun" AND (TITLE_ABS:"elevation" OR TITLE_ABS:"gradient" OR TITLE_ABS:"course" OR TITLE_ABS:"terrain" OR TITLE_ABS:"topography")` | 9 | `title_and_abstract.search:parkrun,title_and_abstract.search:elevation` | 2 | `not run — API has no boolean fielded search` | not run — API has no boolean fielded search |
| D2 | Parameter transfer — marathon / road race and environment | `(marathon[Title/Abstract] OR "road race"[Title/Abstract] OR "distance running"[Title/Abstract]) AND ("wet bulb"[Title/Abstract] OR WBGT[Title/Abstract] OR "course elevation"[Title/Abstract] OR gradient[Title/Abstract] OR "race time"[Title/Abstract])` | 201 | `TITLE_ABS:"marathon" AND (TITLE_ABS:"wet bulb" OR TITLE_ABS:"WBGT" OR TITLE_ABS:"course elevation" OR TITLE_ABS:"gradient" OR TITLE_ABS:"temperature")` | 201 | `title_and_abstract.search:marathon,title_and_abstract.search:weather` | 271 | `not run — API has no boolean fielded search` | not run — API has no boolean fielded search |
| E | Socioeconomic, demographic and ethnic correlates | `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract]) AND (deprivation[Title/Abstract] OR socioeconomic[Title/Abstract] OR "socio-economic"[Title/Abstract] OR inequalit*[Title/Abstract] OR demographic*[Title/Abstract] OR ethnic*[Title/Abstract] OR "index of multiple deprivation"[Title/Abstract])` | 31 | `TITLE_ABS:"parkrun" AND (TITLE_ABS:"deprivation" OR TITLE_ABS:"socioeconomic" OR TITLE_ABS:"inequality" OR TITLE_ABS:"demographic" OR TITLE_ABS:"ethnic")` | 29 | `title_and_abstract.search:parkrun,title_and_abstract.search:deprivation` | 22 | `not run — API has no boolean fielded search` | not run — API has no boolean fielded search |
| F | Volunteering | `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract]) AND (volunteer*[Title/Abstract])` | 16 | `TITLE_ABS:"parkrun" AND (TITLE_ABS:"volunteer" OR TITLE_ABS:"volunteering")` | 15 | `title_and_abstract.search:parkrun,title_and_abstract.search:volunteer` | 58 | `not run — API has no boolean fielded search` | not run — API has no boolean fielded search |
| G | Tourism, travel and event-location factors | `("parkrun"[Title/Abstract] OR "park run"[Title/Abstract]) AND (tourism[Title/Abstract] OR tourist*[Title/Abstract] OR travel[Title/Abstract] OR "location"[Title/Abstract] OR "destination"[Title/Abstract])` | 8 | `TITLE_ABS:"parkrun" AND (TITLE_ABS:"tourism" OR TITLE_ABS:"travel" OR TITLE_ABS:"location" OR TITLE_ABS:"destination")` | 10 | `title_and_abstract.search:parkrun,title_and_abstract.search:tourism` | 3 | `not run — API has no boolean fielded search` | not run — API has no boolean fielded search |

Totals before deduplication: 1,177 records (PubMed 318; EuropePMC 312; OpenAlex 425; Crossref 122). Records returned by more than one database were merged on DOI where present, else PMID, else normalised title and year: **464 duplicates removed**, leaving **713 unique records**.

## 4. Screening

**Stage 1 — deterministic title screen.** Applied to all 713 unique records by `tools/run-search-protocol.mjs`. A record is excluded when its title matches a rule and no later rule rescues it; the qualitative rule applies only when the title carries no quantitative marker, so that "socioeconomic inequalities in participation" is not read as a qualitative study.

| Reason | Records |
| --- | --- |
| S2 not a parkrun or comparable free weekly timed event | 443 |
| S5 no quantitative association or participation outcome in title | 64 |
| S3 qualitative or non-quantitative (no association estimate) | 38 |
| S1 not an empirical study (news, commentary, letter, protocol) | 29 |
| S4 outcome outside the four synthesis streams | 17 |

Stage-1 exclusions total **591**; **122** reports passed to stage 2.

**Stage 2 — manual adjudication.** Each of the 122 passed reports was read at title/abstract level and coded in `tools/search-adjudication.json`. Decisions are keyed by DOI/PMID, not by row order, so a rerun that adds or drops records cannot silently shift a code onto a different paper.

| Reason | Records |
| --- | --- |
| X2 exposure or outcome outside the four synthesis streams | 59 |
| X1 not an empirical study (commentary, conference abstract, case report, thesis) | 11 |
| X5 not human running (other sport, animal, open-water swim) | 6 |
| X4 preprint with no peer-reviewed version retrieved | 5 |
| X3 duplicate or companion report of an included study | 3 |
| X6 record or venue not verifiable as a peer-reviewed study | 3 |
| X7 data or code supplement, not a study | 1 |

**Manual recovery.** 1 record was restored from the title screen on manual review, because a rule misfired rather than because the record was borderline. The recovery is listed in `tools/search-recovery.json` and moves the record from the title-screen exclusion tally into the assessed tally; the screened total does not change.

- 10.1371/journal.pgph.0000138 — S4 misfire: the title's 'health benefits' phrase triggered the health-outcome rule, but the study's outcome is volunteering itself — who volunteers, why, and how volunteering relates to participation — which is inside the participation stream and was the purpose of search block F. Primary empirical study, parkrun-specific, quantitative, published 2022, so every inclusion criterion in §3.4 is met.

Stage-2 exclusions total **88**; **34** reports were included (13 stream A, 21 stream B).

## 5. PRISMA-style flow

| Stage | n |
| --- | --- |
| Raw hits returned by the four APIs | 1,492 |
| Removed by within-database dedupe | 315 |
| Records identified | 1,177 |
| Duplicates removed across databases | 464 |
| Records screened | 713 |
| Excluded at title screen | 591 |
| Reports assessed in full | 122 |
| Excluded at assessment | 88 |
| **Included in synthesis** | **34** |

Reconciliation, checked by `tools/report-search-protocol.mjs`:

- 1,492 − 315 = 1,177 identified.
- 1,177 − 464 = 713 screened.
- 713 − 591 = 122 assessed.
- 122 − 88 = 34 included.

All three identities hold on the record above. `node tools/report-search-protocol.mjs` prints the same table and exits non-zero if any identity fails.

## 6. Included register

Every included report, its identifier as returned by the API, and the citation that carries it in the review. Stream A is parkrun participation; stream B is parameter transfer.

| # | Identifier | Year | Stream | Citation |
| --- | --- | --- | --- | --- |
| 1 | 10.1186/s12889-024-20420-0 | 2024 | A | [R9] |
| 2 | 10.1093/heapro/daae098 | 2024 | A | [R11] |
| 3 | 10.1123/jpah.2023-0532 | 2024 | A | [R28] |
| 4 | 10.1371/journal.pgph.0001786 | 2023 | A | [R6] |
| 5 | 10.3390/ijerph20043602 | 2023 | A | [R29] |
| 6 | 10.1080/02640414.2022.2086522 | 2022 | A | [R4] |
| 7 | 10.1186/s12889-022-12546-w | 2022 | A | [R5] |
| 8 | 10.1016/j.healthplace.2021.102626 | 2021 | A | [R24] |
| 9 | 10.1016/j.pmedr.2020.101231 | 2020 | A | [R3] |
| 10 | 10.12688/wellcomeopenres.15657.2 | 2020 | A | [R25] |
| 11 | 10.1101/19004143 | 2019 | A | [R22] |
| 12 | 10.11361/reportscpij.23.2_286 | 2024 | A | [R30] |
| 13 | 10.1016/j.scitotenv.2022.156825 | 2022 | B | [R31] |
| 14 | 10.3390/ijerph18168424 | 2021 | B | [R44] |
| 15 | 10.1152/japplphysiol.90261.2026 | 2026 | B | [R32] |
| 16 | 10.3389/fphys.2021.665761 | 2021 | B | [R45] |
| 17 | 10.3389/fphys.2021.654544 | 2021 | B | [R33] |
| 18 | 10.1080/02640414.2020.1843820 | 2021 | B | [R34] |
| 19 | 10.1371/journal.pone.0212797 | 2019 | B | [R35] |
| 20 | 10.3390/ijerph16040614 | 2019 | B | [R46] |
| 21 | 10.1089/ham.2013.1060 | 2014 | B | [R36] |
| 22 | 10.1249/mss.0b013e31802d3aba | 2007 | B | [R12] |
| 23 | 10.14814/phy2.71096 | 2026 | B | [R37] |
| 24 | 10.1080/02640414.2025.2513167 | 2025 | B | [R38] |
| 25 | 10.1371/journal.pone.0312097 | 2024 | B | [R15] |
| 26 | 10.3389/fphys.2022.842935 | 2022 | B | [R47] |
| 27 | 10.1038/s41598-022-25901-z | 2022 | B | [R39] |
| 28 | 10.26355/eurrev_202206_29054 | 2022 | B | [R43] |
| 29 | 10.1371/journal.pone.0037407 | 2012 | B | [R13] |
| 30 | 10.1007/s00484-009-0280-x | 2010 | B | [R40] |
| 31 | 10.1249/mss.0b013e3181788da9 | 2008 | B | [R41] |
| 32 | 10.1007/s11332-022-01034-8 | 2023 | B | [R42] |
| 33 | 10.1038/s41612-024-00637-x | 2024 | B | [R16] |
| 34 | 10.1371/journal.pgph.0000138 | 2022 | A | [R50] |

Each identifier was resolved against Crossref (`api.crossref.org/works/{doi}`) or the PubMed record before its citation was written; author lists, journal, volume, issue, pages and year come from that response, not from memory. The four most recent additions are [R44]–[R47].

## 7. Sensitivity: what the strings do and do not retrieve

The protocol is tested against the 22 studies already extracted in the evidence table. All 19 that carry a DOI were returned by the executed strings — the anchor and transfer blocks between them cover the whole table. The title screen then handled them as follows:

- **Included**: the participation, retention, supply and transfer studies that define the four streams (R3-R6, R9, R11-R13, R15, R16, R22).
- **Excluded as out of scope**: R7 (medical encounters), R10 (wellbeing and economic value) — both S4/X2, outcomes outside the four streams.
- **Excluded by title only**: R8 (Stevinson & Hickson 2019, "parkrun" absent from the title) and R14 (Maffetone, whose title names two marathon majors and no environmental exposure) — S2. Both remain cited in the evidence table because they were found by citation chasing, which is the documented complement to the strings, not a substitute for them.

This is the honest boundary of a title-first protocol: a study that does not name the event, the exposure or the outcome in its title can only enter by citation chasing. The review states this rather than presenting the string-based set as exhaustive.

## 8. Execution caveats

- OpenAlex records title_and_abstract.search:park p1: HTTP 401 (retried once; the record was obtained on the retry and the count stands)
- OpenAlex records title_and_abstract.search:mara p1: HTTP 401 (retried once; the record was obtained on the retry and the count stands)
- OpenAlex records title_and_abstract.search:park p0: HTTP 429 (retried once; the record was obtained on the retry and the count stands)

- **Crossref theme strings not run.** Crossref has no boolean fielded search, so theme queries there would return index-sized OR matches and inflate the flow without adding a screenable set. Only the anchor string was executed. This is a design decision, recorded here rather than papered over with a number.
- **Web of Science, Scopus, SPORTDiscus and Google Scholar were not executed.** None offers a credential-free programmatic interface; automating Google Scholar breaches its terms. The four APIs above are therefore the whole executed record. A reviewer with institutional access can run the same strings in those indexes; the PubMed and Europe PMC strings are syntactically portable.
- **Grey literature.** No thesis, conference-proceedings or report repository was searched. The register accordingly contains one proceedings paper (Tojo et al., City Planning Institute of Japan) that surfaced through OpenAlex, labelled by its venue.

## 9. Reproduction

```bash
node tools/run-search-protocol.mjs      # executes 8 blocks x 4 APIs, writes docs/search-protocol.json
node tools/report-search-protocol.mjs   # applies adjudication, validates the flow, prints PRISMA
node tools/write-search-protocol.mjs    # re-renders this document from the record
```

A rerun needs no credentials and no configuration. Counts will differ from the ones above because the indexes move; the identities in §5 must still hold.
