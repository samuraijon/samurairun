# How weather, daylight, terrain and neighbourhood shape attendance and performance at parkrun worldwide across two decades: a secondary open-data analysis

**Running head:** What shapes parkrun attendance and performance

**Version:** 3.0, 18 December 2026

**Author:** [single author; affiliation and contact to be added at submission]

---

## Abstract

parkrun is a weekly, free, timed five-kilometre event held in {{frame.frame_countries}} countries, yet two decades of its event-level record have not been assembled for open analysis. I took the {{frame.frame_events:,}} events in the public event index and parsed the event history pages of {{frame.events_with_history}} of them ({{frame.share_history_pct}}%) from Internet Archive captures. The resulting file holds {{frame.saturdays:,}} Saturdays and {{frame.finishers:,}} finisher records. After I excluded 2020 and the suspension period, the analysis panel covers {{frame.scope_saturdays:,}} Saturdays at {{frame.scope_events}} events and {{frame.scope_finishers:,}} finishers; rows from 2021 onward are used for description only. Daily weather comes from NASA POWER reanalysis, checked against Meteostat station records at 50 events; solar geometry is computed from NOAA equations at an assumed 09:00 start. Models use event, year and week-of-year fixed effects with event-clustered standard errors.

Within events, attendance is {{rq1.full.temp_mean.pct_per_sd}}% higher per standard deviation of mean temperature and {{rq1.full.precip.pct_per_sd}}% lower per SD of rain, with a strongly non-linear temperature curve. Winning times slow in the cold and, for women, improve with warmth up to about {{rq3.temp_curve.female.min_at_c}} °C; for men they fall across the observed range to {{rq3.temp_curve.male.min_at_c}} °C. About {{rq2.share_pct}}% of Saturdays are missing from the history pages, and the share is highest in freezing rain and strong wind. In Australia, a clocks-forward change is followed by lower attendance than in states that do not change clocks ({{rq5.dst.au_did.pct}}%), though school holidays may contribute. A new event within 10 km is followed by a change of {{rq8.bins.b0_4.pct}}% in finishers in its first month. Established events grew by {{rq11.finishers_trend.per_year}}% per year between 2004 and 2019. Place, deprivation and full-results questions are not estimated and are reported as gaps.

---

## 1. Introduction

parkrun is one of the largest regular mass-participation physical activity schemes in the world. It started as a single weekly five-kilometre run in a London park in October 2004 and spread to {{frame.frame_countries}} countries. Each event is free, timed, and held at the same time each week in a public space. Participants register once, carry a personal barcode, and receive a finish time and a position. To take part, a person only needs to turn up. The events are run by volunteers. This low barrier is the feature that public health researchers most often point to, and it makes attendance a weekly choice made in the open: under the weather, in daylight or dark, on a course with its own hill and corners, and increasingly near another parkrun event.

Research on parkrun has been mostly small in scale. Survey studies show that participants report better well-being and more physical activity (Grunseit et al., 2017). A scoping review finds wide reach but calls for stronger designs (Grunseit et al., 2020). Qualitative work examines social capital (Wiltshire and Stevinson, 2018), mental health (Morris and Scott, 2019) and the barriers that stop people starting or continuing (Reece et al., 2022). Work on the location of events asks who has access (Schneider et al., 2019). That literature rests almost entirely on self-reported samples of participants and says little about the weekly flow of finishers at each event over many years.

A second literature studies weather and running performance. Ely et al. (2007) showed that marathon finish times slow in heat and in cold, with an optimum in cool conditions. Vihma (2010) and Knechtle et al. (2019) found similar patterns in large marathon fields. Mantzios et al. (2022) compared distances, and Weiss et al. (2022) studied elite marathoners. These studies use one race a year, few locations and mostly marathon or elite samples, so they cannot easily separate weather from place. A weekly event that runs every Saturday in the same place for years offers a cleaner design: the event and the week of the year are held fixed, and the weather varies.

The obstacle is data. parkrun publishes a history page for each event. The page lists every Saturday the event has been held, with the finishers, the volunteers, the male and female winners, and a link to the full results for progressive weeks. The full results lists are needed to study median finish times, age and sex composition, and place. They sit behind a weekly archive that is designed for participants, not for bulk research access. I use the event history pages parsed from the Internet Archive in earlier phases of this project, joined to weather, solar geometry and measured course routes, to answer the questions the history pages can answer, and I state plainly which they cannot.

The paper has four aims. The first is to describe the panel: how many events have histories, its coverage, its Saturdays and finishers, and where the missing weeks fall. The second is to estimate how weather and daylight move attendance, the number of unrecorded Saturdays, and winning times, holding each event and week of the year fixed. The third is to add the built environment, using course length, climb and corner density measured from the routes that event teams draw on maps, and the local network, using the opening of a new event close to an existing one. The fourth is to describe how finishers and winning times changed over time, and what happened at the small number of events with post-restart records. Throughout, I ask what the data support, and where the answer is no, I say so.

---

## 2. Methods

### 2.1 Frame and sources

The frame is every event listed in parkrun's public event index in its current form, {{frame.frame_events:,}} events in {{frame.frame_countries}} countries. The index is a static public file. History pages list each held Saturday with finishers, volunteers and the male and female winning times. Full results pages list every finisher with position, identifier, time and sometimes age group and club. Course routes are the lines that event teams draw on Google My Maps and link from their course pages.

Table 1 lists each source and its status. Two features of the source plan changed during this phase. First, Open-Meteo, which was to supply ERA5 hourly weather and elevation, refused requests from the shared analysis address with HTTP status 429 when the join ran. I therefore used NASA POWER daily reanalysis (MERRA-2) for weather and OpenTopoData SRTM 30 m elevation for height. The weather substitution was tested against Meteostat station records at 50 events (Section 2.4). Second, the full-results sweep is still running on the archive, so this version uses the history pages only.

{{table:sources}}

**Table 1.** Sources used in paper v3 and their status.

### 2.2 Event history acquisition and validation

History pages were acquired from the Internet Archive only: for each event the crawler walked captures newest first and stopped at the first successful one. The acquisition is logged with a crawler ledger. Each record is meant to carry six provenance fields (source URL, capture timestamp, archive request URL, fetch time, content hash and parser version); the content-hash backfill is unfinished, so some rows still lack a hash, and `STATUS.md` records the count. History pages are read by one parser; the two-parser agreement rule (DAT-08) applies to full-results weeks, which this version does not use. In total, {{frame.events_with_history}} of the {{frame.frame_events:,}} frame events ({{frame.share_history_pct}}%) returned a parsed history page. The rest failed for reasons in the crawl ledger: no capture, a capture older than the history page, or an unreadable layout.

Counts in this paper are summed over rows that record them: {{frame.scope_finishers_missing_rows}} in-scope rows carry no finisher count and {{frame.volunteers_missing_rows}} rows carry no volunteer count. Missing counts are left missing and are never treated as zero.

