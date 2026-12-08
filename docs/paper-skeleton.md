# Paper skeleton — for review before implementation

**Status:** proposed outline, 2026-12-08. No analysis has been run for this paper; every
number below is a placeholder until the census produces the artefacts. The plan that
authorises the work is `docs/plan.md` §17 (proposed).

**Working title:** *What the parkrun archive actually contains: a census of
{{EVENT_WEEKS}} event-weeks across {{EVENTS}} events*

**Subtitle:** A measurement study of archive coverage, environmental exposure and
performance, with a pre-registered within-event design.

**Authors:** Samurai Run research programme.
**Status line:** Working paper · v0.1 · not peer reviewed · data statement in §8.

---

## Abstract skeleton (~250 words, structured)

**Background.** parkrun is a weekly 5 km time trial repeated at {{EVENTS}} locations in
{{COUNTRIES}} countries. The field's environmental evidence comes from marathons, and its
course comparisons do not hold runner ability fixed. What has been missing is not a model
but a measured account of what data actually exist.

**Data.** An archive-only census of every 2025 results page the Internet Archive holds for
the {{EVENTS}} events in the frame. {{EVENT_WEEKS}} event-weeks were usable
({{SHARE}}% of the {{POSSIBLE}} possible), covering {{ROWS}} finishers, with race-window
weather and solar geometry for {{WEATHER_JOINED}} of them.

**Methods.** Pre-registered primary estimand: the within-event association between apparent
temperature and median finish time, among events with at least three usable weeks, with
event and ISO-week fixed effects and event-clustered inference. Secondary analyses are
exploratory and BH-controlled. Repeat runners are identified by a salted hash locally; only
aggregates at k ≥ 10 are published.

**Results.** {{COVERAGE_RESULT}}. Median finish time is {{MEDIAN_TIME}} (p10 {{P10}}, p90
{{P90}}). A 10 °C increase in apparent temperature is associated with {{TEMP_EFFECT}}
({{TEMP_CI}}) in median finish time within event. {{HETEROGENEITY_RESULT}}. Among repeat
runners, {{RUNNER_RESULT}}. The neural benchmark {{MODEL_RESULT}}.

**Conclusions.** The archive supports a large cross-sectional measurement of participation
and performance, and a within-event weather design on the subset with repeated weeks. It
does not support a 52-week panel, attendance forecasting, or course-difficulty estimation.
Coverage, not model capacity, remains the binding constraint.

**Keywords:** parkrun; Internet Archive; environmental epidemiology; measurement study;
within-event design; reproducibility.

---

## 1. Introduction (~600 words)

1.1 The scale and the gap. parkrun's weekly repetition is a natural experiment; the
published environmental evidence is marathon-based and the course literature compares fields
rather than runners.

1.2 What this paper is not. Not a national series, not a causal claim about weather, not a
course-difficulty paper. It is a census and a measurement design.

1.3 Contribution, in three sentences: (i) the first census of what the 2025 archive holds,
with per-event verdicts; (ii) a within-event estimate of temperature on finish time where
the design permits one; (iii) a benchmark of whether flexible models add anything over a
pre-specified GLM.

**Figure 1** introduces the geography of the archive here or at the start of §2.

## 2. The archive as a sampling frame (~800 words)

2.1 Acquisition: archive-only, CDX census, exact-timestamp replay, page date not capture
date, 2% completeness rule, k ≥ 10 release rule. No request to a parkrun host.

2.2 Coverage: every event has a verdict; the distribution of weeks per event; what "no
captures" means; the difference between a missing week and a cancelled event.

2.3 Selection: capture probability by country, latitude and field size; why the census is
not representative of parkrun, and why that is stated rather than corrected away.

**Figures 1–2.**

## 3. Measures (~700 words)

3.1 Outcomes: finishers, median and p10/p90 finish time, age grade, first-timer and PB
shares, field composition. All event-week aggregates at k ≥ 10.

3.2 Exposures: race-window apparent temperature, precipitation, wind, humidity, 7-day
antecedent rain, start solar elevation, sunrise/sunset. Reanalysis grid, not a park
measurement; timezone and DST handling.

3.3 What is not measured: course geometry (0 of 16 pilot courses passed the acceptance
band), non-finishers, volunteers, individual identifiers. Course remains a fixed effect.

## 4. Analysis plan (~600 words, pre-registered)

4.1 Primary estimand and the subset that identifies it: within-event temperature, events
with ≥ 3 usable weeks, event + ISO-week FE, 4-df spline, event-clustered SE.

4.2 Secondary family and multiplicity: field size, tails, rain, wind, solar, composition;
BH-controlled, labelled exploratory.

4.3 Heterogeneity: random slope by event; climate-zone interaction.

4.4 Repeat runners: runner FE + event FE on age grade, aggregates only.

4.5 Models: GLM, gradient boosting, quantile MLP; grouped CV by event-week; leave-one-
country-out; 5% pinball criterion.

4.6 Inference and missingness: no imputation; complete-case counts; weather-missing flag.

## 5. Results (~1,500 words, figure-led)

