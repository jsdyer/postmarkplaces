"""Offline import of the reviewed 18 December 2026 LAC delivery. Never copy the inputs."""
import argparse
import csv
from collections import Counter
from datetime import date, timedelta
import hashlib
import json
from pathlib import Path
import re
import shutil
import tempfile
from xml.etree import ElementTree as ET
import zipfile

ROOT = Path(__file__).resolve().parents[1]
DEST = ROOT / "web/archive/data"
XLSX = "75654db1f339a71054a65f3dc794fc16a4d1dca2c6d27b64769d26e9b9782d22"
CSV = "94ef5b3d13e9ad973bb994767d2b895d64365bd7d650cb77b6c95c7c7f32605e"
SOURCE = "Library and Archives Canada, Post offices and postmasters, 1851 to 1981 (RG3-D-3)"
GUIDE = "https://www.canada.ca/en/library-archives/collection/research-help/postal-heritage/post-offices-postmasters.html"
PROVINCES = {"AB":"Alberta", "BC":"British Columbia", "MB":"Manitoba", "NB":"New Brunswick",
             "NL":"Newfoundland", "NT":"Northwest Territories", "NS":"Nova Scotia", "ON":"Ontario",
             "PE":"Prince Edward Island", "QC":"Quebec", "SK":"Saskatchewan", "YT":"Yukon Territory"}
SHEETS = ["PostOffice(Main)", "PO - Open-Close", "PO - Electoral District",
          "PO - Former Post Office", "PO - Additional Information", "PostMaster"]
TOTALS = [29404, 31176, 31334, 5783, 71388, 170658]
REASONS = ("Dismissal, political partisanship", "Resignation", "Death", "Retirement", "Closed")
XML = "{http://schemas.openxmlformats.org/spreadsheetml/2006/main}"
OFFICE_FILES, PEOPLE_FILES = 6, 16
CHECK = "[check source]"
ISO = re.compile(r"(?:17[5-9]\d|18\d\d|19\d\d|20[01]\d)(?:-\d\d(?:-\d\d)?)?")
ANNOTATION = re.compile(r"(?:Prior to|Prior|Before|Avant|Spring of|Around|PM in|PM) (?:17[5-9]\d|18\d\d|19\d\d)(?:-\d\d(?:-\d\d)?)?", re.I)
ABSENT = {"", "NULL"}
CONTACT = re.compile(r"@|\b(?:birth|born|naissance|d\.o\.b|dob|tel|telephone|phone|postmaster|mrs|mme|miss|mr|mlle)\b|\d{3}[ -]\d{4}\b", re.I)


def require(test, message):
    if not test:
        raise ValueError(message)


def number_date(value, style):
    # Excel's fictitious leap day and d-mmm cells cannot identify a calendar date.
    if style == 3 or not value.isdigit() or not 1 <= int(value) <= 60000 or int(value) == 60:
        return CHECK
    n = int(value)
    day = date(1899, 12, 31) + timedelta(days=n - (n > 60))
    return day.isoformat()[:7 if style == 2 else 10]


def sheet_rows(z, sheet, strings):
    """Read explicit cell positions including the two OfficeName columns. Never evaluate formulas."""
    with z.open(f"xl/worksheets/sheet{sheet}.xml") as f:
        for _, row in ET.iterparse(f):
            if row.tag != XML+"row":
                continue
            values = [""] * 13
            for cell in row:
                col = ord(cell.get("r")[0])-65
                if sheet == 6 and col in (8, 9):
                    continue  # Never export birth or military data.
                kind, style = cell.get("t", "n"), int(cell.get("s", 0))
                v = cell.findtext(XML+"v", "")
                if kind == "s":
                    v = strings[int(v)]
                elif cell.find(XML+"f") is not None or kind == "e":
                    v = CHECK
                elif style in (1, 2, 3) and v:
                    v = number_date(v, style)
                values[col] = "" if v in ABSENT else v
            row.clear()
            yield values


def parsed(value):
    if not ISO.fullmatch(value):
        return None
    try:
        return date.fromisoformat(value + {4:"-01-01", 7:"-01", 10:""}[len(value)])
    except ValueError:
        return None


def field(s):
    s = s.strip()
    if not s or parsed(s) or ANNOTATION.fullmatch(s) or s in ("Acting", "Temporary", "Interimaire"):
        return s
    return CHECK


def reversed_dates(a, b):
    # Compare at the coarser precision. Never reorder two dates to make a period fit.
    n = min(len(a), len(b))
    return bool(parsed(a) and parsed(b) and a[:n] > b[:n])


def pair(start, end, stats, key):
    a, b = field(start), field(end)
    stats["suppressedDateFields"] += [a,b].count(CHECK)
    if reversed_dates(a, b):
        stats[key] += 1
        return [CHECK, CHECK]
    return [a, b]


def display_name(s):
    # Name fields sometimes include details about marriage, service or family members.
    label = re.split(r"[\[(]", s, maxsplit=1)[0].strip()
    label = re.split(r",\s*fils de | retrans ", label, flags=re.I)[0].strip()
    if not any(c.isalpha() for c in label) or re.search(r"[\d@<>]|\b(?:birth|naissance|dob)\b",label,re.I):
        return CHECK
    return label


