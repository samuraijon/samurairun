"""Local demographics for captured parkrun events, from official censuses.

One row per event.  Each value carries the small area it describes, the source
and the licence.  The area is the one that contains the start point: a middle
layer super output area (MSOA, England and Wales) or a buurt (Netherlands).
This is not a 1/3/5 km buffer; a buffer needs boundary files and is not done.

Sources
  England and Wales  ONS Census 2021, tables TS007 (age), TS008 (sex) and
                     TS041 (households), bulk files from Nomis, OGL v3.0.
  Netherlands        CBS StatLine 85984NED, Kerncijfers wijken en buurten,
                     CC BY 4.0.
  Australia          not joined yet; the ABS route is recorded as pending.

The script is resumable: geocodes are cached in data/demography/geocode.json
and the output is rewritten after each run.
"""

from __future__ import annotations

import csv
import io
import json
import re
import time
import urllib.parse
import urllib.request
import zipfile
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
CENSUS = ROOT / "data" / "census"
OUT = ROOT / "data" / "demography"
RAW = OUT / "raw"
UA = "SamuraiRun/1.0 (parkrun archive research)"
RETRIEVED = "2026-12-11"
AGE_YEAR = re.compile(r"Aged (\d+) years?$")

AU_LAYER = (
    "https://geo.abs.gov.au/arcgis/rest/services/Hosted/"
    "ABS_Population_and_people_by_2021_SA2_Nov_2023/FeatureServer/1"
)

SOURCES = {
    "GB": {
        "name": "ONS Census 2021, MSOA",
        "tables": ["TS007 age", "TS008 sex", "TS041 households"],
        "licence": "Open Government Licence v3.0",
        "url": "https://www.nomisweb.co.uk/census/2021/bulk",
    },
    "NL": {
        "name": "CBS StatLine 85984NED, buurt",
        "tables": ["Kerncijfers wijken en buurten 2023"],
        "licence": "CC BY 4.0",
        "url": "https://opendata.cbs.nl/ODataApi/odata/85984NED",
    },
    "AU": {
        "name": "ABS Data by Region, SA2",
        "tables": ["Population and people, 2022"],
        "licence": "CC BY 4.0",
        "url": AU_LAYER,
    },
    "US": {
        "name": "US Census ACS 5-year 2023, tract",
        "tables": ["B01003 population", "B01002 median age", "B01001 age and sex", "B11001 households"],
        "licence": "Public domain (US Census Bureau)",
        "url": "https://api.census.gov/data/2023/acs/acs5",
    },
}

US_YOUNG = [3, 4, 5, 6, 27, 28, 29, 30]
US_OLD = [20, 21, 22, 23, 24, 25, 44, 45, 46, 47, 48, 49]


def http(url: str, data: bytes | None = None, headers: dict | None = None) -> bytes:
    request = urllib.request.Request(url, data=data, headers={"User-Agent": UA, **(headers or {})})
    with urllib.request.urlopen(request, timeout=90) as response:
        return response.read()


def json_url(url: str, data: bytes | None = None, headers: dict | None = None):
    return json.loads(http(url, data, headers))


def norm(value: float | None) -> float | None:
    return None if value is None else round(float(value), 4)


def share(part: float | None, whole: float | None) -> float | None:
    if part is None or not whole:
        return None
    return round(part / whole, 4)


# ---------------------------------------------------------------- geocoding


