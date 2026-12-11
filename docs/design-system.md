# Design system — parkrun census paper (v3)

Status: draft, applied to the draft paper at `#/v2` and the design sheet at
`#/style`. Presentation only: no data, number or claim changes.
Sources: house style 3.2 (`samuraijon.com/house-style`, read 11 December 2026)
first, the design brief where the house style is silent.

## One source of truth

| File | Role |
| --- | --- |
| `styles/tokens.css` | The only file that defines a colour, font, font size, space, radius or frame width. Scoped to `.p3`. |
| `figures/theme.json` | Mirror of the tokens for chart code. `tools/qa-design.mjs` fails if the two disagree. |
| `styles/paper3.css` | Grid, layout and components. Values come from `var(--p3-*)` only. |
| `figures/style.tsx` | The one plotting module. Every figure draws through it. |
| `src/paper/PaperV3.tsx` | The draft paper on the grid (route `#/v2`). |
| `src/paper/StyleSheet.tsx` | The one-page design sheet (route `#/style`). |

Token lint scope: `styles/tokens.css`, `styles/paper3.css`, `src/paper/**` and
`figures/style.tsx`. The older pages (`src/styles/*.css`, `src/census/**`) still
use the v1 token file and are outside the scope until they are rebuilt. That is
NCR-004.

## Colour

| Token | Value | Source |
| --- | --- | --- |
| `--p3-ground` | `#ffffff` | house style 3.2 (white ground) |
| `--p3-panel` | `#eaf3fc` | house style 3.2 (Soft blue) |
| `--p3-ink` | `#0e1d33` | house style 3.2 (Ink) |
| `--p3-ink-2` | `#4a5a70` | derived: secondary text, 7.1:1 on white |
| `--p3-rule` | `#d3e2f3` | house style 3.2 (Frame) |
| `--p3-accent` | `#418fde` | house style 3.2 (Baby blue) |
| `--p3-accent-text` | `#163f75` | house style 3.2 (Delft blue), used where accent text must pass AA |
| `--p3-deep` | `#163f75` | house style 3.2 (Delft blue, footer band) |
| `--p3-on-deep` | `#ffffff` | house style 3.2 (white on Delft blue) |
| `--p3-on-deep-2` | `#b9cfe8` | derived: footer secondary text, 4.6:1 on Delft blue |

Variable families keep one colour everywhere. The palette is Okabe–Ito
(colour-blind safe), chosen for the brief's categorical rule:

| Token | Value | Family |
| --- | --- | --- |
| `--p3-fam-weather` | `#0072b2` | weather |
| `--p3-fam-course` | `#009e73` | course |
| `--p3-fam-place` | `#e69f00` | place |
| `--p3-fam-light` | `#56b4e9` | light |
| `--p3-fam-people` | `#cc79a7` | people |
| `--p3-fam-programme` | `#d55e00` | programme |
| `--p3-fam-other` | `#8a97a6` | context, grey |

Scales: `--p3-seq-1` to `--p3-seq-5` (`#eaf3fc` → `#163f75`, single hue);
`--p3-div-neg` `#163f75`, `--p3-div-mid` `#f1f4f7`, `--p3-div-pos` `#b23a2e`,
centred exactly on zero with symmetric limits.

## Type

DINish, self-hosted from `public/fonts/dinish/` (SIL OFL 1.1, licence beside the
files). House style 3.2 specifies one family; the brief's serif/sans defaults are
not used because the house style defines the family.

| Token | Value | Source |
| --- | --- | --- |
| `--p3-font` | `"DINish", …` | house style 3.2 |
| `--p3-weight-body` | `300` | house style 3.2 (light body) |
| `--p3-weight-label` | `500` | house style 3.2 |
| `--p3-weight-head` / `--p3-weight-title` | `700` / `800` | house style 3.2 (700–900 headings) |
| `--p3-text-xs` | `14px` | design brief type scale |
| `--p3-text-sm` | `16px` | design brief |
| `--p3-text` | `18px` | design brief; house style body 17–18 px |
| `--p3-text-h3` | `22px` | design brief |
| `--p3-text-h2` | `28px` | design brief |
| `--p3-text-h1` | `36px` | design brief |
| `--p3-text-title` | `48px` | design brief |
| `--p3-text-kicker` | `12px` | design brief (tiny kicker only) |
| `--p3-lh-body` / `--p3-lh-tight` / `--p3-lh-label` | `1.6` / `1.15` / `1.35` | house style 3.2; brief for tight headings |

