"""
Pulls rezoning cases from official city data and saves them for the map.

Run it from the project folder with:
    python3 scripts/fetch_data.py

What it does, step by step:
  1. Asks Raleigh's official map server for every rezoning case.
  2. Saves the city's answer, untouched, in data/raw/ (so we can always
     check what the city actually said).
  3. Copies each case into one standard format. Anything the city does not
     provide is saved as empty (null), and the map shows it as "not listed".
  4. Writes data/rezonings.json (for future analysis) and
     data/rezonings.js (what the map page reads).

It uses only tools built into Python, so nothing needs to be installed.
"""

import json
import re
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

PROJECT = Path(__file__).resolve().parent.parent
DATA = PROJECT / "data"
RAW = DATA / "raw"

# ---------------------------------------------------------------------------
# Raleigh
# ---------------------------------------------------------------------------

# Official City of Raleigh dataset "Rezoning Requests".
RALEIGH_LAYER = (
    "https://services.arcgis.com/v400IkDOw1ad7Yad/arcgis/rest/services/"
    "Rezoning_Case_Boundaries_View/FeatureServer/0"
)

# Statuses the city uses that mean the request is still open.
RALEIGH_OPEN_STATUSES = {"In Process"}

# Zoning code meanings, copied from Raleigh's own data:
#  - district names: City of Raleigh "Zoning Descriptions" dataset
#  - frontage names: FRONTAGE_DECODE field of Raleigh's official zoning map
#  - overlay names: Raleigh Open Data overlay district dataset titles
RALEIGH_DISTRICTS = {
    "R-1": "Residential-1",
    "R-2": "Residential-2",
    "R-4": "Residential-4",
    "R-6": "Residential-6",
    "R-10": "Residential-10",
    "RX": "Residential Mixed Use",
    "OX": "Office Mixed Use",
    "NX": "Neighborhood Mixed Use",
    "CX": "Commercial Mixed Use",
    "DX": "Downtown Mixed Use",
    "IX": "Industrial Mixed Use",
    "OP": "Office Park",
    "CMP": "Campus",
    "CM": "Conservation Management",
    "AP": "Agricultural Productive",
    "IH": "Heavy Industrial",
    "MH": "Manufactured Housing",
    "PD": "Planned Development",
}
RALEIGH_FRONTAGES = {
    "UL": "Urban Limited",
    "UG": "Urban General",
    "GP": "Green Plus",
    "PK": "Parkway",
    "PL": "Parking Limited",
    "SH": "Shopfront",
    "DE": "Detached",
    "GR": "Green",
}
RALEIGH_OVERLAYS = {
    "SRPOD": "Special Residential Parking Overlay District",
    "NCOD": "Neighborhood Conservation Overlay District",
    "TOD": "Transit Overlay District",
    "SWPOD": "Swift Creek Watershed Protection Overlay District",
    "FWPOD": "Falls Watershed Protection Overlay District",
    "UWPOD": "Urban Watershed Protection Overlay District",
    "AOD": "Airport Overlay District",
    "MPOD": "Metro Park Overlay District",
    "SHOD-1": "Special Highway Overlay District-1",
    "SHOD-2": "Special Highway Overlay District-2",
    "HOD-G": "General Historic Overlay District",
    "HOD-S": "Streetside Historic Overlay District",
}

MIXED = "RX|OX|NX|CX|DX|IX|OP"
FRONT = "|".join(RALEIGH_FRONTAGES)
RE_MIXED = re.compile(rf"\b({MIXED})-(\d+)(?:-({FRONT}))?(-CU)?\b")
RE_RES = re.compile(r"\b(R-(?:10|1|2|4|6))(-CU)?\b")
RE_OTHER = re.compile(r"\b(CMP|CM|AP|IH|MH|PD)(-CU)?\b")
RE_OVERLAY = re.compile(r"\b(" + "|".join(re.escape(k) for k in RALEIGH_OVERLAYS) + r")\b")


