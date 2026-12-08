# Place context: cafes, car parks, transport and local demographics

**Status:** exploratory pilot, 8 December 2026  
**Unit:** parkrun event-week, aggregated finishers only  
**Pilot coverage:** 126 of 360 usable events, 185 of 419 event-weeks  
**Data:** `data/places/index.json`, `data/census/place-model.json`  
**Code:** `pipeline/src/place.py`, `pipeline/src/place_model.py`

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

In the 126-event pilot:

- 111 events have a mapped cafe within 1.5 km; median nearest cafe 322 m.
- 71 have a cafe within 500 m.
- 125 have a car park within 1.5 km; median nearest car park 153 m.
- 121 have a car park within 500 m.
- 119 have a bus or rail stop within 1.5 km; median 307 m.
- 89 have public transport within 500 m.

The pilot covers 64 UK, 28 Australian and 34 other-country events. OSM coverage
is not the same as real-world coverage: a missing cafe may be unmapped, not
absent. The full 360-event query is resumable but the public Overpass mirrors
timed out during this run, so the table is partial and marked as a pilot.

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

The current table measures *all* nearby cafes and the nearest cafe. It does not
yet know which cafe the event names on its course page. The next step is:

1. read the archived course page;
2. extract the cafe or coffee name near “coffee”, “cafe”, “café” or “post-run”;
3. match that name to an OSM `name` within 1.5 km;
4. store `named_cafe`, `named_cafe_distance_m` and `named_cafe_matched`.

That turns “a cafe is near” into “the cafe the event tells people to use is
near”. It is a better measure of the social side of attendance.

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

The UK is the easiest case: `postcodes.io` reverse geocodes a coordinate to a
postcode, LSOA, MSOA and local authority in one request. ONS Census 2021 tables
then give age, sex, household composition, occupancy, qualifications and
employment. Income is not in the main census; ONS small-area income estimates
are a separate MSOA product.

Australia is the next easiest: ABS 2021 DataPacks are available by SA2, and
the Digital Atlas of Australia exposes G01 (sex and age), G17 (income by age and
sex) and G33 (household income by household composition) as open feature layers.

The Netherlands already has the Delft-style example: CBS `Kerncijfers wijken en
buurten` gives age, sex, households, income and proximity statistics at buurt
and wijk level. That is exactly the local profile the question asks for.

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

- Parking is almost universal: 97% of pilot events have a car park within 500 m.
  It is unlikely to explain much variation in attendance.
- Cafes are common but not universal: 64% within 500 m. The raw cafe-attendance
  correlation is strong; the within-country association is weak. City size is
  the confounder.
- Parks and playgrounds are the most consistent positive correlate of a larger
  and older field. That fits parkrun's park setting, but it is also a proxy for
  a large, accessible public space.
- Transit proximity has a small positive attendance association and a different
  age and gender mix. It is worth a proper local analysis, especially in cities.
- Weather is not affected by amenities. The placebo is null, as it should be.

## 8. Next steps

1. Finish the OSM extraction for all 360 events with a slower, resumable queue.
2. Extract named cafes and start times from archived event pages.
3. Join UK ONS, NL CBS and AU ABS local profiles first; these cover 321 of 419
   weeks. Add US ACS, Canada, NZ and the rest in a second pass.
4. Fit the multilevel model and publish country-specific and pooled estimates.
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
