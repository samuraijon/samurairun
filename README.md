# Samurai Run — the parkrun archive census

A paper, a data pipeline and a set of release gates for one question: what can an
archive of Parkrun result pages say about attendance, composition and finish
time, and what can it not say?

The paper is a single-author preprint by Jonathan Wei. It is built as a static
site and every figure is drawn from a published JSON artefact at page load.

## What is here

| Path | What it holds |
| --- | --- |
| `src/census/` | The paper, the appendix and every figure component |
| `data/census/` | The published aggregates: event-weeks, coverage, figures, model, courses, not-held weeks |
| `pipeline/` | The Python pipeline: archive crawl, panel build, weather join, analysis, model |
| `tools/` | Builders, crawlers and the release gates |
| `docs/` | Method notes, the data dictionary, the open-data white paper and the reproduction guide |

## What is not here

No Parkrun result page, no runner name, no barcode and no individual row. The
published unit is the event-week aggregate at k ≥ 10. Source pages stay in the
Internet Archive and are never redistributed.

## Reproduce the paper

```bash
npm ci
npm run census:sync      # copy data/census into public/census
npm run build            # typecheck, then build the site
npm run qa:census        # artefact, k ≥ 10 and source-line gates
npm run qa:paper         # paper and appendix render gates
```

The build fails if an artefact is missing, if a published cell falls below
k ≥ 10, or if a number in the text disagrees with its artefact.

## Rebuild the data from the archive

This needs network access to `web.archive.org` and nothing else. It never
requests a Parkrun host.

```bash
PYTHONPATH=pipeline python3 -m src.census --stage cdx --minutes 4
PYTHONPATH=pipeline python3 -m src.census --stage replay --minutes 4
PYTHONPATH=pipeline python3 -m src.weather
PYTHONPATH=pipeline python3 -m src.census_panel
PYTHONPATH=pipeline python3 -m src.census_analysis
PYTHONPATH=pipeline python3 -m src.predictive_model
python3 tools/build-course-scores.py
python3 tools/build-attendance-temperature.py
python3 tools/build-sunrise-gap.py
```

Each stage is resumable and writes its state to `data/census/state.json`, so a
throttled run continues where it stopped. `docs/reproduction.md` gives the full
order, the inputs and the output of every step.

## Licence

- **Code** in this repository: MIT. See `LICENSE`.
- **Paper text and figures**: CC BY-NC-ND 4.0.
- **Parkrun content**: remains Parkrun's. Nothing here grants a right to
  reproduce it.

## Rules the pipeline follows

1. Archive only. Every request goes to the Internet Archive, never to a Parkrun
   host.
2. No individual data. Names, clubs and barcodes are dropped at parse time.
3. Aggregates at k ≥ 10. A cell below the floor is suppressed, not rounded.
4. Every artefact records the date it was generated, and every figure is
   redrawn from it.
5. Every build ends in one commit. When the gates pass, the change goes in.
