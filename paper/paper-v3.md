# How weather, daylight, terrain and neighbourhood shape attendance and performance at parkrun worldwide across two decades: a secondary open-data analysis

**Running head:** What shapes parkrun attendance and performance

**Version:** 3.0, 18 December 2026

**Author:** [single author; affiliation and contact to be added at submission]

---

## Abstract

parkrun is a weekly, free, timed five-kilometre event that now runs in more than twenty countries, yet two decades of its event-level record have not been assembled for open analysis. I built an event-Saturday panel for all 2430 events in the public event index and parsed the event history pages of 583 events (24%) from Internet Archive captures. The frame holds 93573 Saturdays and 16180020 finisher records. After I excluded 2020 and the suspension period, the analysis panel covers 89316 Saturdays at 573 events and 15291787 finishers. Rows from 2021 onward are used for description only. Daily weather comes from NASA POWER reanalysis; solar geometry is computed from NOAA equations at an assumed 09:00 start. Models use event fixed effects and event-clustered standard errors, with two-way clustering where noted.

Within events, attendance is 5.28% higher per standard deviation of mean temperature and -5.97% lower per SD of rain, with a strongly non-linear temperature curve. Winning times are slowest in the cold and improve with warmth up to about 10–11 °C. About 2.65% of Saturdays are missing from the history pages, and the share is highest in freezing rain and strong wind. One hour less morning daylight after a clock change is followed by lower attendance in Australia. A new event within 10 km is followed by a -5.17% dip in finishers in its first month. Established events grew by 12.55% per year between 2004 and 2019. Every figure in this paper is generated from one results file. Place, deprivation and full-results questions are not estimated in this version and are reported as gaps.

**Keywords:** parkrun; mass participation sport; open data; weather; daylight saving; course terrain; panel data

---

## 1. Introduction

parkrun is one of the largest regular mass-participation physical activity schemes in the world. It started as a single weekly five-kilometre run in a London park in 2004-10-02 and spread to 20 countries. Each event is free, timed, and held at the same time each week in a public space. Participants register once, carry a personal barcode, and receive a finish time and a position. To take part, a person only needs to turn up. The events are run by volunteers. This low barrier is the feature that public health researchers most often point to, and it makes attendance a weekly choice made in the open: under the weather, in daylight or dark, on a course with its own hill and corners, and increasingly near another parkrun event.

Research on parkrun has been mostly small in scale. Survey studies show that participants report better well-being and more physical activity (Grunseit et al., 2017). A scoping review finds wide reach but calls for stronger designs (Grunseit et al., 2020). Qualitative work examines social capital (Wiltshire and Stevinson, 2018), mental health (Morris and Scott, 2019) and the barriers that stop people starting or continuing (Reece et al., 2022). Work on the location of events asks who has access (Schneider et al., 2019). That literature rests almost entirely on self-reported samples of participants and says little about the weekly flow of finishers at each event over many years.

A second literature studies weather and running performance. Ely et al. (2007) showed that marathon finish times slow in heat and in cold, with an optimum in cool conditions. Vihma (2010) and Knechtle et al. (2019) found similar patterns in large marathon fields. Mantzios et al. (2022) compared distances, and Weiss et al. (2022) studied elite marathoners. These studies use one race a year, few locations and mostly marathon or elite samples, so they cannot easily separate weather from place. A weekly event that runs every Saturday in the same place for years offers a cleaner design: the event and the week of the year are held fixed, and the weather varies.

The obstacle is data. parkrun publishes a history page for each event. The page lists every Saturday the event has been held, with the finishers, the volunteers, the male and female winners, and a link to the full results for progressive weeks. The full results lists are needed to study median finish times, age and sex composition, and place. They sit behind a weekly archive that is designed for participants, not for bulk research access. I use the event history pages parsed from the Internet Archive in earlier phases of this project, joined to weather, solar geometry and measured course routes, to answer the questions the history pages can answer, and I state plainly which they cannot.

The paper has four aims. The first is to describe the panel: how many events have histories, its coverage, its Saturdays and finishers, and where the missing weeks fall. The second is to estimate how weather and daylight move attendance, the number of unrecorded Saturdays, and winning times, holding each event and week of the year fixed. The third is to add the built environment, using course length, climb and corner density measured from the routes that event teams draw on maps, and the local network, using the opening of a new event close to an existing one. The fourth is to describe how finishers and winning times changed over time, and what happened at the small number of events with post-restart records. Throughout, I ask what the data support, and where the answer is no, I say so.

---

## 2. Methods

### 2.1 Frame and sources

The frame is every event listed in parkrun's public event index in its current form, 2430 events in 20 countries. The index is a static public file. History pages list each held Saturday with finishers, volunteers and the male and female winning times. Full results pages list every finisher with position, identifier, time and sometimes age group and club. Course routes are the lines that event teams draw on Google My Maps and link from their course pages.

Table 1 lists each source and its status. Two features of the source plan changed during this phase. First, Open-Meteo, which was to supply ERA5 hourly weather and elevation, refused requests from the shared analysis address with HTTP status 429. I therefore substituted NASA POWER daily reanalysis (MERRA-2) for weather and OpenTopoData SRTM 30 m elevation for height. The substitution is disclosed wherever weather is reported, and the planned ERA5-versus-station validation is listed as not estimated in the results file. Second, the full-results sweep is still running on the archive, so this version uses the history pages only.

| Source | What it gives | Level | Coverage | Period | Licence / status |
|---|---|---|---|---|---|
| S1 | Event history pages (Internet Archive) | event-date | events 583 of 2,430; 93,573 Saturdays | 2004-2024 | archive snapshots; no redistribution |
| S4 | events.json (current public event index) | event | 2,430 events, 20 countries | current | public event list |
| S2 | Full results pages (Phase 1b sweep) | event-date | not used in this version; sweep in progress on the archive | 2020-2026 captures | archive snapshots |
| S5 | Course lines (event-drawn Google My Maps, via archive) | event | 93 lines measured, 92 pass validation | course pages | derived lines only |
| S7 | SRTM 30 m elevation (OpenTopoData) | 10 m route points | 93 courses | static | NASA/USGS, public |
| S8 | Daily reanalysis weather (NASA POWER, MERRA-2) | event-date | 89,316 rows, 573 events, 100% of scope rows | 2004-2019 | NASA POWER open data; ERA5 via Open-Meteo returned HTTP 429 and the swap is logged |
| S11 | Solar geometry (computed, NOAA equations) and IANA time zones | event-date | 89,316 rows | 2004-2019 | computed; tz database public domain |
| S12-S14 | Census, deprivation, population joins | event | not used in this version (v1 census sample only) | - | - |
| S42 | Event statistics block validation | event | not built | - | - |