def explain_raleigh_zoning(text):
    """Turn a code like 'RX-5-UL-CU w/ SRPOD' into a list of plain meanings.

    Only codes we have an official meaning for are explained. Anything we
    don't recognize is simply left out of the explanation (the original code
    is always shown on the map too).
    """
    if not text:
        return []
    out = []

    def add(code, meaning):
        item = {"code": code, "meaning": meaning}
        if item not in out:
            out.append(item)

    for m in RE_MIXED.finditer(text):
        district, height, frontage, cu = m.groups()
        parts = [RALEIGH_DISTRICTS[district], f"height limit {height} stories"]
        if frontage:
            parts.append(f"{RALEIGH_FRONTAGES[frontage]} frontage")
        if cu:
            parts.append("with zoning conditions")
        add(m.group(0), ", ".join(parts))
    for m in RE_RES.finditer(text):
        district, cu = m.groups()
        meaning = RALEIGH_DISTRICTS[district] + (", with zoning conditions" if cu else "")
        add(m.group(0), meaning)
    for m in RE_OTHER.finditer(text):
        district, cu = m.groups()
        meaning = RALEIGH_DISTRICTS[district] + (", with zoning conditions" if cu else "")
        add(m.group(0), meaning)
    for m in RE_OVERLAY.finditer(text):
        add(m.group(0), RALEIGH_OVERLAYS[m.group(0)])
    return out


def get_json(url, params):
    full = url + "?" + urllib.parse.urlencode(params)
    req = urllib.request.Request(full, headers={"User-Agent": "rezoning-map/1.0"})
    with urllib.request.urlopen(req, timeout=60) as resp:
        return json.load(resp)


def fetch_all(layer_url, where="1=1", **params):
    """Ask an ArcGIS map server for every record, a page at a time."""
    features, offset = [], 0
    while True:
        page = get_json(layer_url + "/query", {
            "where": where,
            "outFields": "*",
            "f": "json",
            "resultOffset": offset,
            "resultRecordCount": 1000,
            "orderByFields": "OBJECTID",
            **params,
        })
        if "error" in page:
            raise RuntimeError(f"City server returned an error: {page['error']}")
        batch = page.get("features", [])
        features.extend(batch)
        if not batch or not page.get("exceededTransferLimit"):
            return features
        offset += len(batch)


def to_date(ms):
    """ArcGIS dates are milliseconds since 1970. Return YYYY-MM-DD or None."""
    if ms is None:
        return None
    return datetime.fromtimestamp(ms / 1000, tz=timezone.utc).date().isoformat()


def blank_to_none(v):
    if isinstance(v, str):
        v = v.strip()
    return v if v not in ("", None) else None


def fetch_raleigh():
    features = fetch_all(
        RALEIGH_LAYER, returnGeometry="false", returnCentroid="true", outSR=4326
    )
    (RAW / "raleigh.json").write_text(json.dumps(features, indent=1))

    records = []
    for f in features:
        a = {k: blank_to_none(v) for k, v in f["attributes"].items()}
        c = f.get("centroid") or {}
        status = a.get("STATUS")
        status_date = to_date(a.get("StatusDate"))
        links = []
        if a.get("EG_Link"):
            links.append({"label": "Case record (City of Raleigh permit portal)", "url": a["EG_Link"]})
        if a.get("CurrentInfoLink"):
            links.append({"label": "City of Raleigh rezoning page", "url": a["CurrentInfoLink"]})
        if a.get("IMAPS_Link"):
            links.append({"label": "Parcel on Raleigh iMAPS", "url": a["IMAPS_Link"]})
        records.append({
            "id": f"raleigh-{a.get('ZONE_CASE') or a['OBJECTID']}",
            "city": "Raleigh",
            "case_number": a.get("ZONE_CASE"),
            "case_type": a.get("CASE_TYPE"),
            "case_year": a.get("ZN_CASE_YEAR"),
            "project_name": None,           # not in Raleigh's data
            "address": a.get("Location"),
            "acres": round(a["Acres"], 2) if a.get("Acres") is not None else None,
            "current_zoning": a.get("PrevZoning"),
            "current_zoning_explained": explain_raleigh_zoning(a.get("PrevZoning")),
            "requested_zoning": a.get("ZON_REQ"),
            "requested_zoning_explained": explain_raleigh_zoning(a.get("ZON_REQ")),
            "description": None,            # not in Raleigh's data
            "status": status,
            "is_open": status in RALEIGH_OPEN_STATUSES,
            "status_date": status_date,
            "date_filed": None,             # not in Raleigh's data
            "decision_date": status_date if status in ("Approved", "Denied") else None,
            "proposed_use": None,           # not in Raleigh's data
            "units": None,                  # not in Raleigh's data
            "square_feet": None,            # not in Raleigh's data
            "applicant": None,              # not in Raleigh's data
            "staff_contact": a.get("StaffContact"),
            "links": links,
            "lat": c.get("y"),
            "lng": c.get("x"),
            "source": "City of Raleigh, Rezoning Requests dataset",
            "source_url": RALEIGH_LAYER,
        })
    return records


