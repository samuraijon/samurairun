"""First finishers, repeat winners and collect-driven attendance, from the archive.

Three descriptions of the same captured weeks:

1. Winners. The results page names the first male and the first female finisher.
   The archive keeps no name, but it keeps the salted key of the row at the top
   of each sex, so a repeat winner can be counted without publishing anyone.
2. Special weeks. Event number one is the inaugural, and 25 December and
   1 January are the two dates the calendar adds to the usual Saturday. Their
   attendance is compared with the same event on its ordinary weeks.
3. Letters. Events are grouped by the first letter of their name, so a reader
   can see whether a rare letter draws a bigger field, which is what an event
   collector would expect.

Run: python3 tools/build-collect.py
"""

from __future__ import annotations

import glob
import json
import statistics
from collections import defaultdict
from pathlib import Path

ROOT = Path(__file__).resolve().parent.parent
CENSUS = ROOT / "data" / "census"
OUT_WINNERS = CENSUS / "winners.json"
OUT_COLLECT = CENSUS / "collect.json"


def load() -> tuple[list[dict], dict[tuple[str, str], list[dict]]]:
    weeks = json.loads((CENSUS / "event-weeks.json").read_text())
    published = {(str(row["event"]), str(row["date"])) for row in weeks}
    captured = {str(row["event"]) for row in weeks}
    rows: dict[tuple[str, str], list[dict]] = defaultdict(list)
    for path in glob.glob(str(CENSUS / "harvest" / "*.json")):
        payload = json.loads(Path(path).read_text())
        slug = str(payload.get("slug"))
        if slug not in captured:
            continue
        for row in payload.get("rows") or []:
            day = str(row.get("date"))
            if (slug, day) in published:
                rows[(slug, day)].append(row)
    return weeks, rows


def winners(weeks: list[dict], rows: dict[tuple[str, str], list[dict]]) -> dict:
    by_event: dict[str, list[dict]] = defaultdict(list)
    for (slug, day), entries in rows.items():
        ordered = sorted(entries, key=lambda row: row.get("pos") or 10**6)
        first_male = next((row for row in ordered if row.get("sex") == "M"), None)
        first_female = next((row for row in ordered if row.get("sex") == "F"), None)
        if not first_male and not first_female:
            continue
        by_event[slug].append(
            {
                "date": day,
                "male": str(first_male["k"]) if first_male else None,
                "female": str(first_female["k"]) if first_female else None,
            }
        )
    name = {str(row["event"]): str(row["name"]) for row in weeks}
    country = {str(row["event"]): str(row["country"]) for row in weeks}
    events = []
    male_slots = male_repeats = female_slots = female_repeats = 0
    for slug, seen in sorted(by_event.items()):
        if len(seen) < 2:
            continue
        male = [row["male"] for row in seen if row["male"]]
        female = [row["female"] for row in seen if row["female"]]
        male_slots += len(male)
        male_repeats += len(male) - len(set(male))
        female_slots += len(female)
        female_repeats += len(female) - len(set(female))
        events.append(
            {
                "slug": slug,
                "name": name.get(slug, slug),
                "country": country.get(slug, ""),
                "weeks": len(seen),
                "first_male_distinct": len(set(male)),
                "first_female_distinct": len(set(female)),
                "male_repeat_wins": len(male) - len(set(male)),
                "female_repeat_wins": len(female) - len(set(female)),
            }
        )
    payload = {
        "generated": "2026-12-10",
        "source": "captured result rows; salted key of the first finisher of each sex",
        "note": (
            "The first finisher of each sex is read from the captured result row at the top of "
            "that sex. No name is published, only counts of how often a key takes that place "
            "again at the same event. A repeat counts the same key twice or more; two people "
            "with the same name would look like one repeat."
        ),
        "events": events,
        "summary": {
            "events_with_two_weeks": len(events),
            "weeks": sum(event["weeks"] for event in events),
            "male_slots": male_slots,
            "female_slots": female_slots,
            "male_repeat_share": round(male_repeats / male_slots, 4) if male_slots else None,
            "female_repeat_share": round(female_repeats / female_slots, 4) if female_slots else None,
        },
    }
    OUT_WINNERS.write_text(json.dumps(payload, indent=1) + "\n")
    return payload


def collect(weeks: list[dict], rows: dict[tuple[str, str], list[dict]]) -> dict:
    number = {}
    for (slug, day), entries in rows.items():
        for row in entries[:1]:
            if row.get("number"):
                number[(slug, day)] = int(row["number"])
                break
    # Inaugural weeks, and the weeks just after them, at events where both exist.
    by_event: dict[str, list[dict]] = defaultdict(list)
    for row in weeks:
        by_event[str(row["event"])].append(row)
    inaugural = []
    for slug, seen in by_event.items():
        numbered = [(number.get((slug, str(row["date"]))), row) for row in seen]
        numbered = [(n, row) for n, row in numbered if n]
        if not numbered:
            continue
        first = next((row for n, row in numbered if n == 1), None)
        later = [row["finishers"] for n, row in numbered if n and n > 1]
        if first and len(later) >= 2:
            inaugural.append(
                {
                    "slug": slug,
                    "name": first["name"],
                    "inaugural_finishers": first["finishers"],
                    "later_median": statistics.median(later),
                    "later_weeks": len(later),
                }
            )
    # Calendar weeks that are not the usual Saturday.
    special = []
    for slug, seen in by_event.items():
        ordinary = [row["finishers"] for row in seen if row["date"][5:] not in {"12-25", "01-01"}]
        if len(ordinary) < 3:
            continue
        middle = statistics.median(ordinary)
        for row in seen:
            if row["date"][5:] in {"12-25", "01-01"}:
                special.append(
                    {
                        "slug": slug,
                        "name": row["name"],
                        "date": row["date"],
                        "finishers": row["finishers"],
                        "event_median": middle,
                    }
                )
    # Letters: the first letter of the event name against its attendance.
    letters: dict[str, list[dict]] = defaultdict(list)
    for row in weeks:
        name = str(row.get("name") or "").strip()
        if name:
            letters[name[0].upper()].append(row)
    letter_rows = []
    for letter, seen in sorted(letters.items()):
        finishers = [row["finishers"] for row in seen]
        letter_rows.append(
            {
                "letter": letter,
                "events": len({row["event"] for row in seen}),
                "weeks": len(seen),
                "median_finishers": statistics.median(finishers),
            }
        )
    payload = {
        "generated": "2026-12-10",
        "source": "captured event-weeks and their result rows",
        "note": (
            "Attendance describes the weeks the archive kept, not every week an event ran. An "
            "event with one captured week says nothing about its inaugural field unless that "
            "week was the inaugural."
        ),
        "inaugural": inaugural,
        "special_weeks": special,
        "letters": letter_rows,
    }
    OUT_COLLECT.write_text(json.dumps(payload, indent=1) + "\n")
    return payload


def main() -> None:
    weeks, rows = load()
    win = winners(weeks, rows)
    col = collect(weeks, rows)
    print("winners", win["summary"])
    print("inaugural events", len(col["inaugural"]), "special weeks", len(col["special_weeks"]))
    print("letters", [(row["letter"], row["events"], row["median_finishers"]) for row in col["letters"]])


if __name__ == "__main__":
    main()