The union of parsed weeks is {{frame.saturdays}} event-Saturdays, spanning {{frame.first_date}} to {{frame.last_date}}. A row has an event key, a date, finishers, volunteers, male and female winning times, and the salted winner identifiers. Across the whole history file the rows contain {{frame.finishers}} finisher records, {{frame.volunteers}} volunteer records and {{frame.weeks_both_winners}} weeks with both winning times.

### 2.3 The analysis window and the cleaning rules

The analysis panel covers 2004 to 2019. Weeks in 2020 and the suspension period are excluded, because events were stopped and then restarted under restrictions that changed the meaning of attendance. Rows from 2021 onward exist only for the events whose history pages include post-restart weeks; they are described in Section 3.10 and are never pooled with the main panel. The 2004–2019 panel has {{frame.scope_saturdays}} Saturdays at {{frame.scope_events}} events.

Three cleaning rules, written into code, follow. First, in {{cleaning.mmss_events}} events the winning time fields store minutes and seconds as four digits, so that 1827 means 18:27 and not 1827 seconds. For each event the median raw value was compared with a threshold of 1500 seconds, and events above it were converted by reading the digits as minutes and seconds. This affected {{cleaning.mmss_rows:,}} rows. Second, winning times outside a valid window of {{cleaning.valid_min_secs}}–{{cleaning.valid_max_secs}} seconds (10:00 to 40:00) were set to missing; this removed {{cleaning.male_secs_out_of_range}} male and {{cleaning.female_secs_out_of_range}} female values, mostly sentinels such as 3599. After cleaning, observed times range from {{cleaning.male_secs_observed_min}} to {{cleaning.male_secs_observed_max}} seconds for men and from {{cleaning.female_secs_observed_min}} to {{cleaning.female_secs_observed_max}} seconds for women. Third, wind speed from the weather source was converted from metres per second to kilometres per hour, and the event's start time was set at 09:00 local time because the history pages do not carry a start time. Clock time changes were taken from the IANA time zone of each course point through the `zoneinfo` module, so daylight saving is handled correctly by date and place.

Year and event age are collinear within events: an event fixed effect cannot separate a common time trend from a common ageing trend when every event enters the panel at birth. I therefore estimate the finisher trend on established events, defined as events at least two years past their first held Saturday, and report the all-weeks trend beside it as a sensitivity. The all-weeks figure includes the early growth of young events.

### 2.4 Weather

Daily weather for each event's coordinates and each held Saturday in 2004–2019 was taken from NASA POWER's daily reanalysis product. The variables are mean, maximum and minimum air temperature at two metres, dew point, wet-bulb temperature, relative humidity, precipitation, mean and maximum wind speed, and all-sky surface shortwave radiation. A total of {{frame.rows_with_weather}} panel rows at {{frame.events_with_weather}} events were joined, {{frame.weather_share_scope_pct}}% of scope rows. Weather is a daily value at the event location, not an hourly value at the start time, so it measures the day rather than the morning.

Weather enters the models in two forms: one standard deviation of each continuous variable, and indicators for freezing rain, a hot day, a wet day and a very windy day. For the unrecorded-Saturday analysis I also bin raw weather and fit a logistic curve for wind.

The weather inputs are validated on 50 events, sampled within country quotas, whose nearest Meteostat station has a daily inventory covering 2004–2019 and lies within 10 km. Daily station observations (forecast-model values excluded) are compared with NASA POWER on the held Saturdays of those events. ERA5 could not be compared because Open-Meteo again answered HTTP 429.

### 2.5 Solar geometry and daylight saving

Start times are not in the history pages. I therefore compute the sun's position at each event on each Saturday at 09:00 local clock time, using the NOAA solar equations: day of year, equation of time, solar declination, hour angle, solar elevation and sunrise time. From these I take daylight hours, solar elevation at the assumed start, and minutes from sunrise to the assumed start. The assumed start is a limitation: events that start at 08:00 or 09:30 have their light measured with error. The clock-change analysis does not depend on this assumption for its comparison, because the change moves the assumed start by an hour for every affected event.

### 2.6 Course geometry and terrain

Course routes were measured from the lines that event teams draw on Google My Maps, retrieved from the Internet Archive. Of {{rq4.courses_measured}} course lines found, {{rq4.courses_valid}} passed validation: a single connected line, plausible length for a five-kilometre route (the drawn line is the full route, not one lap, so the length check is applied to the stored length directly), and a location inside the event's country. Each line was resampled at 10 m spacing and joined to elevation at each point from SRTM 30 m data through OpenTopoData. Climb per kilometre sums the positive elevation changes after a light smoothing that suppresses pixel noise. Corner density counts direction changes of 45° or more per kilometre; 30° and 60° thresholds are computed as sensitivity checks. The start gap is the distance between the first route point and the event's listed coordinates.

Course metrics exist for {{rq4.matched_events}} events that also have history rows. The between-event models use events with at least 20 held weeks and include country fixed effects, with heteroskedasticity-robust (HC1) standard errors. They are not causal estimates: a hillier park may have a different field, and the sample is small.

### 2.7 Statistical analysis

The main models are two-way fixed-effect regressions on the event-Saturday panel. The outcome is either the log of finishers (so coefficients are approximately percentage changes), the winning time in seconds for men and women separately, or a 0/1 indicator for a Saturday on which the event did not record a result. Attendance and winning-time models include event fixed effects, which absorb the event's size, course, city and typical clientele (the within-event estimator; Mundlak, 1978), year fixed effects and week-of-year fixed effects, which absorb the common seasonal cycle. Rainfall and temperature are standardised within the sample, and daytime conditions are entered together so that each coefficient holds the other weather variables fixed. Standard errors are clustered by event. I report Benjamini–Hochberg q-values across each family of coefficients.

Winning-time models use a five-knot spline in mean temperature with 10 °C as reference, so the curve can be U-shaped. The unrecorded-Saturday indicator is analysed within events that have both missing and recorded Saturdays.