def uk_geocodes(events: list[dict], cache: dict) -> None:
    """Fill cache[slug] with the MSOA that contains the start point.

    The bulk reverse endpoint answers null for every point, so each point is
    looked up on its own.  A point in Scotland or Northern Ireland gets a
    postcode but no MSOA: those nations publish a different small area.
    """
    cache.pop("__note__", None)
    for event in events:
        old = cache.get(event["slug"], {})
        if old.get("code") or (old.get("error") and "no postcode" not in old["error"]):
            continue
        url = (
            "https://api.postcodes.io/postcodes?"
            + urllib.parse.urlencode({"lon": event["lon"], "lat": event["lat"], "radius": 2000, "limit": 1})
        )
        best = None
        for attempt in range(2):
            try:
                rows = json_url(url).get("result") or []
                best = rows[0] if rows else None
                break
            except Exception:  # noqa: BLE001
                time.sleep(1.5)
        if not best:
            cache[event["slug"]] = {"error": "no postcode within reach (sea or outside GB)"}
            continue
        codes = best.get("codes") or {}
        if codes.get("msoa21"):
            cache[event["slug"]] = {
                "level": "MSOA",
                "code": codes["msoa21"],
                "name": best.get("msoa") or codes["msoa21"],
                "postcode": best.get("postcode"),
                "nation": best.get("country"),
                "source": "postcodes.io reverse geocode",
            }
        else:
            nation = best.get("country") or "outside England and Wales"
            cache[event["slug"]] = {"error": f"{nation}: no MSOA (different census geography)"}
        time.sleep(0.08)


def nl_geocodes(events: list[dict], cache: dict) -> None:
    todo = [event for event in events if event["slug"] not in cache]
    for event in todo:
        url = (
            "https://api.pdok.nl/bzk/locatieserver/search/v3_1/reverse?"
            + urllib.parse.urlencode(
                {"lat": event["lat"], "lon": event["lon"], "type": "adres", "fl": "*"}
            )
        )
        try:
            docs = json_url(url)["response"]["docs"]
        except Exception as exc:  # noqa: BLE001
            cache[event["slug"]] = {"error": f"PDOK: {exc}"[:160]}
            continue
        doc = docs[0] if docs else {}
        if doc.get("buurtcode"):
            cache[event["slug"]] = {
                "level": "buurt",
                "code": doc["buurtcode"],
                "name": doc.get("buurtnaam"),
                "municipality": doc.get("gemeentenaam"),
                "source": "PDOK locatieserver reverse geocode",
            }
        else:
            cache[event["slug"]] = {"error": "no buurt for this point"}
        time.sleep(0.2)


# ------------------------------------------------------------- GB census


def zip_member(name: str, member: str) -> list[dict]:
    path = RAW / name
    with zipfile.ZipFile(path) as archive:
        with archive.open(member) as handle:
            text = io.TextIOWrapper(handle, encoding="utf-8-sig")
            return list(csv.DictReader(text))


def pick(row: dict, *needles: str) -> str | None:
    for key in row:
        lower = key.lower()
        if all(needle in lower for needle in needles):
            return key
    return None


def gb_tables() -> dict:
    """Age, sex and household counts per MSOA from the three ONS tables."""
    ages: dict[str, list[tuple[int, int]]] = {}
    for row in zip_member("census2021-ts007.zip", "census2021-ts007-msoa.csv"):
        code = row.get("geography code")
        if not code:
            continue
        for key, value in row.items():
            if not key.startswith("Age: Aged") or not value:
                continue
            label = key[len("Age: ") :].split(";")[0]
            if "years and over" in label:
                ages.setdefault(code, []).append((100, int(float(value))))
                continue
            match = AGE_YEAR.match(label)
            if match:
                ages.setdefault(code, []).append((int(match.group(1)), int(float(value))))

    sex: dict[str, tuple[int, int]] = {}
    for row in zip_member("census2021-ts008.zip", "census2021-ts008-msoa.csv"):
        code = row.get("geography code")
        if not code:
            continue
        female = row.get("Sex: Female; measures: Value")
        total = row.get("Sex: All persons; measures: Value")
        if female not in (None, "") and total not in (None, ""):
            sex[code] = (int(float(female)), int(float(total)))

    households: dict[str, int] = {}
    for row in zip_member("census2021-ts041.zip", "census2021-ts041-msoa.csv"):
        code = row.get("geography code")
        value = row.get("Number of households: Number of households; measures: Value")
        if code and value not in (None, ""):
            households[code] = int(float(value))

    table = {}
    for code, pairs in ages.items():
        total = sum(count for _, count in pairs)
        if not total:
            continue
        ordered = sorted(pairs)
        under18 = sum(count for age, count in ordered if age < 18)
        over65 = sum(count for age, count in ordered if age >= 65)
        running = 0
        median = None
        for age, count in ordered:
            running += count
            if running >= total / 2:
                median = age
                break
        female, people = sex.get(code, (None, None))
        table[code] = {
            "population": total,
            "median_age": median,
            "share_0_17": share(under18, total),
            "share_65_plus": share(over65, total),
            "share_female": share(female, people),
            "households": households.get(code),
            "mean_household_size": norm(total / households[code]) if households.get(code) else None,
        }
    return table


