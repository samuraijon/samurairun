# Reproduction guide

This guide takes a reader from an empty machine to the paper, and then back to
the archive. It has two parts: the site build, which needs no network, and the
data rebuild, which needs the Internet Archive.

Every command runs from the repository root.

## 0. What you need

- Node 20 or later, for the site and the gates.
- Python 3.10 or later, for the pipeline.
- Network access to `web.archive.org` and `archive-api.open-meteo.com` for the
  data rebuild. Nothing else.

No Parkrun host is contacted at any stage.

## 1. Build the paper from the published artefacts

```bash
npm ci
npm run census:sync
npm run build
```

`census:sync` copies `data/census/*.json` into `public/census/`, which is what
the site fetches at page load. `build` runs the typecheck and then Vite.

To read the paper locally:

```bash
npm run dev
```

## 2. Check the release gates

```bash
npm run qa:census
npm run qa:paper
```

`qa:census` checks that every artefact exists, that every published cell clears
k ≥ 10, and that each number in the text agrees with its artefact. `qa:paper`
checks that the paper and appendix routes render and that the figure numbering
is complete.

The other gates cover one layer each:

| Gate | Covers |
| --- | --- |
| `qa:panel` | The event-week panel and its columns |
| `qa:coverage` | The frame and the capture rate |
| `qa:fields` | The field audit |
| `qa:courses` | The traced courses and their scores |
| `qa:routes-census` | The course pages and their lines |
| `qa:not-held` | Saturdays with no held event |
| `qa:linkage` | The name-key linkage |
| `qa:other-archives` | The other archive sources |
| `qa:volunteers` | The volunteer weeks |
| `qa:provenance` | The source of every artefact |
| `qa:images` | The image register |

## 3. Rebuild the panel from the archive

The census has three resumable stages. Each one writes its state to
`data/census/state.json`, so a run that is throttled or stopped continues where
it left off.

```bash
PYTHONPATH=pipeline python3 -m src.census --stage cdx --minutes 4
PYTHONPATH=pipeline python3 -m src.census --stage replay --minutes 4
PYTHONPATH=pipeline python3 -m src.weather --minutes 4
```

- `cdx` asks the Internet Archive for one capture per results URL and gives
  every frame event a terminal verdict.
- `replay` reads the captured page at its exact timestamp and parses it to
  de-identified event-week rows.
- `weather` makes one Open-Meteo request per event with captures and reduces it
  to the captured dates and the race window.

For a full multi-year pass, run the loop:

```bash
bash tools/run-history-crawl.sh
```

It writes one line per four-minute chunk to `data/census/history-run.log`. For
one calendar year, use `YEAR=2027 bash tools/annual-crawl.sh`.

## 4. Build the aggregates

```bash
PYTHONPATH=pipeline python3 -m src.census_panel
PYTHONPATH=pipeline python3 -m src.census_analysis
PYTHONPATH=pipeline python3 -m src.audit_fields
PYTHONPATH=pipeline python3 -m src.predictive_model
```

| Stage | Writes |
| --- | --- |
| `census_panel` | `data/census/event-weeks.json` and the coverage block |
| `census_analysis` | `data/census/figures.json`, merged into the existing file |
| `audit_fields` | `data/census/fields.json` |
| `predictive_model` | `data/census/model.json` |

`census_analysis` only fills keys that are missing, so a rerun cannot drop a
block that another builder wrote.

## 5. Build the course layer

```bash
python3 tools/fetch-course-elevation.py
python3 tools/build-course-scores.py
```

The first reads terrain height from the Open-Meteo elevation endpoint at 40 m
spacing and caches it in `data/routes/elevation.json`. The second writes the
course score, the corners per kilometre and the climb per kilometre into the
panel and into `figures.courses`.

## 6. Build the weather and sun layers

```bash
python3 tools/build-attendance-temperature.py
python3 tools/build-sunrise-gap.py
```

The first writes the temperature bands and the paired within-event test. The
second writes the minutes from sunrise to the start for every captured week.

## 7. Check and publish

```bash
npm run qa:census
npm run qa:paper
npm run build
```

## 8. The other pipeline

`pipeline/` also carries a general pipeline for approved data: an event-week
table and a course table that you supply. It never downloads a Parkrun page.
`pipeline/README.md` gives the input schema, the offline demo and the ethics
rules for that route.

```bash
cd pipeline
python3 -m src.run --offline-demo
```

## 9. What a reader can check without any of this

The appendix publishes every table behind the paper as CSV and JSON: the
event-week panel, the frame, the per-event verdicts, the correlation pairs, the
repeat counts, the not-held weeks and the model file. A reader can rebuild every
figure from those files alone.