Three designs address questions that need more than a within-event correlation. For light I compare the day-length slope across events, within events, and with weather controlled, then use clock changes, which shift morning light by an hour without changing the date. This is a regression-discontinuity-in-time design around the transition Saturday (Hausman and Rapson, 2018): event-by-transition fixed effects, a linear running variable in weeks, a post indicator and event-clustered standard errors. Transitions are pooled by direction: the clocks-back pool covers October and November changes in the northern hemisphere and April changes in Australia and New Zealand, and the clocks-forward pool covers March and April in the north and September and October in the south. Dates therefore differ by country and event, and each event-by-transition has its own fixed effect. In Australia only some states change clocks, so I add a difference-in-differences comparison (Callaway and Sant'Anna, 2021): treated states are compared with Queensland, Western Australia and the Northern Territory, which receive a pseudo-transition on the same first Saturday of October, and the model adds the interaction of treated and post.

For the local network, I study first events that opened within 10 km of a treated event. Relative week 0 is the neighbour's launch Saturday and weeks −4 to −1 are the reference. The model has event, year and week-of-year fixed effects, clustered by event. Only {{rq8.treated_events}} treated events have an observed neighbour and the estimation sample is {{rq8.n}} event-weeks. Because only events with parsed history pages can act as neighbours, the design sees part of the exposure and the estimate is a lower bound.

One variance decomposition nests country, event within country, year-by-week and residual for finishers and winning times. A second describes winning concentration within events: top-winner and top-five shares of wins, the Herfindahl index, the longest winning streak, and correlations with field size and event age. Winners are identified by salted hashes; without a name-frequency correction, the share of winners winning at two or more events is an upper bound.

For trends I regress the log of finishers on calendar year with event and week-of-year fixed effects, clustered by event, in established events; the all-weeks version, winning-time trends and the men's–women's winning-time gap are estimated the same way, and the gap is also described by country. RQ3 medians are not tested because they need the full-results release. RQ6 (place, deprivation and composition) and RQ12 (multi-variable specification search) are not estimated: the history backbone has no composition outcomes and no within-country deprivation index. These gaps are listed in the results file.

### 2.8 Reproducibility, ethics and data protection

All results come from one file, `data/paper/results.json`, written by `pipeline/src/paper_analysis.py`. Text numbers are placeholders filled by `pipeline/src/paper_text.py`, which fails the build if any numeric token does not trace to that file or to a design constant; figures come from `pipeline/src/paper_figures.py`. Data are public event-level records. No individual names, ages or clubs are used; winner identifiers are salted hashes as published and I do not attempt to re-identify anyone.

---

## 3. Results

### 3.1 The sample

Table 2 describes the analysis panel by country and in total. The analysis panel holds {{frame.scope_saturdays:,}} Saturdays at {{frame.scope_events}} events; {{rq1.full_n:,}} Saturdays at {{rq1.full_events}} events enter the full weather model, after rows with missing finishers and two one-week events drop out. The median event has {{table2.10.weeks_median}} Saturdays in the panel, {{table2.10.median_finishers}} finishers per held week, a men's winning time of {{table2.10.median_male_secs}} seconds and a women's winning time of {{table2.10.median_female_secs}} seconds. The United Kingdom dominates the count with {{table2.0.events}} events and {{table2.0.saturdays}} Saturdays, followed by Australia with {{table2.1.events}} events. 10 countries have at least one event with a parsed history page in the analysis window; the rest of the frame's {{frame.frame_countries}} countries either have no history page parsed or only post-2020 rows.

{{table:sample}}

**Table 2.** Analysis panel by country, 2004–2019. Weeks per event, finishers and winning times are medians over event-weeks. Unrecorded Saturdays are the share of in-scope Saturdays on which the event has no recorded result.

### 3.2 Coverage and what is missing

Figure 1 shows the funnel from frame to panel and the distribution of missing Saturdays. Of {{frame.frame_events:,}} frame events, {{frame.events_with_history}} returned a parsed history page, a coverage of {{frame.share_history_pct}}%. The remaining three quarters of the frame are not in this version: their history pages were not found in the archive, were captured before the history layout existed, or did not parse. This is the first and largest limitation of the paper. It is unlikely to be random: the panel is concentrated in the United Kingdom, Australia and Ireland and in the early years.

Within the events that were parsed, coverage of held Saturdays is high. Of {{rq2.saturdays_total:,}} Saturdays where a parsed event was in scope and expected to hold an event, {{rq2.unrecorded:,}} were unrecorded ({{rq2.share_pct}}%). Some of these are cancellation weeks: Christmas Day and New Year's Day, when many events do not run, are excluded from this count, but other holidays and bad-weather cancellations are not. The unrecorded rate varies by weather in the way Section 3.6 describes.

![Figure 1](../figures/v3/fig1_coverage.png)

*Figure 1. Coverage of the event-Saturday panel. Left: funnel from the frame of events in the public index to parsed history pages and in-scope Saturdays. Right: share of in-scope Saturdays with no recorded result, by country.*

### 3.3 Where the variation lives

Figure 2 shows the variance decomposition. For the log of finishers, {{rq7.log_finishers.country_pct}}% of the variance lies between countries, {{rq7.log_finishers.event_within_country_pct}}% between events within a country, {{rq7.log_finishers.year_week_pct}}% in the common year-by-week variation, and {{rq7.log_finishers.residual_pct}}% is left in the residual. Most of the variation is between events. A field of 50 and a field of 500 in the same week are a far bigger difference than a wet Saturday and a dry one. This is why weather effects, though reliable, are modest in size: the weather moves the event around its own mean, and the event fixed effect removes the large between-event differences.

Winning times behave differently. For men's winning times, country explains {{rq7.male_secs.country_pct}}% of the variance, event within country {{rq7.male_secs.event_within_country_pct}}%, the common year-by-week term {{rq7.male_secs.year_week_pct}}% and the residual {{rq7.male_secs.residual_pct}}%. For women the shares are {{rq7.female_secs.country_pct}}%, {{rq7.female_secs.event_within_country_pct}}%, {{rq7.female_secs.year_week_pct}}% and {{rq7.female_secs.residual_pct}}%. Winning time is much more about who turns up on the day than about which country the event is in.

![Figure 2](../figures/v3/fig2_variance.png)

*Figure 2. Variance decomposition of the log of finishers and of men's and women's winning times, 2004–2019.*

### 3.4 Validation of the weather data

Table 3 compares NASA POWER with Meteostat station observations at the 50 validation events. Mean temperature correlates r = {{weather_validation.nasa_vs_station.temp_mean.r:.2f}} (n = {{weather_validation.nasa_vs_station.temp_mean.n:,}}), with a bias of {{weather_validation.nasa_vs_station.temp_mean.bias:+.2f}} °C and an RMSE of {{weather_validation.nasa_vs_station.temp_mean.rmse:.2f}} °C; minimum and maximum temperature correlate {{weather_validation.nasa_vs_station.temp_min.r:.2f}} and {{weather_validation.nasa_vs_station.temp_max.r:.2f}}. Rain is noisier (r = {{weather_validation.nasa_vs_station.precip.r:.2f}}, RMSE {{weather_validation.nasa_vs_station.precip.rmse:.2f}} mm/day), as expected for a point gauge against a grid value, and mean wind correlates {{weather_validation.nasa_vs_station.wind_mean.r:.2f}}, with NASA POWER higher by {{weather_validation.nasa_vs_station.wind_mean.bias:.1f}} km/h. Between {{weather_validation.sample.n_min:,}} (rain) and {{weather_validation.sample.n_max:,}} (maximum temperature) of the {{weather_validation.sample.saturdays:,}} held Saturdays have both values. Temperature is therefore well reproduced; rain and wind carry more measurement error. The 50 events span {{weather_validation.sample.countries_n}} countries (median station distance {{weather_validation.sample.median_station_distance_km}} km).

{{table:validation}}

**Table 3.** Validation of NASA POWER daily weather against Meteostat station observations at 50 events, held Saturdays 2004–2019. n is the number of Saturdays with both a NASA POWER and a station value; bias is NASA POWER minus the station value in the variable's unit; limits of agreement are the mean bias ± 1.96 SD of the daily difference.

### 3.5 What moves attendance and speed

Table 4 collects the main model estimates and Figure 3 plots them. Within event, year and week of the year, finishers change by {{rq1.full.temp_mean.pct_per_sd}}% per standard deviation of mean temperature (q < 0.001), {{rq1.full.precip.pct_per_sd}}% per SD of rain (q < 0.001), {{rq1.full.wind_max.pct_per_sd}}% per SD of maximum wind (q < 0.001) and {{rq1.full.radiation.pct_per_sd}}% per SD of sunshine (q < 0.001). Humidity is close to zero at {{rq1.full.humidity.pct_per_sd}}% and not distinguishable from zero (p = {{rq1.full.humidity.p:.3f}}). The sunshine coefficient is consistent with clear dry days rather than with an independent effect of light on attendance.

The single-factor models, in which each weather variable is entered alone, give larger coefficients for every variable: {{rq1.single.temp_mean.pct_per_sd}}% for temperature, {{rq1.single.precip.pct_per_sd}}% for rain, {{rq1.single.wind_max.pct_per_sd}}% for wind, {{rq1.single.humidity.pct_per_sd}}% for humidity and {{rq1.single.radiation.pct_per_sd}}% for sunshine. These models compare warm Saturdays with cold ones without holding rain or wind fixed, and weather variables travel together. The full model is the one I rely on; the gap between the two shows how sensitive single-variable weather comparisons are to what else is in the model.

The temperature relationship is not linear. A spline with 10 °C as the reference is lowest at {{rq1.temp_curve.min_at_c}} °C, where attendance is {{pct:rq1.temp_curve.min_value}}% relative to the reference, and highest at {{rq1.temp_curve.max_at_c}} °C, where it is {{pct:rq1.temp_curve.max_value}}% relative to it (non-linearity p < 0.001). At 5 °C it is {{pct:rq1.temp_curve.value_at_5}}%, at 15 °C {{pct:rq1.temp_curve.value_at_15}}% and at 25 °C {{pct:rq1.temp_curve.value_at_25}}%. The grid runs from 0 to 26 °C, so both the lowest and the highest points sit at its edges: across the range experienced by these events, warmer is better for attendance, with a cold penalty that steepens towards freezing.

Volunteer numbers move in the same direction as finishers but less strongly: temperature {{pct:rq1.volunteers_full.coef.temp_mean.beta}}% per SD (p < 0.001), rain {{pct:rq1.volunteers_full.coef.precip.beta}}% per SD (p < 0.001) and wind {{pct:rq1.volunteers_full.coef.wind_max.beta}}% per SD (p = {{rq1.volunteers_full.coef.wind_max.p:.3f}}), with humidity and sunshine not distinguishable from zero. Volunteers are more robust to weather than runners, or at least the volunteer rota is.

![Figure 3](../figures/v3/fig3_effects.png)

*Figure 3. Main within-event estimates. Top: percentage change in finishers per standard deviation of each weather variable. Bottom: change in winning time in seconds per standard deviation, for men and women.*

### 3.6 Weather, missing Saturdays and winning times

**Unrecorded Saturdays.** Figure 4 shows the weather model for the unrecorded-Saturday indicator. Freezing rain adds {{rq2.indicators.freeze_precip.beta_pp:.2f}} percentage points to the probability that a Saturday has no recorded result (q < 0.001), a very windy day adds {{rq2.indicators.very_windy.beta_pp:.2f}} points (q < 0.001), and a wet day adds {{rq2.indicators.wet_day.beta_pp:.2f}} points (q < 0.001). A hot day is associated with {{rq2.indicators.hot_day.beta_pp:.2f}} points (q < 0.01). In raw shares, {{rq2.bins.freeze_precip.unrecorded_pct}}% of freezing-rain Saturdays are unrecorded against {{rq2.bins.no_freeze_precip.unrecorded_pct}}% of other Saturdays; the share is {{rq2.bins.wind_ge_50.unrecorded_pct}}% when maximum wind reaches 50 km/h, {{rq2.bins.wind_40_50.unrecorded_pct}}% at 40–50 km/h and {{rq2.bins.wind_lt_30.unrecorded_pct}}% below 30 km/h. Days at or above 35 °C have the lowest unrecorded share, {{rq2.bins.hot_ge_35.unrecorded_pct}}%. Extreme heat is a hot-day attendance effect (Section 3.5), not a data-recording effect.

Some of these Saturdays are events that did not run; others ran without an archivable result page or with an incomplete capture. The history page cannot tell the two apart, and I do not claim that it can. The pattern shows that missingness is not random with respect to weather: it rises in the conditions that make running and volunteering harder. The logistic wind curve rises from a base rate of {{rq2.wind_curve.base_rate_pct}}% to {{rq2.wind_curve.prob_at_40_pct}}% at 40 km/h and reaches its maximum of {{rq2.wind_curve.max_prob_pct}}% at the top of the observed range (84 km/h). The curve never crosses 5% or 20% within the observed range, and the maximum is not a threshold at which parkrun stops.

**Winning times.** The weather coefficients for winning times are in Table 4. Men's winning times are {{rq3.full.male.precip.beta:.2f}} s slower per SD of rain (q < 0.001), {{rq3.full.male.wind_max.beta:.2f}} s slower per SD of wind (q < 0.001) and {{rq3.full.male.temp_mean.beta:.2f}} s faster per SD of mean temperature (q < 0.001); humidity adds {{rq3.full.male.humidity.beta:.2f}} s (p < 0.001) and sunshine is not distinguishable from zero. For women the temperature coefficient is larger in size, {{rq3.full.female.temp_mean.beta:.2f}} s per SD (q < 0.001), rain adds {{rq3.full.female.precip.beta:.2f}} s, wind adds {{rq3.full.female.wind_max.beta:.2f}} s and humidity adds {{rq3.full.female.humidity.beta:.2f}} s per SD (all p < 0.01). A standard deviation of mean temperature is roughly five degrees.

The temperature curves for winning times differ by sex. Relative to 10 °C, the men's curve shows a difference of {{rq3.temp_curve.male.value_at_0:.1f}} s at 0 °C, {{rq3.temp_curve.male.value_at_20:.1f}} s at 20 °C and {{rq3.temp_curve.male.value_at_25:.1f}} s at 25 °C, where negative values mean faster times; it falls across the whole grid and reaches its minimum at {{rq3.temp_curve.male.min_at_c}} °C, the warm edge. For women the difference is {{rq3.temp_curve.female.value_at_0:.1f}} s at 0 °C, the minimum is at {{rq3.temp_curve.female.min_at_c}} °C, and the difference at 25 °C is {{rq3.temp_curve.female.value_at_25:.1f}} s (non-linearity p < 0.001 in both). Over the range covered by these events, warmth up to the mid-twenties is not a performance penalty for winners; the grid stops at 26 °C and these events are mostly in temperate countries, so the hot side of the curve is not observed for winners.

These are winning times, set by a handful of fast runners and describing them, not the field. The cold penalty agrees with the marathon literature (Ely et al., 2007; Vihma, 2010), as does the slowing in rain; the absence of a heat penalty is a difference, and it comes from looking at short races in temperate countries within one event, week and year rather than at a marathon field.

![Figure 4](../figures/v3/fig4_weather.png)

*Figure 4. Weather and parkrun. Top left: temperature spline for the log of finishers against 10 °C. Top right: share of unrecorded Saturdays by wind and precipitation bin. Bottom left: winning time in seconds against mean temperature for men and women. Bottom right: predicted probability that a Saturday is unrecorded against maximum wind.*

{{table:models}}

**Table 4.** Weather coefficients for finishers and winning times, 2004–2019. Cells give the percentage change (finishers) or seconds (winning times) per standard deviation, with the p-value in brackets. Full models include all five weather variables; single-factor models enter each variable alone. Each model has event, year and week-of-year fixed effects.

### 3.7 Season, daylight and clock changes

#### Season

Figure 5 shows the week-of-year profile of attendance within events, estimated with event fixed effects and a reference of average attendance. The northern pattern, for events at 50° latitude or more, has a peak in week {{rq5.season.north_50plus.peak_week}} at {{rq5.season.north_50plus.peak_pct}}% above the reference and a trough in week {{rq5.season.north_50plus.trough_week}} at {{rq5.season.north_50plus.trough_pct}}%, an amplitude of {{rq5.season.north_50plus.amplitude_pct}}%. The southern pattern, for events south of the equator, peaks in week {{rq5.season.south.peak_week}} at {{rq5.season.south.peak_pct}}% and troughs in week {{rq5.season.south.trough_week}} at {{rq5.season.south.trough_pct}}%, an amplitude of {{rq5.season.south.amplitude_pct}}%. The southern cycle is larger and shifted by about half a year, as the seasons are.

New Year is its own phenomenon. Relative to the average week, attendance is {{rq5.new_year.week_1}}% in week 1, rises to {{rq5.new_year.week_2}}% in week 2, {{rq5.new_year.week_3}}% in week 3, {{rq5.new_year.week_4}}% in week 4 and {{rq5.new_year.week_5}}% in week 5, then settles towards the average ({{rq5.new_year.week_6}}% and {{rq5.new_year.week_7}}% in weeks 6 and 7). The week between Christmas and New Year is below average, and the January weeks are above it. Resolutions, visiting runners and holiday parkruns are candidate explanations, and the data cannot separate them. The seasonal amplitude is larger than any single-week effect.

#### Light

Daylight hours are correlated with attendance across the year, but that slope mixes light with temperature and school holidays. The event-by-event daylight slope, estimated separately for each event across its weeks, has a median of {{rq5.daylight_slope.median_pct_per_hour}}% per hour of daylight, with an interquartile range of {{rq5.daylight_slope.iqr_low_pct}}% to {{rq5.daylight_slope.iqr_high_pct}}% across {{rq5.daylight_slope.events}} events. If the hypothesis that dark high-latitude winters drive seasonal attendance were strong, the slope would be largest at high latitude. It is the opposite: events at 50° or more have a median slope of {{rq5.daylight_slope.lat_50plus.median_pct_per_hour}}% per hour ({{rq5.daylight_slope.lat_50plus.events}} events), events between 35° and 50° {{rq5.daylight_slope.lat_35_50.median_pct_per_hour}}% ({{rq5.daylight_slope.lat_35_50.events}} events), and events below 35° {{rq5.daylight_slope.lat_under_35.median_pct_per_hour}}% ({{rq5.daylight_slope.lat_under_35.events}} events). High-latitude events have larger seasonal swings in day length but the smallest proportional attendance response per hour of light. The high-latitude-light hypothesis is not supported in this form.

The pooled light models tell the same story. With event, year and week-of-year fixed effects, finishers rise by {{rq5.light_models.daylight_hours.pct_per_sd}}% per SD of daylight hours (q < 0.001), {{rq5.light_models.sun_elevation_start.pct_per_sd}}% per SD of solar elevation at the assumed start (q < 0.001), and {{rq5.light_models.from_sunrise_min.pct_per_sd}}% per SD of minutes from sunrise (q < 0.001). The three measures are nearly collinear with the season and with temperature and should not be read as separate causal effects.

#### Clock changes

Clock changes offer a cleaner test. In the clocks-back pool, which covers October and November changes in Europe and North America and April changes in Australia and New Zealand, attendance is {{rq5.dst.autumn.pct}}% higher in the transition week relative to the weeks before (n = {{rq5.dst.autumn.n:,}} event-weeks, {{rq5.dst.autumn.events}} events, {{rq5.dst.autumn.transitions:,}} transitions, p < 0.001). The jump is concentrated in the first week and partly reverses afterwards, as a light effect would predict: shortening days eat the extra morning light. In the clocks-forward pool, which covers spring changes in the north and September–October changes in Australia and New Zealand, the average change is {{rq5.dst.spring.pct}}% and not distinguishable from zero (p = {{rq5.dst.spring.p:.3f}}, n = {{rq5.dst.spring.n:,}}, {{rq5.dst.spring.events}} events, {{rq5.dst.spring.transitions:,}} transitions). The two pools mix countries whose transition dates differ, and each event-by-transition has its own fixed effect, so they are less clean than a single-date design would be.

Australia gives a sharper comparison because some states change clocks and others do not. Around the first Saturday of October, events in states that change clocks change by {{rq5.dst.au_did.pct}}% relative to events in Queensland, Western Australia and the Northern Territory, once the common movement in the window is removed (CI {{rq5.dst.au_did.ci_low_pct}}% to {{rq5.dst.au_did.ci_high_pct}}%, p < 0.001; {{rq5.dst.au_did.n:,}} event-weeks at {{rq5.dst.au_did.events}} events, {{rq5.dst.au_did.treated_events}} treated and {{rq5.dst.au_did.control_events}} control events, {{rq5.dst.au_did.transitions:,}} event-transitions). The direction agrees with the clocks-back result: lighter mornings bring more runners, darker mornings fewer. The size needs care. An hour of light moving attendance by more than a tenth is larger than the daylight slope of about {{rq5.daylight_slope.median_pct_per_hour}}% per hour would predict, and early October is also a school-holiday period in New South Wales and Victoria. The fixed effects remove each event-transition level but not a holiday that hits treated states in the same week. I read the Australian estimate as consistent with light mattering, and as a warning that one-hour discontinuities pick up more than light.

I therefore describe the light evidence as suggestive, not settled. The cross-event daylight slopes do not fit a simple high-latitude story, the clocks-change pools mix countries and dates, and the Australian comparison may be confounded by school holidays.

![Figure 5](../figures/v3/fig5_season.png)

*Figure 5. Season and light. Top: week-of-year attendance index for northern events at 50° latitude or more and southern events. Bottom left: week-of-year attendance in January and December. Bottom right: event-level slope of attendance on daylight hours against latitude.*

### 3.8 Courses, terrain and corners

Courses vary in length, climb and corner density across the {{rq4.courses_valid}} valid routes. The median length is {{rq4.summary.length_m_median}} m, close to the nominal 5 km. Climb is skewed: the median is {{rq4.summary.climb_per_km_median}} m per km, with a 10th percentile of {{rq4.summary.climb_per_km_p10}} and a 90th percentile of {{rq4.summary.climb_per_km_p90}}. Corner density (turns of 45° or more) has a median of {{rq4.summary.corners_per_km_median}} per km, with a 10th percentile of {{rq4.summary.corners_per_km_p10}} and a 90th percentile of {{rq4.summary.corners_per_km_p90}}.

Between events, with the log of field size and country held fixed, a one-standard-deviation increase in climb per km is associated with a {{rq4.models.male_secs.climb_per_km.beta_per_sd}} s slower winning time for men (CI {{rq4.models.male_secs.climb_per_km.ci_low_sd}} to {{rq4.models.male_secs.climb_per_km.ci_high_sd}}; p = {{rq4.models.male_secs.climb_per_km.p:.3f}}) and a {{rq4.models.female_secs.climb_per_km.beta_per_sd}} s slower time for women (CI {{rq4.models.female_secs.climb_per_km.ci_low_sd}} to {{rq4.models.female_secs.climb_per_km.ci_high_sd}}; p = {{rq4.models.female_secs.climb_per_km.p:.3f}}); the steep energy cost of climbing (Minetti et al., 2002) is consistent with the sign. One standard deviation of 45°-corner density is associated with a {{rq4.models.male_secs.corners_per_km.beta_per_sd}} s slower men's time (CI {{rq4.models.male_secs.corners_per_km.ci_low_sd}} to {{rq4.models.male_secs.corners_per_km.ci_high_sd}}; p = {{rq4.models.male_secs.corners_per_km.p:.3f}}) and a {{rq4.models.female_secs.corners_per_km.beta_per_sd}} s slower women's time (CI {{rq4.models.female_secs.corners_per_km.ci_low_sd}} to {{rq4.models.female_secs.corners_per_km.ci_high_sd}}; p = {{rq4.models.female_secs.corners_per_km.p:.3f}}). The sample is {{rq4.models.male_secs.n}} events and the outcome is winning time, not median time; climb and corners are correlated in real courses, so each coefficient holds the other fixed. In a male-only sensitivity with the same controls, the corner coefficient is {{rq4.corner_sensitivity.threshold_30.beta_per_unit:.1f}} s per turn per km at a 30° threshold (median {{rq4.corner_sensitivity.threshold_30.median_per_km}} turns per km, p = {{rq4.corner_sensitivity.threshold_30.p:.3f}}) and {{rq4.corner_sensitivity.threshold_60.beta_per_unit:.1f}} s at a 60° threshold (median {{rq4.corner_sensitivity.threshold_60.median_per_km}} per km, p = {{rq4.corner_sensitivity.threshold_60.p:.3f}}). Flat, straight courses are faster; the data cannot say how much of that is the course and how much is the runners it attracts.

Course terrain is unrelated to field size in the course model: with the log of mean finishers as the outcome and field size as a control, the coefficients on climb (p = {{rq4.models.mean_log.climb_per_km.p:.3f}}) and corners (p = {{rq4.models.mean_log.corners_per_km.p:.3f}}) are close to zero. A hilly course does not fill the car park differently, in this small sample, though its winners are slower.

![Figure 6](../figures/v3/fig6_courses.png)

*Figure 6. Course geometry and terrain. Top left: distribution of climb per km. Top right: distribution of corner density. Bottom: partial relationships of winning times with climb and corner density, adjusting for field size.*

### 3.9 Network dynamics: new neighbours, winning concentration and growth

**A new event nearby.** Figure 7 shows the local network analysis. {{rq8.treated_events}} events had a new neighbour open within 10 km; the median distance between the pair was {{rq8.median_distance_km}} km and {{rq8.pairs_in_sample}} neighbours could be used in the model. In the first 4 weeks after the new event opened, finishers at the existing event changed by {{rq8.bins.b0_4.pct}}% relative to the 4 weeks before (CI {{rq8.bins.b0_4.ci_low_pct}}% to {{rq8.bins.b0_4.ci_high_pct}}%; p = {{rq8.bins.b0_4.p:.3f}}). In weeks 5–12 the difference is {{rq8.bins.b5_12.pct}}% (p = {{rq8.bins.b5_12.p:.3f}}), in weeks 13–26 {{rq8.bins.b13_26.pct}}% (p = {{rq8.bins.b13_26.p:.3f}}), in weeks 27–52 {{rq8.bins.b27_52.pct}}% (p = {{rq8.bins.b27_52.p:.3f}}) and in the second year {{rq8.bins.b53_104.pct}}% (p = {{rq8.bins.b53_104.p:.3f}}). The distant pre-period, weeks −8 to −5, shows a difference of {{rq8.bins.pre_far.pct}}% (p = {{rq8.bins.pre_far.p:.3f}}), which is small enough to suggest that the first-month dip is not just a continuation of a pre-existing downward trend, though it is not a formal test of parallel trends.

The first-month dip is the clearest network result in the paper. It is small: the older event's field changes by {{rq8.bins.b0_4.pct}}% in the first month, and it recovers. The pattern fits a partly shared local audience and novelty pulling runners to the new event; it is not evidence that new events harm existing ones in the long run.

**Winning concentration.** Within the {{rq10.events}} events with at least one recorded winner, the top winner took a median of {{rq10.top1_median_pct}}% of the event's wins (10th percentile {{rq10.top1_p10_pct}}%, 90th percentile {{rq10.top1_p90_pct}}%). The top five winners took a median of {{rq10.top5_median_pct}}% of wins. The median Herfindahl index of wins is {{rq10.hhi_median:.4f}}, the median longest winning streak is {{rq10.streak_median}} weeks and the longest streak in the data is {{rq10.streak_max}} weeks. Concentration is lower in larger fields (rho = {{rq10.rho_top1_field}} with field size, p < 0.001) and in older events (rho = {{rq10.rho_top1_age}} with event age, p < 0.001). The top winner's share is {{rq10.top1_small_field_pct}}% in small fields against {{rq10.top1_large_field_pct}}% in large ones. Faster winning times go with larger fields (rho = {{rq10.winning_time_vs_field.male.rho}} for men, {{rq10.winning_time_vs_field.female.rho}} for women), as they must if a larger field contains more fast runners.

Across events there are {{rq10.distinct_winning_keys:,}} distinct winning identifiers, of which {{rq10.keys_winning_at_two_or_more_events:,}} ({{rq10.multi_event_share_pct}}%) appear as a winner at two or more events. This is an upper bound: salted identifiers can collide across people with the same name, and the release has no name-frequency correction.

**Growth and trends.** Figure 7 also shows the trend in finishers. Among established events, finishers grew by {{rq11.finishers_trend.per_year}}% per year (CI {{rq11.finishers_trend.ci_low}}% to {{rq11.finishers_trend.ci_high}}%; p < 0.001; {{rq11.finishers_trend.events}} events, {{rq11.finishers_trend.n:,}} event-weeks), which is {{rq11.finishers_trend.pct_10y}}% over ten years. The all-weeks estimate is {{rq11.finishers_trend_all.per_year}}% per year ({{rq11.finishers_trend_all.pct_10y}}% over ten years), but it includes the early growth of new events; the established-event figure is the one to quote for a going concern. Relative to {{rq11.finishers_by_year_base_year}}, the first year in which established events appear and the reference year of the year fixed effects, average established-event attendance was {{rq11.finishers_by_year.2007.pct_vs_base}}% higher in 2007, {{rq11.finishers_by_year.2012.pct_vs_base}}% higher in 2012 and {{rq11.finishers_by_year.2019.pct_vs_base}}% higher in 2019. That is rapid, sustained growth.

Winning times show no comparable trend. Among established events the men's winning time changed by {{rq11.male_trend.per_year}} s per year (CI {{rq11.male_trend.ci_low}} to {{rq11.male_trend.ci_high}}; p = {{rq11.male_trend.p:.3f}}) and the women's by {{rq11.female_trend.per_year}} s per year (CI {{rq11.female_trend.ci_low}} to {{rq11.female_trend.ci_high}}; p = {{rq11.female_trend.p:.3f}}). The all-weeks versions are negative for both ({{rq11.male_trend_all.per_year}} s per year for men, {{rq11.female_trend_all.per_year}} s per year for women), which is consistent with new events and their early years pulling the average rather than with a field-wide trend; the two cannot be separated. The gap between men's and women's winning times has a median of {{rq11.sex_gap.median_secs}} s and a mean of {{rq11.sex_gap.mean_secs}} s. Its trend is {{rq11.sex_gap_trend_secs_per_year.beta:.2f}} s per year (CI {{rq11.sex_gap_trend_secs_per_year.ci_low:.2f}} to {{rq11.sex_gap_trend_secs_per_year.ci_high:.2f}}; p = {{rq11.sex_gap_trend_secs_per_year.p:.3f}}), so there is no evidence that the gap narrowed or widened. By country the median gap is {{rq11.sex_gap_by_country.United Kingdom.median_secs}} s in the United Kingdom, {{rq11.sex_gap_by_country.Australia.median_secs}} s in Australia, {{rq11.sex_gap_by_country.Ireland.median_secs}} s in Ireland, {{rq11.sex_gap_by_country.South Africa.median_secs}} s in South Africa, {{rq11.sex_gap_by_country.New Zealand.median_secs}} s in New Zealand, {{rq11.sex_gap_by_country.Denmark.median_secs}} s in Denmark and {{rq11.sex_gap_by_country.United States.median_secs}} s in the United States. The winning gap is thus a property of the event and its local field more than of a shifting national trend.

![Figure 7](../figures/v3/fig7_network.png)

*Figure 7. Network and growth. Top left: event-study estimate of the change in finishers at an existing event after a new event opens within 10 km. Top right: distribution of the top winner's share of wins. Bottom left: established-event attendance relative to 2006. Bottom right: median sex gap in winning times by country.*

### 3.10 After the restart, 2021–2024 (descriptive only)

{{rq9.events_with_post_restart_rows}} events on history pages carry rows from after the restart, {{rq9.rows:,}} Saturdays in total, from 2021 to {{rq9.last_date}}. These events are {{rq9.events_covered_share_pct}}% of the parsed events, and they are not representative: they are events whose current history page happens to include post-restart weeks, which were overwhelmingly captured more recently than the main panel. Forty-two of the {{rq9.events_with_post_restart_rows}} events also have a 2019 baseline. For those, the median ratio of post-restart finishers to the 2019 level is {{rq9.median_ratio_post_vs_2019}}, a fall of about a fifth, with a median of {{rq9.median_base_finishers}} finishers before and {{rq9.median_post_finishers}} after. {{rq9.share_below_baseline_pct}}% of the events with a baseline were below it after the restart. The falls are consistent with the reductions in activity reported by parkrunners during the pandemic (Quirk and Haake, 2022), though the selected sample does not allow a population estimate. Figure 8 shows the pattern. These numbers describe a small, selected set of events, not the system-wide recovery.

![Figure 8](../figures/v3/fig8_post2021.png)

*Figure 8. Post-restart finishers relative to the 2019 baseline for the 42 events with both, descriptive only.*

---

## 4. Discussion

### 4.1 Principal findings

I assembled an event-Saturday panel for {{frame.frame_events:,}} parkrun events from the public index and parsed the history pages of {{frame.events_with_history}} of them, a quarter of the frame, from Internet Archive captures. The resulting file holds {{frame.saturdays:,}} Saturdays and {{frame.finishers:,}} finisher records, and its 2004–2019 analysis window holds {{frame.scope_saturdays:,}} Saturdays and {{frame.scope_finishers:,}} finishers at {{frame.scope_events}} events. To my knowledge it is the first open event-level panel of parkrun at this scale.

The results answer some questions cleanly and leave others open. Within events, warmth raises attendance and rain and wind lower it; the temperature relationship is non-linear, with a cold penalty that steepens towards freezing and no warm penalty within the observed range. Winning times slow in the cold and in rain and wind; for women the temperature curve is U-shaped with a minimum at {{rq3.temp_curve.female.min_at_c}} °C, while for men times fall up to the 26 °C edge of the grid. Missing Saturdays are not random: freezing rain, strong wind and wet days all raise the probability that a Saturday has no recorded result, while hot days lower it. New Year is the sharpest short-run calendar feature, with a dip in week 1 and a surge in weeks 2–5, on top of a seasonal amplitude that is larger still. A new event within 10 km is followed by a {{rq8.bins.b0_4.pct}}% change in the older event's field for one month, and no lasting gap. Established events grew by about {{rq11.finishers_trend.per_year}}% a year from 2006 to 2019, while their winning times and the sex gap in winning times did not trend.

Two results need more caution. The clocks-back jump and the Australian estimate point the same way, and the Australian difference-in-differences estimate is large, {{rq5.dst.au_did.pct}}%. But the clocks-change pools mix countries and dates, the Australian comparison runs across states whose school holidays and weather differ in early October, the clocks-forward estimate is null, and the event-by-event daylight slopes are steeper at low latitude than at high latitude, contradicting the simplest high-latitude-darkness hypothesis. Light may matter, but the evidence is suggestive, not a clean, large, universal effect. The course results are between-event correlations on {{rq4.models.male_secs.n}} events: hills and corners go with slower winning times, but the runners who choose them differ from those who choose flat courses.

### 4.2 Comparison with the literature

The weather results agree with the marathon literature on the cold side. Ely et al. (2007), Vihma (2010) and Knechtle et al. (2019) all find slower times at cold extremes, and the cold penalty here is in the same direction. For heat, the literature finds slowing above roughly 10–15 °C in marathon fields, whereas the within-event winning-time curves here show no warm penalty for men up to 26 °C and only a shallow one for women above {{rq3.temp_curve.female.min_at_c}} °C. The difference is plausible: this is a five-kilometre race, the outcome is the winner's time, and the comparison is within one event, week of the year and year, so the runners are the same fast locals and the weather is not confounded with season or location. The attendance results add a side of weather that the performance literature does not study. Rain lowers attendance, and freezing rain and high wind raise the chance that a Saturday has no recorded result. This is, to my knowledge, the first estimate of that weather gradient across countries and years. It matters to anyone using parkrun history as a health data source: missing weeks cluster in bad weather and winter, so averages over held weeks lean towards mild conditions.

The January surge and the growth in attendance speak to the public health literature on parkrun's reach (Grunseit et al., 2017; Grunseit et al., 2020; Reece et al., 2022). The surge is consistent with resolution-driven participation, though the data cannot separate new runners from returning ones. Growth of about {{rq11.finishers_trend.per_year}}% a year at established events shows that expansion was not only a matter of opening new events: the same events grew bigger. A new event takes a small, temporary bite out of its older neighbour's field and then the neighbour recovers, which fits partly shared local demand rather than cannibalisation.

The variance decomposition connects to the geography of participation. Most attendance variance is between events, not between weeks, and winning times vary mostly within events. That is why RQ6 matters: what could explain the large between-event differences is exactly what the history pages do not carry. I did not estimate those coefficients and prefer to say so rather than substitute a weak proxy.

### 4.3 What the data can and cannot support

Three claims are well supported. First, within-event weather effects are robust to event and week-of-year fixed effects, to the single-factor versus full-model comparison, and to false-discovery-rate correction. Second, missingness of history rows is weather-related, and the direction is consistent across indicators and bins. Third, established events grew rapidly and steadily in attendance between 2004 and 2019 without a corresponding trend in winning times.

Three claims are suggestive but not settled. First, the light effect: the clocks-back and Australian estimates agree in sign, but the two clocks-change pools mix countries and dates, the Australian estimate is large and potentially confounded by school holidays, and the cross-event daylight slopes do not fit a simple high-latitude story. Second, the course effects: climb and corner density are associated with slower winning times in a small between-event sample, at the 30° corner threshold the estimate is not significant, and course and runner selection cannot be separated. Third, the new-neighbour dip: it is well identified for the events whose neighbours have parsed history pages, but the design sees only part of the exposure and the sample of treated events is modest.

Several questions are not answered in this version. The median-time and distribution questions (RQ3 medians) need the full-results release, because winners are not the field. Place, deprivation and composition (RQ6) need the full-results release and the census and area joins. The multi-variable specification search (RQ12) needs the same joins for the whole frame, not the 398-event census sample. These are recorded in the results file under `not_estimated`.

### 4.4 Limitations

The largest limitation is coverage. Only {{frame.share_history_pct}}% of the frame's events have a parsed history page. The missing three quarters are unlikely to be a random subset: the events that are missing are those whose pages were not archived, were captured before the history layout, or did not parse, and the panel over-represents the United Kingdom, Australia and Ireland and the early years. Every share and mean in this paper is therefore a share or mean of the covered quarter of the frame. I describe the panel as a panel of 573 events, not as parkrun worldwide.

The second limitation is time. The history page does not carry the start time, so solar geometry is computed at 09:00 local time. The weather is a daily reanalysis value at the event coordinates, not an hourly station record at the start. Daily maximum temperature and daily rain are coarser than a morning observation. The weather validation covers 50 events. Degrees of latitude and the start-time assumption both add measurement error to the light variables.

Third, the history page records winners only, and winners are a small, self-selected group. Finishers and volunteers are counts of participations, not unique people. Missing Saturdays mix cancellations, unposted results and archive gaps, and the page cannot distinguish them.

The fourth limitation is the design of the trend analysis. Calendar year and event age are collinear within event fixed effects. The established-event trend avoids the first two years of each event but does not fully separate growth from ageing. The all-weeks trend is reported for comparison, and neither should be extrapolated outside 2004–2019.

Provenance is also incomplete: the content-hash backfill for the history rows is unfinished, so not every row yet carries all six provenance fields.

The fifth limitation is the post-restart description. {{rq9.events_with_post_restart_rows}} events carry rows from 2021 onward and {{rq9.events_with_baseline}} have a 2019 baseline; they are not a random sample, so the post-restart figures describe those events and nothing more.

### 4.5 The case for an open parkrun dataset

The most useful result of this phase may be methodological. A quarter of parkrun's event history can be assembled from public web captures with provenance, validation and reproducible code, and that quarter already supports well-identified within-event estimates. The remaining three quarters exist on the live site. An open release of event history and anonymised full results, with salted identifiers and no row-level data for children or named individuals, would let the questions in this paper be answered for the whole system. Until then, this panel shows both the reach and the ceiling of the archive route.

### 4.6 Future work

Four pieces of work would complete the paper. First, finish the full-results sweep on the archive and add median finish times, age and sex composition and place. Second, build place joins for the whole frame, with population, area type and a deprivation index, so that RQ6 and RQ12 can be estimated. Third, widen history coverage from the parsed quarter to the whole frame. Fourth, replace daily weather with hourly records at the start time where available.

---

## 5. Conclusion

I built a two-decade, event-Saturday panel of parkrun from public archive captures and joined it to reanalysis weather, computed solar geometry and measured course routes. Within events and weeks of the year, attendance rises with temperature up to the mid-twenties and falls with rain and wind; winning times are slowest in the cold, with little warm penalty up to the mid-twenties; missing Saturdays cluster in freezing rain and strong wind; New Year brings a dip and then a surge; a new event within 10 km costs its older neighbour a few finishers for a month and no more; and established events grew by about {{rq11.finishers_trend.per_year}}% a year without their winning times trending. The panel covers a quarter of parkrun events and cannot yet answer the place and full-results questions. Those gaps are stated, not filled. An open release of the whole history would let the next version close them.

---

## Statements

**Ethics approval and consent.** This study analysed publicly available aggregate event records and derived data. No human participants were recruited, and no individual-level personal data were used. Ethics approval was not required for secondary analysis of public aggregate data under the project's data-protection review.

**Data availability.** Derived data, analysis code and the results file are in the project repository (`pipeline/src/paper_analysis.py`, `data/paper/results.json`, `figures/v3/`). Raw event history records remain subject to parkrun's terms; the provenance fields allow each record to be traced to its Internet Archive capture.

**Competing interests.** The author declares no competing interests.

**Funding.** This research received no specific grant.

**Author contributions.** The author designed the study, built the data pipeline, ran the analysis and wrote the manuscript.

**Use of AI.** The author used an AI coding assistant for code development and for language editing, and checked all outputs, code and numbers.

**Acknowledgements.** parkrun publishes event history pages openly, and the Internet Archive, NASA POWER, Open-Meteo, Meteostat and OpenTopoData make their data available at no cost. The author thanks the parkrun volunteers and event teams whose weekly work generates these records.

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

parkrun public event index (`events.json`), event history pages and course pages as captured by the Internet Archive. NASA POWER daily reanalysis (MERRA-2) via the POWER API. Open-Meteo ERA5 archive and Meteostat daily station records for the weather validation. OpenTopoData SRTM 30 m elevation service. NOAA solar equations. IANA time zone database via `timezonefinder` and Python `zoneinfo`.