## Space, grid and frame

| Token | Value | Source |
| --- | --- | --- |
| `--p3-1` … `--p3-8` | `4, 8, 16, 24, 32, 48, 64, 96px` | design brief |
| `--p3-max` | `1200px` | design brief |
| `--p3-gutter` | `24px` | design brief |
| `--p3-measure` | `66ch` | derived: 65–75 characters at 18 px |
| `--p3-figure-text` | `662px` | derived: columns 3–9 at 1200 px |
| `--p3-rail-width` / `--p3-margin-width` | `160px` / `240px` | derived from columns 1–2 and 10–12 |
| `--p3-hair` / `--p3-frame` / `--p3-mark` | `1px` / `2px` / `3px` | house style 3.2 frame width; mark for callout border |
| `--p3-radius-card` / `--p3-radius-pill` | `16px` / `999px` | house style 3.2 |
| `--p3-ease` / `--p3-fast` | `cubic-bezier(.2,.8,.2,1)` / `160ms` | house style 3.2 motion |

Grid: 12 columns. Text 3–9, margin notes 10–12, sticky contents rail 1–2.
Figure widths: text (3–9), wide (3–12), full bleed (1–12). Below 1200 px the
rail drops and the margin notes fold under the paragraph; below 768 px one
column, figures full width and tables scroll. A searchable page for the current
section and a reading-progress line sit in the rail.

## Figures and tables

- One plotting module, `figures/style.tsx`: `Plot`, `LineMark`, `Dot`,
  `Band`, `Reference`, `DirectLabel`, `PanelLetter`, `diverging`, `sequential`.
- Gridlines on the value axis only; axis lines where needed; 3–6 ticks; units in
  the axis titles; direct labels instead of a legend.
- Marks: 2 px lines, 3.2 px dots at 65% opacity when dense, bands at 20%.
- Captions: kicker, a bold answer, at most 60 words, then n, level and source in
  grey. Alt text is the caption's answer plus the key numbers.
- Tables: booktabs rules only, numbers right-aligned with tabular figures, no
  zebra stripes, no vertical lines.

## Components

Title block, key-findings strip, abstract panel, sticky contents rail with
progress, section heading, margin note, limitation and method callouts, stat
callout, figure with caption and download links, booktabs table, interactive
card with pills and reset, footer band.

## Deviations carried as NCRs

| NCR | Grade | What |
| --- | --- | --- |
| NCR-004 | minor | Older pages not rebuilt on the new token file; token lint scoped to the paper |
| NCR-005 | minor | Light mode only; the brief allows light only, and no dark tokens exist |
| NCR-006 | minor | Design-sheet figures use the current v1 build and are labelled as samples, not results |
| NCR-007 | minor | Full-bleed and map-inset variants are defined but not yet used on the draft page |

### House-style exception, not an NCR

The house style fills a pressed pill with the glow and white text. White on Baby
blue is 3.4:1 and fails WCAG AA, so a pressed control fills with Delft blue
(`--p3-accent-text`) and keeps white text. Every other pill state follows the
house style. The rule in `styles/paper3.css` carries this reason as a comment.

## Checks

| Check | Covers |
| --- | --- |
| `node tools/qa-design.mjs` | token lint, theme parity, spacing, type, alignment, contrast, figure lint, screenshots at 375/768/1280/1600 |
| `node tools/qa-qms.mjs` | QMS gate; every controlled record and register |
| `node tools/qa-paper.mjs` | paper text and figure contract |

The checks are listed in `qms/checks/README.md` and mapped to `WEB-` rows in
`qms/requirements-v3.csv`.

## Revision history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 0.1 | 2026-12-11 | Jonathan Wei | Tokens, grid, type, figure rules and components recorded |
