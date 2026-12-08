# Course geometry — nothing published

`pipeline/src/geometry.py` rung 2 ran for all 16 harvested events. Rung 2 widens discovery
beyond `network=parkrun` relations to named running / fitness-trail routes within 3 km, keeps
the 5 km ± 2 % band (4900–5100 m, or k laps of a closed loop for k = 2–4), and cross-checks any
accepted candidate against the lap count stated on the event's own archived course page.

**Publication rule:** a `.gpx` may exist only when the shape passes the band **and** the source
permits redistribution — OpenStreetMap (ODbL 1.0) with attribution. parkrun page text and
third-party GPX sites are recorded as measured verdicts only and never republished.

| Event | Status | Rung | Measured | Verdict |
|---|---|---|---|---|
| amager | rejected | 2 | 20921 m | member ways are disjoint (7136 m gap between consecutive ways) |
| banstead | rejected | 2 | 79994 m | nearest route measures 79994 m and lies 1836 m from the event coordinate (max 1200 m) |
| brockwell | rejected | 2 | 3296 m | open path of 3296 m with 460 m end gap; neither 5 km nor a closable lap |
| bromley | rejected | 2 | 22918 m | member ways are disjoint (3838 m gap between consecutive ways) |
| bushy | rejected | 2 | — | no relation for this event within 3 km; nearest is "Kingston parkrun" |
| coventry | rejected | 2 | 8526 m | nearest route measures 8526 m and lies 1415 m from the event coordinate (max 1200 m) |
| finsbury | rejected | 2 | 0 m | relation 202755 returned no usable way geometry (master or incomplete relation) |
| hackneymarshes | rejected | 2 | 6080 m | member ways are disjoint (919 m gap between consecutive ways) |
| kingston | rejected | 2 | 7170 m | member ways are disjoint (899 m gap between consecutive ways) |
| plymvalley | rejected | 2 | 1951 m | open path of 1951 m with 1693 m end gap; neither 5 km nor a closable lap |
| preston | rejected | 2 | 5273 m | member ways are disjoint (216 m gap between consecutive ways) |
| reading | rejected | 2 | 39324 m | loop of 39324 m; nearest lap count 1 gives 39324 m, outside 4900-5100 m |
| richmond | rejected | 2 | 0 m | relation 200875 returned no usable way geometry (master or incomplete relation) |
| southampton | rejected | 2 | 34380 m | member ways are disjoint (10270 m gap between consecutive ways) |
| stpeters | rejected | 2 | 7468 m | member ways are disjoint (987 m gap between consecutive ways) |
| townmoor | rejected | 2 | — | no parkrun or running-route relation within 3 km |

Accepted: 0 of 16. No shape is published, so `REG-02` L7 (no OSM-derived database published) is unchanged.

Acceptance rules: `docs/plan.md` §15.5. This table is generated from `index.json`, which the `qa:courses` gate reads.
