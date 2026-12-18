# Paper v3 sources and status

Updated 18 December 2026. Companion to `paper/paper-v3.md`, `data/paper/results.json`,
`docs/results-v3.md` and `phase1_report.md`.

## Sources used

| ID | Source | Level | Coverage in v3 | Status |
|---|---|---|---|---|
| S1 | Event history pages, Internet Archive captures | event-date | 583 of 2,430 frame events (24.0%); 93,573 Saturdays; 16,180,020 finishers | parsed; provenance incomplete (29,025 of 94,896 rows carry a content hash; backfill pending) |
| S4 | parkrun public event index (`events.json`) | event | 2,430 events, 20 countries | current public file |
| S2 | Full results pages (Phase 1b sweep) | event-date | seed sample only (300 events); whole-frame sweep running on GitHub Actions from the archive cache | not used in v3 |
| S5 | Course lines (event-drawn Google My Maps, Internet Archive) | event | 93 measured, 92 valid | measured; run not used as a survey |
| S7 | Elevation, SRTM 30 m via OpenTopoData | 10 m route points | 93 courses cached | public API, 1 request/s |
| S8 | Weather, NASA POWER daily (MERRA-2) | event-date | 89,316 scope rows, 573 events, 100% of scope | **substituted** for Open-Meteo ERA5 |
| S11 | Solar geometry, NOAA equations; IANA zones via `timezonefinder` + `zoneinfo` | event-date | 89,316 rows | computed at assumed 09:00 local start |
| S12-S14 | Census, deprivation, population joins | event | not used in v3 | older 398-event sample only |
| S42 | Event statistics block validation | event | not built | - |

## Substitutions and why

- **Weather.** The plan was Open-Meteo hourly ERA5 with station validation. On 18 December
  2026 the Open-Meteo archive host answered HTTP 429 ("Hourly API request limit exceeded",
  shared-address quota, reset about 25 minutes). The daily NASA POWER product (MERRA-2) was
  used instead: `T2M, T2M_MAX, T2M_MIN, T2MDEW, T2MWET, RH2M, PRECTOTCORR, WS10M,
  WS10M_MAX, ALLSKY_SFC_SW_DWN`, 2004-2019. Wind m/s converted to km/h. The ERA5 versus
  Meteostat station validation was not run and is recorded in `results.json["not_estimated"]`.
- **Elevation.** Open-Meteo elevation also returned HTTP 429 ("Minutely"). OpenTopoData
  `srtm30m` was used, 1 request/s, cache in `data/course_geo/elev/`.

## Acquisition notes

- One archive crawler at a time: history crawl (Phase 1a) finished 12 December; the
  full-results sweep runs in the cloud (GitHub Actions workflow `.github/workflows/results-sweep.yml`).
  Weather and elevation are separate hosts.
- Archive rule: every history record comes from an Internet Archive capture; the live site
  is never fetched.
- DAT-08: two independent parsers (`pipeline/src/parse_dom.py` and the regex parser) must
  agree before a full-results week is kept. Not used in v3 because full results are not in
  the panel.

## Cleaning rules applied in v3 (`pipeline/src/paper_analysis.py`)

- Winning times stored as MM:SS digits (e.g. 1827 = 18:27) on 63 events, 17,009 rows:
  detected per event by median raw value > 1500 s, converted.
- Winning times outside the valid window 600-2400 s set to missing: 108 male, 126 female values removed. Observed ranges after cleaning: men 600-2215 s, women 714-2388 s.
- Scope: 2004-2019 only (2020 and suspension excluded); 2021+ rows kept for description only.
- Calendar week: `((dayofyear - 1) // 7) + 1`.

## Model notes

- Attendance, winning time and light models: event fixed effects (within estimator), year
dummies and week-of-year dummies; SEs clustered by event; Benjamini-Hochberg q-values per family.
- RQ2, RQ8: event fixed effects with year and week-of-year terms; RQ11: event FE, week-of-year FE,
  year as a linear trend. RQ4: between-event OLS with country dummies and HC1 SEs, events with
  at least 20 held weeks (n=34); corner density is the 45-degree measure.
- RQ11 per-year index uses 2006 as base year (first year of the established-event sample).

## Reference DOIs

All 16 references are cited in the paper and were checked to resolve through OpenAlex on
18 December 2026 (Crossref API itself returned HTTP 429 on two attempts).

- Callaway & Sant'Anna 2021 — 10.1016/j.jeconom.2020.12.001
- Ely et al. 2007 — 10.1249/mss.0b013e31802d3aba
- Grunseit et al. 2017 — 10.1186/s12889-017-4620-1
- Grunseit et al. 2020 — 10.1016/j.pmedr.2020.101231
- Hausman & Rapson 2018 — 10.1146/annurev-resource-121517-033306
- Knechtle et al. 2019 — 10.1371/journal.pone.0212797
- Mantzios et al. 2022 — 10.1249/MSS.0000000000002769
- Minetti et al. 2002 — 10.1152/japplphysiol.01177.2001
- Morris & Scott 2019 — 10.1080/18387357.2018.1509011
- Mundlak 1978 — 10.2307/1913646 (cited for the within-event estimator)
- Quirk & Haake 2022 — 10.1093/heapro/daac012
- Reece et al. 2022 — 10.1186/s12889-022-12546-w
- Schneider et al. 2019 — 10.1101/19004143 (medRxiv preprint; labelled)
- Vihma 2010 — 10.1007/s00484-009-0280-x
- Weiss et al. 2022 — 10.1038/s41598-022-25901-z
- Wiltshire & Stevinson 2018 — 10.1080/2159676X.2017.1376347

## Not estimated in v3

- RQ3 median finish times: need the full-results release.
- RQ6 place, deprivation and composition: no composition outcomes or within-country
  deprivation index in the history backbone.
- RQ12 multi-variable specification search: place joins cover only the older census sample.
- ERA5 vs Meteostat weather validation: not run (see Weather above).