def remark(s):
    # A small set of explicitly labelled notes, with additional privacy screens.
    if not s or CONTACT.search(s) or re.search(r"\d+\s+[^,]+\s+(?:street|rue|st\.|ave\.|avenue|road)\b",s,re.I):
        return ""
    if s.startswith(("Mail route - ", "Distribution ", "Mail route served - ")):
        return "route"
    if s.startswith("Location - ") and re.search(r"\b(?:drive|blvd|boulevard|avenue|rue|street|aven|road|ave|rd|lane|dr)\b",s,re.I):
        return ""
    if s.startswith("Location - ") and re.search(r"\b(?:twp|township|lot|section|sec\.|rang|range)\b", s, re.I):
        return "location"
    if s.startswith("Nature of premises - ") and re.fullmatch(r"[A-Za-zÉéè\s.&/-]{1,38}", s[21:]):
        return "premises"
    return ""


def supplement(path, offices, isn, stats):
    seen = set()
    with path.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f, strict=True)
        require(len(reader.fieldnames) == 42, "Unexpected CSV schema")
        for row in reader:
            oid = int(row["IdNumber"])
            office = offices[oid]
            require(oid not in seen and row["TitleEn"] == row["TitleFr"] == office[1]
                    and row["SourceMikan"] == f"PSFDS03-({isn[oid]})"
                    and row["ProvinceEn"] == PROVINCES[office[2]], "CSV identity mismatch")
            seen.add(oid)
            info = row["SubsequentOfficeInformation"]
            if info in ABSENT:
                continue
            fields = info.split("|")
            require(len(fields)%2 == 0, "Unpaired subsequent office fields")
            for label, when in zip(fields[::2], fields[1::2]):
                if oid in (2820, 11778, 16827, 6479):  # Personnel in an alias field.
                    stats["excludedSubsequent"] += 1
                    continue
                if label not in ABSENT:
                    office[7].append([label,field("" if when in ABSENT else when)])
                    stats["subsequent"] += 1
    require(set(offices) == seen, "Incomplete CSV cross-check")
    stats["csvMatched"] = len(seen)


def write_rows(out, meta, key, rows):
    # One JSON record per line keeps the published derivative reviewable in Git.
    body = ("[\n" + ",\n".join(json.dumps(r, ensure_ascii=False, separators=(",",":"))
                                for r in rows) + "\n]\n").encode()
    (out/key).write_bytes(body)
    meta["assets"][key] = hashlib.sha256(body).hexdigest()


def validate_flags(rows, offices, counts):
    """Every review row must point to a distinct withheld period in this edition."""
    ids, slots, precision = set(), set(), Counter()
    for oid, rid, index, opening, closing in rows:
        require(all(type(v) is int for v in (oid, rid, index)) and oid in offices
                and rid > 0 and rid not in ids and (oid, index) not in slots
                and 0 <= index < len(offices[oid][5])
                and offices[oid][5][index] == [CHECK, CHECK], "Check flagged office link")
        require(isinstance(opening, str) and isinstance(closing, str)
                and reversed_dates(opening, closing), "Check flagged office dates")
        ids.add(rid)
        slots.add((oid, index))
        precision[len(opening), len(closing)] += 1
    require(len(ids) == counts["reversedPeriods"] == 74 and len({oid for oid, _ in slots}) == 63
            and precision == {(10, 10): 72, (10, 4): 2}, "Check flagged office coverage")


