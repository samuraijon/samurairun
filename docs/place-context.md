# Place context: cafes, car parks, transport and local demographics

**Status:** OSM layer complete for 389 of 398 captured events, 11 December 2026  
**Unit:** parkrun event-week, aggregated finishers only  
**Coverage:** 389 events with amenities; 305 events also carry a census profile (182 British, 12 Dutch, 96 Australian, 15 American)  
**Data:** `data/places/index.json`, `data/census/place-model.json`, `data/demography/index.json`  
**Code:** `pipeline/src/place.py`, `pipeline/src/place_model.py`, `pipeline/src/demography.py`

## 1. What we can measure now

OpenStreetMap gives a consistent, open set of nearby places for every event
coordinate, in every parkrun country. For each event we take all mapped
amenities within 1.5 km:

| Group | OSM tags |
|---|---|
| Cafe | `amenity=cafe` |
| Restaurant / fast food | `amenity=restaurant`, `amenity=fast_food` |
| Car park | `amenity=parking` |
| Bus stop / station | `highway=bus_stop`, `amenity=bus_station` |
| Rail / tram / subway | `railway=station`, `halt`, `tram_stop`, `subway_entrance` |
| Toilets, water, pub | `amenity=toilets`, `drinking_water`, `pub`, `bar` |
| Supermarket | `shop=supermarket`, `shop=convenience` |
| Park / playground | `leisure=park`, `playground`, `sports_centre` |

We record the nearest distance, the name of the nearest place, counts within
500 m, 1 km and 1.5 km, and the first eight names. Distances are straight-line
metres, not walking routes. OSM data are ODbL 1.0.

Across the 389 events with an answer:

- 348 have a mapped cafe within 1.5 km; median nearest cafe 323 m.
- 224 have a cafe within 500 m (58%).
- 388 have a car park within 1.5 km; median nearest car park 132 m.
- 376 have a car park within 500 m (97%).
- 370 have a bus or rail stop within 1.5 km; median 290 m.
- 282 have public transport within 500 m (72%).
- 77 events have a known opening time for the nearest cafe; 53 of those cafes
  open before 09:00.
- 8 events name a cafe that is also mapped by OSM within 1.5 km.

OSM coverage is not the same as real-world coverage: a missing cafe may be
unmapped, not absent. The 11 events without an answer sit in dense city centres
where one map call returns too many objects. They are retried on a later run.

Delftse Hout is a useful local example. Within 1.5 km OSM has 43 cafes, 44 bus
stops, 390 car parks (the IKEA and park car parks dominate) and 91 parks or
playgrounds. The nearest cafe is Knus at 206 m; the nearest bus stop is
Kinderboerderij at 541 m. The event has two captured weeks (121 and 70
finishers). That is enough to describe the place, not enough to model it.

## 2. Start time

Start time is not in the current census tables. It is an event-level field on
the parkrun event page, not on the results page or in `events.json`. It can be
extracted from the archived event home page, in the same way as the course page.
It should be stored as `start_time_local` with the capture timestamp.

Start time will be strongly collinear with country: most UK and Irish events
start at 09:00, many Australian and New Zealand events at 08:00, and some events
use other times. A country fixed-effect model cannot identify a country-wide
start-time effect. It can identify within-country differences where events
differ, which is the useful comparison.

## 3. Cafes named by the event

Each record now carries `named_cafe`: the cafe the archived course page names,
matched to an OSM cafe within 1.5 km. The match is a plain text match of the OSM
name against the cached page, so it only fires when the page spells the name.

Result: 8 of 389 events name a cafe that OSM also maps. The other pages either
say “the cafe” without a name, or were not captured. This is enough to test the
idea, not enough to model it.

The nearest cafe also carries its OSM `opening_hours`, the parsed opening time
and `opens_before_0900`. That answers the “how late does it open” question for
the 77 events where OSM has the tag. 53 open before 09:00.

## 4. What the pilot model says

Outcome: log finishers in an event-week. Exposure: OSM features. Controls:
country, year and month fixed effects. Standard errors: HC1 robust. The model
uses 185 event-weeks from 126 events, so it is a pilot, not a final estimate.

Adjusted association per one standard deviation (95% interval in the JSON):