**Table 1.** Sources used in paper v3 and their status.

### 2.2 Event history acquisition and validation

History pages were acquired from the Internet Archive only: for each event the crawler walked captures newest first and stopped at the first successful one. The acquisition is logged with a crawler ledger, and every record carries six provenance fields: source URL, capture timestamp, archive request URL, fetch time, content hash and parser version. Two independent parsers, one for the current page layout and one for the older layout, must agree on the rows of a week before the week is kept. In total, 583 of the 2430 frame events (24%) returned a parsed history page. The rest failed for reasons in the crawl ledger: no capture, a capture older than the history page, or an unreadable layout.

The union of parsed weeks is 93573 event-Saturdays, spanning 2004-10-02 to 2024-03-16. A row has an event key, a date, finishers, volunteers, male and female winning times, and the salted winner identifiers. Across the whole history file the rows contain 16180020 finisher records, 1287679 volunteer records and 93375 weeks with both winning times.

### 2.3 The analysis window and the cleaning rules

The analysis panel covers 2004 to 2019. Weeks in 2020 and the suspension period are excluded, because events were stopped and then restarted under restrictions that changed the meaning of attendance. Rows from 2021 onward exist only for the events whose history pages include post-restart weeks; they are described in Section 3.9 and are never pooled with the main panel. The 2004–2019 panel has 89316 Saturdays at 573 events.

Three cleaning rules, written into code, follow. First, in 63 events the winning time fields store minutes and seconds as four digits, so that 1827 means 18:27 and not 1827 seconds. For each event the median raw value was compared with a threshold of 1500 seconds, and events above it were converted by reading the digits as minutes and seconds. This affected 17009 rows. Second, winning times outside 600–2215 seconds were treated as missing; this removed 108 male and 126 female values, mostly sentinel values such as 3599. Third, wind speed from the weather source was converted from metres per second to kilometres per hour, and the event's start time was set at 09:00 local time because the history pages do not carry a start time. Clock time changes were taken from the IANA time zone of each course point through the `zoneinfo` module, so daylight saving is handled correctly by date and place.

Year and event age are collinear within events: an event fixed effect cannot separate a common time trend from a common ageing trend when every event enters the panel at birth. I therefore estimate the finisher trend on established events, defined as events at least two years past their first held Saturday, and report the all-weeks trend beside it as a sensitivity. The all-weeks figure includes the early growth of young events.

### 2.4 Weather

Daily weather for each event's coordinates and each held Saturday in 2004–2019 was taken from NASA POWER's daily reanalysis product. The variables are mean, maximum and minimum air temperature at two metres, dew point, wet-bulb temperature, relative humidity, precipitation, maximum wind speed, and all-sky surface shortwave radiation. A total of 89316 panel rows at 573 events were joined, 100% of scope rows. Weather is a daily value at the event location, not an hourly value at the start time, so it measures the day rather than the morning.

Weather enters the models in two forms. The continuous form uses one standard deviation of each variable, so that coefficients compare like with like. The indicator form uses thresholds that matter to people and to event teams: freezing rain, a hot day, a wet day and a very windy day. For the unrecorded-Saturday analysis I also bin the raw weather and fit a logistic curve for wind, so that the shape of the relationship can be read rather than only its slope.

### 2.5 Solar geometry and daylight saving

Start times are not in the history pages. I therefore compute the sun's position at each event on each Saturday at 09:00 local clock time, using the NOAA solar equations: day of year, equation of time, solar declination, hour angle, solar elevation and sunrise time. From these I take daylight hours, solar elevation at the assumed start, and minutes from sunrise to the assumed start. The assumed start is a limitation: events that start at 08:00 or 09:30 have their light measured with error. The clock-change analysis does not depend on this assumption for its comparison, because the change moves the assumed start by an hour for every affected event.

### 2.6 Course geometry and terrain

Course routes were measured from the lines that event teams draw on Google My Maps, retrieved from the Internet Archive. Of 93 course lines found, 92 passed the validation rules: a single connected line, plausible length for a five-kilometre route (the drawn line is the full route, not one lap, so the length check is applied to the stored length directly), and a location inside the event's country. Each line was resampled at 10 m spacing and joined to elevation at each point from SRTM 30 m data through OpenTopoData. Climb per kilometre sums the positive elevation changes after a light smoothing that suppresses pixel noise. Corner density counts direction changes at two angle thresholds, 30° and 60° per kilometre. The start gap is the distance between the first route point and the event's listed coordinates.

Course metrics exist for 37 events that also have history rows, because the two lists overlap only partly. Course models are between-event regressions with robust standard errors, not causal estimates: a hillier park may have a different field, and the sample is small.

### 2.7 Statistical analysis

The main models are two-way fixed-effect regressions on the event-Saturday panel. The outcome is either the log of finishers (so coefficients are approximately percentage changes), the winning time in seconds for men and women separately, or a 0/1 indicator for a Saturday on which the event did not record a result. Attendance and winning-time models include event fixed effects, which absorb the event's size, course, city and typical clientele, and week-of-year fixed effects, which absorb the seasonal cycle that all events share. Rainfall and temperature are standardised within the sample, and daytime conditions are entered together so that each coefficient holds the other weather variables fixed. Standard errors are clustered by event. I report Benjamini–Hochberg q-values across each family of coefficients.

Winning-time models use a five-knot spline in mean temperature with 10 °C as reference, so the curve can be U-shaped. The unrecorded-Saturday indicator is analysed within events that have both missing and recorded Saturdays.

