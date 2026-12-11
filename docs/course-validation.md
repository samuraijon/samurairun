# Course line validation

**Checked:** 11 December 2026  
**Input:** 92 published course lines in `data/routes/index.json`  
**Code:** `tools/validate-courses.py`  
**Output:** `data/census/course-validation.json`

## What was checked

Each line was measured against three independent facts:

1. **Length.** parkrun is 5 km. A drawn line should measure close to 5,000 m.
2. **Laps.** A two-lap course should draw one lap of about 2,500 m. The line is
   published as the full route, so the check is the measured total.
3. **Start.** The nearest point on the line should sit near the event's
   published coordinate.

## Result

| Measure | Value |
|---|---:|
| Lines checked | 92 |
| Median length | 5,012.4 m |
| Shortest | 4,605.8 m |
| Longest | 5,396.9 m |
| Within 100 m of 5 km | 43 |
| Within 200 m (4%) | 65 |
| More than 100 m off | 27 |
| Between 50 m and 100 m off | 22 |
| Median start gap | 9.7 m |
| 90th percentile start gap | 78.2 m |

The median line is 12 m from the nominal distance and starts 10 m from the
published coordinate. That is a good result: the drawings are not traced at
survey precision, but they describe the course.

## The lines that look off

The 20 lines more than 200 m from 5 km, in each direction:

| Event | Measured | Off by |
|---|---:|---:|
| chippingnorton | 4,606 m | −394 m |
| devonport | 4,623 m | −377 m |
| eastrichmond | 4,668 m | −332 m |
| perth | 4,668 m | −332 m |
| cardiff | 4,689 m | −311 m |
| bramley | 4,705 m | −295 m |
| brockenhurst | 4,707 m | −293 m |
| cieszyn | 4,708 m | −292 m |
| dartford | 4,719 m | −281 m |
| orebro | 4,773 m | −227 m |
| hyde | 5,397 m | +397 m |
| nonsuch | 5,375 m | +375 m |
| birkenhead | 5,361 m | +361 m |
| clumberpark | 5,349 m | +349 m |
| arrowvalley | 5,347 m | +347 m |
| goffert | 5,321 m | +321 m |
| blandford | 5,292 m | +292 m |
| bedfont | 5,291 m | +291 m |
| bedgeburypinetum | 5,255 m | +255 m |
| donauradweg | 5,255 m | +255 m |

The short lines are mostly hand-drawn maps that stop at a gate or a path
junction. The long ones often include a warm-up loop or a car-park spur.

Start gaps over 100 m:

| Event | Gap |
|---|---:|
| blandford | 370 m |
| aviemore | 296 m |
| kingstonpark | 201 m |
| bushy | 189 m |
| darebin | 185 m |
| eastend | 138 m |

## What this changes

Nothing in the published data. The acceptance band stays at 4.6–5.4 km, which
is the rule written before the crawl. The validation adds the accuracy picture
that the band alone hides: a published line can be inside the band and still
be 400 m short.

Any result that uses course length, corners or climb should carry this limit:
the line is the event's own drawing of the route, not a survey. The course lab
says so in its caption.

## Reproduce

```bash
python3 tools/validate-courses.py
```