# ------------------------------------------------------------- NL census


def nl_table(code: str) -> dict:
    url = (
        "https://opendata.cbs.nl/ODataApi/odata/85984NED/TypedDataSet?"
        + urllib.parse.quote(f"$filter=WijkenEnBuurten eq '{code}'", safe="=&$'")
    )
    rows = json_url(url).get("value") or []
    if not rows:
        return {}
    row = rows[0]
    people = row.get("AantalInwoners_5")
    if not people:
        return {}
    return {
        "population": people,
        "median_age": None,
        "share_0_17": share(row.get("k_0Tot15Jaar_8"), people),
        "share_65_plus": share(row.get("k_65JaarOfOuder_12"), people),
        "share_female": share(row.get("Vrouwen_7"), people),
        "households": row.get("HuishoudensTotaal_29"),
        "mean_household_size": norm(row.get("GemiddeldeHuishoudensgrootte_33")),
        "mean_income_per_resident_eur": row.get("GemiddeldInkomenPerInwoner_78"),
        "low_income_40pc_share": share(row.get("k_40HuishoudensMetLaagsteInkomen_84"), row.get("HuishoudensTotaal_29")),
    }


AU_AGE_CACHE: dict[int, str] | None = None


def au_fields() -> tuple[dict[int, str], str | None, dict[str, str]]:
    """Map age in years to its field name, using the layer's own aliases."""
    global AU_AGE_CACHE
    if AU_AGE_CACHE is None:
        meta = json_url(AU_LAYER + "?f=json")
        ages, total, others = {}, None, {}
        for field in meta.get("fields", []):
            alias = (field.get("alias") or "").lower()
            if "aged" in alias and ("(%)" in alias or "male" in alias):
                continue
            band = re.search(r"aged (\d+)-(\d+) years", alias)
            if band:
                # The ABS publishes five-year bands, not single years.
                ages[int(band.group(1))] = field["name"]
                continue
            top = re.search(r"aged (\d+) years and over", alias) or re.search(r"aged (\d+)\+", alias)
            if top:
                ages[int(top.group(1))] = field["name"]
            if "estimated resident population: persons (no.)" in alias:
                total = field["name"]
            if "median age: persons" in alias:
                others["median_age"] = field["name"]
            if "estimated resident population: males" in alias:
                others["male"] = field["name"]
            if "estimated resident population: females" in alias:
                others["female"] = field["name"]
        AU_AGE_CACHE = (ages, total, others)
    return AU_AGE_CACHE


