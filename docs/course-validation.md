# Course line validation

**Checked:** 11 December 2026  
**Input:** 75 published course lines in `data/routes/index.json`  
**Code:** `tools/validate-courses.py`  
**Output:** `data/census/course-validation.json`

## What was checked

Each line was measured against three independent facts:

1. **Length.** parkrun is 5 km. A drawn line should measure close to 5,000 m.
2. **Laps.** A two-lap course should draw one lap of about 2,500 m. The
   line is published as the full route, so the check is the measured total.
3. **Start.** The nearest point on the line should sit near the event's
   published coordinate.

## Result

| Measure | Value |
|---|---:|
| Lines checked | 75 |
| Median length | 5,005.7 m |
| Shortest | 4,605.8 m |
| Longest | 5,396.9 m |
| Within 100 m of 5 km | 40 |
| Within 2% (4,900–5,100 m) | 58 |
| Median start gap | 8.7 m |
| 90th percentile start gap | 78.2 m |

The median line is 6 m from the nominal distance and starts 9 m from the
published coordinate. That is a good result: the drawings are not traced at
survey precision, but they describe the course.

## The lines that look off

35 lines sit more than 1% from 5 km. 18 of them are between 1% and 2% away,
and 17 are more than 2% away. The 17 are the ones to read with care:

| Event | Measured | Why it stands out |
|---|---:|---|
| chippingnorton | 4,606 m | 394 m short |
| eastrichmond | 4,668 m | 332 m short |
| perth | 4,668 m | 332 m short |
| cardiff | 4,689 m | 311 m short |
| cieszyn | 4,708 m | 292 m short |
| dartford | 4,719 m | 281 m short |
| orebro | 4,773 m | 227 m short |
| abbeypark | 4,790 m | 210 m short |
| brueton | 5,213 m | 213 m long |
| capepembrokelighthouse | 5,216 m | 216 m long |
| colchestercastle | 5,234 m | 234 m long |
| bexley | 5,246 m | 246 m long |
| bedgeburypinetum | 5,255 m | 255 m long |
| donauradweg | 5,255 m | 255 m long |
| goffert | 5,321 m | 321 m long |
| birkenhead | 5,361 m | 361 m long |
| hyde | 5,397 m | 397 m long |

Aviemore sits inside 2% on length (4,816 m) but its line starts 296 m from
the published coordinate. That is a different error: the drawing covers the
right distance from the wrong place.

The short lines are mostly hand-drawn maps that stop at a gate or a path
junction. The long ones often include a warm-up loop or a car-park spur. A
few, such as Aviemore, are on a different part of the park from the published
start.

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
