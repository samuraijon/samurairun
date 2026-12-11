# Local demographics

Status: built for the four countries that hold most captured weeks. 305 of 398
captured events now carry a census profile. The other 93 are Scotland, Northern
Ireland and smaller parkrun countries; the reason for each is recorded in
`data/demography/index.json` under `failed`.

## What is measured

Each event gets the profile of the **small area that contains its start point**:

| Country | Area | People in a typical area | Source |
|---|---|---|---|
| England and Wales | MSOA | about 8,000 | ONS Census 2021, tables TS007 (age), TS008 (sex), TS041 (households) |
| Netherlands | buurt | about 2,000 | CBS StatLine 85984NED, Kerncijfers wijken en buurten |
| Australia | SA2 | about 10,000 | ABS Data by Region, SA2 (ERP 2022 and Census 2021) |
| United States | census tract | about 4,000 | ACS 5-year 2023 via Census Reporter |

Fields: `population`, `median_age`, `share_0_17`, `share_65_plus`,
`share_female`, `households`, `mean_household_size`. The Netherlands also
carries `mean_income_per_resident_eur` and `low_income_40pc_share`. Australia
has no household or income value yet.

This is **not** a 1, 3 or 5 km buffer. A buffer needs boundary files and a
population-weighted overlay; the containing area is the honest first step.

## Coverage

| Group | Events | Joined |
|---|---|---|
| England and Wales | 182 | 182 |
| Scotland and Northern Ireland | 25 | 0 |
| Netherlands | 13 | 12 |
| Australia | 96 | 96 |
| United States | 15 | 15 |
| Other countries | 67 | 0 |
| **Total** | **398** | **305** |

Field coverage: population, age shares and sex 305; median age 293; households
and household size 209 (Britain, the Netherlands and the United States).

## Why the gaps exist

- **Scotland and Northern Ireland** publish census data on different small
  areas (Data Zones, Super Data Zones). The ONS MSOA table does not cover them.
- **United States** is joined at census-tract level. The Census Bureau API now
  requires a key, so the ACS tables come from Census Reporter, which serves the
  same estimates without one.
- **Poland, Germany, Ireland, New Zealand, Italy, Denmark** and the rest need
  their own national census join. None is built yet.
- Scotland, Poland and Germany together hold 48 of the 108 missing events, so a
  Scottish Data Zone join is the next largest single win.

## Method

1. Reverse geocode the start point.
   - Britain: postcodes.io, nearest postcode within 2 km (the default radius of
     100 m misses park starts in open ground).
   - Netherlands: PDOK locatieserver, address within reach.
   - Australia: the ABS ArcGIS point query returns the SA2 directly.
   - United States: the Census geocoder returns the tract, and Census Reporter
     returns the ACS estimates for it.
2. Read the census values for that area code.
3. Compute shares from counts. Median age comes from the single-year age table
   in Britain and from the published median in Australia.
4. Cache every geocode in `data/demography/geocode.json`, so a second run only
   fetches what is missing.

Refresh:

```bash
PYTHONPATH=pipeline python3 -m src.demography
```

The ONS bulk files are cached in `data/demography/raw/`. They are downloaded
from Nomis once and then read locally.

## Limits

- Raw shares are not comparable across countries: age structures, household
  definitions and census dates differ. Compare only within a country, or turn
  each value into a within-country z-score first.
- A start point near an area border gets one side of the border.
- The Australian layer is the 2022 estimated resident population; the British
  and Dutch values are 2021 and 2023 census counts. The years differ.

## First look at the field size

`tools/build-demography-analysis.py` ranks the 290 joined events by mean
finishers per week and by each census value inside its own country. Pooled
values centre each measure on its country mean.

| Measure | Pooled | UK | Australia | United States |
|---|---:|---:|---:|---:|
| Median age of the area | -0.24 | -0.25 | -0.27 | -0.17 |
| Share aged 65+ | -0.20 | -0.24 | -0.19 | -0.18 |
| Share aged 0-17 | -0.07 | -0.06 | -0.24 | +0.38 |
| Share female | +0.07 | -0.12 | +0.33 | +0.37 |
| Population (log) | +0.05 | +0.09 | +0.05 | +0.07 |

An older local population goes with a smaller field, and area population size
almost does not matter. The female share points in opposite directions in
Britain and Australia, so treat the pooled value as an average of two different
stories, not one finding. These are rank correlations, not causal effects: the
area, the course and the event are confounded, and the panel is 290 events
with mostly one captured week each.

Australian under-18 comes from five-year bands with the 15-19 band split 3/5,
because the ABS does not publish single years in this layer. That is an
estimate, not a count.

## Licences

- ONS Census 2021: Open Government Licence v3.0.
- CBS StatLine: CC BY 4.0.
- ABS Data by Region: CC BY 4.0.
- US Census Bureau ACS: public domain, served through Census Reporter (CC BY 4.0 for its own pages; the estimates are public domain).
- Geocoding: postcodes.io (OGL), PDOK (CC BY 4.0), US Census Geocoder (public domain).