def au_row(lat: float, lon: float) -> dict:
    ages, total_field, other = au_fields()
    params = urllib.parse.urlencode(
        {
            "geometry": f"{lon},{lat}",
            "geometryType": "esriGeometryPoint",
            "inSR": 4326,
            "spatialRel": "esriSpatialRelIntersects",
            "outFields": "*",
            "returnGeometry": "false",
            "f": "json",
        }
    )
    answer = json_url(AU_LAYER + "/query?" + params)
    features = answer.get("features") or []
    if not features:
        return {}
    row = features[0]["attributes"]
    total = row.get(total_field or "")
    if not total:
        return {}
    # Under 18 is not a published band: the 15-19 band is split 3/5 to under 18
    # (ages 15, 16 and 17). The other bands are exact.
    under18 = sum(row.get(ages[start]) or 0 for start in (0, 5, 10) if start in ages)
    if 15 in ages:
        under18 += 0.6 * (row.get(ages[15]) or 0)
    over65 = sum(row.get(ages[start]) or 0 for start in ages if start >= 65)
    male = row.get(other.get("male", ""))
    female = row.get(other.get("female", ""))
    return {
        "population": total,
        "median_age": row.get(other.get("median_age", "")),
        "share_0_17": share(under18, total),
        "share_65_plus": share(over65, total),
        "share_female": share(female, (female or 0) + (male or 0)),
        "households": None,
        "mean_household_size": None,
        "geography": {
            "level": "SA2",
            "code": row.get("sa2_code_2021"),
            "name": row.get("sa2_name_2021"),
        },
    }


def us_row(lat: float, lon: float) -> dict:
    """Census tract that contains the point, then its ACS measures."""
    geo_url = (
        "https://geocoding.geo.census.gov/geocoder/geographies/coordinates?"
        + urllib.parse.urlencode(
            {
                "x": lon,
                "y": lat,
                "benchmark": "Public_AR_Current",
                "vintage": "Census2020_Current",
                "format": "json",
            }
        )
    )
    tracts = (json_url(geo_url).get("result") or {}).get("geographies", {}).get("Census Tracts") or []
    if not tracts:
        return {}
    tract = tracts[0]
    state, county, code = tract.get("STATE"), tract.get("COUNTY"), tract.get("TRACT")
    if not (state and county and code):
        return {}

    # The Census Bureau API now needs a key.  Census Reporter serves the same
    # ACS tables for one tract without one, and accepts a simple user agent.
    geoid = f"14000US{tract.get('GEOID')}"
    api_url = (
        "https://api.censusreporter.org/1.0/data/show/latest?table_ids="
        "B01003,B01002,B01001,B11001&geo_ids=" + geoid
    )
    request = urllib.request.Request(api_url, headers={"User-Agent": "SamuraiRun/1.0"})
    with urllib.request.urlopen(request, timeout=45) as response:
        payload = json.loads(response.read())
    tables = (payload.get("data") or {}).get(geoid) or {}
    estimates = {name: (table.get("estimate") or {}) for name, table in tables.items()}
    if not estimates:
        return {}
    total = float(estimates.get("B01003", {}).get("B01003001") or 0)
    if not total:
        return {}
    young = sum(float(estimates.get("B01001", {}).get(f"B01001{item:03d}") or 0) for item in US_YOUNG)
    old = sum(float(estimates.get("B01001", {}).get(f"B01001{item:03d}") or 0) for item in US_OLD)
    female = float(estimates.get("B01001", {}).get("B01001026") or 0)
    households = float(estimates.get("B11001", {}).get("B11001001") or 0) or None
    return {
        "population": int(total),
        "median_age": round(float(estimates.get("B01002", {}).get("B01002001") or 0), 1) or None,
        "share_0_17": share(young, total),
        "share_65_plus": share(old, total),
        "share_female": share(female, total),
        "households": int(households) if households else None,
        "mean_household_size": norm(total / households) if households else None,
        "geography": {
            "level": "tract",
            "code": f"{tract.get('GEOID')}",
            "name": tract.get("NAMELSAD"),
        },
    }