5.1 **Coverage.** {{EVENT_WEEKS}} weeks, {{EVENTS}} events, {{SHARE}}% of possible;
distribution and concentration. *Figure 2.*

5.2 **Who and how fast.** Pooled and by-country distributions; age and sex composition;
median age grade. *Figure 3.*

5.3 **Field size and time.** The hexbin and the within-event slopes; why a pooled
correlation is a composition artefact. *Figure 4.*

5.4 **Season and sun.** Week-of-year effects with sunrise/sunset; solar elevation at the
start as an exposure distinct from clock time. *Figure 7.*

5.5 **Temperature.** The primary dose–response curve; non-linearity; the per-10 °C
estimate; the subset and its coverage. *Figure 5.*

5.6 **Other exposures.** Rain, antecedent rain, wind, humidity as dot-and-whisker.
*Figure 6.*

5.7 **Heterogeneity.** Distribution of event slopes; the extremes, named only if they pass
the k floor. *Figure 9.*

5.8 **Repeat runners.** Cross-event age-grade contrasts and event effects. *Figure 10.*

5.9 **Selection.** Capture probability and the IPW sensitivity. *Figure 12.*

## 6. Models (~800 words)

6.1 What the benchmark asks: does a flexible model beat the pre-specified GLM at predicting
the finish-time distribution, under grouped validation?

6.2 Results: calibration, pinball loss, skill by event size. *Figure 11.*

6.3 What deep learning is and is not for here: a neural additive model with event/week
embeddings is admissible; attendance forecasting is not, because most events have fewer
than three weeks; per-runner prediction is not published.

## 7. Limitations (~500 words)

Archive selection; one year; most events contribute one to three weeks; no course geometry;
reanalysis weather; finishers only; pseudonymous linkage; no Research Board approval
(D-001); no redistribution of parkrun content.

## 8. Reproducibility and data statement (~350 words)

Commands, artefacts, gates, seeds, model card. No Board approval sought; archive-only;
aggregates at k ≥ 10; parkrun content not redistributed; Open-Meteo/ERA5 CC-BY.

---

## Figure register (paper contains no tables)

| # | Figure | Data source | Caption must state |
|---|---|---|---|
| 1 | Event map, size = weeks, colour = coverage | `events.json` | n events, frame capture date |
| 2 | Coverage ECDF + row Lorenz | `event-weeks.json` | weeks, possible weeks, Gini/HHI |
| 3 | Finish-time ridgeline, pooled + ≤12 countries | `figures/ridgeline.json` | n rows, suppression |
| 4 | Hexbin field vs median time + 30 event slopes | `figures/hexbin.json` | n weeks, bin size |
| 5 | Temperature dose–response with CI | `figures/temperature.json` | n weeks, subset rule |
| 6 | Coefficient dot-and-whisker | `figures/coefficients.json` | model, clusters, CI |
| 7 | Seasonality ribbon + sunrise/sunset | `figures/season.json` | n weeks, solar source |
| 8 | Variance decomposition | `figures/variance.json` | n rows, components |
| 9 | Event temperature slopes, extremes labelled | `figures/slopes.json` | events, k floor |
| 10 | Repeat-runner contrasts / event effects | `figures/repeat.json` | runners, appearances |
| 11 | Calibration + pinball by quantile | `model.json` | rows, folds, criterion |
| 12 | Capture probability by country/latitude | `figures/selection.json` | events, model |

Every caption ends with a link: **Data: `#/data#fig-XX`**. No table appears in the paper.

## Table policy

Tables exist only on `#/data`: the event-week table, the event table, the model benchmark,
and the crawl verdicts. Each is sortable, filterable and downloadable as CSV. Any table a
reader needs in order to check a figure is one click away, not embedded.

## What is deliberately absent

- The four-event Brisbane/Delftse Hout pilot, the simulated sandbox and the old appendix
  structure. They are retained in git under tag `site-v1`, not on the published page.
- Per-event spaghetti plots, 100-line charts, pie charts and 3-D anything.
- Any table in the paper.
- Any claim of national representativeness, causality, or a 52-week panel.

## Resolution

The owner accepted all five recommendations on 2026-12-08 ("accept all") and authorised the
build (D-008). The five questions are kept below as the record of what was decided.

## Choices for the owner before build

1. **Primary outcome.** Median finish time (recommended, interpretable and robust) or age
   grade (normalises age/sex but is a derived score). The other becomes secondary.
2. **Title register.** Measurement/census framing (recommended, matches what the archive
   supports) or an environmental-effects framing (overclaims at this coverage).
3. **Legacy site.** Delete from the public page and keep only in git (recommended) or expose
   at `#/legacy`.
4. **Data downloads.** CSV only (simple, universal) or CSV plus Parquet (faster for
   analysts, extra build step).
5. **Country labels.** Use English names with ISO codes, or parkrun's own country labels
   where they can be validated.

## Approval test for this skeleton

The skeleton is ready to build when: the section order reads as one argument; the figure
register covers every claim; no Results subsection depends on a table; and the owner has
answered the five choices above (or accepted the recommended defaults).
