# parkrun census paper: rewrite brief (v3)

For: the coding/writing agent (DeepSeek) that produced "A multivariate analysis and model of Parkrun attendance, composition and the prediction of global participation" (current version) and "Samurai Run: what one year of archive captures can tell us about parkrun" (earlier version).
From: the author's review, 11 December 2026.
What this is: a complete set of instructions for one more pass. Do the phases in order. Each phase has acceptance checks. Do not start a phase until the previous one passes them.

The single biggest change in v2: the paper's backbone moves from sparse full-results pages (464 usable weeks, 0.03% of Saturdays) to event history pages. One capture of an event's history page lists every Saturday that event has ever held, with finishers, volunteers and the first male and female finisher and their times. That gives a near-complete attendance and winning-time series for every event, and makes the within-event weather question answerable.

## 0. Ground rules (read first, apply everywhere)

No simulated data in the paper. The earlier version's "Design sandbox" (course lab, the composite, "Where the network sits", deprivation gradient, survival curves, participation index, counterfactual machine) was built on a seeded simulation of 172 fictional events ("Common Downs · London", "Fern Downs · Sydney" and so on). Keep the visual designs and interactions. Rebuild them on real data only. If real data cannot fill a figure, drop it and record why in the figure manifest. Never fill gaps with simulated, imputed or placeholder values.

Every number in the text comes from code. Each number must come from a generated results.json via a template key. Run the numbers check in Phase 6.

Don't load the full dataset into your context. Work through scripts that print summaries (counts, coverage, describe(), the top 10 rows at most).

Be thorough about finding data. Crawl everything. You have so far been too conservative and have not known where to look.

Crawl every archived parkrun page for every event: every capture of every history, results, course and statistics page.

Pull every open source in section 4 for every event and every Saturday: the full census, weather, air, health, land cover, OSM and the rest. Not a sample.

Go through every row of the source audit in section 4. For each source, record in sources.csv: what was fetched, how many records, the date range, its licence, and any failure. Scale matters: aim for every event in the frame, not a sample.

How to fetch:

- Go as fast as each host allows, and back off automatically. Use adaptive concurrency per host (AIMD): start at 8 parallel requests, add 1 after every 50 clean responses, and halve on any HTTP 429, 503 or timeout. Honour Retry-After headers, back off exponentially with jitter, and never go below 1 request per 2 seconds after repeated 429s. Log the rate each host settled at.
- Cache every response on disk so nothing is fetched twice.
- Run jobs in parallel across hosts, so a slow host never holds up the others.
- Make every crawler resumable.
- Use bulk downloads instead of per-item requests wherever a source offers them: census tables, OxCGRT, Overture/Foursquare places, deprivation indices, DEM tiles, GTFS.

parkrun results and history pages: Internet Archive first. Get them from the Wayback Machine (CDX and replay), using every capture available, not just the nearest one. parkrun has not condoned scraping of its live site, and in late 2025 it contacted developers about changes to data access and data protection. So the paper should be able to say that all results data came from public archives and open sources.

Course routes: trace them from two sources. First, take the Google My Maps ID from the course page (archived or live; it is a single static page per event) and pull the route from the public Google My Maps KML export. Second, search OpenStreetMap for parkrun routes: many courses are mapped there as route relations or named ways (search for "parkrun" in the name, route, description or operator tags near each start). Use both wherever both exist (Phase 1c), and derive your own resampled geometry from them. Store and publish only the derived 10 m-resampled line and its metrics, never the raw KML file. That is a transformation of a factual route, not a copy of a file.

Event home and course pages (archived first, live as a fallback, one page per event): parse every descriptive section into structured fields. This includes start time, course description, getting there on foot / by public transport / by car / by bike, post-run coffee, facilities, accessibility notes and the event statistics block (Phase 1h). These are static descriptive pages about the event, not personal data.

Pages that list people (latest results, volunteer rosters/future roles, results history): take them from Wayback captures only, never from the live site. Use every capture. Each one is a dated snapshot, and many events have several.

Official full data: prepare a short data request to the parkrun Research Board (section 8). It covers what the archive can't give: complete results, volunteer rosters and sign-up timing. This runs in parallel and doesn't block anything.

Privacy.

