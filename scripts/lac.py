"""Check linked LAC CSV files offline. Keep every row and its original fields."""
import argparse
import csv
import json
import re
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SAMPLE = ROOT / "sources/langley-cards"
REQUIRED = {"offices": ("office_id", "office"), "appointments": ("office_id", "postmaster")}
PUBLIC = {"offices": ("office_id", "office", "district", "province", "established"),
          "appointments": ("office_id", "postmaster", "appointed", "vacated")}


def rows(path, kind, mapping):
    with Path(path).open(encoding="utf-8-sig", newline="") as stream:
        reader = csv.reader(stream, strict=True)
        header = next(reader, [])
        titles = [mapping.get(k, k) for k in header]
        if (not header or any(not k.strip() for k in titles) or len(set(titles)) != len(header)
                or set(mapping).difference(header) or set(REQUIRED[kind]).difference(titles)):
            raise ValueError(f"{kind}: missing, blank or duplicate headings. Check field mapping.")
        for values in reader:
            if not values:
                continue
            if len(values) != len(header):
                raise ValueError(f"{kind} line {reader.line_num}: unexpected field count")
            row = dict(zip(titles, values))
            if any(not row[k].strip() for k in REQUIRED[kind]):
                raise ValueError(f"{kind} line {reader.line_num}: blank required field")
            if row["office_id"] != row["office_id"].strip():
                raise ValueError(f"{kind} line {reader.line_num}: ambiguous office ID")
            yield row


def date_bounds(value):
    """Recognize ISO precision without replacing non-date entries such as Acting."""
    if not value or not re.fullmatch(r'[0-9]{4}(-[0-9]{2}(-[0-9]{2})?)?', value):
        return None
    import calendar
    parts = list(map(int, value.split("-")))
    year, month, day = (parts + [1, 1])[:3]
    first = date(year, month, day)
    if len(parts) == 1:
        return first, date(year, 12, 31)
    if len(parts) == 2:
        return first, date(year, month, calendar.monthrange(year, month)[1])
    return first, first


def read_tables(offices, appointments, mapping=None):
    mapping = mapping or {}
    if set(mapping) - set(REQUIRED):
        raise ValueError("Unexpected table in mapping")
    tables = {}
    ids = set()
    for kind, path in (("offices", offices), ("appointments", appointments)):
        records = tables[kind] = []
        for index, row in enumerate(rows(path, kind, mapping.get(kind, {})), 1):
            key = row["office_id"]
            if kind == "offices":
                ids.add(key)  # One office can have multiple periods or district entries.
                start, end = "established", "closed"
            else:
                if key not in ids:
                    raise ValueError(f"Unlinked appointment row {index}")
                start, end = "appointed", "vacated"
            left, right = date_bounds(row.get(start)), date_bounds(row.get(end))
            if left and right and left[0] > right[1]:
                raise ValueError(f"{kind} row {index}: dates reversed")
            records.append(row)
        if not records:
            raise ValueError(f"{kind}: no rows")
    return tables


def summary(tables):
    ids = {x["office_id"] for x in tables["offices"]}
    linked = {x["office_id"] for x in tables["appointments"]}
    return {"office_ids": len(ids), "office_rows": len(tables["offices"]),
            "appointment_rows": len(tables["appointments"]), "ids_without_appointments": len(ids - linked),
            "repeated_office_rows": len(tables["offices"]) - len(ids),
            "undated_appointments": sum(not date_bounds(r.get("appointed")) for r in tables["appointments"])}


def build_cards(stage):
    # Only the explicitly reviewed public transcription crosses the publication boundary.
    tables = read_tables(SAMPLE / "offices.csv", SAMPLE / "appointments.csv")
    if any(set(row) != set(PUBLIC[kind]) for kind in tables for row in tables[kind]):
        raise ValueError("Unexpected public card fields")
    counts = summary(tables)
    if (counts["office_ids"] != 6 or counts["office_rows"] != 6 or counts["appointment_rows"] != 67
            or any(not re.fullmatch(r"[0-9]+", row["office_id"]) for row in tables["offices"])):
        raise ValueError("Review the Langley card selection before changing its coverage")
    tables["checked"] = "2026-12-17"
    (stage / "data/langley-cards.json").write_text(json.dumps(tables, ensure_ascii=False) + "\n", encoding="utf-8")


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("offices", type=Path)
    parser.add_argument("appointments", type=Path)
    parser.add_argument("--map", type=Path, help="JSON mapping from original headings to internal field names")
    args = parser.parse_args()
    try:
        fields = json.loads(args.map.read_text(encoding="utf-8")) if args.map else {}
        print(json.dumps(summary(read_tables(args.offices, args.appointments, fields)), indent=2))
    except (csv.Error, ValueError, OSError) as error:
        parser.error(str(error))