# ---------------------------------------------------------------------------
# Durham
# ---------------------------------------------------------------------------
#
# Durham publishes two official datasets, and we use both:
#
#  1. "Zoning Change Cases" (Durham City-County Planning). This is the list the
#     planning department marks "Active" or "ARCHIVE", with zoning, project
#     description, hearing dates and a documents link. We use its "Active"
#     status to decide what is CURRENT.
#  2. "Development Cases" (the case-tracking system). We use it only for the
#     date the case was filed, the project name, the case planner and the
#     map point. We do NOT trust its status: its "status date" always equals
#     the filing date, and dozens of cases still say "Under Review" after the
#     planning department recorded an approval or a past council hearing.

DURHAM_ZONING_LAYER = (
    "https://webgis2.durhamnc.gov/server/rest/services/"
    "ProjectServices/Planning_ZoningCaseComments/MapServer/0"
)
DURHAM_CASES_LAYER = (
    "https://webgis2.durhamnc.gov/server/rest/services/"
    "PublicServices/Planning/MapServer/17"
)
DURHAM_ZONING_PAGE = "https://www.durhamnc.gov/4754/Zoning-Map-Change"
DURHAM_ZONING_APP_TYPES = ("Zoning Map Change", "Initial Zoning Map Change")

RE_CASE_NO = re.compile(r"\b[A-Z]{1,3}\d{7}[A-Z]?\b")
NUMBER_WORDS = {
    "one": 1, "two": 2, "three": 3, "four": 4, "five": 5, "six": 6, "seven": 7,
    "eight": 8, "nine": 9, "ten": 10, "eleven": 11, "twelve": 12, "thirteen": 13,
    "fourteen": 14, "fifteen": 15, "sixteen": 16, "seventeen": 17, "eighteen": 18,
    "nineteen": 19, "twenty": 20,
}
_NUM = r"(?:(?<![\d.\-])\d[\d,]*(?![\d.])|\b(?:" + "|".join(NUMBER_WORDS) + r")\b)"
# A number, then up to 8 plain words, then a housing word. For example:
# "up to 35 single-family homes", "360 multifamily units", "29 townhouses".
RE_UNITS = re.compile(
    r"(?:\b(?:max(?:imum)?|up to|approximately|about|a total of)\s+(?:of\s+)?)?"
    + _NUM + r"(?:\s*(?:-|to)\s*" + _NUM.replace(r"\-", "") + r")?"
    r"\s+(?:[A-Za-z][\w/-]*,?\s+){0,8}?"
    r"(?:units?|homes|houses|townhouses|townhomes|apartments|dwellings)\b",
    re.I,
)
RE_SQFT = re.compile(
    r"(?:(?:max(?:imum)?|up to|approximately|about)\s+(?:of\s+)?)?"
    r"\d[\d,]*(?:\s*(?:-|to)\s*\d[\d,]*)?\s*(?:square[\s-]+feet|sq\.?\s*ft\.?|SF)\b",
    re.I,
)


def as_written(regex, text):
    """Every phrase in the city's description that matches, word for word."""
    return [m.group(0).strip() for m in regex.finditer(text or "")]


def single_number(phrases):
    """A number only when the city gave exactly one, with no range."""
    if len(phrases) != 1:
        return None
    words = [w for w in re.findall(r"[a-z]+", phrases[0].lower()) if w in NUMBER_WORDS]
    nums = [int(n.replace(",", "")) for n in re.findall(r"\d[\d,]*", phrases[0])]
    nums += [NUMBER_WORDS[w] for w in words]
    return nums[0] if len(nums) == 1 else None