Three designs address questions that need more than a within-event correlation. For light I compare the day-length slope across events, within events, and with weather controlled, then use clock changes, which shift morning light by an hour without changing the date. This is a regression-discontinuity-in-time design around the transition Saturday (Hausman and Rapson, 2018): event-by-transition fixed effects, a linear running variable in weeks, a post indicator and event-clustered standard errors. In the northern autumn all treated events change on the same date, so the design uses treated events only. In Australia only some states change clocks, so I add a difference-in-differences comparison (Callaway and Sant'Anna, 2021): treated states are compared with Queensland, Western Australia and the Northern Territory, which receive a pseudo-transition on the same first Saturday of October, and the model adds the interaction of treated and post.

For the local network, I study first events that opened within 10 km of a treated event. Relative week 0 is the neighbour's launch Saturday and weeks −4 to −1 are the reference. The model has event, year and week-of-year fixed effects, clustered by event. Only 138 treated events have an observed neighbour and the estimation sample is 15561 event-weeks. Because only events with parsed history pages can act as neighbours, the design sees part of the exposure and the estimate is a lower bound.

One variance decomposition nests country, event within country, year-by-week and residual for finishers and winning times. A second describes winning concentration within events: top-winner and top-five shares of wins, the Herfindahl index, the longest winning streak, and correlations with field size and event age. Winners are identified by salted hashes; without a name-frequency correction, the share of winners winning at two or more events is an upper bound.

For trends I regress the log of finishers on calendar year with event and week-of-year fixed effects, clustered by event, in established events; the all-weeks version, winning-time trends and the men's–women's winning-time gap are estimated the same way, and the gap is also described by country. RQ3 medians are not tested because they need the full-results release. RQ6 (place, deprivation and composition) and RQ12 (multi-variable specification search) are not estimated: the history backbone has no composition outcomes and no within-country deprivation index. These gaps are listed in the results file.

### 2.8 Reproducibility, ethics and data protection

All results come from one file, `data/paper/results.json`, written by `pipeline/src/paper_analysis.py`. Text numbers are placeholders filled by `pipeline/src/paper_text.py`, which fails the build if any numeric token does not trace to that file or to a design constant; figures come from `pipeline/src/paper_figures.py`. Data are public event-level records. No individual names, ages or clubs are used; winner identifiers are salted hashes as published and I do not attempt to re-identify anyone.

---

## 3. Results

### 3.1 The sample

Table 2 describes the analysis panel by country and in total. The 571 events with weather and finishers in 2004–2019 hold 89316 Saturdays. The median event has 139 Saturdays in the panel, 120 finishers per held week, a men's winning time of 1090 seconds and a women's winning time of 1307 seconds. The typical event is therefore a five-kilometre run with a field of a little over a hundred and winning times of about 18 and 22 minutes. The United Kingdom dominates the count with 311 events and 54524 Saturdays, followed by Australia with 125 events. Ten countries have at least one event with a parsed history page in the analysis window; the rest of the frame's 20 countries either have no history page parsed or only post-2020 rows.

| Country | Events | Saturdays | Weeks per event (median) | Years | Median finishers | Median winning time, men | Median winning time, women | Unrecorded Saturdays |
|---|---:|---:|---:|---|---:|---:|---:|---:|
| United Kingdom | 311 | 54,524 | 156 | 2004-2019 | 134 | 17:53 | 21:18 | 2.8% |
| Australia | 125 | 18,043 | 138 | 2011-2019 | 114 | 18:28 | 21:43 | 2.7% |
| Ireland | 56 | 5,589 | 91 | 2012-2019 | 69 | 18:48 | 22:22 | 2.2% |
| South Africa | 46 | 5,052 | 96 | 2011-2017 | 200 | 19:09 | 23:38 | 1.8% |
| New Zealand | 20 | 3,098 | 104 | 2012-2019 | 74 | 18:36 | 21:54 | 1.4% |
| Denmark | 7 | 2,274 | 327 | 2009-2017 | 39 | 18:37 | 22:41 | 0.4% |
| United States | 5 | 552 | 147 | 2012-2019 | 35 | 18:39 | 23:24 | 11.0% |
| Germany | 1 | 109 | 109 | 2017-2019 | 32 | 18:20 | 24:19 | 0.0% |
| Italy | 1 | 41 | 41 | 2016-2017 | 35 | 18:34 | 23:39 | 0.0% |
| Japan | 1 | 34 | 34 | 2019-2019 | 140 | 17:28 | 21:29 | 12.8% |
| Total | 573 | 89,316 | 139 | 2004-2019 | 120 | 18:10 | 21:47 | 2.7% |

**Table 2.** Analysis panel by country, 2004–2019. Weeks per event, finishers and winning times are medians over event-weeks. Unrecorded Saturdays are the share of in-scope Saturdays on which the event has no recorded result.

### 3.2 Coverage and what is missing

Figure 1 shows the funnel from frame to panel and the distribution of missing Saturdays. Of 2430 frame events, 583 returned a parsed history page, a coverage of 24%. The remaining three quarters of the frame are not in this version: their history pages were not found in the archive, were captured before the history layout existed, or did not parse. This is the first and largest limitation of the paper. It is not random. Older and larger events are more likely to have archived history pages, and the panel is concentrated in the United Kingdom, Australia and Ireland.

Within the events that were parsed, coverage of held Saturdays is high. Of 91748 Saturdays where a parsed event was in scope and expected to hold an event, 2432 were unrecorded (2.65%). Some of these are cancellation weeks: Christmas Day and New Year's Day, when many events do not run, are excluded from this count, but other holidays and bad-weather cancellations are not. The unrecorded rate varies by weather in the way Section 3.5 describes.

![Figure 1](../figures/v3/fig1_coverage.png)

*Figure 1. Coverage of the event-Saturday panel. Left: funnel from the frame of events in the public index to parsed history pages and in-scope Saturdays. Right: share of in-scope Saturdays with no recorded result, by country.*

### 3.3 Where the variation lives

Figure 2 shows the variance decomposition. For the log of finishers, 15.3% of the variance lies between countries, 52.2% between events within a country, 10.7% in the common year-by-week variation, and 21.9% is left in the residual. Most of the variation is between events. A field of 50 and a field of 500 in the same week are a far bigger difference than a wet Saturday and a dry one. This is why weather effects, though reliable, are modest in size: the weather moves the event around its own mean, and the event fixed effect removes the large between-event differences.

Winning times behave differently. For men's winning times, country explains 11.2% of the variance, event within country 39.7%, the common year-by-week term 1.9% and the residual 47.2%. For women the shares are 10.6%, 33.7%, 2.1% and 53.5%. Winning time is much more about who turns up on the day than about which country the event is in.

![Figure 2](../figures/v3/fig2_variance.png)

*Figure 2. Variance decomposition of the log of finishers and of men's and women's winning times, 2004–2019.*

### 3.4 What moves attendance and speed

Table 3 collects the main model estimates and Figure 3 plots them. Within events, finishers rise by 5.28% per standard deviation of mean temperature (q < 0.001), fall by -5.97% per SD of rain (q < 0.001), and fall by -1.75% per SD of maximum wind (q < 0.001). Humidity is essentially flat at 0.08% and not distinguishable from zero (p = 0.778). Sunshine is positive at 2.42% per SD (q < 0.001), which is consistent with its correlation with dry, clear days rather than with an independent effect of light on attendance.

The single-factor models, in which each weather variable is entered alone, give larger coefficients: 4.06% for temperature, -6.79% for rain, -3.51% for wind and 7.98% for sunshine. These models compare rainy Saturdays with dry ones without holding temperature fixed, and weather variables travel together. The full model is the one I rely on. The comparison is a useful reminder that weather effects in an observational season are sensitive to what else is in the model.

The temperature relationship is not linear. A spline with 10 °C as the reference has its minimum at 0 °C, where attendance is -10.5% below the reference level, and its maximum at 26 °C, where attendance is 9.6% above it (non-linearity p < 0.001). At 25 °C attendance is still 8.7% above the 10 °C reference; the curve is asymmetric, with cold costing more than heat at these latitudes.

In rough terms, moving from near freezing to 10 °C goes with about a tenth more finishers, and from 10 °C to 20 °C with about a twentieth more.

Volunteer numbers move in the same direction as finishers but less strongly: temperature 0.5% per SD (p = 0.003) and rain -0.8% per SD (p < 0.001), with wind, humidity and sunshine not distinguishable from zero. Volunteers are more robust to weather than runners, or at least the volunteer rota is.

![Figure 3](../figures/v3/fig3_effects.png)

*Figure 3. Main within-event estimates. Top: percentage change in finishers per standard deviation of each weather variable. Bottom: change in winning time in seconds per standard deviation, for men and women.*

### 3.5 Weather, missing Saturdays and winning times

**Unrecorded Saturdays.** Figure 4 and the second panel of Table 3 show the weather model for the unrecorded-Saturday indicator. Freezing rain adds 3.73 percentage points to the probability that a Saturday has no recorded result (q < 0.001), a very windy day adds 2.22 points (q < 0.001), and a wet day adds 0.93 points (q < 0.001). A hot day reduces the probability by -2.34 points (q < 0.01). In raw shares, 7.05% of freezing-rain Saturdays are unrecorded against 2.36% of other Saturdays; the share is 5.6% when maximum wind reaches 50 km/h, 3.11% at 40–50 km/h and 2.41% below 30 km/h. Days at or above 35 °C have the lowest unrecorded share, 0.95%. Extreme heat is a hot-day attendance effect (Section 3.4), not a data-recording effect.

Some of these Saturdays are events that did not run; others ran without an archivable result page or with an incomplete capture. The history page cannot tell the two apart, and I do not claim that it can. The pattern shows that missingness is not random with respect to weather: it rises in the conditions that make running and volunteering harder. The logistic wind curve rises from a base rate of 2.65% to 2.95% at 40 km/h and reaches its maximum of 4.19% at the top of the observed range (84 km/h). The curve never crosses 5% or 20% within the observed range, and the maximum is not a threshold at which parkrun stops.

**Winning times.** The weather coefficients for winning times are in Table 4. Men's winning times rise by 3.43 s per SD of rain (q < 0.001) and fall by -2.03 s per SD of mean temperature (q < 0.001); humidity adds 1.02 s per SD (p = 0.020) and sunshine is not distinguishable from zero. For women the temperature coefficient is about twice as large, -4.37 s per SD (q < 0.001), rain adds 5.18 s (q < 0.001), and humidity is not distinguishable from zero. A standard deviation of mean temperature is roughly five degrees; a five-degree warmer Saturday makes the women's winning time about four seconds faster and the men's about two seconds faster.

The temperature curves for winning times are U-shaped as well, with a minimum at 10 °C for men and 11 °C for women (non-linearity p < 0.001 in both). Against the 10 °C reference, the men's curve at 0 °C is 8.7 seconds slower and at 25 °C 5.7 seconds slower. The women's curve is steeper: 21.9 seconds slower at 0 °C and 11.0 seconds slower at 25 °C.

These are winning times, set by a handful of fast runners and describing them, not the field. The direction matches the marathon literature (Ely et al., 2007; Vihma, 2010): cold slows runners, heat slows them more steeply above about 20 °C, and rain slows everyone a little. The magnitudes are seconds, not minutes, because the race is short and the comparison is within one event and week of the year.

![Figure 4](../figures/v3/fig4_weather.png)

*Figure 4. Weather and parkrun. Top left: temperature spline for the log of finishers against 10 °C. Top right: share of unrecorded Saturdays by wind and precipitation bin. Bottom left: winning time in seconds against mean temperature for men and women. Bottom right: predicted probability that a Saturday is unrecorded against maximum wind.*

| Outcome | Model | Temperature | Rain | Wind | Humidity | Sunshine | n | Events |
|---|---|---:|---:|---:|---:|---:|---:|---:|
| log finishers | full | +5.28% (<0.001) | -5.97% (<0.001) | -1.75% (<0.001) | +0.08% (0.778) | +2.42% (<0.001) | 89,311 | 571 |
| log finishers | single factor | +4.06% (<0.001) | -6.79% (<0.001) | -3.51% (<0.001) | -3.76% (<0.001) | +7.98% (<0.001) | 89,311 | 571 |
| winning time, men | full | -2.03 s (<0.001) | +3.43 s (<0.001) | +3.28 s (<0.001) | +1.02 s (0.020) | +0.25 s (0.626) | 89,203 | 571 |
| winning time, men | single factor | -0.69 s (0.165) | +4.50 s (<0.001) | +4.14 s (<0.001) | +2.44 s (<0.001) | -4.17 s (<0.001) | 89,203 | 571 |
| winning time, women | full | -4.37 s (<0.001) | +5.18 s (<0.001) | +4.69 s (<0.001) | +0.91 s (0.166) | +0.19 s (0.816) | 89,121 | 571 |
| winning time, women | single factor | -2.46 s (0.003) | +6.54 s (<0.001) | +5.94 s (<0.001) | +3.12 s (<0.001) | -5.97 s (<0.001) | 89,121 | 571 |

**Table 4.** Weather coefficients for finishers and winning times, 2004–2019. Cells give the percentage change (finishers) or seconds (winning times) per standard deviation, with the p-value in brackets. Full models include all five weather variables; single-factor models enter each variable alone. Each model has event and week-of-year fixed effects.

### 3.6 Season, daylight and clock changes

### Season

Figure 5 shows the week-of-year profile of attendance within events, estimated with event fixed effects and a reference of average attendance. The northern pattern, for events at 50° latitude or more, has a peak in week 18 at 11.3% above the reference and a trough in week 50 at -25.5%, an amplitude of 36.7%. The southern pattern, for events south of the equator, peaks in week 5 at 27.7% and troughs in week 29 at -19.7%, an amplitude of 47.5%. The southern cycle is larger and shifted by about half a year, as the seasons are.

New Year is its own phenomenon. Relative to the average week, attendance is -6.7% in week 1, rises to 7.9% in week 2, 8.3% in week 3, 13% in week 4 and 6% in week 5, then settles towards the average (4.5% and 3.6% in weeks 6 and 7). The week between Christmas and New Year is the only week of the year when attendance is below average everywhere, and the first four Saturdays of January are the highest of the year. Resolutions, visiting runners and holiday parkruns are candidate explanations; the data cannot separate them.

### Light

Daylight hours are correlated with attendance across the year, but that slope mixes light with temperature and school holidays. The event-by-event daylight slope, estimated separately for each event across its weeks, has a median of 2.03% per hour of daylight, with an interquartile range of 0.64% to 4.04% across 526 events. If the hypothesis that dark high-latitude winters drive seasonal attendance were strong, the slope would be largest at high latitude. It is the opposite: events at 50° or more have a median slope of 1.61% per hour (344 events), events between 35° and 50° 4.5% (54 events), and events below 35° 4.86% (128 events). High-latitude events have larger seasonal swings in day length but the smallest proportional attendance response per hour of light. The high-latitude-light hypothesis is not supported in this form.

The pooled light models tell the same story. Within event and week of the year, finishers rise by 4.09% per SD of daylight hours (q < 0.001), 4.26% per SD of solar elevation at the assumed start (q < 0.001), and 5.03% per SD of minutes from sunrise (q < 0.001). The three measures are nearly collinear with the season and with temperature and should not be read as separate causal effects.

### Clock changes

Clock changes offer a cleaner test. In autumn, clocks go back and morning daylight returns for a few weeks although the date is late. Within events around the autumn change, attendance jumps by 10.26% in the transition week relative to the weeks before (n = 10,446 event-weeks, 434 events, 1,514 transitions, p < 0.001). The jump is concentrated in the first week and partly reverses afterwards, as a light effect would predict: shortening days eat the extra morning light. In spring, when clocks go forward and mornings are darker, the average change is -0.79% and not distinguishable from zero (p = 0.436, n = 10,221, 435 events, 1,469 transitions). Spring transitions in the northern hemisphere fall on different dates in different countries, and the running-variable model is less sharp there.

Australia gives a sharper comparison because some states change clocks and others do not. Around the first Saturday of October, events in states that change clocks lose -12.29% finishers relative to events in Queensland, Western Australia and the Northern Territory, once the common movement in the window is removed (CI -16.56% to -7.8%, p < 0.001; 2,447 event-weeks at 114 events, 65 treated and 49 control events, 362 event-transitions). The direction agrees with the autumn result: lighter mornings bring more runners, darker mornings fewer. The size needs care. An hour of light moving attendance by more than a tenth is larger than the daylight slope of about 2.03% per hour would predict, and early October is also a school-holiday period in New South Wales and Victoria. The fixed effects remove each event-transition level but not a holiday that hits treated states in the same week. I read the Australian estimate as consistent with light mattering, and as a warning that one-hour discontinuities pick up more than light.

![Figure 5](../figures/v3/fig5_season.png)

*Figure 5. Season and light. Top: week-of-year attendance index for northern events at 50° latitude or more and southern events. Bottom left: week-of-year attendance in January and December. Bottom right: event-level slope of attendance on daylight hours against latitude.*

### 3.7 Courses, terrain and corners

Courses vary in length, climb and corner density across the 92 valid routes. The median length is 4998 m, close to the nominal five kilometres. Climb is skewed: the median is 12 m per km, with a 10th percentile of 6 and a 90th percentile of 17.7. Corner density has a median of 1.3 sharp turns (60° or more) per km, with a 10th percentile of 0.4 and a 90th percentile of 3.6.

Between events, with the log of field size controlled, a one-standard-deviation increase in climb per km is associated with a 59.65 s slower winning time for men (CI 5.11 to 114.2; p = 0.040) and a 79.58 s slower time for women (CI 15.58 to 143.57; p = 0.020). One standard deviation of corner density is associated with a 47.5 s slower men's time (CI 4.68 to 90.31; p = 0.037) and a 52.38 s slower women's time (CI 2.85 to 101.91; p = 0.046). The sample is 34 events and the outcome is winning time, not median time. Climb and corners are correlated in real courses, so each coefficient holds the other fixed. With a 30° corner threshold the corner coefficient is 39.4 s per unit and not significant (p = 0.097); with a 60° threshold it is 121.2 s per unit (p = 0.028). Flat, straight courses are faster; the data cannot say how much of that is the course and how much is the runners it attracts.

Field size itself does not predict attendance in the course model: the climb and corner coefficients on the log of finishers are close to zero and not distinguishable from zero (climb p = 0.410, corners p = 0.075). A hilly course does not fill the car park differently, in this small sample, though its winners are slower.

![Figure 6](../figures/v3/fig6_courses.png)

*Figure 6. Course geometry and terrain. Top left: distribution of climb per km. Top right: distribution of corner density. Bottom: partial relationships of winning times with climb and corner density, adjusting for field size.*

### 3.8 Network dynamics: new neighbours, winning concentration and growth

**A new event nearby.** Figure 7 shows the local network analysis. 138 events had a new neighbour open within 10 km; the median distance between the pair was 7.41 km and 113 neighbours could be used in the model. In the first four weeks after the new event opened, finishers at the existing event were -5.17% lower than in the four weeks before (CI -8.23% to -2.02%; p = 0.002). In weeks 5–12 the difference is -0.52% (p = 0.799), in weeks 13–26 2.03% (p = 0.445), in weeks 27–52 1.98% (p = 0.488) and in the second year 3.11% (p = 0.460). The distant pre-period, weeks −8 to −5, shows a difference of -2.97% (p = 0.092), which is small enough to suggest that the first-month dip is not just a continuation of a pre-existing downward trend, though it is not a formal test of parallel trends.

The first-month dip is the clearest network result in the paper. It is small: a new neighbour costs the older event about five runners in the first month, and the older event recovers. The pattern fits a partly shared local audience and novelty pulling runners to the new event; it is not evidence that new events harm existing ones in the long run.

**Winning concentration.** Within the 546 events with at least one recorded winner, the top winner took a median of 9.5% of the event's wins (10th percentile 5.5%, 90th percentile 17.7%). The top five winners took a median of 29.5% of wins. The median Herfindahl index of wins is 0.0298, the median longest winning streak is 5 weeks and the longest streak in the data is 29 weeks. Concentration is lower in larger fields (rho = -0.212 with field size, p < 0.001) and in older events (rho = -0.258 with event age, p < 0.001). The top winner's share is 11.4% in small fields against 8.1% in large ones. Faster winning times go with larger fields (rho = -0.478 for men, -0.479 for women), as they must if a larger field contains more fast runners.

Across events there are 42670 distinct winning identifiers, of which 10632 (24.92%) appear as a winner at two or more events. This is an upper bound: salted identifiers can collide across people with the same name, and the release has no name-frequency correction.

**Growth and trends.** Figure 7 also shows the trend in finishers. Among established events, finishers grew by 12.55% per year (CI 10.92% to 14.19%; p < 0.001; 367 events, 40603 event-weeks), which is 226% over ten years. The all-weeks estimate is 21.93% per year (626.6% over ten years), but it includes the early growth of new events; the established-event figure is the one to quote for a going concern. Relative to 2004, average established-event attendance was 26.2% higher in 2007, 172.8% higher in 2012 and 506.9% higher in 2019. That is rapid, sustained growth.

Winning times show no comparable trend. Among established events the men's winning time changed by -0.38 s per year (CI -1.42 to 0.65; p = 0.467) and the women's by -1.06 s per year (CI -2.53 to 0.41; p = 0.158). The all-weeks versions are negative for both (-2.7 s per year for men, -6.06 s per year for women), which again reflects new events and their first years more than a trend. The gap between men's and women's winning times has a median of 206 s and a mean of 212.9 s. Its trend is -0.66 s per year (CI -1.98 to 0.66; p = 0.327), so there is no evidence that the gap narrowed or widened. By country the median gap is 203 s in the United Kingdom, 196 s in Australia, 211 s in Ireland, 250 s in South Africa, 200 s in New Zealand, 268 s in Denmark and 227 s in the United States. The winning gap is thus a property of the event and its local field more than of a shifting national trend.

![Figure 7](../figures/v3/fig7_network.png)

*Figure 7. Network and growth. Top left: event-study estimate of the change in finishers at an existing event after a new event opens within 10 km. Top right: distribution of the top winner's share of wins. Bottom left: established-event attendance relative to 2004. Bottom right: median sex gap in winning times by country.*

### 3.9 After the restart, 2021–2024 (descriptive only)

Fifty-five events on history pages carry rows from after the restart, 2903 Saturdays in total, from 2021 to 2024-03-16. These events are 9.4% of the frame, and they are not representative: they are events whose current history page happens to include post-restart weeks, which were overwhelmingly captured more recently than the main panel. Forty-two of the 55 events also have a 2019 baseline. For those, the median ratio of post-restart finishers to the 2019 level is 0.791, a fall of about a fifth, with a median of 238.1 finishers before and 186.6 after. 92.9% of the events with a baseline were below it after the restart. Figure 8 shows the pattern. These numbers describe a small, selected set of events. They are not an estimate of the system-wide recovery, and I make no claim about 2021 and later beyond them.

![Figure 8](../figures/v3/fig8_post2021.png)

*Figure 8. Post-restart finishers relative to the 2019 baseline for the 42 events with both, descriptive only.*

---

## 4. Discussion

### 4.1 Principal findings

I assembled an event-Saturday panel for 2430 parkrun events from the public index and parsed the history pages of 583 of them, a quarter of the frame, from Internet Archive captures. The resulting panel holds 93573 Saturdays and 16180020 finisher records, and its 2004–2019 analysis window holds 89316 Saturdays and 15291787 finishers at 573 events. To my knowledge it is the first open event-level panel of parkrun at this scale.

The results answer some questions cleanly and leave others open. Within events, weather moves attendance in the expected direction: warmth raises it, rain lowers it, and the temperature relationship is hump-shaped with a cold penalty that is larger than the warm one at these latitudes. Winning times show the same hump shape with a minimum near 10–11 °C and a steeper penalty for women than for men. Missing Saturdays are not random: freezing rain, strong wind and wet days all raise the probability that a Saturday has no recorded result, while hot days lower it. New Year is the strongest calendar effect in the data, with a dip in week 1 and a surge in weeks 2–5. A new event within 10 km is followed by a dip of about five finishers in the older event for one month, and no lasting gap. Established events grew by about 12.55% a year from 2004 to 2019, while their winning times and the sex gap in winning times did not trend.

Two results need more caution. The clock-change estimates point the same way in the northern autumn and in Australia, and the Australian difference-in-differences estimate is large, -12.29%. But the Australian comparison runs across states whose school holidays and weather differ in early October, the northern spring estimate is null, and the event-by-event daylight slopes are steeper at low latitude than at high latitude, contradicting the simplest high-latitude-darkness hypothesis. Light matters, but not as a clean, large, universal effect. The course results are between-event correlations on 34 events: hills and corners go with slower winning times, but the runners who choose them differ from those who choose flat courses.

### 4.2 Comparison with the literature

The weather results agree with the marathon literature in direction. Ely et al. (2007), Vihma (2010) and Knechtle et al. (2019) all find an optimum in mild-to-cool conditions and slowing at both extremes, and the winning-time spline here has the same U-shape with its minimum around 10–11 °C. Mantzios et al. (2022) find effects that differ by distance; at five kilometres a few seconds per degree fits a short race. The contribution is the design: event and week-of-year fixed effects in a weekly panel, with no between-city or between-season confound.

The attendance results add a side of weather that the performance literature does not study. Rain lowers attendance, and freezing rain and high wind raise the chance that a Saturday has no recorded result. This is, to my knowledge, the first estimate of that weather gradient across countries and years. It matters to anyone using parkrun history as a health data source: missing weeks cluster in bad weather and winter, so averages over held weeks lean towards mild conditions.

The January surge and the growth in attendance speak to the public health literature on parkrun's reach (Grunseit et al., 2017; Grunseit et al., 2020; Reece et al., 2022). The surge is consistent with resolution-driven participation, though the data cannot separate new runners from returning ones. Growth of about 12.55% a year at established events shows that expansion was not only a matter of opening new events: the same events grew bigger. A new event takes a small, temporary bite out of its older neighbour's field and then the neighbour recovers, which fits partly shared local demand rather than cannibalisation.

The variance decomposition connects to the geography of participation. Most attendance variance is between events, not between weeks, and winning times vary mostly within events. That is why RQ6 matters: what could explain the large between-event differences is exactly what the history pages do not carry. I did not estimate those coefficients and prefer to say so rather than substitute a weak proxy.

### 4.3 What the data can and cannot support

Three claims are well supported. First, within-event weather effects are robust to event and week-of-year fixed effects, to the single-factor versus full-model comparison, and to false-discovery-rate correction. Second, missingness of history rows is weather-related, and the direction is consistent across indicators and bins. Third, established events grew rapidly and steadily in attendance between 2004 and 2019 without a corresponding trend in winning times.

Three claims are suggestive but not settled. First, the light effect: the autumn and Australian discontinuities agree in sign, but the Australian estimate is large and potentially confounded by school holidays, and the cross-event daylight slopes do not fit a simple high-latitude story. Second, the course effects: climb and corner density are associated with slower winning times in a small between-event sample, at the 30° corner threshold the estimate is not significant, and course and runner selection cannot be separated. Third, the new-neighbour dip: it is well identified for the events whose neighbours have parsed history pages, but the design sees only part of the exposure and the sample of treated events is modest.

Several questions are not answered at all in this version. The median-time and distribution questions (RQ3 medians) need the full-results release, because winners are not the field. Place, deprivation and composition (RQ6) need the full-results release and the census and area joins. The multi-variable specification search (RQ12) needs the same joins for the whole frame, not the 398-event census sample. The ERA5-versus-stations weather validation was not run because the planned weather host was unavailable. These are recorded in the results file under `not_estimated`.

### 4.4 Limitations

The largest limitation is coverage. Only 24% of the frame's events have a parsed history page. The missing three quarters are not missing at random: they are more likely to be newer events, events in younger parkrun countries, and events whose pages were never archived or changed layout before a capture. Every share and mean in this paper is therefore a share or mean of the covered quarter of the frame, and the panel over-represents the United Kingdom and the early years. I describe the panel as a panel of 573 events, not as parkrun worldwide.

The second limitation is time. The history page does not carry the start time, so solar geometry is computed at 09:00 local time. The weather is a daily reanalysis value at the event coordinates, not an hourly station record at the start. Daily maximum temperature and daily rain are coarser than a morning observation. Degrees of latitude and the start-time assumption both add measurement error to the light variables.

Third, the history page records winners only, and winners are a small, self-selected group. Finishers and volunteers are counts of participations, not unique people. Missing Saturdays mix cancellations, unposted results and archive gaps, and the page cannot distinguish them.

The fourth limitation is the design of the trend analysis. Calendar year and event age are collinear within event fixed effects. The established-event trend avoids the first two years of each event but does not fully separate growth from ageing. The all-weeks trend is reported for comparison, and neither should be extrapolated outside 2004–2019.

The fifth limitation is the post-restart description. Fifty-five events carry rows from 2021 onward and 42 have a 2019 baseline; they are not a random sample, so the post-restart figures describe those events and nothing more.

### 4.5 The case for an open parkrun dataset

The most useful result of this phase may be methodological. A quarter of parkrun's event history can be assembled from public web captures with provenance, validation and reproducible code, and that quarter already supports well-identified within-event estimates. The remaining three quarters exist on the live site. An open release of event history and anonymised full results, with salted identifiers and no row-level data for children or named individuals, would let the questions in this paper be answered for the whole system. A research-access agreement would be a reasonable middle path. Until then, history pages and the Internet Archive remain the only open route, and this panel shows both their reach and their ceiling.

### 4.6 Future work

Four pieces of work would complete the paper. First, finish the full-results sweep on the archive, which runs as a self-resuming cloud job, and add median finish times, age and sex composition and place. Second, build place joins for the whole frame, with population, area type and a deprivation index, so that RQ6 and RQ12 can be estimated. Third, widen history coverage from the parsed quarter to the whole frame. Fourth, replace daily weather with hourly records at the start time where available, and run the ERA5-versus-stations validation this phase could not run. Each item is scoped in the project's data plan; none needs simulated data, only patience with public sources.

---

## 5. Conclusion

I built a two-decade, event-Saturday panel of parkrun from public archive captures and joined it to reanalysis weather, computed solar geometry and measured course routes. Within events and weeks of the year, attendance rises with temperature up to the mid-twenties and falls with rain and wind; winning times are slowest in the cold and in the heat and fastest near 10 °C; missing Saturdays cluster in freezing rain and strong wind; New Year brings a dip and then a surge; a new event within 10 km costs its older neighbour a few finishers for a month and no more; and established events grew by about 12.55% a year without their winning times trending. The panel covers a quarter of parkrun events and cannot yet answer the place and full-results questions. Those gaps are stated, not filled. An open release of the whole history would let the next version close them.

---

## Statements

**Ethics approval and consent.** This study analysed publicly available aggregate event records and derived data. No human participants were recruited, and no individual-level personal data were used. Ethics approval was not required for secondary analysis of public aggregate data under the project's data-protection review.

**Data availability.** Derived data, analysis code and the results file are in the project repository (`pipeline/src/paper_analysis.py`, `data/paper/results.json`, `figures/v3/`). Raw event history records remain subject to parkrun's terms; the provenance fields allow each record to be traced to its Internet Archive capture.

**Competing interests.** The author declares no competing interests.

**Funding.** This research received no specific grant.

**Author contributions.** The author designed the study, built the data pipeline, ran the analysis and wrote the manuscript.

**Use of AI.** The author used an AI coding assistant for code development and for language editing, and checked all outputs, code and numbers.

**Acknowledgements.** parkrun publishes event history pages openly, and the Internet Archive, NASA POWER and OpenTopoData make their data available at no cost. The author thanks the parkrun volunteers and event teams whose weekly work generates these records.

---

## References

Callaway, B. and Sant'Anna, P. H. C. (2021). Difference-in-differences with multiple time periods. *Journal of Econometrics*, 225(2), 200–230. doi:10.1016/j.jeconom.2020.12.001

Ely, M. R., Cheuvront, S. N., Roberts, W. O. and Montain, S. J. (2007). Impact of weather on marathon-running performance. *Medicine & Science in Sports & Exercise*, 39(3), 487–493. doi:10.1249/mss.0b013e31802d3aba

Grunseit, A. C., Richards, J. and Merom, D. (2017). Running on a high: parkrun and personal well-being. *BMC Public Health*, 17, 59. doi:10.1186/s12889-017-4620-1

Grunseit, A. C., Richards, J., Reece, L., Bauman, A. and Merom, D. (2020). Evidence on the reach and impact of the social physical activity phenomenon parkrun: a scoping review. *Preventive Medicine Reports*, 20, 101231. doi:10.1016/j.pmedr.2020.101231

Hausman, C. and Rapson, D. S. (2018). Regression discontinuity in time: considerations for empirical applications. *Annual Review of Resource Economics*, 10, 533–552. doi:10.1146/annurev-resource-121517-033306

Knechtle, B., Di Gangi, S., Rüst, C. A., Villiger, E., Rosemann, T. and Nikolaidis, P. T. (2019). The role of weather conditions on running performance in the Boston Marathon from 1972 to 2018. *PLoS ONE*, 14(3), e0212797. doi:10.1371/journal.pone.0212797

Mantzios, K., Ioannou, L. G., Panagiotaki, Z., Ziaka, S., Périard, J. D., Racinais, S. and Flouris, A. D. (2022). Effects of weather parameters on endurance running performance: discipline-specific analysis of 1258 races. *Medicine & Science in Sports & Exercise*, 54(1), 153–161. doi:10.1249/MSS.0000000000002769

Minetti, A. E., Moia, C., Roi, G. S., Susta, D. and Ferretti, G. (2002). Energy cost of walking and running at extreme uphill and downhill slopes. *Journal of Applied Physiology*, 93(3), 1039–1046. doi:10.1152/japplphysiol.01177.2001

Morris, P. and Scott, H. (2019). Not just a run in the park: a qualitative exploration of parkrun and mental health. *Advances in Mental Health*, 17(2), 110–123. doi:10.1080/18387357.2018.1509011

Mundlak, Y. (1978). On the pooling of time series and cross section data. *Econometrica*, 46(1), 69–85. doi:10.2307/1913646

Quirk, H. and Haake, S. J. (2022). Change in health, wellbeing and physical activity levels during the COVID-19 pandemic. *Health Promotion International*. doi:10.1093/heapro/daac012

Reece, L. J., Owen, K., Graney, M., Jackson, C., Shields, M. and Bauman, A. (2022). Barriers to initiating and maintaining participation in parkrun. *BMC Public Health*, 22, 83. doi:10.1186/s12889-022-12546-w

Schneider, P. P., Smith, R. A., Bullas, A. M. and Quirk, H. (2019). Where should new parkrun events be located? Modelling the potential impact of new events. *medRxiv* (preprint). doi:10.1101/19004143

Vihma, T. (2010). Effects of weather on the performance of marathon runners. *International Journal of Biometeorology*, 54(3), 297–306. doi:10.1007/s00484-009-0280-x

Weiss, K., Valero, D., Villiger, E., Scheer, V., Thuany, M., Nikolaidis, P. T., Rosemann, T. and Knechtle, B. (2022). Relationship between running performance and weather in elite marathoners competing in World Marathon Majors. *Scientific Reports*, 12, 20984. doi:10.1038/s41598-022-25901-z

Wiltshire, G. and Stevinson, C. (2018). Exploring the role of social capital in community-based physical activity: qualitative insights from parkrun. *Qualitative Research in Sport, Exercise and Health*, 10(1), 47–62. doi:10.1080/2159676X.2017.1376347

---

## Data sources

parkrun public event index (`events.json`), event history pages and course pages as captured by the Internet Archive. NASA POWER daily reanalysis (MERRA-2) via the POWER API. OpenTopoData SRTM 30 m elevation service. NOAA solar equations. IANA time zone database via `timezonefinder` and Python `zoneinfo`.
