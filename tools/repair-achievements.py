"""Re-read the archived pages of weeks whose PB and first-timer counts are zero.

A page in Dutch, Danish or Japanese marks the achievement column in its own
language.  The first parser read only "PB" and "first timer", so those weeks
came out with no achievements at all.  This tool finds every such week, reads
the archived page again with the fixed parser, and replaces the rows and the
two shares.

Usage::

    PYTHONPATH=pipeline python3 tools/repair-achievements.py
"""

from __future__ import annotations

import json
import sys
import time
import urllib.parse
import urllib.request
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "pipeline"))

from src.harvest import CDX, USER_AGENT, parse_page  # noqa: E402

ROOT = Path(__file__).resolve().parents[1]
CENSUS = ROOT / "data" / "census"
HARVEST = CENSUS / "harvest"
WEEKS = CENSUS / "event-weeks.json"
SNAPSHOT = "https://web.archive.org/web/{stamp}id_/{url}"


def fetch(url: str, timeout: int = 60) -> str | None:
    request = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    for attempt in range(3):
        try:
            with urllib.request.urlopen(request, timeout=timeout) as response:
                return response.read().decode("utf-8", "replace")
        except Exception:  # noqa: BLE001
            time.sleep(3 * (attempt + 1))
    return None


def original_urls(domain: str, slug: str) -> list[str]:
    query = urllib.parse.urlencode(
        {
            "url": f"{domain}/{slug}/results/*",
            "output": "json",
            "fl": "original",
            "collapse": "urlkey",
            "filter": "statuscode:200",
            "limit": "-60",
        }
    )
    body = fetch(f"{CDX}?{query}")
    if not body:
        return []
    try:
        rows = json.loads(body)
    except json.JSONDecodeError:
        return []
    return [row[0] for row in rows[1:]]


def main() -> int:
    weeks = json.loads(WEEKS.read_text())
    broken = [w for w in weeks if not w.get("pb_share") and not w.get("first_timer_share")]
    print(f"{len(broken)} weeks with no achievements", file=sys.stderr)

    harvests: dict[str, dict] = {}
    fixed = 0
    for week in broken:
        slug = week["event"]
        harvest = harvests.get(slug)
        if harvest is None:
            harvest = json.loads((HARVEST / f"{slug}.json").read_text())
            harvests[slug] = harvest
        stored = next((w for w in harvest["weeks"] if w["date"] == week["date"]), None)
        if not stored:
            continue
        domain = harvest["domain"]
        urls = [f"https://{domain}/{slug}/results/{stored['number']}/"]
        urls += [u for u in original_urls(domain, slug) if u.endswith(f"/{stored['number']}/")]
        body = None
        used = None
        for url in urls:
            # Some captures serve a short error page in raw (``id_``) form but the
            # full document with the archive toolbar; try both.
            for prefix in ("https://web.archive.org/web/{stamp}id_/{url}", "https://web.archive.org/web/{stamp}/{url}"):
                body = fetch(prefix.format(stamp=stored["capture"], url=url))
                if body and "Results-table-row" in body:
                    used = url
                    break
                body = None
            if body:
                break
        if not body:
            print(f"  {slug} {week['date']}: page refused", file=sys.stderr)
            continue
        event_date, number, rows = parse_page(body)
        if event_date != week["date"] or len(rows) < 10:
            print(f"  {slug} {week['date']}: parsed {event_date} with {len(rows)} rows", file=sys.stderr)
            continue
        pbs = sum(row["pb"] for row in rows)
        firsts = sum(row["first_timer"] for row in rows)
        if pbs == 0 and firsts == 0:
            print(f"  {slug} {week['date']}: still no achievements", file=sys.stderr)
            continue
        before = len(harvest["rows"])
        harvest["rows"] = [r for r in harvest["rows"] if not (r.get("event") == slug and r.get("date") == week["date"])]
        for row in rows:
            row.setdefault("event", slug)
            row["date"] = week["date"]
            row["number"] = number
        harvest["rows"].extend(rows)
        week["pb_share"] = round(pbs / len(rows), 4)
        week["first_timer_share"] = round(firsts / len(rows), 4)
        fixed += 1
        print(f"  {slug} {week['date']}: {pbs} PB, {firsts} first ({len(rows)} rows, was {before})", file=sys.stderr)
        time.sleep(1.0)

    for slug, harvest in harvests.items():
        (HARVEST / f"{slug}.json").write_text(json.dumps(harvest, separators=(",", ":")) + "\n")
    WEEKS.write_text(json.dumps(weeks, separators=(",", ":")) + "\n")
    print(f"repaired {fixed} of {len(broken)} weeks")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
