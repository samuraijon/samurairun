# Model card — archive panel benchmark

**Status:** v1.0, executed 2026-12-08 under decision D-007; census follow-up under D-009.
This card records the predecessor benchmark on the 46-week pilot and the current census
benchmark separately. The current release has **464 event-weeks, 398 usable events, 103,275
finisher rows and 464 weather-joined weeks across 15 captured years (2012–2026)**. Its grouped
finish-time benchmark is estimable on 464 rows from 398 events. The linear model misses by
**1.683 minutes** against **1.778** for the training mean (5.3 % skill); ridge is 1.682, the
wide linear model 1.560, and gradient boosting is worse at **1.812**. The pre-registered
primary temperature model remains **not estimable** (29 weather-joined weeks across 8 events;
see `data/census/model.json`, D-009).
**Artefacts:** `data/census/model.json`, produced by `pipeline/src/predictive_model.py`.
**Pre-registration:** the two tasks, the validation scheme and the 5 % improvement
criterion were written in `docs/plan.md` §16.4 before the benchmark ran.

---

## 1. Intended use

This benchmark asks whether a neural model extracts anything from the archive
panel that a linear quantile model does not. It is a **methods result**, not a
prediction product:

- **In scope:** comparing model classes on the same grouped cross-validation;
  reporting the conditional finish-time distribution; quantifying how much of a
  finish time is the runner versus the day.
- **Out of scope:** per-runner prediction or ranking, attendance forecasting,
  course-difficulty estimation, any published individual estimate. No runner
  key, prediction or trajectory leaves the analysis environment.

## 2. Data

| Item | Value |
|---|---|
| Appearances | 24,363 de-identified finisher rows |
| Event-weeks | 46 (14 events), after the 2 % completeness rule |
| Source | Internet Archive captures of parkrun result pages |
| Licence position | parkrun content, no reuse licence; `needs-review`, aggregates only |
| Features | age band, sex, runs-to-date band, first-timer, PB, field size, week harmonics, event |
| Feature count | 52 (after one-hot encoding) |

No weather covariate is used in the pilot benchmark: only three captured weeks join the ERA5
panel. (The current census joins weather to all 464 weeks; the pre-registered within-event
temperature model still refuses to fit because only 8 events have three or more joined weeks.)

## 3. Task A — finish-time distribution

**Target:** 10th, 50th and 90th percentile of finish time in seconds.

**Validation:** 5-fold `GroupKFold` on the event-week key. No week appears in
both training and test. Metrics are weighted by test-fold size.

| Model | Pinball (s) | 80 % coverage | Interval width (s) | Median MAE (s) |
|---|---:|---:|---:|---:|
| Constant empirical quantiles | 102.0 | 80.1 % | 953.7 | 309.9 |
| Linear quantile regression (IRLS) | 86.3 | 79.4 % | 787.6 | 261.1 |
| Histogram gradient boosting | 86.3 | 78.3 % | 772.8 | 261.1 |
| Quantile MLP (2 × 64, pinball loss) | 88.7 | 74.4 % | 726.5 | 265.6 |

**Verdict:** the MLP is **2.8 % worse** than linear quantile regression. The
pre-registered threshold was a 5 % improvement, so no improvement is claimed.
Boosting is indistinguishable from the linear model. The negative result is
reported as the finding, not hidden.

**Architecture and training:** standardised inputs; two ReLU hidden layers of
64 units; three quantile outputs; pinball loss; Adam (lr 1 × 10⁻³, β₁ 0.9,
β₂ 0.999); batch 512; 100 epochs; L2 1 × 10⁻⁴; seed 20261208 + fold; CPU only.
Quantiles are sorted per row after prediction to prevent crossing.

## 4. Task B — runner versus week

**Design:** additive model `y = μ + b_runner + c_week`, with runner effects
obtained as mean residuals after week effects. Evaluated on held-out
appearances:

- **Warm start:** one appearance per repeat runner held out.
- **Cold start:** every appearance of 10 % of runners held out; runner effect
  set to zero.

| Outcome | Warm-start skill | Cold-start skill |
|---|---:|---:|
| Age grade | 38.1–60.1 % by event (mean ≈ 52 %) | −3.9 % to +4.2 % |
| Finish time | 38.1–57.9 % by event | −10.1 % to +2.7 % |

**Interpretation:** nearly all predictive information is runner identity. A new
runner is not predictable from event and week alone, which is why the paper
treats identity as a fixed effect and never as a product.

## 5. Limitations

- One season, 5.5 % coverage, one event contributing 44.6 % of rows.
- No course geometry and effectively no weather join; the model cannot learn
  environmental effects.
- The MLP is small and trained for a fixed number of epochs. The negative result
  is about this benchmark, not about deep learning in general.
- The salted hash can break on a name change, so repeat-runner linkage is
  incomplete and not a verified identity.

## 6. Reproduction

```bash
PYTHONPATH=pipeline python3 -m src.model_benchmark
node tools/qa-paper.mjs
```

Deterministic seeds are recorded in `model-benchmark.json` (`task_a.config`).