| Measure | Attendance | Share aged 35–49 | Female share | Median time |
|---|---:|---:|---:|---:|
| Cafes within 1 km | +0.04 (p=0.64) | 0.00 (p=0.97) | -0.00 (p=0.59) | -0.10 (p=0.64) |
| Car parks within 1 km | -0.09 (p=0.16) | -0.01 (p=0.07) | +0.01 (p=0.06) | -0.10 (p=0.68) |
| Transit stops within 1 km | -0.06 (p=0.48) | +0.01 (p=0.43) | +0.00 (p=0.95) | -0.20 (p=0.42) |
| Parks/playgrounds within 1 km | +0.17 (p=0.06) | +0.02 (p=0.003) | -0.02 (p=0.02) | -0.19 (p=0.48) |
| Distance to nearest cafe | -0.18 (p=0.009) | +0.01 (p=0.08) | -0.01 (p=0.007) | -0.15 (p=0.54) |
| Distance to nearest transit | -0.15 (p=0.07) | -0.01 (p=0.03) | +0.02 (p=0.001) | +0.38 (p=0.20) |

Read the attendance column as log points: -0.18 is about 16% lower attendance
per one standard deviation farther from a cafe. The cafe *count* is null, so
this is not a clean “more cafes cause more runners” story. It is more likely a
park/urban-form gradient. Parks are the more consistent positive association.

The temperature column is a placebo: amenities cannot cause weather. Its
coefficients are null (p=0.17 to 0.96). That is weak evidence that the amenity
pattern is not simply a weather pattern, not proof.

Bivariate correlations are much larger: cafes within 1 km and attendance
rho=+0.40; parks rho=+0.01; car parks rho=+0.07. Country fixed effects remove
most of the cafe correlation. This is the central caution: parkrun events in
large cities have more cafes, more people and more finishers. The raw correlation
is mostly a city-size correlation.

## 5. Postcodes and local census data

The current event frame has coordinates, not postcodes. A postcode can be
derived, but coverage and meaning differ by country.

| Country | Weeks in census | Local source | Geography | Licence |
|---|---:|---|---|---|
| United Kingdom | 206 | ONS Census 2021 via Nomis; ONS small-area income estimates | postcode, LSOA, MSOA, local authority | Open Government Licence |
| Netherlands | 17 | CBS StatLine / Kerncijfers wijken en buurten | buurt, wijk, gemeente | CC BY 4.0 |
| Australia | 98 | ABS 2021 Census DataPacks | SA1, SA2, SA3, postcode | CC BY 4.0 |
| United States | 21 | US Census ACS 5-year | tract, ZCTA, place | public domain |
| Canada | 5 | Statistics Canada 2021 Census | DA, CT, CSD | Open Government Licence – Canada |
| New Zealand | 10 | Stats NZ 2018/2023 Census | SA1, SA2 | CC BY 4.0 |
| Poland | 14 | Statistics Poland (GUS) Local Data Bank | gmina, powiat | CC BY 4.0 |
| Germany | 10 | Destatis / statistical offices | Gemeinde, district | DL-DE-BY |
| Ireland | 12 | CSO Census 2022 | Small Area, ED | CC BY 4.0 |
| Other countries | 26 | national statistical offices; Eurostat Urban Audit for EU cities | city / municipality | varies |

The join is now built for the three largest countries; see `docs/demography.md`
for the method and the exact numbers.

- **England and Wales:** 182 events. `postcodes.io` reverse geocodes the start
  point to an MSOA. ONS Census 2021 tables TS007, TS008 and TS041 give age, sex
  and households. Median age is computed from the single-year table.
- **Netherlands:** 12 events. PDOK gives the buurt; CBS 85984NED gives
  population, age, sex, households and income.
- **Australia:** 96 events. The ABS Data by Region SA2 layer answers a point
  query with population, single-year age, sex and median age.

Scotland and Northern Ireland use Data Zones, not MSOAs, and are not joined yet.
Australia has no household or income value yet.

There is no single global census table with comparable local age, sex, income
and household definitions. A pooled model must not treat “median age in a UK
LSOA” and “median age in an Australian SA2” as the same variable. The workable
design is:

- harmonise each national measure to a common definition;
- convert it to a within-country z-score;
- include country fixed effects or country random intercepts;
- report country-specific estimates as well as the pooled estimate;
- never compare raw local shares across countries without saying what they mean.

