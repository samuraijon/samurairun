# Can the archive support prediction?

Short answer: it can support a **small event-level benchmark**, not a reliable
prediction product and not individual forecasts.

## What has already been tested

The current benchmark uses 164 weather-joined event-weeks from 141 events:

| Model | Median absolute error (seconds) |
|---|---:|
| Constant | 2.030 |
| Linear quantile | 1.992 |
| Gradient boosting | 2.179 |

The gradient-boosted model is 9.4% worse than the linear model. The
pre-registered temperature model is not estimable: only 11 weather-joined weeks
from 3 events meet its design. This is a negative result, and the model card
keeps it.

The runner-versus-week benchmark shows that almost all predictive information is
**runner identity**: warm-start skill is about 52% for age grade, while a new
runner is close to unpredictable from event and week alone. That is why the
project does not publish per-runner predictions.

## What could be built next

A defensible next model is an **event-week attendance model**, not a runner
model:

- outcome: log finishers, or the median finish time;
- structure: event effect + week/season effect + weather, with partial pooling;
- validation: leave-one-event-out and expanding-year folds;
- baseline: seasonal naive (same event, same week last year) and a constant;
- reporting: MAE, interval coverage, and calibration by event size;
- release: event-level fitted values only, never a person score.

With 419 weeks across 360 events, many events contribute one or two weeks. A
hierarchical model can borrow strength, but the uncertainty will be wide. A
gradient-boosted model has already failed to beat a simple linear baseline at
this size, so a larger model is not justified yet.

## What cannot be extrapolated

- The 2,430-event frame is not a random sample of parkrun. The archive selected
  events and weeks unevenly.
- A model fitted to captured weeks cannot estimate uncaptured events without a
  selection model, and the archive does not provide the variables for one.
- Weather effects cannot be estimated from 11 qualifying weeks.
- A cancellation model would need event-history pages for the target period.
  Only 75 events have them, and most are older than 2025.
- A per-runner forecast would need a stable identifier, which the archive does
  not provide. The salted name key is not one.

## Decision

Build the descriptive census and the event-level benchmark. Do not publish a
prediction product or an extrapolated map from this release. If more event
history is captured, the first useful prediction test is a hierarchical
attendance model against the seasonal-naive baseline.