def parse_text_date(text):
    """Durham types some dates as text ('9/4/2026', 'October 5, 2026')."""
    if not text:
        return None
    t = re.sub(r"\s+", " ", text.strip())
    for fmt in ("%m/%d/%Y", "%B %d, %Y", "%b %d, %Y", "%m/%d/%y"):
        try:
            return datetime.strptime(t, fmt).date().isoformat()
        except ValueError:
            pass
    return None


def ring_centroid(rings):
    """Center point of a shape (rings of [lng, lat] points)."""
    area = cx = cy = 0.0
    for ring in rings:
        for (x1, y1), (x2, y2) in zip(ring, ring[1:]):
            cross = x1 * y2 - x2 * y1
            area += cross
            cx += (x1 + x2) * cross
            cy += (y1 + y2) * cross
    if area == 0:
        pts = [p for r in rings for p in r]
        return (sum(p[1] for p in pts) / len(pts), sum(p[0] for p in pts) / len(pts)) if pts else (None, None)
    return cy / (3 * area), cx / (3 * area)


def first(rows, field):
    for r in rows:
        v = blank_to_none(r.get(field))
        if v is not None:
            return v
    return None


def fetch_durham():
    zoning = fetch_all(DURHAM_ZONING_LAYER, returnGeometry="true", outSR=4326)
    types = ",".join(f"'{t}'" for t in DURHAM_ZONING_APP_TYPES)
    cases = fetch_all(
        DURHAM_CASES_LAYER, where=f"AppType IN ({types})", returnGeometry="true", outSR=4326
    )
    (RAW / "durham_zoning_change_cases.json").write_text(json.dumps(zoning, indent=1))
    (RAW / "durham_development_cases.json").write_text(json.dumps(cases, indent=1))

    case_by_number = {f["attributes"]["A_NUMBER"]: f for f in cases}

    # Some cases are split into several shapes; group them by case number.
    groups = {}
    for f in zoning:
        a = f["attributes"]
        nums = RE_CASE_NO.findall(a.get("CASENO") or "")
        key = nums[0] if nums else (a.get("CASENO") or f"object-{a['OBJECTID']}")
        groups.setdefault(key, []).append(f)

    records, skipped = [], []
    for key, feats in groups.items():
        rows = [f["attributes"] for f in feats]
        numbers = sorted({n for r in rows for n in RE_CASE_NO.findall(r.get("CASENO") or "")})
        case_type = first(rows, "CaseType")
        status = first(rows, "CaseStatus")
        tracked = next((case_by_number[n] for n in numbers if n in case_by_number), None)
        t = tracked["attributes"] if tracked else {}

        # Keep only rezonings (not annexation-only, board of adjustment, etc.).
        is_rezoning = bool(tracked) or bool(re.search(r"zon", case_type or "", re.I))
        if not is_rezoning:
            if status == "Active":
                skipped.append(f"{key} ({case_type or 'no case type'})")
            continue

        description = first(rows, "ProjectDescription") or t.get("A_DESCRIPTION")
        units_text = as_written(RE_UNITS, description)
        sqft_text = as_written(RE_SQFT, description)

        # Map point: the case-tracking point if there is one, else the center
        # of the planning department's mapped boundary.
        lat = lng = None
        if tracked and tracked.get("geometry", {}).get("x") is not None:
            lat, lng = tracked["geometry"]["y"], tracked["geometry"]["x"]
        else:
            rings = [ring for f in feats for ring in (f.get("geometry") or {}).get("rings", [])]
            if rings:
                lat, lng = ring_centroid(rings)

        area_sqft = sum(r.get("Shape.STArea()") or 0 for r in rows)
        filed_text = first(rows, "PhaseApplicationSubmit")
        filed = parse_text_date(filed_text) or to_date(t.get("A_DATE"))

        milestones = []
        for field, label in (
            ("PhasePreSub", "Pre-submittal meeting"),
            ("PhaseApplicationSubmit", "Application submitted"),
            ("PhaseNeighborhood", "Neighborhood meeting"),
            ("PhasePCDate", "Planning Commission"),
            ("PhaseCCDate", "City Council"),
            ("PhaseBOCCDate", "Board of County Commissioners"),
        ):
            v = first(rows, field)
            if v and v.strip().upper() != "N/A":
                milestones.append({"label": label, "as_written": v, "date": parse_text_date(v)})

        decision = to_date(first(rows, "DCCDATEAPPR")) or to_date(first(rows, "BOCCDATEAPPR"))
        links = []
        docs = first(rows, "ProjectDocumentsURL")
        if docs and docs.startswith("http"):
            links.append({"label": "Case documents (City of Durham)", "url": docs})
        links.append({"label": "City of Durham zoning map change page", "url": DURHAM_ZONING_PAGE})

        records.append({
            "id": f"durham-{key}",
            "city": "Durham",
            "case_number": key,
            "related_case_numbers": [n for n in numbers if n != key],
            "case_type": case_type,
            "case_year": None,
            "project_name": blank_to_none(t.get("A_PROJECT_NAME")) or first(rows, "ProjectName"),
            "address": None,                # not in Durham's data
            "acres": round(area_sqft / 43560, 2) if area_sqft else None,
            "acres_note": "measured from the city's mapped case boundary" if area_sqft else None,
            "current_zoning": first(rows, "CURNTZONING"),
            "current_zoning_explained": [],  # Durham already writes zoning out in words
            "requested_zoning": first(rows, "ProposedUDO"),
            "requested_zoning_explained": [],
            "description": description,
            "status": status,
            "is_open": status == "Active",
            "status_date": None,            # Durham has no reliable status date
            "date_filed": filed,
            "decision_date": decision,
            "milestones": milestones,
            "proposed_use": None,           # not a field in Durham's data
            "units": single_number(units_text),
            "units_as_written": units_text,
            "square_feet": single_number(sqft_text),
            "square_feet_as_written": sqft_text,
            "applicant": None,              # not in Durham's data
            "staff_contact": blank_to_none(t.get("CasePlanner")),
            "links": links,
            "lat": lat,
            "lng": lng,
            "source": "Durham City-County Planning, Zoning Change Cases and Development Cases datasets",
            "source_url": DURHAM_ZONING_LAYER,
        })
    return records, skipped