def main() -> int:
    OUT.mkdir(parents=True, exist_ok=True)
    events = [event for event in json.loads((CENSUS / "events.json").read_text()) if event.get("weeks", 0) > 0]
    gb = [event for event in events if event["country"] == "United Kingdom"]
    nl = [event for event in events if event["country"] == "Netherlands"]
    au = [event for event in events if event["country"] == "Australia"]
    us = [event for event in events if event["country"] == "United States"]

    cache_path = OUT / "geocode.json"
    cache = json.loads(cache_path.read_text()) if cache_path.exists() else {}
    uk_geocodes(gb, cache)
    nl_geocodes(nl, cache)
    cache_path.write_text(json.dumps(cache, indent=1, sort_keys=True) + "\n")

    tables = gb_tables()
    rows = {}
    failed = []
    for event in gb:
        spot = cache.get(event["slug"], {})
        values = tables.get(spot.get("code", ""))
        if not values:
            failed.append({"slug": event["slug"], "reason": spot.get("error") or "no MSOA census row"})
            continue
        rows[event["slug"]] = {
            "country": "United Kingdom",
            "geography": {"level": "MSOA", "code": spot["code"], "name": spot.get("name")},
            **values,
            "source": "ONS Census 2021 (TS007, TS008, TS041)",
            "licence": SOURCES["GB"]["licence"],
            "retrieved": RETRIEVED,
        }
    for event in nl:
        spot = cache.get(event["slug"], {})
        if not spot.get("code"):
            failed.append({"slug": event["slug"], "reason": spot.get("error") or "no buurt"})
            continue
        values = nl_table(spot["code"])
        if not values:
            failed.append({"slug": event["slug"], "reason": "no CBS row for buurt"})
            continue
        rows[event["slug"]] = {
            "country": "Netherlands",
            "geography": {"level": "buurt", "code": spot["code"], "name": spot.get("name"), "municipality": spot.get("municipality")},
            **values,
            "source": "CBS StatLine 85984NED",
            "licence": SOURCES["NL"]["licence"],
            "retrieved": RETRIEVED,
        }
    for event in au:
        try:
            values = au_row(event["lat"], event["lon"])
        except Exception as exc:  # noqa: BLE001
            failed.append({"slug": event["slug"], "reason": f"ABS: {exc}"[:160]})
            continue
        if not values:
            failed.append({"slug": event["slug"], "reason": "no SA2 row for this point"})
            continue
        rows[event["slug"]] = {
            "country": "Australia",
            **values,
            "source": "ABS Data by Region, SA2 (ERP 2022 and Census 2021)",
            "licence": SOURCES["AU"]["licence"],
            "retrieved": RETRIEVED,
        }
        time.sleep(0.05)

    fields = ["population", "median_age", "share_0_17", "share_65_plus", "share_female", "households", "mean_household_size"]
    for event in us:
        try:
            values = us_row(event["lat"], event["lon"])
        except Exception as exc:  # noqa: BLE001
            failed.append({"slug": event["slug"], "reason": f"US Census: {exc}"[:160]})
            continue
        if not values:
            failed.append({"slug": event["slug"], "reason": "no tract for this point"})
            continue
        rows[event["slug"]] = {
            "country": "United States",
            **values,
            "source": "US Census ACS 5-year 2023, tract",
            "licence": SOURCES["US"]["licence"],
            "retrieved": RETRIEVED,
        }
        time.sleep(0.2)

    coverage = {
        "events": len(events),
        "with_demography": len(rows),
        "gb_events": len(gb),
        "gb_joined": sum(1 for slug in rows if rows[slug]["country"] == "United Kingdom"),
        "nl_events": len(nl),
        "nl_joined": sum(1 for slug in rows if rows[slug]["country"] == "Netherlands"),
        "au_events": len(au),
        "au_joined": sum(1 for row in rows.values() if row["country"] == "Australia"),
        "us_events": len(us),
        "us_joined": sum(1 for row in rows.values() if row["country"] == "United States"),
        "by_field": {field: sum(1 for row in rows.values() if row.get(field) is not None) for field in fields},
    }
    payload = {
        "meta": {
            "generated": RETRIEVED,
            "method": "Area containing the start point. Not a 1/3/5 km buffer.",
            "sources": SOURCES,
            "pending": "Scotland and Northern Ireland use different census geographies. Australian households and income are not joined yet.",
        },
        "coverage": coverage,
        "events": dict(sorted(rows.items())),
        "failed": failed,
    }
    (OUT / "index.json").write_text(json.dumps(payload, indent=1) + "\n")
    print(json.dumps(coverage, indent=1))
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
