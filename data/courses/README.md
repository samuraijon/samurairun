# Course geometry — nothing published

`pipeline/src/geometry.py` (rung 1: OSM route relations) ran for all 16 harvested events
on 2026-12-08. Five relations were found; none passed the acceptance band:

| Event | Relation | Measured | Why it failed |
|---|---|---|---|
| Kingston | 8198429 | 6,713 m | open path, 239 m end gap; not 5 km, not a closable lap |
| Brockwell | 4784472 | 3,296 m | open path, 460 m end gap |
| Hackney Marshes | 8168206 | 6,080 m | member ways disjoint (919 m between them) |
| Finsbury | 5847730 | — | relation is "Highbury Fields parkrun", not this event |
| Delftse Hout | 16904647 | 2,660 m | one loop; two laps would be 5,320 m, outside 5 km ± 2 % |

The other eleven events have no `network=parkrun` relation within 2.5 km. No `.gpx` is
published, so `REG-02` L7 (no OSM-derived database published) remains unchanged.

Every verdict, length and reason is in `index.json`. The acceptance rules are in
`docs/plan.md` §15.5. Rung 2 — map-matching a validated trace — is not implemented; that
is why geometry is absent, not a claim that the courses are unmapped.