# ---------------------------------------------------------------------------
# Grouping and summary numbers (for the Plat page)
# ---------------------------------------------------------------------------

# Requested zoning is grouped using words in the city's own district names
# (for example "Industrial Light" -> Industrial). This describes the ZONING
# asked for, not the project, so the page labels it "requested zoning type".
RALEIGH_TYPE_BY_DISTRICT = {
    "R-1": "Residential", "R-2": "Residential", "R-4": "Residential",
    "R-6": "Residential", "R-10": "Residential", "MH": "Residential",
    "RX": "Mixed use", "NX": "Mixed use", "CX": "Mixed use", "DX": "Mixed use",
    "OX": "Mixed use", "IX": "Mixed use",
    "OP": "Office", "IH": "Industrial", "CMP": "Campus",
    "PD": "Planned development", "AP": "Agricultural", "CM": "Conservation",
}
RE_RALEIGH_DISTRICT = re.compile(r"\b(R-(?:10|1|2|4|6)|RX|NX|CX|DX|OX|IX|OP|IH|CMP|PD|AP|CM|MH)\b")


def zoning_type(record):
    text = record.get("requested_zoning") or ""
    if not text:
        return None
    if record["city"] == "Raleigh":
        types = {RALEIGH_TYPE_BY_DISTRICT[m] for m in RE_RALEIGH_DISTRICT.findall(text)}
    else:
        t = text.lower()
        types = set()
        if "mixed use" in t:
            types.add("Mixed use")
        elif "residential" in t or re.search(r"\bpdr\b", t):
            types.add("Residential")
        if "commercial" in t:
            types.add("Commercial")
        if "industrial" in t:
            types.add("Industrial")
        if "office" in t:
            types.add("Office")
    if not types:
        return None
    return types.pop() if len(types) == 1 else "Multiple types"


def days_between(a, b):
    return (datetime.fromisoformat(b) - datetime.fromisoformat(a)).days


