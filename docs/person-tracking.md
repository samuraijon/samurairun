# Tracking the same person after de-identification

## What the key is

Each finisher row keeps a salted hash of the recorded name:

```
k = sha256("samurai-run-2025:" + name)[:16]
```

The salt is local and is not published. Names, clubs and barcodes are dropped at
ingestion. The key is pseudonymous, not anonymous.

The same key is used across events. It can link a return to the same event and a
move to another event in the captured panel.

## What the census shows

| Measure | Count |
|---|---:|
| Finisher rows | 92,217 |
| Distinct name keys | 81,151 |
| Name keys at two or more events | 5,989 |
| Share of keys at two or more events | 7.4% |
| Largest number of events for one key | 36 |
| Within-event repeat appearances | 2,999 |

Source: `data/census/linkage.json`, rebuilt by `pipeline/src/linkage.py`.

The 5,989 is a count of **repeated recorded names**, not a count of people.
Common names collide. A name change breaks the link. A visitor and a local with
the same name are indistinguishable. The key has no barcode and no registration
identifier.

The 2025 pilot paper also reports 207 runners at two or more events in its
46-week panel. That is a different, smaller panel and should not be added to the
5,989.

## What can be said

- A repeated key at the same event is evidence that the same recorded name
  returned. It is used for the repeat-appearance table and paired time changes.
- A repeated key at different events is evidence of a possible move or visit.
  It is aggregate-only and is not published as a person trajectory.
- Cross-event linkage is sensitive: a rare name at a small event can make a
  person identifiable. The project does not release keys, pairs or trajectories.

## What cannot be said

- The key is not a verified identity.
- It cannot measure true retention, because a person who changes name or runs
  uncaptured weeks disappears from the link.
- It cannot separate a traveller from a same-name local.
- It cannot support per-person prediction or ranking.

Any future cross-event analysis should use aggregate counts only, state the
name-collision assumption, and keep the k-threshold rules.