A globally consistent fallback is the **GHSL Urban Centre Database**: population,
built-up area, urban centre, night-time lights, income group and many climate and
environment indicators for 11,422 urban centres. It does not provide local age,
sex, income or household composition. It can describe the urban context around
each event, not the people who live there.

## 6. Model we can build

Use two units, because they answer different questions:

1. **Event cross-section (360 events).** One row per event, averaging repeated
   weeks. Outcome: mean log attendance, mean age share, mean female share, mean
   median time. This asks whether places with more cafes or better transport
   have larger or different fields.
2. **Event-week panel (419 weeks).** Repeated events contribute several weeks.
   Add weather and month. This asks whether the same event has more finishers
   in wet or warm weeks. Amenities are event-level and cannot vary within event,
   so they cannot explain within-event changes.

Recommended specification:

```
log(finishers_it) ~ cafe_1km_i + parking_1km_i + transit_1km_i
                    + park_1km_i + named_cafe_distance_i
                    + local_age_i + local_income_i + local_household_i
                    + weather_it + month_t + year_t
                    + country_i + (1 + amenities_i | country)
```

For age composition, replace the outcome with `share_35_49`, `share_20_34`
and `share_65_plus`. For gender, use `female_share`. For pace, use
`median_min`. Fit a multilevel model with country random intercepts; report
country-specific slopes where there are enough events. With 18 countries and
mostly one week per event, the pooled amenity coefficients will have wide
intervals. That is a finding, not a failure.

Two limits on the outcome side matter. The census stores only the three
largest age bands for each week, not the full age distribution, so `35-49` is
a partial share. Some captures have no sex field; Delftse Hout, for example,
stores `female_share = 0` even though women were present. Do not fit a gender
model on those rows without first fixing the parser.

The archive cannot identify a causal effect of adding a cafe or a bus stop. A
credible causal design would need amenity openings and closures over time, plus
events that did not change, in a difference-in-differences design. OSM history
can supply some opening dates, but coverage is uneven. The current model is
descriptive.

## 7. First conclusions

- Parking is almost universal: 97% of events have a car park within 500 m.
  It is unlikely to explain much variation in attendance.
- Cafes are common but not universal: 58% within 500 m. The raw cafe-attendance
  correlation is strong; the within-country association is weak. City size is
  the confounder.
- Parks and playgrounds are the most consistent positive correlate of a larger
  and older field. That fits parkrun's park setting, but it is also a proxy for
  a large, accessible public space.
- Transit proximity has a small positive attendance association and a different
  age and gender mix. It is worth a proper local analysis, especially in cities.
- Weather is not affected by amenities. The placebo is null, as it should be.

## 8. Next steps

1. Retry the 11 dense-city events with an Overpass instance that accepts large
   boxes.
2. Extract start times from archived event home pages; the field is still empty.
3. Join Scottish Data Zones and the smaller countries (Ireland, NZ, Poland,
   Germany).
4. Fit the multilevel model with the census values, country-centred as
   `docs/demography.md` describes.
5. Add a place-context section and download to the Data page.

## Sources

- OpenStreetMap Overpass API, ODbL 1.0: https://overpass-api.de/
- ONS Census 2021 bulk data via Nomis: https://www.nomisweb.co.uk/sources/census_2021_bulk
- ONS postcode estimates: https://www.nomisweb.co.uk/sources/census_2021_pc
- postcodes.io reverse geocoding: https://postcodes.io/docs/postcode/reverse-geocode
- CBS StatLine open data: https://www.cbs.nl/en-gb/our-services/open-data/statline-as-open-data
- CBS kernels wijken en buurten: https://www.cbs.nl/nl-nl/dossier/nederland-regionaal/wijk-en-buurtstatistieken
- ABS 2021 Census DataPacks: https://www.abs.gov.au/census/guide-census-data/about-census-tools/datapacks
- ABS G01, G17, G33 via Digital Atlas: https://digital.atlas.gov.au/
- Eurostat city statistics: https://ec.europa.eu/eurostat/web/cities
- GHSL Urban Centre Database: https://human-settlement.emergency.copernicus.eu/ghs_ucdb_2024.php
- US Census ACS: https://www.census.gov/programs-surveys/acs