def summary_stats(records):
    open_ = [r for r in records if r["is_open"]]
    stats = {
        "open_by_city": {},
        "open_by_type": {},
        "units_listed": sum(r["units"] or 0 for r in open_),
        "cases_with_units": sum(1 for r in open_ if r["units"]),
        "acres_total": round(sum(r["acres"] or 0 for r in open_)),
        "raleigh_outcomes_by_year": {},
        "durham_approval_days": [],
    }
    for r in open_:
        stats["open_by_city"][r["city"]] = stats["open_by_city"].get(r["city"], 0) + 1
        t = r["requested_zoning_type"] or "Not listed"
        row = stats["open_by_type"].setdefault(t, {"Raleigh": 0, "Durham": 0})
        row[r["city"]] += 1
    for r in records:
        if r["city"] == "Raleigh" and r["case_year"] and r["status"]:
            y = stats["raleigh_outcomes_by_year"].setdefault(str(r["case_year"]), {})
            y[r["status"]] = y.get(r["status"], 0) + 1
        if r["city"] == "Durham" and r["date_filed"] and r["decision_date"]:
            n = days_between(r["date_filed"], r["decision_date"])
            if n > 0:
                stats["durham_approval_days"].append({
                    "case": r["case_number"], "name": r["project_name"], "days": n,
                    "filed": r["date_filed"], "approved": r["decision_date"],
                })
    stats["durham_approval_days"].sort(key=lambda x: x["days"])
    return stats


# ---------------------------------------------------------------------------
# History: remember every case from day to day and record what changed
# ---------------------------------------------------------------------------
# data/history.json is Plat's memory. Each day the script compares today's
# city data with what it saw before and writes down the differences
# ("events"): a new request, a status change, a hearing date added, or a case
# that disappeared from the city's data. The first run only records a
# starting point ("baseline"), so existing cases are never reported as new.
# data/snapshots/ keeps a small copy of each day's statuses, in case we ever
# want to re-check the history from scratch.
HISTORY = DATA / "history.json"
SNAPSHOTS = DATA / "snapshots"
EVENTS_ON_PAGE_DAYS = 90
RE_HEARING = re.compile(r"Commission|Council|Commissioners")


def local_today():
    try:
        from zoneinfo import ZoneInfo
        return datetime.now(ZoneInfo("America/New_York")).date().isoformat()
    except Exception:
        return datetime.now(timezone.utc).date().isoformat()


def case_state(r):
    return {
        "status": r["status"],
        "is_open": r["is_open"],
        "decision_date": r["decision_date"],
        "hearings": sorted([m["label"], m["date"]] for m in (r.get("milestones") or [])
                           if m.get("date") and RE_HEARING.search(m["label"])),
    }


def update_history(records, today):
    if HISTORY.exists():
        history = json.loads(HISTORY.read_text())
    else:
        history = {"tracking_started": today, "cases": {}, "events": []}
    cases = history["cases"]
    baseline = not cases
    events = []

    def event(r, kind, **extra):
        events.append({
            "date": today, "id": r["id"], "city": r["city"], "case_number": r["case_number"],
            "name": r.get("project_name") or r.get("address") or r["case_number"], "kind": kind, **extra,
        })

    for r in records:
        now = case_state(r)
        before = cases.get(r["id"])
        if before is None:
            before = {"first_seen": None if baseline else today, "status_history": [{"date": today, "status": now["status"]}]}
            if not baseline:
                event(r, "new", to=now["status"])
        else:
            if before.get("missing_since"):
                event(r, "back", to=now["status"])
                before.pop("missing_since")
            if before.get("status") != now["status"]:
                event(r, "status", **{"from": before.get("status"), "to": now["status"]})
                before["status_history"].append({"date": today, "status": now["status"]})
            if not before.get("decision_date") and now["decision_date"]:
                event(r, "decision", to=now["decision_date"])
            old_hearings = {tuple(h) for h in before.get("hearings", [])}
            for label, date in now["hearings"]:
                if (label, date) not in old_hearings and date >= today:
                    event(r, "hearing", label=label, to=date)
        before.update(now)
        before["name"] = r.get("project_name") or r.get("address") or r["case_number"]
        before["last_seen"] = today
        cases[r["id"]] = before
        r["first_seen"] = before["first_seen"]

    # Cases the city no longer lists. Skip this check for a city whose data
    # suddenly shrank by more than half: that's more likely a city data
    # problem than hundreds of real removals.
    today_ids = {r["id"] for r in records}
    for city in sorted({k.split("-", 1)[0] for k in cases}):
        known = [k for k, c in cases.items() if k.startswith(city + "-") and not c.get("missing_since")]
        seen = [k for k in known if k in today_ids]
        if known and len(seen) < len(known) / 2:
            print(f"WARNING: {city} returned far fewer cases than before; not marking any as removed today.")
            continue
        for k in known:
            if k not in today_ids:
                c = cases[k]
                c["missing_since"] = today
                events.append({"date": today, "id": k, "city": city.capitalize(), "case_number": k.split("-", 1)[1],
                               "name": c.get("name") or k.split("-", 1)[1], "kind": "removed", "from": c.get("status")})

    history["events"].extend(events)
    history["last_run"] = today
    HISTORY.write_text(json.dumps(history, indent=1))

    SNAPSHOTS.mkdir(exist_ok=True)
    (SNAPSHOTS / f"{today}.json").write_text(json.dumps(
        {r["id"]: [r["status"], r["is_open"], r["decision_date"]] for r in records}, separators=(",", ":")))

    recent = [e for e in history["events"] if e["date"] >= _days_before(today, EVENTS_ON_PAGE_DAYS)]
    summary = {"tracking_started": history["tracking_started"], "last_run": today,
               "events": sorted(recent, key=lambda e: e["date"], reverse=True)}
    if baseline:
        print(f"History: started tracking today ({today}) with {len(records)} cases as the starting point.")
    else:
        print(f"History: {len(events)} change(s) recorded today.")
    return summary


