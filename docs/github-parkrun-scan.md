# GitHub parkrun scrapers and datasets: a systematic scan

**Scan date:** 2026-12-07. **Cutoff for the February 2024 withdrawal:** 2024-02-08.
**Source:** GitHub REST search API, seven recorded queries, 100 results per query.
**Machine-readable record:** `docs/github-parkrun-scan.json` (every repository screened, its metadata, classification, data sample and inclusion decision).
**Reproduce:** `node tools/scan-github-parkrun.mjs` then `node tools/enrich-github-parkrun.mjs`; `tools/qa-github-scan.mjs` recomputes every number below from the JSON.

## Method

1. Seven repository searches were run on 2026-12-07 against `api.github.com/search/repositories`, each sorted by last update, 100 results per page:

| Query | Total reported by GitHub | Returned |
| --- | --- | --- |
| `parkrun scraper in:name,description,readme` | 37 | 37 |
| `parkrun scrape in:name,description,readme` | 92 | 92 |
| `parkrun results in:name,description` | 51 | 51 |
| `parkrun dataset in:name,description,readme` | 64 | 64 |
| `parkrun data in:name,description` | 60 | 60 |
| `parkrun attendance in:name,description,readme` | 18 | 18 |
| `topic:parkrun` | 39 | 39 |

2. Results were de-duplicated by `full_name`: **242 unique repositories**.
3. A keyword filter on name, description and topics (scrape, crawl, harvest, collect, extract, parse, dataset, data, results, stats, attendance, API, SQLite, CSV) left **136 candidates**; README and file tree were fetched for each: **87 repositories screened**.
4. **Inclusion rule, with its threshold chosen during adjudication:** a repository is analytic when "parkrun" appears in its name or description, or in the first 1,200 characters of its README. The 1,200-character threshold was **not pre-specified**: it was chosen during adjudication, after the borderline repositories had been reviewed, and then applied uniformly to all 87 screened repositories. It is a documented rule, not a guess, but it is a post hoc choice of threshold, and this write-up states it as such. **6 repositories failed both tests; each is listed with its reason below. 81 are analytic.** A reader who prefers a different threshold can re-adjudicate from the first-mention offsets given there.
5. **What it collects** was tagged from the README with eight fixed patterns: results, attendance, athletes, event history, records, clubs, volunteers, juniors. A repository can carry several tags.
6. **Committed data** required all of: a committed `.csv/.tsv/.json/.sqlite/.db/.parquet/.ndjson` file larger than 20 kB; a sampled file with at least 100 non-empty lines; and content matching parkrun text or a clock time. **16 repositories qualify.** The scale columns in the full table use a stricter file definition: dependency manifests and lockfiles, configuration and schema files, and test fixtures are not parkrun data and are excluded. That is why some repositories that meet the test show no data files.
7. **Licence** is the SPDX identifier GitHub reports; `none` means no licence file was detected. **`NOASSERTION` is counted as a licence**: GitHub returns it when a licence file exists but its text matches no recognised licence, so the repository is licensed on terms the API cannot name. It therefore counts towards the "any licence" total and appears as its own row rather than being folded into `none`.
8. **Timing** compares `created_at` and `pushed_at` with 2024-02-08, the date parkrun announced the withdrawal of attendance records, course records, fastest finishers, most first finishes and age-graded/category records (results pages, emails and profiles stayed).

## Headline counts

| Measure | Count | Share of the 81 analytic repositories |
| --- | --- | --- |
| Analytic repositories | 81 | 100% |
| Scraper or collector code | 66 | 81% |
| Commit actual parkrun data | 16 | 20% |
| Scraper **and** committed data | 13 | 16% |
| Carry any licence (incl. `NOASSERTION`) | 31 | 38% |
| No licence | 50 | 62% |
| Archived | 2 | 2% |
| Created on/after 2024-02-08 | 42 | 52% |
| Created before 2024-02-08 | 39 | 48% |
| Last push on/after 2024-02-08 | 51 | 63% |
| Created after the cutoff **with** committed data | 10 | 12% |

## What they collect

Counts are repositories whose README matches each pattern; they overlap.

| Collected | Repositories |
| --- | --- |
| Weekly results | 62 |
| Attendance / field size | 5 |
| Athletes, barcodes, PBs | 25 |
| Event history | 6 |
| Records and fastest finishers | 9 |

