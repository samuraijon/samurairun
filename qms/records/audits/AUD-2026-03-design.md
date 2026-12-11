---
id: AUD-2026-03
title: Design system audit (v3 brief, design brief v1)
version: 1.0
status: open
owner: Independent auditor
approver: Project owner
effective: 2026-12-11
next_review: 2027-01-11
clauses: [8.3, 9.2]
related: [REG-05, QP-20, REG-01, WEB-08]
---

# AUD-2026-03 — Design system audit

**Status: open.** The design system is applied to the draft paper (`#/v2`) and
the design sheet (`#/style`). This record holds the checks that have run and the
NCRs that are still open. It closes when the four NCRs below are verified and a
reviewer has looked at the screenshots at 375 and 1280 px.

## 1. Scope

The presentation layer only: `styles/tokens.css`, `figures/theme.json`,
`styles/paper3.css`, `figures/style.tsx`, `src/paper/PaperV3.tsx` and
`src/paper/StyleSheet.tsx`. No data, number or claim is in scope. The source is
the author's design brief v1, applied alongside the v3 rewrite brief.

## 2. Independence

The audit is run by a session that did not build the page. It receives the
design brief, the token files, the rendered pages at four widths and this
record. It fixes nothing; the builder closes the NCRs. The screenshots are the
evidence, not the builder's description.

## 3. Checks performed

| Check | Requirement | Result |
| --- | --- | --- |
| Single token file; no hard-coded colour, font size or spacing in the paper system | WEB-08 | Pass on the paper system; older pages excluded (NCR-004) |
| `figures/theme.json` agrees with `styles/tokens.css` | WEB-09 | Pass for every shared colour and figure size |
| Grid: 12 columns, text 3–9, margin 10–12, rail 1–2 | WEB-10 | Pass at 1280 px; full-bleed and map inset unused (NCR-007) |
| Spacing on the 4–96 px scale | WEB-11 | Pass on the components in use |
| Type scale and one family (DINish); tabular figures | WEB-12 | Pass |
| Booktabs tables, right-aligned numbers, no zebra | WEB-13 | Pass |
| One plotting module; figure lint | WEB-14 | Pass on the design sheet figures |
| Contrast AA on every text pair | WEB-15 | Pass on the light palette; no dark mode (NCR-005) |
| Screenshots at 375, 768, 1280 and 1600 px | WEB-16 | Captured for the two routes |
| Style sheet for sign-off | WEB-17 | Page exists; figures are samples from the v1 build (NCR-006) |
| Self-hosted font with licence | WEB-18 | Pass: six weights and OFL.txt in `public/fonts/dinish/` |

## 4. Findings

| NCR | Grade | Requirement | Finding |
| --- | --- | --- | --- |
| NCR-004 | minor | WEB-08 | The older pages still use the v1 token file, so the token lint covers the paper system only |
| NCR-005 | minor | WEB-15 | Light mode only. The brief allows light only; no dark tokens exist |
| NCR-006 | minor | WEB-17 | Design-sheet figures use the current v1 build data and are labelled as samples, not results |
| NCR-007 | minor | WEB-10 | Full-bleed and map-inset figure variants are defined but not yet used on the draft page |

No major finding. No legibility or accessibility failure was found, which is what
keeps these four minor rather than major.

## 5. What remains open

1. Rebuild the older pages on `styles/tokens.css`, then widen the lint (NCR-004).
2. Add a dark token set only if dark mode ships; until then keep light only and
   say so (NCR-005).
3. Replace the sample figures with `results.json` figures at Phase 5; keep the
   sample labels in the meantime (NCR-006).
4. Use the wide and full-bleed widths on the real figures (NCR-007).
5. Author sign-off on the design sheet at 375 and 1280 px.

## 6. Conclusion

Open, with zero majors and four minors. The page passes the design checks that
apply to it today. It cannot close until the author has seen the screenshots and
the four NCRs are verified; a pass here is not evidence for any data or analysis
requirement, which stay with AUD-2026-02.

## Revision history

| Version | Date | Author | Change |
| --- | --- | --- | --- |
| 1.0 | 2026-12-11 | Independent auditor | Design system applied and checked; four minor NCRs opened |