- Never released: names or barcodes, in any file or figure.
- Clubs/groups are organisations, so they may be analysed and named at group level only (e.g. a club's share of an event's field, how many events a club's members appear at). Name a club only where the aggregate covers ≥ 10 distinct runners. Never use a club to describe or identify an individual.
- Within-event linking (repeat appearances, repeat winners): use salted hash keys of the name. Release only aggregates.
- Cross-event linking (e.g. "winners who also win elsewhere"): allowed only in aggregate, on salted keys, with an estimated name-collision rate (section 5.F). Report it as an upper bound. Never publish an individual's cross-event record. Run a disclosure check before any release.
- Small cells: suppress any aggregate cell with fewer than 10 people.
- Age grade is not an explanatory variable for finish time. It is calculated from time, age and sex. Use the age and sex composition of the field as controls. Age grade can only be an outcome.
- Within vs between. Label every result as a within-event comparison (same event, different Saturdays) or a between-event comparison (different events). Weather questions are within-event; course and place questions are between-event and confounded.

## 1. Audit summary of the current version

| Problem | Fix |
|---|---|
| About 17,200 words, 18 figures, 2 tables | Main text 6,000–7,500 words, 8 multi-panel main figures, 4 tables, rest in appendices and the interactive strip |
| Title promises "prediction of global participation"; the paper is an open-data argument built on 464 weeks | New title and framing (section 2) |
| Narrative centred on the archive's shortcomings | Archive diagnostics go into one coverage funnel and an appendix |
| Methods is one block of text | Use the template in Phase 6, with a pipeline diagram and a source table |
| Hypotheses mixed; one circular (age grade) | New RQs (section 3) |
| Event history pages read only for a "not-held" audit | They become the backbone dataset (Phase 1a) |
| 92 traced courses of 398; corner counts biased by vertex spacing; implausible outliers | Phase 1c rebuilds the course data with validation |
| Spearman triangle, ρ histogram and "flat comparisons" overlap | One effect grid (F5) |
| Pooled correlations shown as effects | Within/between decomposition throughout |

Keep from the current version:

- global map (Fig 1)
- weather lab (Fig 15)
- course lab (Fig 16, rebuilt)
- model panel (Fig 17, recast as the simulator)
- limitations section (shortened)
- reproducibility and ethics statements

Keep from the earlier version (designs only, real data):

- course lab layout
- the composite course score
- course demand vs finish time
- "Hardest eight"
- world map coloured by course score
- age × sex heatmap
- variance share figure
- minimum detectable effect curve
- deprivation gradient
- counterfactual machine
- variable dictionary with provenance chips
- the weather chapter's response curves

Drop:

- "Does geometry buy you time?" as a separate figure (merge it into the course demand figure)
- activity volume in finisher-hours (Fig 13)
- captured weeks by month as a main figure
- name-linked tourist lines (Fig 10)

## 2. Framing

Working title: A census of parkrun: how weather, light, terrain and place shape who turns up and how fast they run

Problem statement: parkrun runs a standardised, free 5 km at thousands of sites every Saturday, making it the largest repeated natural experiment in everyday physical activity. Distance and format are fixed; weather, daylight, terrain and the surrounding community vary. Nobody has mapped, across the whole network, how these uncontrollable conditions relate to attendance, performance and who turns up, because parkrun publishes results one page at a time and not as an open table.

Aim: build the most complete open, de-identified parkrun panel that public archives and open data allow, and use it to measure how uncontrollable conditions shape attendance, performance and participation.

Objectives:

1. Build and validate the panel: event history series, sampled full results, weather, light, course geometry, place, network structure.
2. Publish an open global atlas of parkrun courses.
3. Estimate within-event effects of weather and light on attendance, cancellations and winning times.
4. Estimate between-event associations of terrain and place with attendance, performance and composition.
5. Describe the network's dynamics: growth, cannibalisation by new neighbours, COVID shutdown and recovery, and how concentrated winning is.
6. Quantify each factor family's share of the variation, and what data a definitive answer would need.
7. Profile every event against open data on its place (census, health, income, safety, green space, transport, climate, altitude) and explore which characteristics predict attendance, participation and speed (exploratory).
8. Release data, code and an interactive explorer.

The open-data argument moves to the Discussion (about 400 words).

## 3. Research questions and hypotheses

Write these in §1.4 and save them as prereg.md (timestamped, ideally also registered on OSF) before Phase 4 runs. Give each one a direction, an estimand and a test.

Core (main text):

| # | Question | Hypothesis | Level | Main data |
|---|---|---|---|---|
| RQ1 | Does weather keep people home? | Finishers fall when it is colder, wetter, windier or hotter than the event's own norm for that time of year | Within | Event history series × ERA5 |
| RQ2 | What weather cancels parkrun? | Cancellation probability rises sharply with snow, ice (sub-zero with prior precipitation), high wind and extreme heat | Within | Missing Saturdays in history × ERA5 |
| RQ3 | Does weather change speed? | Winning times (men and women) and median times rise with apparent temperature above about 12–15 °C and with wind; U-shaped in temperature | Within | History (winners) + sampled results (median) |
| RQ4 | Does terrain cost time? | Median and winning times rise with climb/km and corners/km, after adjusting for composition and field size | Between | Courses × results |
| RQ5 | Do light and season matter? | New Year peak and mid-winter trough, stronger at higher latitude; the Saturday after a clock change shifts attendance (regression discontinuity) | Within + between | History series |
| RQ6 | Who turns up, and where? | Within each country, events in more deprived areas have smaller fields and lower female and first-timer shares | Between | Results × deprivation |
| RQ7 | What matters most? | Composition explains more of median time than all uncontrollable factors combined; between-event differences dominate within-event ones | Both | All |

Network dynamics (main text if the data supports it, otherwise an appendix):

| # | Question | Hypothesis | Design |
|---|---|---|---|
| RQ8 | Do new events cannibalise neighbours? | Attendance at an existing event falls after a new event opens within 5–10 km, more so the closer it is | Staggered difference-in-differences / event study |
| RQ9 | How did parkrun recover from COVID? | Recovery to pre-pandemic attendance was slower in more deprived areas and in countries with later restarts | Recovery curves per event, against OxCGRT stringency |
| RQ10 | How concentrated is winning? | A small number of runners take most first finishes at a typical event; concentration falls with field size; a minority of winners also win at other events | History (first finishers), salted keys |
| RQ11 | Is parkrun getting slower? | Median and winning times drift up over the years as participation broadens, and the sex gap in winning times varies by country | History + results, 2004–2026 |

Exploratory (clearly labelled, one Results subsection plus an appendix):

| # | Question | Approach |
|---|---|---|
| RQ12 | Across everything we can measure about a place (its people, health, income, safety, green space, transport, climate, altitude, sport scene, course), which characteristics best predict a parkrun's attendance, who it attracts, and how fast it runs? Does parkrun reach the least active areas? | "Variable soup" (Phase 4.13): spatially cross-validated gradient boosting + SHAP, with variable clustering, bootstrap stability and held-out confirmation. Hypothesis-generating only. Pre-state and report these named checks whatever their result: (a) area physical inactivity and obesity (S22) vs finishers per capita; (b) altitude (S28) vs winning time; (c) coffee: café distance and whether it is open by finish time (S37) vs finishers, returning-runner share and volunteers; (d) a playground nearby vs share under 11; (e) a university nearby vs first-timer share and a summer dip; (f) transit departures before the start vs finishers per capita in low car-ownership areas; (g) beach or sand courses vs heat sensitivity; (h) crime rate vs female share. |

Multiplicity: Benjamini–Hochberg across all tests within a family of questions. Report effect sizes with 95% CIs from a cluster bootstrap by event. Never report p-values alone.

## 4. Data source audit: where to get more data

Work through every row. Record each source's outcome in sources.csv.

| # | Source | What it gives | How | Priority |
|---|---|---|---|---|
| S1 | Event history pages (/{event}/results/eventhistory/) via Wayback | Every Saturday for that event: event number, date, finishers, volunteers, first male and female finisher (name, time) | Latest good capture per event (one capture covers the whole history), plus older captures to fill gaps and cross-check | Highest |
| S2 | Full results pages via Wayback | Per-runner rows: position, time, age category, age grade, sex, first-timer, PB | Every capture for every event, not just one per week; deduplicate by event × date | High |
| S3 | Pre-2024 statistics pages via Wayback (course records, most first finishes, age category records, sub-17/sub-20, fastest 500) | Official repeat-winner tallies and records per event (parkrun removed these pages in 2024) | Captures before removal | High (for RQ10, RQ11) |
| S4 | images.parkrun.com/events.json (live and archived copies) | Official event list: ID, name, coordinates, country, series (5k/junior) | Current copy; plus every archived copy to date launches and closures | High |
| S5 | Course pages (live or archived) → Google My Maps ID → KML export | Course routes, start/finish markers, course description text (surface, laps, terrain) | Phase 1c | High |
| S6 | OpenStreetMap (Overpass) | Park polygon and area, path surface tags along the route, distance to nearest rail/bus stop, car parks, cafés, toilets, tree cover; parkrun-tagged routes as a fallback | Query within 1–2 km of each start | High |
| S7 | Copernicus GLO-30 DEM (OpenTopoData or direct tiles) | Elevation along each route | Phase 1c | High |
| S8 | ERA5 via Open-Meteo archive | Hourly weather for every Saturday in every event's history (not just results weeks): temperature, apparent temperature, humidity, dew point, precipitation, snowfall, snow depth, wind and gusts, cloud, radiation | Batch by coordinate; one request covers many years | Highest |
| S9 | Open-Meteo Air Quality (CAMS) | PM2.5, ozone; pollen for Europe | Same batching, from 2013 or where available | Medium |
| S10 | Meteostat station data | Station observations to validate ERA5 at a sample of events | 50 events with a station within 10 km | Medium |
| S11 | Solar geometry (computed) and the tz database | Sunrise, sun elevation at start, daylight-saving dates | Computed locally | High |
| S12 | Deprivation indices: IMD (England), WIMD, SIMD, NIMDM, SEIFA (AU), NZDep, Pobal (IE), US ADI or ACS income, SA ward census | Area deprivation of the start location, converted to within-country deciles | Official downloads; spatial join | High |
| S13 | Census small-area tables (same agencies) | Age structure, ethnicity, car ownership where available | Spatial join | Medium |
| S14 | GHS-POP / WorldPop; GHS-SMOD | Population within 2, 5 and 10 km; urban/rural class | Raster sampling | High |
| S15 | Public holidays (holidays package); school term dates where published (UK councils, AU states) | Calendar controls | Library and official pages | Medium |
| S16 | Oxford COVID-19 Government Response Tracker (OxCGRT, GitHub) | Daily stringency by country/region | Download | Medium (RQ9) |
| S17 | parkrun news and blog pages via Wayback | Official restart dates per country after COVID; course changes; temporary courses | Search captures | Medium |
| S18 | Existing open projects: e.g. flopp/parkrun-map (extracts Google Maps IDs and tracks), flopp/go-parkrunparser (event history parser), Kaggle and Zenodo parkrun datasets, University of Sheffield ORDA parkrun data (Schneider & Smith) | Parsers, cross-checks, possibly ready-made tracks or history | Read licences; reuse code where licences allow; use as cross-validation | High (saves time) |
| S19 | Published parkrun totals (annual reports, Wikipedia milestones, press releases) | Ground truth for validation: total finishers per year, number of events per year | Manual table with sources | High (validation) |
| S20 | Google Trends (optional) | Weekly search interest in "parkrun" by country | API wrapper | Low |

Complementary public data (the "variable soup"). These describe the place, its people and its environment rather than the run. Join each one to the event start (point), the small area containing it, or a 2/5/10 km catchment. Use whatever exists per country, and record gaps in sources.csv. Area-level only: never join anything to individuals.

| # | Family | Source (by country where relevant) | Variables | Priority |
|---|---|---|---|---|
| S21 | Census snapshot of the start's small area | ONS/NOMIS Census 2021 (E&W, by LSOA/OA), Scotland's Census 2022, NISRA 2021, ABS Census 2021 (SA1/SA2), Stats NZ 2023, CSO Ireland 2022 (small areas), US ACS 5-year (tract), Stats SA 2022, plus equivalents for other countries where open | Median age, % 65+, % under 16, household size, % single-person households, ethnicity/birthplace shares, % no car, % commuting on foot or by bike, % degree-educated, employment rate, % self-reported good/bad health, % with a limiting disability, tenure (owner/renter) | High |
| S22 | Area health and activity | England: OHID Fingertips API (physical inactivity, obesity, life expectancy, Active Lives by local authority); Scotland: ScotPHO; Australia: PHIDU Social Health Atlas; US: CDC PLACES (tract obesity, physical inactivity, diabetes); NZ: Health Survey regional | % physically inactive, % obese, life expectancy, diabetes prevalence | High: lets the paper ask "does parkrun reach the places that need it?" |
| S23 | Income and economy | UK: ONS small-area income estimates (MSOA), HM Land Registry price-paid (median house price by postcode sector); AU: ABS personal income (SA2); US: ACS median household income; World Bank GDP per capita and Gini (country level) | Median income, median house price, unemployment, country GDP/capita | High |
| S24 | Safety | UK: police.uk open street-level crime (LSOA, monthly); US: city open-data portals where available; others country-level | Crime rate per 1,000 residents by category around the start | Medium (test against female share) |
| S25 | Green and blue space | OS Open Greenspace (GB); ESA WorldCover 10 m land cover (global); Copernicus Urban Atlas (EU cities); OSM water bodies and coastline | Green-space share within 1 km, park area, tree cover %, distance to coast or water, "beach / river / woodland / urban park" setting | High |
| S26 | Seasonal greenness | MODIS or Sentinel-2 NDVI (e.g. via Google Earth Engine export or the NASA AppEEARS API) | NDVI at the park in the week of each run (leafy vs bare) | Low (exploratory) |
| S27 | Climate normals and zone | WorldClim 2.1 normals; Köppen–Geiger 1 km map (Beck et al.) | Mean annual temperature, rainfall, climate zone. Lets "a 25 °C day" be judged against what is normal locally | High |
| S28 | Altitude | GLO-30 at the start | Start elevation (e.g. Johannesburg and Pretoria events at about 1,300–1,800 m) for an altitude effect on winning times, with a strong physiological prior | High |
| S29 | UV and radiation | Open-Meteo (UV index, shortwave radiation) | UV and sunshine at the start | Medium |
| S30 | Night lights | NASA VIIRS Black Marble annual composites | Radiance around the start: a global proxy for urbanity and economic activity where census data is weak | Medium |
| S31 | Access and transport | GTFS feeds (Mobility Database / Transitland); OSM | Public-transport departures before 9 am within 800 m, distance to rail station, car parks, cycle-path density, walkability proxy (intersection density) | High |
| S32 | Local sport supply | OSM leisure=fitness_centre, sport=running, athletics tracks; England Athletics and Athletics Australia club finders where public | Clubs, gyms and tracks within 5 km (does a strong club scene make winners faster or fields bigger?) | Medium |
| S33 | Competing events | Public race calendars (e.g. major marathon dates; World Athletics calendar); national championships | Flag Saturdays the day before or the week before major marathons nearby (taper and absent fast runners → winning times) | Low (fun) |
| S34 | Mobility | Google COVID-19 Community Mobility Reports (archived, 2020–22, "parks" category) | Park visits vs baseline by region (for RQ9) | Medium |
| S35 | Course-page text features | Course description text (S5) | Dogs allowed, buggy-friendly, wheelchair-accessible notes, café on site, toilets, parking, "hilly", "muddy", "flat and fast" self-descriptions (keyword flags, hand-checked) | High (cheap) |
| S37 | Coffee | Use the sources in this order, and record which one supplied each event's café: 1. The event page's "post-run coffee" section. It names the café the event uses, and is the ground truth for "where people actually go". 2. OpenStreetMap amenity=cafe, with its opening_hours tag parsed by an opening_hours parser. 3. Overture Maps Places (open, CDLA licence, bulk Parquet download) and Foursquare Open Source Places (Apache 2.0, bulk download). These are open global POI datasets with far more cafés than OSM, and some list hours. Match the named café from step 1 by name and location. 4. Optional, only if the author supplies an API key: the official Google Places API, used within its terms (store place_id and the derived values; don't bulk-copy Google data). Never scrape Google Maps pages. | Café named on the event page (y/n); its distance from the start and from the finish; nearest café of any kind and cafés within 250 m and 500 m; café inside the park (y/n); open by the typical finish time (start + 30, 45 and 60 min on a Saturday) where hours are known. Report hours coverage by source, and hand-check 30 events | High: the author's question |
| S40 | Event page "getting there" text | Event home and course pages (rule 4) | Keyword flags and extracted values: on foot, public transport (named stations/stops and lines), car (parking named, paid/free), bike (racks); accessibility notes; facilities (toilets, baby change, lockers); dogs and buggies policy. Cross-check the transport mentions against GTFS and OSM (S31). Does the event's own advice match the real transport supply? | Medium |
| S41 | Start time | Event page (start time field or text), archived over time | The local start time per event and date: changes over time, seasonal start-time switches, and differences by country or state. Never assume a national default; build the defaults table from the parsed data and report the exceptions. Feeds sunrise-to-start (S11) | High |
| S42 | Event statistics block (event page footer, current and archived) | The event's own summary statistics: total events, total finishers, total distinct finishers, total volunteers, average finishers per event, average finish time, PBs, groups/clubs, and whatever else the block shows in each capture | Validation ground truth (Phase 1h), plus a dated time series per event where several captures exist | High |
| S43 | Volunteer rosters / future roles (Wayback captures only) | Roles listed for upcoming weeks, with filled vs unfilled roles at the capture date | Number of roles per event, fill rate by weeks ahead, roles hardest to fill, roster depth vs field size. Repeat volunteers by salted key, aggregate only. Expect sparse coverage; report it honestly, and treat it as an appendix snapshot unless it is plentiful | Low–Medium |
| S44 | Latest-results and past-events snapshots (Wayback captures) | The most recent capture of each event's latest results and history pages | A dated cross-section of the whole network on one recent Saturday (where captures cluster), checked against the history backbone | Medium |
| S38 | Family and dog amenities | OSM leisure=playground, leisure=dog_park, amenity=toilets, amenity=parking, amenity=drinking_water; course-page text (dogs, buggies) | Playground within 250 m (families → share under 11), dog park or dogs allowed, toilets, parking spaces | Medium |
| S39 | Institutions nearby | OSM amenity=university, amenity=hospital, amenity=doctors; list of RCGP "parkrun practices" if published | University within 2 km (student turnover: first-timer share, summer dips in term-time towns); GP/hospital proximity | Medium |
| S36 | Country context | WHO Global Health Observatory (adult physical inactivity), World Bank (urbanisation, GDP), parkrun launch year per country | Country-level covariates for between-country comparisons | Medium |

Before using any source, check its licence and record it. All of the above are published as open data or under permissive licences, but terms vary (e.g. Google Earth Engine, GTFS feeds).

Phase 1 acceptance check for this section: sources.csv has a row for S1–S44 with status fetched, partial, not available or skipped (reason).

## 5. Phases

### Phase 1: Build the data

#### 1a. Event history backbone (S1, S4)

- Build the event list from every archived copy of events.json and the current one. Record first-seen and last-seen dates per event to date launches and closures.
- For each event, fetch the event history page. Use the newest good capture; if it is truncated or missing, merge older captures.
- Parse each row: event number, date, finishers, volunteers, first male (name → salted key, time), first female (name → salted key, time).
- Gaps: a Saturday with no row between an event's first and last run is a candidate cancellation. Separate:
  - a regular Saturday missing → cancelled or not held
  - Christmas Day / New Year's Day runs (extra rows on non-Saturdays) → flag as special
  - the COVID suspension window per country → its own flag
- Validate: check the event number sequence for continuity; compare summed finishers per country-year against published totals (S19) and report the ratio.
- Output history.parquet: one row per event × date.

#### 1b. Full results (S2)

- Re-crawl with every capture, not one per week.
- Use two independent parsers (DOM and text regex); keep a week only when both agree on finisher count and median.
- Cross-check each week's finishers and first finishers against history.parquet.
- Output results_weeks.parquet (aggregates per week) and keep the de-identified row-level file internal.

#### 1c. Course geometry (S5, S6, S7)

For every event, get routes from both sources in parallel:

(a) Google My Maps: take the course page (archived captures first, then live), extract the mid, and fetch the KML export.
(b) OpenStreetMap: run an Overpass query within 2 km of the start for relation[route] or way objects whose name, description or operator contains "parkrun" (any case). Also check the relation's member ways.

Where both sources exist, compare them: take the Hausdorff distance and the length difference after resampling. If they agree within 30 m and 3%, mark the course cross_validated. If they disagree, keep the one that passes validation and is closer to the course description, and log the disagreement. Report how many courses came from Google only, OSM only, or both. Courses with both are the gold-standard subset for measurement-validity checks.

Parse every LineString. Read the lap count from the course description (regex: "laps", "x2", "twice", "two/three laps").

Validation rules. A course passes if all of these hold:

- drawn length × laps is between 4.5 and 5.5 km
- the start/finish is within 300 m of the event coordinate
- after resampling, no gap between points exceeds 50 m

Record the failing rule for each course that doesn't pass.

Resample to 10 m before measuring anything.

Corners: a heading change > 45° within 30 m after a 3-point smooth. Sensitivity checks at 30° and 60°.

Elevation: GLO-30 at every 10 m point. Smooth over 50 m and apply a 2 m hysteresis filter. Report total climb, climb/km, max 100 m gradient, and the profile array.

Surface: OSM surface tags along the line (share by length), plus a keyword classifier on the description text. Hand-check 30 and report agreement.

Sanity review: climb/km > 25, corners/km > 12, or length outside 4.8–5.2 km → manual review list with a decision.

Course changes: compare routes across captures. If a route changed, version it with dates, and join results to the course version in force on that day.

Output courses.parquet with route_source (google, osm, both), cross_validated (y/n) and course_status (ok, no_page, no_map, kml_failed, failed_length, failed_location, manual_exclude) and all metrics. Publish only the derived geometry.

#### 1d. Weather and light for every Saturday (S8–S11)

- Join ERA5 to every event × date in history.parquet, not just results weeks. Use the race window (start hour ±1 h local) and the 24 h before. This is the main power gain.
- Add apparent temperature, wet-bulb, gusts, 7-day antecedent rain, snow depth, PM2.5 and pollen where available.
- Compute sunrise, sun elevation at start, minutes from sunrise to start, and DST flags.
- Validate ERA5 against Meteostat at 50 events and report the bias and correlation.

#### 1e. Place and network (S6, S12–S14)

- Within-country deprivation decile, population within 2/5/10 km, urban class, park area, transit distance, café presence.
- Network: for each event and date, the number of other active events within 5, 10 and 20 km, the distance to the nearest one, and the date a new neighbour opened. Use the launch dates from 1a.

#### 1f. Winners (S1, S3)

- From the history pages: per event, the salted first-finisher keys by sex, with times.
- From the pre-2024 "most first finishes" pages: the official counts, used to validate the salted-key tallies.
- Name collision estimate: for cross-event matching, estimate the collision rate from name frequency (count of distinct keys per name across the whole results corpus, or surname frequency tables). Report cross-event repeat winners as an upper bound, with a sensitivity analysis restricted to names that appear only once in the frame.

#### 1g. COVID (S16, S17)

Restart dates per country/region, OxCGRT stringency, pre-pandemic baseline attendance per event (2019 same-season mean).

#### 1h. Validate the sample against each event's own statistics (S42)

For every event with an archived statistics block, compare the parkrun figures with our reconstruction from the history backbone and the sampled results, as of the same date as the capture.

Counts that should match exactly (total events, total finishers, total volunteers): sum history.parquet up to the capture date and report the ratio ours / theirs per event. A ratio of 1.00 means complete. Plot the distribution of ratios, and list events below 0.95 with the likely reason (missing captures, course or name changes).

Averages from our samples (average finish time, average finishers per event, PB share): don't rely on "not significantly different", because a non-significant test is not evidence of agreement. Use:

- Bland–Altman across events: mean bias and 95% limits of agreement for each statistic
- equivalence tests (TOST) with margins stated in advance, e.g. ±30 s for average finish time and ±5% for average finishers
- the share of events whose value falls inside our sample's 95% CI

Report all three.

Groups/clubs: compare our count of distinct clubs with theirs.

Put the results in a validation table (Appendix D) and a Bland–Altman panel. Summarise them in one paragraph of Methods ("Technical validation").

#### 1i. Data-quality and "trivia" checks

- Stopwatch check: the distribution of finish-time seconds (00–59) per event. It should be roughly uniform; heaping at :00 or :30 signals manual timing or rounding, which flags weeks for a sensitivity analysis. Present it in passing as the "stopwatch bingo" check runners know.
- Event-name letters and geography: distributions of event initial letters and extreme points by country. These are fun context for the site only (the alphabet and compass challenges runners pursue), not for the paper.

#### 1j. Groups and tourism (aggregate)

- Club-level travel survey: for each club with ≥ 10 distinct runners, the number of distinct events its members appear at, the median distance from the club's modal event, and the share of appearances away from home. Show as a network map of club-to-event links (edges weighted by appearances, only edges ≥ 10).
- Tourist share per event: among an event's first-timers in a sampled week, the share whose total parkrun count is above 1 (i.e. visitors with history elsewhere), using the run-count column on results pages. Analyse it by season, around launches ("launch tourism") and at holiday destinations.

These replace the individual name-linked tourist analysis entirely.

Phase 1 acceptance checks (phase1_report.md):

- Coverage funnel: frame → history captured → results captured → weather joined → course ok → place joined, per country.
- History completeness: share of each event's Saturdays recovered.
- Validation ratios: history totals vs published totals; parser agreement; ERA5 vs station; course status counts; surface hand-check agreement.
- Privacy scan: no names, clubs or barcodes in any output.

### Phase 2: Variable audit

Build variables.csv with these columns:

name, label, family, role, unit, level (event / event-date / runner), source (S#), coverage_n_dates, coverage_n_events, coverage_pct, in_models, reason_if_excluded

Families: Attendance, Performance, Composition, Weather, Air, Light & calendar, Climate & altitude, Course, Course text, Green & blue space, People (census), Health, Economy, Safety, Access, Sport supply, Network, Country, Event.

Roles:

- outcome: finishers, volunteers, cancellation, winning times M/F, median, p10/p90, female share, first-timer share, PB share, age shares
- uncontrollable
- composition control
- grouping

Remove near-duplicates (r > 0.9 within a family) and list what was dropped. This table becomes F3 and Appendix A.

### Phase 3: Descriptives and validation

Produce the following:

- Distributions of every outcome.
- Country profiles.
- Network growth by year.
- The attendance trend, 2004–2026.
- Validation plots against published totals.

### Phase 4: Analysis

1. Variance decomposition (RQ7): a null mixed model with country, event and date levels, for log finishers, winning times and median time.
2. Within/between (Mundlak) models (RQ1, RQ3), for every outcome × uncontrollable factor: y_it = β_W (x_it − x̄_i,season) + β_B x̄_i + season + year + holidays + u_country + u_event + ε. Centre weather on each event's own mean for that time of year (month or a seasonal spline), so that the within-event effect isn't just summer versus winter. Standardise all inputs; run single-factor and full models. Fit temperature as a spline (natural cubic, 4 df) and plot the curve. Add a lagged term for the previous Saturday's weather, and for forecast-like conditions (24 h before), to test whether people decide the night before.
3. Cancellations (RQ2): logistic or complementary log-log model of a cancelled Saturday on weather extremes, with event random effects. Report the weather thresholds where the probability crosses 5% and 20%.
4. Course models (RQ4): median and winning times ~ climb/km + corners/km + surface + laps + composition + log field + country.
5. Light (RQ5): seasonal amplitude by latitude band; regression discontinuity on the Saturdays either side of each DST change (attendance and winning times, bandwidth ±3 weeks, controls for trend); New Year surge and its decay half-life.
6. Place (RQ6): outcomes ~ deprivation decile + density + urban class + transit distance + country fixed effects.
7. Cannibalisation (RQ8): staggered DiD (Callaway–Sant'Anna or Sun–Abraham). Treatment is a new event opening within d km; outcome is log finishers. Event-study plot from 26 weeks before to 104 weeks after; d = 5, 10, 20 km.
8. COVID recovery (RQ9): attendance relative to the 2019 same-season baseline, per event from restart; time to 80% and 100%. Model the time to recovery on deprivation, country and stringency.

Keep every event; exclude nothing up front. Flag each event with:

- pre_covid_saturdays: the number of runs before suspension, possibly 0
- launch_cohort: pre-COVID, launched during suspension, or launched after restart
- country_restart_date

Then run the analysis on everyone, and repeat it within each cohort and with alternative baselines (e.g. ≥ 1, ≥ 13 and ≥ 26 pre-COVID Saturdays). Report all versions side by side so the reader sees how much the choice matters.

Events with no pre-COVID baseline can't have a "recovery". For those, report their post-restart growth curve and compare it with pre-COVID launches over their own first 104 weeks. This answers "do new events grow differently after COVID?"

In Limitations, say plainly that some countries' networks (e.g. much of the Netherlands) launched around or after the restart, so recovery estimates rest on fewer events there. Give the share of events per country in each cohort, and how this limits cross-country comparison. Mark country estimates resting on fewer than 10 events as low-precision rather than dropping them.

9. Winning concentration (RQ10): per event, the share of first finishes taken by the top 1 and top 5 keys, the HHI, and the longest streak, all vs field size and event age. Cross-event winners as an upper bound with a collision sensitivity check. Also model winning time vs field size, where order statistics predict faster winners in bigger fields.
10. Long-run trends (RQ11): median and winning times by year, adjusted for event fixed effects, plus the sex gap in winning time by country.
11. Partial R² by family with bootstrap CIs.
12. Power curve: minimum detectable within-event effect vs number of event-dates, for results-based outcomes (median) and history-based ones (finishers, winners).
13. Variable soup: exploratory, hypothesis-generating (RQ12, section 3). Use every variable from S1–S36 that passes the coverage threshold (≥ 30% of events in the analysis set).
    - Unit: the event (between-event means of each outcome), plus the event-date for time-varying variables.
    - Outcomes: mean finishers per 1,000 catchment residents (5 km), female share, first-timer share, mean winning time M/F, adjusted median time, COVID recovery time.
    - Hold-outs: before fitting anything, hold out 20% of events, chosen by spatial blocks (e.g. 50 km grid cells), so nearby events can't leak between train and test. Also hold out the last two years for time-varying models.
    - Collinearity: cluster variables by absolute Spearman correlation (hierarchical, cut at 0.7). Report importance per cluster as well as per variable, so collinear proxies such as income, house price and deprivation don't split the credit or hide each other.
    - Models: gradient boosting with grouped spatial CV, SHAP values for importance and direction, and partial dependence for the top 10. Also fit an elastic-net linear model on standardised inputs as a transparent cross-check.
    - Stability: refit on 200 bootstrap resamples of events and report how often each variable or cluster ranks in the top 10. Only clusters that are stable (in the top 10 in ≥ 70% of resamples) and confirmed on the held-out events get mentioned in the main text, framed as hypotheses for future work.
    - Guardrails: this analysis is labelled exploratory everywhere. It never changes the confirmatory RQ1–RQ11 results. Every area-level finding carries the ecological-inference caveat once, in Limitations.
14. Prediction models for the simulator: gradient boosting and a linear model on the history panel with grouped CV by event. Report the benchmark in an appendix. The model's job is the interactive simulator, not a headline.

### Phase 5: Figures and interactives

Use one style throughout: the earlier version's typography and palette, one accent colour for "significant / captured" and grey for the rest. Each figure title is the question it answers. Captions are ≤ 60 words and end with n and the level (within/between). Every interactive also exports a static PNG/SVG.

Main figures:

| # | Title (question) | Form | Source design |
|---|---|---|---|
| F1 | How did parkrun spread across the world? | Animated network map 2004–2026 (play/scrub): events appear at launch and fade at closure, radius = mean finishers that year; static version = final map with launch year as colour | Current Fig 1 + new |
| F2 | How much of parkrun can open sources see? | Coverage funnel / Sankey by country (history, results, weather, course, place) | New |
| F3 | What do we measure? | Variable atlas: variables by family, coverage bars, role and provenance chips | Old variable dictionary |
| F4 | Where does the variation live? | Stacked variance shares (country / event / date) for finishers, winning time, median | Old Fig 5 |
| F5 | What moves attendance and speed? | Centrepiece effect grid: rows = factors grouped by family; columns = outcomes (finishers, cancellation, winning M, winning F, median, female share, first-timer share); cell colour = standardised effect; ring = BH-significant; toggle within/between; click a cell to see its scatter and fit | Replaces current Figs 6, 7, 12, 14, 18 |
| F6 | Does the weather keep people home, or slow them down? | Weather lab: spline response curves of within-event finishers and winning time against apparent temperature, rain, wind and humidity, with CI bands and rug plots; inset of the cancellation probability curve | Current Fig 15 + old weather chapter |
| F7 | When do people run? | Season and light: attendance by hemisphere-normalised week, one line per latitude band; New Year surge and decay; DST discontinuity panel | New |
| F8 | How hard is each course? | Course lab (interactive): any validated course, with line on a basemap, elevation profile, corners marked, surface strip, metrics, composite score and percentile; filters | Old course lab design + real data |
| F9 | Where are the hard courses, and do they cost time? | Panel a: world map coloured by composite score. Panel b: score vs adjusted median and winning time (partial residuals). Panel c: "Hardest eight / easiest eight" profile small multiples | Old composite, demand-vs-time, hardest eight, network map |
| F10 | Who turns up, and where? | Deprivation gradient: finishers, female share and first-timer share by within-country decile, one line per country, pooled line bold | Old deprivation gradient (real) |
| F11 | What happens when a new parkrun opens next door? | Event-study plot of neighbour attendance before and after opening, one line per distance band | New |
| F12 | What would this Saturday look like? | Saturday simulator (see below) | Old counterfactual machine + current Fig 17 |

Combine simple, related plots into multi-panel figures. The F1–F12 table above lists the content. In the paper, combine it into 8 numbered main figures with lettered panels (a, b, c…). Keep panel styling, axes and colour scales consistent within each figure, and use one caption per figure that describes each panel in a sentence. Move the interactive versions to a separate "Interactive" strip on the site (Interactive 1–10), referenced from the relevant figure.

| Main figure | Panels | Built from |
|---|---|---|
| Figure 1. The network and what open data can see | a: static world map coloured by launch year (animated on the site); b: coverage funnel by country; c: events and finishers per year, 2004–2026 | F1, F2, Phase 3 growth |
| Figure 2. What we measure, and where the variation lives | a: variable atlas (coverage by family); b: variance shares (country / event / date) for finishers, winning time and median | F3, F4 |
| Figure 3. What moves attendance and speed | The effect grid on its own: it's the centrepiece and needs the full width | F5 |
| Figure 4. Weather | a–d: within-event response curves for temperature, rain, wind and humidity (finishers on the left axis, winning time on the right, or as paired rows); e: cancellation probability vs the extremes | F6 |
| Figure 5. Season and light | a: seasonal attendance by latitude band; b: New Year surge and decay; c: discontinuity at the clock change | F7 |
| Figure 6. Courses | a: world map of course difficulty; b: difficulty vs adjusted median and winning time; c: hardest and easiest eight elevation profiles | F8 (static), F9 |
| Figure 7. Place and people | a: deprivation gradient; b: physical inactivity vs finishers per capita; c: age × sex median heatmap; d: top variable-soup clusters (SHAP), marked exploratory | F10, S12, S2, S10 |
| Figure 8. Network dynamics | a: new-neighbour event study; b: COVID recovery and the post-restart launch cohort; c: winning concentration; d: long-run trend in median and winning times | F11, S3, S4, S5 |

Interactive strip: Saturday simulator, event explorer, course lab with course-equivalent calculator, network time-lapse, weather response explorer, cannibalisation explorer, COVID race, winners board, variable soup explorer, event profile card.

Tables (main text, 4 at most):

| Table | Content |
|---|---|
| Table 1. Data sources | Source, what it gives, level (event / date / area), coverage (events, dates, % of frame), period, licence. Built from sources.csv; group the S-rows by family so it fits on one page, with the full list in Appendix G |
| Table 2. Sample characteristics by country | Events, event-dates, years covered, median finishers (IQR), median winning time M/F, median of weekly median times, % of Saturdays recovered, % of courses validated, median deprivation decile. One row per country with ≥10 events, plus a total row. This is the standard "Table 1" reviewers expect |
| Table 3. Hypotheses and outcomes | RQ, hypothesis, estimand, effect (95% CI), n, within/between, verdict (supported / not supported / inconclusive). One row per RQ1–RQ11; RQ12 as exploratory notes. Also the one-page summary of the paper |
| Table 4. Main model results | Standardised within- and between-event coefficients for the full models (finishers, winning time M/F, median), with CIs and BH-adjusted q. Full tables in Appendix C |

Each table is built from the same results.json as the text, and checked by the numbers check.

Supporting figures (Discussion or appendix):

- S1: power curve
- S2: age × sex median heatmap
- S3: COVID recovery race (lines per country; toggle by deprivation tercile)
- S4: winning concentration (histogram of top-winner share; streak lengths; winning time vs field size)
- S5: long-run trend in median and winning times, and the sex gap by country
- S6: ERA5 vs station validation
- S7: country profiles
- S8: archive diagnostics
- S9: model benchmark
- S10: "What a place predicts": SHAP beeswarm for the top variable clusters, coloured by family, with bootstrap stability bars beside it; one panel per outcome
- S11: Variable map: network graph of all variables, with nodes coloured by family and edges for |ρ| > 0.5, so readers can see which measures are proxies for one another
- S12: Does parkrun reach the least active places? Finishers per 1,000 residents against area physical inactivity (and obesity), one dot per event, faceted by country

Interactive dashboards (on the paper site; each answers a named RQ):

1. Saturday simulator (RQ1, RQ3, RQ5): choose an event and a date, then move sliders for temperature, rain, wind, humidity and sunrise-to-start. It shows predicted finishers, cancellation risk and winning times M/F with 80% intervals, alongside what actually happened that day. Settings outside the event's observed range are greyed out and labelled "extrapolation".
2. Event explorer (all RQs): search any event to see its full attendance history with a weather overlay, cancellations marked, the COVID gap shaded, neighbour openings as vertical lines, winning-time series, and its course card.
3. Course lab plus course-equivalent calculator (RQ4): enter a time at event A to get the equivalent time at event B, adjusted for terrain (and optionally typical weather for a chosen month), with an uncertainty band. This is the feature most likely to be shared by runners, so make it clean and fast.
4. Network time-lapse (RQ8): the F1 animation with play/pause, a year slider, and a toggle to colour by attendance or by deprivation.
5. Weather response explorer (RQ1–RQ3): pick an outcome and a weather variable to see the within-event response curve; filter by country or latitude band; compare two countries side by side.
6. Cannibalisation explorer (RQ8): a distance slider redraws the event-study curve.
7. COVID recovery race (RQ9): animated lines per country to 100% of baseline.
8. Club and tourism map (1j): the club-to-event travel network (clubs with ≥ 10 runners), and tourist share by event and season.
9. Winners board (RQ10): aggregates only, no names. Concentration by event, the streak distribution, and the share of travelling winners (upper bound).
10. Variable soup explorer (RQ12): pick any two variables from the atlas to get an event-level scatter with a fit line; colour by country; toggle between-event or within-event where the variable changes over time. Click a dot to open that event in the event explorer. Show ρ, n and the BH-adjusted q, with an "exploratory" badge on every view.
11. Your parkrun's profile card: pick an event to see where it sits (percentile) on every family (course difficulty, climate, altitude, deprivation, inactivity, green space, transit, attendance per capita, winning concentration), drawn as a strip of small percentile bars. This is a shareable card per event.

Build the interactives from small precomputed JSON files (model coefficients, curves, per-event summaries), not the full dataset, so the site stays fast. Each file must stay under about 5 MB.

### Phase 6: Write

Structure and word budgets (main text 6,000–7,500 words):

- Abstract (≤ 300 words, structured). The results give the headline effects with CIs and n.
- Introduction (≈ 900): parkrun as a natural experiment → literature → gap → aim, objectives, RQs (table from section 3).
- Methods (≈ 1,600, plus a pipeline diagram and Table 1):
  - 2.1 Frame and sources
  - 2.2 History and results acquisition and validation
  - 2.3 Course geometry
  - 2.4 Weather, light, place and network joins
  - 2.5 Variables (point to F3)
  - 2.6 Statistical analysis
  - 2.7 Ethics, data protection and licences
- Results (≈ 2,200): open with Table 2 (sample) → coverage → variance → effect overview → weather and cancellations → season and light → courses → place → network dynamics. Report results here; don't interpret them.
- Discussion (≈ 1,800):
  - principal findings, with a verdict per hypothesis (Table 3)
  - comparison with the literature
  - what the data can and can't support (power)
  - limitations (selection, ecological inference, ERA5 and DEM resolution, name collisions)
  - the case for an open parkrun dataset
  - future work
- Conclusion (≈ 200).
- Statements.
- Appendices:
  - A: variables
  - B: course spec and validation
  - C: model tables
  - D: archive diagnostics
  - E: country profiles
  - F: benchmark
  - G: source audit

Literature. Cite only verified papers with a resolving DOI. Cover:

- parkrun participation, deprivation and health: Haake; Stevinson & Hickson; Quirk; Smith, Schneider et al. on deprivation and access; Fullagar
- weather and physical activity
- temperature and road-race performance: Ely et al.; El Helou et al.; Vihma
- running energetics on gradients: Minetti et al.
- order statistics of winning times
- staggered difference-in-differences: Callaway & Sant'Anna
- daylight-saving discontinuity designs
- area deprivation indices

Style: first person singular, plain British English, short paragraphs, topic sentence first, units always given, every figure referenced in the text before it appears.

Phase 6 acceptance checks:

- Word count per section within ±15% of budget.
- Every number matches results.json.
- Every figure in the manifest is referenced in the text.
- Every DOI resolves.
- No simulated data anywhere.
- The privacy scan is repeated on the site build.

### 5b. Working protocol: keep going until done

This is a long job (many hours of crawling and analysis). Don't stop after one step to summarise.

Keep a STATUS.md file at the repo root. It holds:

- the current phase and step
- a checklist of every phase step from this brief, ticked as it is done
- what is running in the background and its log file
- the last acceptance check result
- the exact next action

Update it after every completed step.

Resuming: at the start of every session, or whenever you resume, read STATUS.md and this brief first, then continue from "next action". Never restart a finished step.

Run long crawls as resumable background scripts. Write progress to logs/ and to a checkpoint file (processed IDs), and never hold the crawl in the chat. While a crawl runs, work on another step that doesn't depend on it (e.g. write the course geometry code while the history crawl runs).

Don't hand back a summary until a phase's acceptance checks pass. If a check fails, fix it and re-run it. Report back to the author only at the end of a phase, or when blocked by something only the author can decide (a licence question, the Research Board request, a figure that can't be built). Even then, record the block in STATUS.md and continue with the next unblocked step.

When your context is getting full, write STATUS.md in full first, then continue. Everything needed to resume must be in files, not in the conversation.

Commit to git after each step, with a message naming the phase and step.

## 6. Self-review against a referee (do this before handing back)

Answer each point in referee_response.md, with where in the paper it is addressed:

1. Representativeness: how complete is the history series per country and year? How do the totals compare with published figures? Is the results sample reweighted or caveated?
2. Identification: is every weather claim within-event and seasonally centred? Is there a DAG figure (in the appendix) showing assumed paths between season, weather, composition and outcomes?
3. Circularity: is age grade only an outcome?
4. Measurement validity: ERA5 vs station; DEM climb vs any published course climb; corner-threshold sensitivity; course versioning.
5. Forking paths: are the RQs preregistered and all tests reported, including the nulls?
6. Ethics and law: legal basis for processing names (salted at ingest, never stored in clear), the disclosure check, small-cell suppression, and the archive-only source for results. Include an ethics statement and say whether institutional review was sought.
7. Novelty: what does this add beyond existing parkrun research? State it in one sentence in the introduction.
8. Practical meaning: express effects in units people understand ("+10 °C above norm costs the winner X s and the field Y finishers").
9. Reproducibility: code repository, a Zenodo DOI for the data, and one command to rebuild.

## 6b. QMS and audit loop

This section was added on 11 December 2026 by the author, with the module
`docs/qms-audit-loop.md`. The project already runs a controlled QMS at `qms/`
(quality manual, 18 procedures, registers, records, gate `tools/qa-qms.mjs`).
The module scales that system to this brief and adds what it did not have:

- a requirements register derived from every rule, acceptance check, privacy
  rule, style rule and deliverable in this brief
  (`qms/requirements-v3.csv`, ids `DAT-`, `SRC-`, `PRV-`, `ANA-`, `FIG-`,
  `TXT-`, `WEB-`, `REP-`);
- traceability from every published number, figure, table and download to its
  `results.json` key, script and commit (`qms/traceability.csv`);
- automated checks in `qms/checks/` (numbers, traceability, privacy, licences);
- an independent audit of the entire site and dataset at the end of every
  phase and before every release (`qms/records/audits/`);
- NCR and CAPA with a QMS change where the root cause is a process gap
  (`qms/records/ncr/`, `qms/registers/REG-14-capa-log.csv`);
- re-audit until no major is open and at most 5 minors remain, then carry on
  with the next phase.

Quality objectives: 100% of text numbers trace to `results.json`; 100% of
figures and tables have a traceability row with n and level; sampled data
accuracy at least 99%; no identifiers and no cell below k = 10 in any release;
every source licensed and attributed; one command rebuilds data, results and
site; zero open majors before a release.

The QMS and this brief are controlled documents. A change to either follows
change control (QP-01) and is recorded in `CHANGES.md`.

## 7. Things to stop doing

- Don't add a figure because a variable exists. Every figure answers an RQ or documents coverage.
- Don't report pooled correlations as effects.
- Don't present the archive's shape as a finding about parkrun.
- Don't repeat caveats in every section; state each once in Limitations.
- Don't change RQs after seeing results; report failed hypotheses as failed.
- Don't silently drop requested figures; record the reason in the manifest.
- Don't stop at the first capture or first source. Try every capture and every source in section 4 before marking data as unavailable.

## 8. Parallel task: data request to the parkrun Research Board

Draft a one-page request (research_board_request.md). Include aggregate volunteer roster data: roles per event and week, fill rate, sign-up lead time, and distinct versus repeat volunteers. Ask for an anonymised event-week extract: finishers, volunteers, composition shares, median and percentile times, and first-finisher times for all events and dates. Include:

- the RQs
- the privacy design (aggregates only, salted keys, k ≥ 10)
- the open-code commitment
- an offer to share the course atlas back with parkrun

Don't send it. The author will review and send it.

## 9. Deliverables

- sources.csv and phase1_report.md
- history.parquet, results_weeks.parquet, courses.parquet (with CSV copies), variables.csv
- prereg.md (timestamped before Phase 4)
- results.json
- figures/manifest.csv: fig_id, title, RQ, data file, n_dates, n_events, level, status, reason
- Interactive JSON bundles and the rewritten paper site, plus a PDF export with static figures
- referee_response.md, research_board_request.md, CHANGES.md

When finished, report back with:

- the coverage funnel numbers
- history completeness by country
- course ok count (vs 92 before)
- the headline effect with CI and n for each RQ
- the main-text word count
- any figure or source that was dropped, and why

