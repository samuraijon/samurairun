# Paper v3 sources and status

Updated 18 December 2026. Companion to `paper/paper-v3.md`, `data/paper/results.json`,
`docs/results-v3.md` and `phase1_report.md`.

## Sources used

| ID | Source | Level | Coverage in v3 | Status |
|---|---|---|---|---|
| S1 | Event history pages, Internet Archive captures | event-date | 583 of 2,430 frame events (24.0%); 93,573 Saturdays; 16,180,020 finishers | parsed; provenance incomplete (29,025 of 94,896 rows carry a content hash; backfill pending) |
| S4 | parkrun public event index (`events.json`) | event | 2,430 events, 20 countries | current public file |
| S2 | Full results pages (Phase 1b sweep) | event-date | whole-frame sweep: 1,328 of 2,430 events walked and 1,240 pages parsed in the cloud cache at 17:49 UTC on 18 December; next cloud run in progress | not used in v3 |
| S5 | Course lines (event-drawn Google My Maps, Internet Archive) | event | 93 measured, 92 valid | measured; run not used as a survey |
| S7 | Elevation, SRTM 30 m via OpenTopoData | 10 m route points | 93 courses cached | public API, 1 request/s |
| S8 | Weather, NASA POWER daily (MERRA-2) | event-date | 89,316 scope rows, 573 events, 100% of scope | **substituted** for Open-Meteo ERA5; validated against S10 at 50 events (Section "Weather validation") |
| S10 | Meteostat daily station records (data.meteostat.net) | station-day | validation sample: 50 events, 43 stations, 8,577 held Saturdays; 3,157-6,099 with both values, by variable | observation sources only (GHCND, ISD-lite, METAR, DWD POI); used for validation only |
| S11 | Solar geometry, NOAA equations; IANA zones via `timezonefinder` + `zoneinfo` | event-date | 89,316 rows | computed at assumed 09:00 local start |
| S12-S14 | Census, deprivation, population joins | event | not used in v3 | older 398-event sample only |
| S42 | Event statistics block validation | event | not built | - |

## Substitutions and why

- **Weather.** The plan was Open-Meteo hourly ERA5 with station validation. On 18 December
  2026 the Open-Meteo archive host answered HTTP 429 ("Hourly API request limit exceeded",
  shared-address quota, reset about 25 minutes). The daily NASA POWER product (MERRA-2) was
  used instead: `T2M, T2M_MAX, T2M_MIN, T2MDEW, T2MWET, RH2M, PRECTOTCORR, WS10M,
  WS10M_MAX, ALLSKY_SFC_SW_DWN`, 2004-2019. Wind m/s converted to km/h.
  Later the same day the archive endpoint answered a few requests and then hit its daily
  request limit (HTTP 429, `X-RateLimit-Window: 86400`, Retry-After about 6,400 s). Ten ERA5
  event files were cached (`pipeline/src/weather_era5.py`, none in the validation sample).
  The ERA5 comparison and ERA5 sensitivity models were therefore not run
  (`results.json["not_estimated"]`). The NASA POWER values actually used in the models were
  validated against Meteostat station observations at 50 events instead (next section).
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

## Weather validation (18 December 2026)

Written by `pipeline/src/weather_validate.py` (station comparison) and made from
`data/paper/weather_validation.json`; sample selection is stored in
`data/history/meteostat/selection.json`.

- **Sample.** 50 events with a Meteostat station within 10 km whose daily inventory dates
  span 2004-01-01 to 2019-12-31 (inventory dates; actual daily coverage is lower and
  differs by variable). 172 scope events had such a station. Random sample within country
  quotas (seed 7): United Kingdom 20, Australia 14, Ireland 5, South Africa 5, Denmark 2,
  New Zealand 2, United States 1, Germany 1. 43 distinct stations; median station distance
  6.44 km; 8,577 held Saturdays in 2004-2019, of which 3,157 (rain) to 6,099 (maximum
  temperature) have both a NASA POWER and a station value.
- **Station data.** Meteostat bulk daily files `data.meteostat.net/daily/<year>/<station>.csv.gz`,
  2004-2019 (636 station-year files present, 52 absent with HTTP 404). Only station or
  synoptic observation sources are kept: a value is used only when every token in its
  `*_source` field is GHCND, ISD-lite, METAR or DWD POI. Values with `dwd_mosmix` (a forecast
  model), the Meteostat model or an unknown source are dropped: 11,603 numeric values across
  the 43 station files. Units: °C, mm/day, km/h.
- **Comparison on held Saturdays** (bias = NASA POWER minus station; n differs by variable
  because station coverage differs):

| Variable | n | r | Bias | RMSE | 95% limits of agreement |
|---|---:|---:|---:|---:|---|
| Mean temperature (°C) | 4,361 | 0.977 | -0.317 | 1.25 | -2.69 to +2.06 |
| Minimum temperature (°C) | 5,960 | 0.890 | +1.043 | 2.95 | -4.37 to +6.46 |
| Maximum temperature (°C) | 6,099 | 0.958 | -0.905 | 2.29 | -5.02 to +3.21 |
| Rain (mm/day) | 3,157 | 0.580 | -0.078 | 5.54 | -10.94 to +10.78 |
| Mean wind (km/h) | 3,753 | 0.872 | +2.834 | 5.03 | -5.31 to +10.98 |

- **Reading.** Temperature, the central weather input, is reproduced well on these events.
  Daily rain is noisy (a point gauge against a grid value) and mean wind is higher in NASA
  POWER than at the stations by about 3 km/h. The sample is not random: events were chosen
  because a station lies within 10 km, and most are in the United Kingdom and Australia.
  Coverage differs by variable (3,157 to 6,099 of 8,577 Saturdays), and the validation
  checks daily values, not morning conditions at the start time. These numbers are also
  rendered from the JSON in `docs/results-v3.md`; that file is the automatic copy.
- **Not run.** ERA5 versus station, NASA POWER versus ERA5, and ERA5 sensitivity models:
  Open-Meteo returned HTTP 429 (daily request limit) before any validation event was fetched.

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
- ERA5 comparison at the 50 validation events and ERA5 sensitivity models: not run,
  because Open-Meteo returned HTTP 429 (daily request limit) again after 10 files were
  cached. NASA POWER versus Meteostat stations was done instead (see Weather validation).
- Hourly ERA5 at the 09:00 start time: not fetched; all weather values in v3 are daily.