def convert(book, combined, out):
    require(hashlib.sha256(book.read_bytes()).hexdigest() == XLSX and
            hashlib.sha256(combined.read_bytes()).hexdigest() == CSV,
            "Unreviewed delivery. Review schema, cell styles, privacy and exclusions before changing the edition.")
    offices, links, isn, notes = {}, {}, {}, []
    stats, causes = Counter(), Counter()
    people = [[] for _ in range(PEOPLE_FILES)]
    flagged = []
    with zipfile.ZipFile(book) as z:
        sheets = ET.fromstring(z.read("xl/workbook.xml")).find(XML+"sheets")
        require([x.get("name") for x in sheets] == SHEETS, "Unexpected table layout")
        strings = ["".join(t.text or "" for t in item.iter(XML+"t"))
                   for item in ET.fromstring(z.read("xl/sharedStrings.xml"))]
        for sheet, name in enumerate(SHEETS, 1):
            rows = sheet_rows(z, sheet, strings)
            header = next(rows)
            si, oi = header.index("IsnIdNumber"), header.index("IdNumber")
            key = header.index("PostMasterId" if sheet == 6 else "IdNumber" if sheet == 1 else "Id")
            seen = set()
            for n, row in enumerate(rows, 1):
                internal, oid = int(row[si]), int(row[oi])
                if sheet == 1:
                    _, _, title, numbers, province, code = row[:6]
                    if province == "Newfoundland" and code == CHECK:
                        code = "NL"
                        stats["newfoundlandCode"] += 1
                    require(PROVINCES.get(code) == province and internal not in links and oid not in offices,
                            "Unexpected office key or province")
                    isn[oid], links[internal] = internal, oid
                    numbers = " | ".join(v for v in numbers.split("|") if re.search(r"\d",v))
                    offices[oid] = [oid, title, code, [], numbers, [], [], [], 0]
                office = offices[oid]
                require(links[internal] == oid and office[1] == row[oi+1]
                        and PROVINCES[office[2]] == row[oi+3], "Office join mismatch")
                if sheet == 6 and not row[key]:
                    require(not any(row[7:]), "Missing personnel key")
                    stats["personPlaceholders"] += 1
                    continue
                rid = int(row[key])
                require(rid not in seen, f"Duplicate row key in {name}")
                seen.add(rid)
                if sheet == 2:
                    dates = pair(row[2], row[3], stats, "reversedPeriods")
                    # Two other rows also have two placeholders, but neither has usable dates.
                    # Publish only validated dates, separately from all counted periods.
                    if dates == [CHECK, CHECK]:
                        opening, closing = field(row[2]), field(row[3])
                        if reversed_dates(opening, closing):
                            flagged.append([oid, rid, len(office[5]), opening, closing])
                    office[5].append(dates)
                    stats["missingCloses"] += not row[3]
                    stats["openingYears"] += bool(parsed(dates[0]))
                    stats["closingYears"] += bool(parsed(dates[1]))
                elif sheet == 3:
                    if rid == 6748:  # A date, rather than a district.
                        stats["excludedDistrict"] += 1
                    else:
                        office[3].append(row[2])
                elif sheet == 4:
                    if rid in (3280,4252,1152):  # Address, name or staff note in an alias field.
                        stats["excludedFormer"] += 1
                        continue
                    office[6].append([row[2],field(row[3])])
                elif sheet == 5:
                    if row[2].startswith("Mail route - "):
                        stats["routeLabels"] += 1
                    kind = remark(row[2])
                    if kind:
                        stats[kind] += 1
                        notes.append([oid,kind,row[2]])
                elif sheet == 6:
                    if rid == 154454:
                        row[10] = CHECK
                    if rid == 81352:
                        row[11] = CHECK
                    dates = pair(row[10], row[11], stats, "reversedTerms")
                    cause = row[12] if row[12] in REASONS else ""
                    if cause:
                        causes[cause] += 1
                    label = display_name(row[7])
                    if rid in (147490,147491,31177,33185,109602):
                        label = CHECK  # Unusable fragments or service notes.
                    if label.casefold() in {"vacancy cancelled", "vancancy cancelled", "vacancy canelled",
                                            "vacances cancellees", "no pm mentioned", "cancelled", "interim",
                                            "re-appointed", "resignation,"}:
                        label = "[administrative entry]"
                        stats["administrative"] += 1
                    stats["nameWithheld"] += label == CHECK
                    stats["shorterLabels"] += label != CHECK and label != row[7].strip()
                    people[oid % PEOPLE_FILES].append([rid, oid, label, *dates, cause])
                    office[8] += 1
            require(n == TOTALS[sheet-1], f"Date or row drift in {name}")
    supplement(combined, offices, isn, stats)
    stats["noPeriod"] = sum(not o[5] for o in offices.values())
    stats["personnel"] = sum(map(len, people))
    stats["duplicateNames"] = sum(n>1 for n in Counter((o[1],o[2]) for o in offices.values()).values())
    require(stats["personnel"] == 170111 and stats["newfoundlandCode"] == 826 and
            stats["duplicateNames"] == 1292 and causes[REASONS[0]] == 1146, "Check publication counts")
    meta = dict(source=SOURCE, guide=GUIDE, delivered="2026-12-18", tables=dict(zip(SHEETS,TOTALS)),
                provinces=PROVINCES, counts=dict(stats), causes=dict(causes), schema=1,
                officeFiles=OFFICE_FILES, peopleFiles=PEOPLE_FILES, assets={})
    for label, buckets in (("offices", [sorted((o for o in offices.values() if o[0]%OFFICE_FILES==i))
                                        for i in range(OFFICE_FILES)]),
                           ("people", people), ("notes", [notes])):
        for i, bucket in enumerate(buckets):
            write_rows(out, meta, f"{label}-{i}.json", bucket)
    validate_flags(flagged, offices, stats)
    write_rows(out, meta, "flagged.json", sorted(flagged))
    (out/"manifest.json").write_text(json.dumps(meta,indent=2,ensure_ascii=False)+"\n", encoding="utf8")
    print(dict(stats), dict(causes))


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("xlsx",type=Path)
    parser.add_argument("csv",type=Path)
    parser.add_argument("--check",action="store_true",help="compare with the published derivative, without edits")
    args = parser.parse_args()
    with tempfile.TemporaryDirectory() as temp:
        stage = Path(temp)
        convert(args.xlsx, args.csv, stage)
        if args.check:
            require({p.name:p.read_bytes() for p in stage.iterdir()} ==
                    {p.name:p.read_bytes() for p in DEST.iterdir()}, "Reproduction mismatch")
        else:
            shutil.copytree(stage, DEST, dirs_exist_ok=True)