def _days_before(iso, n):
    from datetime import date, timedelta
    return (date.fromisoformat(iso) - timedelta(days=n)).isoformat()


# ---------------------------------------------------------------------------
# Save everything
# ---------------------------------------------------------------------------

def main():
    RAW.mkdir(parents=True, exist_ok=True)
    pulled_at = datetime.now(timezone.utc).isoformat(timespec="seconds")

    raleigh = fetch_raleigh()
    raleigh_pulled = pulled_at
    durham, durham_skipped = fetch_durham()
    durham_pulled = datetime.now(timezone.utc).isoformat(timespec="seconds")
    output = {
        "cities": {
            "Raleigh": {
                "pulled_at": raleigh_pulled,
                "source": "City of Raleigh, Rezoning Requests dataset",
                "source_url": RALEIGH_LAYER,
                "total_cases": len(raleigh),
                "open_cases": sum(r["is_open"] for r in raleigh),
            },
            "Durham": {
                "pulled_at": durham_pulled,
                "source": "Durham City-County Planning, Zoning Change Cases dataset",
                "source_url": DURHAM_ZONING_LAYER,
                "total_cases": len(durham),
                "open_cases": sum(r["is_open"] for r in durham),
            },
        },
        "records": raleigh + durham,
    }
    # A few Raleigh case numbers appear twice (two separate decisions filed
    # under one number). Give each extra one its own id, in a stable order,
    # so the history can follow them separately.
    by_id = {}
    for r in output["records"]:
        by_id.setdefault(r["id"], []).append(r)
    for same in by_id.values():
        if len(same) > 1:
            same.sort(key=lambda r: (r["decision_date"] or "", r["address"] or "", r["project_name"] or ""))
            for n, r in enumerate(same[1:], start=2):
                r["id"] = f"{r['id']}-part{n}"
    for r in output["records"]:
        r["requested_zoning_type"] = zoning_type(r)
    output["stats"] = summary_stats(output["records"])
    output["history"] = update_history(output["records"], local_today())

    (DATA / "rezonings.json").write_text(json.dumps(output, indent=1))
    # The map only shows open requests, so it gets a smaller copy with just
    # those. (The full history stays in rezonings.json for later analysis.)
    map_data = {**output, "records": [r for r in output["records"] if r["is_open"]]}
    (DATA / "rezonings.js").write_text(
        "// Created by scripts/fetch_data.py. Do not edit by hand.\n"
        "window.REZONING_DATA = " + json.dumps(map_data) + ";\n"
    )

    for city, info in output["cities"].items():
        print(f"{city}: {info['total_cases']} cases saved, {info['open_cases']} currently open")
    if durham_skipped:
        print("Durham active cases left out because they are not rezonings:", "; ".join(durham_skipped))
    missing_pin = [r["case_number"] for r in output["records"] if r["is_open"] and r["lat"] is None]
    if missing_pin:
        print("Open cases with no map location (won't get a pin):", ", ".join(missing_pin))
    print(f"Pulled at {pulled_at} (UTC). Saved to data/rezonings.json and data/rezonings.js")


if __name__ == "__main__":
    main()
