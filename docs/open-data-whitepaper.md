# Open data and governance note — multi-year parkrun archive census

**Release:** 2026-12-08  
**Scope:** 2,430 senior events in the archived frame, all with a terminal CDX outcome:
2,113 answered (625 with at least one listed capture, 1,488 with no captures) and 317
terminal-unavailable. 360 events yield a usable week; 419 event-weeks across 13 captured
years (2012–2026) and 18 countries; 92,217 finishers; 419 weather-joined weeks; 7 weeks
with an archived volunteer-role count (104 roles). A separate not-held layer covers 864 Saturdays
without a held event in 75 archived event histories; it is not a count of confirmed cancellations.
An aggregate name-key table counts 5,989 keys at two or more events; it is not a count of people.
**Companion:** the paper at `#/`, the tables at `#/data`, the methods at `#/methods`.

## 1. Purpose

This note states what the census releases, under which terms, and what it refuses to infer.
It is written for three readers: someone who wants to rebuild the census, someone who wants
to challenge a number, and someone who wants to reuse the aggregates without overclaiming.

The project measures what the Internet Archive preserved of the parkrun results pages across
the captured years.
It is not affiliated with parkrun, it does not request any parkrun host, and it does not
redistribute result pages. The archive is the source; parkrun retains its names, marks and
content.

## 2. Release tiers

### T0 — open aggregates

- The paper, figure series and methods.
- `data/census/event-weeks.json`: one row per usable event-week at k >= 10, with outcomes,
  quantiles, composition shares, weather and solar covariates, and a volunteer-role count
  where an archived event-history page matches the event and date. No person-level field.
- `data/census/events.json`: every frame event with coordinates, country, verdict, capture
  count and coverage.
- `data/census/coverage.json` and `data/census/figures.json`: totals, concentration,
  coverage, rank correlations, repeat aggregates and activity volume.
- `data/census/not-held.json`: Saturdays with no held event in an archived event history,
  with daily weather context. The state is not-held, not a confirmed cancellation.
- `data/census/linkage.json`: aggregate cross-event name-key counts and event pairs. No key
  or person trajectory.
- The acquisition and analysis code that rebuilds the artefacts.

T0 is public. Derived aggregates and the paper text are released under CC BY 4.0. Code
carries the repository's licence. Event-week weather is ERA5 via Open-Meteo, CC BY 4.0.
The not-held audit uses daily NASA POWER / MERRA-2. Both are cited where used.

### T1 — controlled de-identified rows

The finisher-level table, without names, clubs or barcodes, with a salted name key. This
tier is **not public**. A salted key is pseudonymous, not anonymous: a small event, a rare
age category and a set of dates can combine to identify a person. Access requires:

1. a named purpose and a lawful basis;
2. a retention date and a deletion commitment;
3. a written prohibition on re-identification and on linkage to another person-level
   source without separate approval;
4. review under the project's data-acquisition and de-identification procedures.

### T2 — source pages

Internet Archive captures of public results pages. The project does not redistribute them.
A reader who needs a page requests it from the archive under the archive's terms. The
project publishes the capture timestamp and the page's own date, not the page body.

### T3 — excluded

Names, clubs, barcodes, the salt, the unsalted key, and raw capture bodies. These never
leave the analysis environment and are not available under any tier.

## 3. Provenance

Every published week traces to:

- a frame event and its country domain;
- a CDX verdict (`captures`, `no captures`, `unavailable`, `not reached`);
- a capture timestamp and a replayed page whose own date is inside the census window;
- a parse that retained at least ten timed finishers and agreed with the declared count
  within 2%;
- a weather row, or an explicit `weather_missing` flag.

No value is imputed. A model either clears its pre-registered identification rule or is
reported as not estimable. The per-event verdicts are published so that a refusal is not
silently converted into an empty event.

## 4. Governance rules

1. **Purpose limitation.** The data are used to describe archive coverage and the
   composition of captured fields. They are not used for enforcement, marketing, insurance
   or individual assessment.
2. **Minimum cell.** Published cells clear k >= 10. Country profiles clear a seven-week
   floor; correlation cells clear 30 shared weeks. Floors are stated in the figure captions
   and the methods.
3. **No re-identification.** No attempt may be made to recover a name, a club, a barcode or
   an individual trajectory from a published table or key.
4. **No unapproved linkage.** Linking the census to health, deprivation, police, immigration
   or commercial records requires a separate decision, a data-protection assessment and an
   ethics review. It is out of scope for this release.
5. **Retention.** T1 rows are retained only for the approved purpose and period. The salt is
   held separately and destroyed when the linkage is no longer needed.
6. **Release check.** A release requires the census gates to pass, every displayed number to
   be rebuilt from an artefact, and the public copies to match the controlled artefacts.

## 5. What the archive cannot support

- **Postcode and deprivation.** Results pages carry no postcode and no residence. An event
  location is not a runner's neighbourhood. Area-level inference would require a separate,
  approved linkage, not a guess.
- **Causal weather effects.** Only 11 weather-joined weeks across 3 events qualify for
  the pre-registered within-event model. It is not estimable, so no environmental
  coefficient is published. The not-held comparison is descriptive, not causal.
- **GDP or monetary value.** Finisher-hours are physical activity, not additional output. A
  valuation needs local participation denominators, travel and substitution behaviour, and
  an agreed protocol; the archive contains none of these.
- **Individual prediction.** The repeat and cross-event analyses use a pseudonymous name
  key. They support aggregate descriptions, not forecasts about a person or verified travel.
- **National representativeness.** The census is a measurement of what the archive kept. It
  is not a random sample of parkrun, and capture is concentrated in the United Kingdom.
- **A full annual panel.** Most frame events have no usable capture, and repeated events
  remain a small core. The release is a set of sparse repeated cross-sections across years,
  not 52 weeks per event per year.

## 6. Reuse guidance

If you reuse the aggregates:

- cite the paper, the release date and `coverage.json`;
- state the captured-week denominator, not the frame size, when describing a result;
- do not describe a rank correlation as a causal or runner-level effect;
- do not describe finisher-hours as a national activity estimate;
- preserve the k >= 10 rule and the seven-week country floor in any derived table;
- do not attempt to reconstruct a person from a name key.

## 7. Versioning

The release ID is the generated date in `coverage.json`. A change to coverage, parsing,
weather joins or the analysis plan creates a new release ID. Previous tables remain
available so a published result can be checked against the version that produced it.

## 8. Release checklist

- [ ] Frame and per-event verdicts published.
- [ ] Event-week table clears k >= 10 and census-window dates.
- [ ] No person-level field in any public artefact.
- [ ] Weather joined or explicitly missing.
- [ ] Primary model estimable, or reported as refused with the qualifying count.
- [ ] Every figure caption states n, source and floor.
- [ ] Public copies match the controlled artefacts.
- [ ] `qa-census`, `qa-site`, `qa-qms` and the build pass.
- [ ] Open-data note and credits page current.