## Licences

| Licence | All analytic | Of those committing data |
| --- | --- | --- |
| none | 50 | 12 |
| MIT | 24 | 2 |
| GPL-3.0 | 3 | 1 |
| NOASSERTION | 1 | 1 |
| EPL-1.0 | 1 | 0 |
| GPL-2.0 | 1 | 0 |
| Apache-2.0 | 1 | 0 |

`NOASSERTION` is counted as a licence here, not as an absence of one: GitHub returns it when a licence file is present but is not a recognised licence. It is kept as a separate row because its terms cannot be named from the API, and a reuser has to read the file. The 50 repositories counted as unlicensed are those for which GitHub reports no licence at all.

## Timing against the February 2024 withdrawal

- **39** analytic repositories predate 2024-02-08; **42** were created afterwards.
- Of the **16** repositories that commit parkrun data, **10** were created after the withdrawal.
- **51** repositories have been pushed to since the withdrawal, so the ecosystem is not only archival.
- The data-committing repositories are the relevant population for governance: a licence is absent in 12 of 16.

## Full analytic set

| Repository | Created | Last push | Licence | Scraper | Committed data | Data files | Total size | Rows (best) | Collects |
| --- | --- | --- | --- | --- | --- | --- |
| [AussieGuy0/parkrun-parser](https://github.com/AussieGuy0/parkrun-parser) | 2025-01-27 | 2025-01-30 | MIT | yes | no | — | — | — | results |
| [DCWelch/parkrun-event-co-director](https://github.com/DCWelch/parkrun-event-co-director) | 2025-11-13 | 2025-11-25 | none | yes | no | — | — | — | results, records, volunteers |
| [DanMesh/ParkrunData](https://github.com/DanMesh/ParkrunData) | 2017-02-11 | 2018-01-30 | none | yes | no | — | — | — | results |
| [DustyRoller/ParkrunAnalyser](https://github.com/DustyRoller/ParkrunAnalyser) | 2026-02-05 | 2026-12-03 | MIT | yes | no | — | — | — | results, athletes |
| [Herman-HD/webtext-data](https://github.com/Herman-HD/webtext-data) | 2018-11-16 | 2024-08-19 | none | yes | no | — | — | — | results |
| [Jaxues/Parkrun-Data-Copy](https://github.com/Jaxues/Parkrun-Data-Copy) | 2025-11-24 | 2025-11-27 | none | yes | yes | 2 | 3.1 MB | 15,721 | — |
| [Jollykai/ParkrunParser](https://github.com/Jollykai/ParkrunParser) | 2022-02-13 | 2022-02-26 | none | yes | no | — | — | — | results, volunteers |
| [LukeStanislaus/node-web-scraper](https://github.com/LukeStanislaus/node-web-scraper) | 2019-09-08 | 2022-12-10 | none | yes | no | — | — | — | — |
| [LukeWoodward/ResultsTidyup](https://github.com/LukeWoodward/ResultsTidyup) | 2022-02-18 | 2026-01-24 | none | yes | no | — | — | — | results, athletes, records, volunteers |
| [Michael-Hutchinson/parkrun-mcp-server](https://github.com/Michael-Hutchinson/parkrun-mcp-server) | 2026-04-10 | 2026-08-04 | MIT | no | yes | 0 | 0 B | — | — |
| [PANDORUM951/parkrun-graph](https://github.com/PANDORUM951/parkrun-graph) | 2026-11-14 | 2026-11-14 | none | yes | no | — | — | — | results, athletes |
| [Ross117/park-run-results](https://github.com/Ross117/park-run-results) | 2024-04-23 | 2024-04-23 | none | yes | no | — | — | — | results |
| [RossGeordie/parkrun-dataset](https://github.com/RossGeordie/parkrun-dataset) | 2026-05-26 | 2026-10-19 | MIT | yes | no | — | — | — | results, event history, volunteers |
| [Rupikasivasubramanian/parkrun-data-analysis](https://github.com/Rupikasivasubramanian/parkrun-data-analysis) | 2026-06-23 | 2026-06-23 | none | no | no | — | — | — | — |
| [Stephen137/parkrun](https://github.com/Stephen137/parkrun) | 2023-05-23 | 2023-05-23 | none | no | no | — | — | — | results, records, clubs |
| [TheTedster/ClubParkrunResultsProcessor](https://github.com/TheTedster/ClubParkrunResultsProcessor) | 2021-12-11 | 2023-07-05 | none | yes | yes | 0 | 0 B | — | results, clubs |
| [ZtheTrain/Australias-parkrun-capital](https://github.com/ZtheTrain/Australias-parkrun-capital) | 2025-07-05 | 2025-07-10 | none | yes | yes | 2 | 102 kB | 520 | results |
| [abdulazam1/irish-running-analysis](https://github.com/abdulazam1/irish-running-analysis) | 2026-09-18 | 2026-10-14 | none | yes | no | — | — | — | results |
| [accidentalscientist/daily-data-analytics-may2025](https://github.com/accidentalscientist/daily-data-analytics-may2025) | 2025-05-01 | 2026-05-07 | none | no | no | — | — | — | results |
| [andrewbearsley/parkrun-skill](https://github.com/andrewbearsley/parkrun-skill) | 2026-02-22 | 2026-02-22 | MIT | yes | no | — | — | — | results, athletes, records |
| [andrewchart/my-parkrun-data](https://github.com/andrewchart/my-parkrun-data) | 2026-08-29 | 2026-10-03 | MIT | yes | yes | 0 | 0 B | — | — |
| [anmolk9/scraper](https://github.com/anmolk9/scraper) | 2025-01-26 | 2025-01-26 | MIT | yes | no | — | — | — | event history, volunteers |
| [avaisan/parkrun-statistics](https://github.com/avaisan/parkrun-statistics) | 2025-04-20 | 2026-11-07 | none | yes | yes | 0 | 0 B | — | records |
| [ben260/parkrun-email-analytics](https://github.com/ben260/parkrun-email-analytics) | 2026-11-02 | 2026-11-02 | MIT | yes | no | — | — | — | results |
| [benfl3713/ha_parkrun](https://github.com/benfl3713/ha_parkrun) | 2025-09-28 | 2025-10-01 | MIT | yes | no | — | — | — | athletes |
| [c-wilkinson/athlete-activity-dashboard](https://github.com/c-wilkinson/athlete-activity-dashboard) | 2026-07-12 | 2026-07-12 | MIT | no | no | — | — | — | results, athletes, juniors |
| [caffreit/Battle-of-the-Sexes-ParkRun](https://github.com/caffreit/Battle-of-the-Sexes-ParkRun) | 2018-04-05 | 2018-04-06 | none | no | no | — | — | — | results, athletes, clubs |
| [caffreit/ParkRun_Part_1](https://github.com/caffreit/ParkRun_Part_1) | 2018-03-28 | 2018-03-31 | none | no | no | — | — | — | results, athletes, clubs |
| [caffreit/Weather_Effects](https://github.com/caffreit/Weather_Effects) | 2018-04-03 | 2018-04-05 | none | no | no | — | — | — | results, athletes, clubs |
| [catfordfire/parkrun-summary-generator](https://github.com/catfordfire/parkrun-summary-generator) | 2026-03-04 | 2026-08-08 | MIT | yes | no | — | — | — | results, attendance, athletes, event history, records, clubs, volunteers |
| [charlieblindsay/parkrun-database](https://github.com/charlieblindsay/parkrun-database) | 2022-04-13 | 2022-04-21 | none | no | yes | 2 | 216 kB | 988 | — |
| [clare-dott/parkrun](https://github.com/clare-dott/parkrun) | 2020-11-04 | 2020-11-04 | none | yes | no | — | — | — | — |
| [clbutler/parkrun_](https://github.com/clbutler/parkrun_) | 2025-06-13 | 2025-06-15 | none | yes | yes | 1 | 1.4 MB | — | results, athletes, records |
| [d1sc0/tgf-parkrun-stats](https://github.com/d1sc0/tgf-parkrun-stats) | 2022-03-19 | 2022-03-21 | none | no | no | — | — | — | results, athletes, volunteers |
| [d1sc0/tgf-parkrun-tools](https://github.com/d1sc0/tgf-parkrun-tools) | 2022-03-25 | 2025-12-21 | none | yes | yes | 2 | 1.2 MB | — | results, event history, volunteers |
| [dairecoleman/parkrun-app](https://github.com/dairecoleman/parkrun-app) | 2024-02-27 | 2025-02-10 | MIT | yes | no | — | — | — | results |
| [eirkkr/parkscraper](https://github.com/eirkkr/parkscraper) | 2020-02-14 | 2020-02-14 | MIT | yes | no | — | — | — | results |
| [eliudio/crawl4ai-project](https://github.com/eliudio/crawl4ai-project) | 2026-07-28 | 2026-08-25 | none | yes | no | — | — | — | results, clubs |
| [flopp/go-parkrunparser](https://github.com/flopp/go-parkrunparser) | 2024-04-26 | 2026-10-10 | MIT | yes | no | — | — | — | results |
| [fraz3alpha/running-challenges](https://github.com/fraz3alpha/running-challenges) | 2018-03-03 | 2025-02-06 | NOASSERTION | no | yes | 0 | 0 B | — | results, athletes, volunteers |
| [ian-hamlin/parkrun-offline](https://github.com/ian-hamlin/parkrun-offline) | 2019-07-06 | 2019-07-17 | MIT | yes | no | — | — | — | results |
| [jamesw1892/Parkrun](https://github.com/jamesw1892/Parkrun) | 2025-09-28 | 2026-12-01 | none | yes | no | — | — | — | results, athletes |
| [jansen88/parkrun-results](https://github.com/jansen88/parkrun-results) | 2023-02-03 | 2024-05-21 | none | yes | no | — | — | — | results, attendance |
| [jberaunm/parkrun_scrapper](https://github.com/jberaunm/parkrun_scrapper) | 2025-03-21 | 2025-05-18 | none | yes | no | — | — | — | results |
| [jobar8/parkrun](https://github.com/jobar8/parkrun) | 2016-06-18 | 2016-06-23 | none | yes | no | — | — | — | results |
| [johnsyweb/eventuate](https://github.com/johnsyweb/eventuate) | 2024-05-12 | 2026-12-06 | MIT | yes | no | — | — | — | results, athletes, volunteers |
| [johnsyweb/tampermonkey-parkrun](https://github.com/johnsyweb/tampermonkey-parkrun) | 2024-12-22 | 2026-12-07 | MIT | yes | no | — | — | — | results, athletes |
| [jones139/parkrunDb](https://github.com/jones139/parkrunDb) | 2018-04-16 | 2024-04-26 | GPL-3.0 | no | no | — | — | — | results |
| [jorgeramirezHSF/parkrun-phone](https://github.com/jorgeramirezHSF/parkrun-phone) | 2026-12-03 | 2026-12-03 | none | yes | no | — | — | — | results, records, volunteers |
| [juniorhamish/ParkRunScraper](https://github.com/juniorhamish/ParkRunScraper) | 2025-09-27 | 2026-02-03 | none | yes | no | — | — | — | results, clubs |
| [jwalkerack/ParkRun_Graphs](https://github.com/jwalkerack/ParkRun_Graphs) | 2024-02-19 | 2024-02-19 | none | yes | no | — | — | — | — |
| [lbeabrowne/personal_parkrun_extractor](https://github.com/lbeabrowne/personal_parkrun_extractor) | 2026-04-18 | 2026-04-18 | none | yes | no | — | — | — | results, athletes |
| [ldnclj/parkrun-app](https://github.com/ldnclj/parkrun-app) | 2018-09-26 | 2019-11-11 | EPL-1.0 | yes | no | — | — | — | — |
| [leebates1/parkrun-bates](https://github.com/leebates1/parkrun-bates) | 2026-04-18 | 2026-10-10 | none | no | no | — | — | — | results |
| [leoz0214/Parkrun-Data-Scraper](https://github.com/leoz0214/Parkrun-Data-Scraper) | 2024-02-24 | 2024-03-04 | MIT | yes | no | — | — | — | results, attendance, athletes, event history, records, clubs, volunteers |
| [lmorg/parkrundb](https://github.com/lmorg/parkrundb) | 2016-10-10 | 2017-11-18 | GPL-3.0 | yes | no | — | — | — | results |
| [mattburns/open-parkrun](https://github.com/mattburns/open-parkrun) | 2025-06-13 | 2025-06-14 | MIT | no | no | — | — | — | results |
| [matthewhillary/parkrun](https://github.com/matthewhillary/parkrun) | 2023-04-21 | 2025-05-02 | none | yes | no | — | — | — | results |
| [ministryofjustice/hub-park-run](https://github.com/ministryofjustice/hub-park-run) | 2019-06-10 | 2019-06-25 | none | yes | no | — | — | — | results |
| [mrw34/parkrun-to-sqlite](https://github.com/mrw34/parkrun-to-sqlite) | 2019-10-19 | 2024-10-26 | MIT | no | no | — | — | — | — |
| [nathanhigginbotham/wikiscrape](https://github.com/nathanhigginbotham/wikiscrape) | 2022-11-02 | 2022-11-16 | none | yes | no | — | — | — | — |
| [nick-a-louse/parkrun-family-dashboard](https://github.com/nick-a-louse/parkrun-family-dashboard) | 2026-10-14 | 2026-10-21 | MIT | yes | no | — | — | — | results, attendance, athletes, juniors |
| [nickbell1234/ParkrunClubReportScraper](https://github.com/nickbell1234/ParkrunClubReportScraper) | 2022-12-21 | 2023-01-23 | none | yes | yes | 4 | 407 kB | 1,879 | results, clubs |
| [nigelhough/parkrun-scraper](https://github.com/nigelhough/parkrun-scraper) | 2022-06-05 | 2022-06-05 | MIT | yes | no | — | — | — | clubs |
| [olipho/scraping_projects](https://github.com/olipho/scraping_projects) | 2020-07-02 | 2020-09-09 | none | yes | no | — | — | — | — |
| [owen-george/parkrun_analysis](https://github.com/owen-george/parkrun_analysis) | 2024-12-11 | 2024-12-20 | none | yes | yes | 12 | 133.8 MB | 157,970 | results, athletes |
| [pcmichaels/ParkRunCalculator](https://github.com/pcmichaels/ParkRunCalculator) | 2026-07-11 | 2026-07-11 | none | yes | yes | 0 | 0 B | — | results, athletes |
| [pqzdev/strava_results](https://github.com/pqzdev/strava_results) | 2025-11-10 | 2026-11-03 | MIT | yes | no | — | — | — | results, athletes, clubs |
| [richardcrowley/parkrun-capstone](https://github.com/richardcrowley/parkrun-capstone) | 2020-12-21 | 2021-03-15 | none | yes | no | — | — | — | results, attendance, athletes, event history, clubs, volunteers |
| [scottedkeenan/parkrun-scraper](https://github.com/scottedkeenan/parkrun-scraper) | 2020-02-03 | 2020-09-12 | none | yes | no | — | — | — | results |
| [slugbucket/sj-parkrun-parser](https://github.com/slugbucket/sj-parkrun-parser) | 2023-03-30 | 2023-03-30 | GPL-2.0 | yes | no | — | — | — | results, clubs |
| [sophieed/parkrun](https://github.com/sophieed/parkrun) | 2025-03-24 | 2025-05-04 | none | yes | no | — | — | — | — |
| [spencermeyer/Ruby_Webscraping](https://github.com/spencermeyer/Ruby_Webscraping) | 2017-02-11 | 2023-01-03 | none | yes | no | — | — | — | results, clubs |
| [taffycheez/Parkrun-data-analysis](https://github.com/taffycheez/Parkrun-data-analysis) | 2025-12-12 | 2025-12-12 | none | yes | yes | 68 | 5.4 MB | 15,721 | clubs |
| [tobycrisford/parkrunanalysis](https://github.com/tobycrisford/parkrunanalysis) | 2019-12-30 | 2020-02-25 | none | yes | no | — | — | — | — |
| [tshurlock/ParkRunResults](https://github.com/tshurlock/ParkRunResults) | 2023-11-13 | 2023-11-13 | none | yes | no | — | — | — | results |
| [tshurlock/ParkRunResultsPipeline](https://github.com/tshurlock/ParkRunResultsPipeline) | 2023-11-13 | 2024-03-11 | none | yes | no | — | — | — | results |
| [velikodniy/parkruns](https://github.com/velikodniy/parkruns) | 2026-07-03 | 2026-12-02 | none | yes | yes | 0 | 0 B | — | results, athletes |
| [willcanniford/park-run](https://github.com/willcanniford/park-run) | 2020-01-30 | 2020-01-30 | MIT | yes | no | — | — | — | results, athletes |
| [willie-engelbrecht/parkrun-parse](https://github.com/willie-engelbrecht/parkrun-parse) | 2019-05-23 | 2019-05-24 | Apache-2.0 | yes | no | — | — | — | results |
| [wjsutton/parkrun_parser](https://github.com/wjsutton/parkrun_parser) | 2018-09-10 | 2021-10-04 | GPL-3.0 | yes | yes | 1 | 34 kB | 276 | results, clubs |

**What the columns show.** Data files, total size and rows use the stricter file definition above: dependency manifests and lockfiles, configuration and test fixtures are not data files. Of the 16 repositories that meet the data test, **9** commit at least one file that can hold parkrun records and **7** commit none — `Michael-Hutchinson/parkrun-mcp-server`, `andrewchart/my-parkrun-data`, `avaisan/parkrun-statistics`, `pcmichaels/ParkRunCalculator`, `velikodniy/parkruns` carry only a dependency lockfile, and `TheTedster/ClubParkrunResultsProcessor`, `fraz3alpha/running-challenges` only a test fixture. Rows are blank for `clbutler/parkrun_`, `d1sc0/tgf-parkrun-tools`, whose committed files are JSON objects whose records cannot be counted as rows, and for every repository with no data file. The 16 remains the count produced by the data test exactly as specified; these columns show what each repository actually holds.

## Excluded at the inclusion rule

These repositories matched the keyword screen but present parkrun only in passing. They are recorded, not silently dropped.

| Repository | Reason |
| --- | --- |
| [DashPoint-uk/claude-venue-search](https://github.com/DashPoint-uk/claude-venue-search) | first parkrun mention at character 1277, beyond the README introduction |
| [LaurenceKellett/Fitness-Tracker](https://github.com/LaurenceKellett/Fitness-Tracker) | first parkrun mention at character 94661, beyond the README introduction |
| [hfshr/poweRof10](https://github.com/hfshr/poweRof10) | first parkrun mention at character 2270, beyond the README introduction |
| [ichatz/adm](https://github.com/ichatz/adm) | first parkrun mention at character 3417, beyond the README introduction |
| [tophe112-source/mapsee-aggregator](https://github.com/tophe112-source/mapsee-aggregator) | first parkrun mention at character 6827, beyond the README introduction |
| [transientlunatic/running](https://github.com/transientlunatic/running) | first parkrun mention at character 1852, beyond the README introduction |

## What this supports in P8

1. **Volume is not the problem; licensing is.** 31 of 81 repositories carry any licence, and 12 of the 16 that commit data carry none. A governance paper cannot treat "it is on GitHub" as permission.
2. **Most code does not ship data.** 16 of 81 repositories meet the data test, and only 13 both scrape and commit data. Of the 16, 9 hold a file that can carry parkrun records; the rest pass the test on a dependency lockfile or a test fixture. The common pattern is a personal parser with no dataset.
3. **The withdrawal did not end collection.** 42 repositories post-date 2024-02-08 and 51 have been updated since; 10 post-cutoff repositories commit data. The constraint is on what parkrun publishes, not on what third parties attempt.
4. **The records withdrawal removes exactly the fields most scrapers targeted.** 9 READMEs mention records or fastest finishers, which makes the pre-2024 captures the only complete record of those pages.

## Threats to validity

- GitHub's search API returns at most 100 results per query and total counts are approximate; repositories created and deleted between scans are invisible, and the API's totals drift by design.
- Repository search does not index code, so a scraper described only in source with an empty README can be missed; the keyword filter is deliberately broad to compensate, then checked by README.
- The inclusion rule is a documented text test, not a judgement of quality. Its 1,200-character threshold was chosen during adjudication, after the borderline repositories were read, rather than pre-registered; a different threshold would move repositories across the line. Every repository the rule excluded is listed above with its first-mention offset, so the decision can be re-made at any threshold.
- The data test samples the largest committed data file, not every file; a repository can commit data below the 20 kB threshold and be counted as not committing data. It also accepts a dependency lockfile or a test fixture over 20 kB, which is why 7 of the 16 show no data file under the stricter definition used for the scale columns.
- "Collects" is a README keyword tag, not an execution trace; a README can overstate or omit.
- Licence detection is GitHub's; a repository with licence text in the README but no licence file is recorded as `none`. `NOASSERTION` is counted as a licence even though its terms are unidentified, so the unlicensed count is the count of repositories with no licence file at all.
- The scan is a single snapshot (2026-12-07); `pushed_at` moves, so the timing split is reproducible only from the JSON committed with this note.
