"""Exercise the reviewed LAC derivative without the private delivery or a network."""
from collections import Counter
import csv
import hashlib
import io
import json
from pathlib import Path
import sys
import tempfile
import unittest
from zipfile import ZipFile

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
import import_archive as archive


class ArchiveImport(unittest.TestCase):
    def test_unknown_delivery_cannot_overwrite_the_reviewed_index(self):
        with tempfile.TemporaryDirectory() as temp:
            root = Path(temp)
            source, previous = root / "other.xlsx", root / "manifest.json"
            source.write_bytes(b"unreviewed")
            previous.write_bytes(b"reviewed")
            with self.assertRaisesRegex(ValueError, "Unreviewed delivery"):
                archive.convert(source, root / "missing.csv", root)
            self.assertEqual(previous.read_bytes(), b"reviewed")

    def test_excel_precision_and_impossible_dates(self):
        for serial, style, expected in [
            ("59", 1, "1900-02-28"), ("60", 1, archive.CHECK), ("61", 1, "1900-03-01"),
            ("1904", 1, "1905-03-18"), ("1904", 2, "1905-03"), ("1904", 3, archive.CHECK),
        ]:
            self.assertEqual(archive.number_date(serial, style), expected)
        for value in ("1900-02-29", "9172-05-17", "194?-01-11", "2043-05-27", "1888-13"):
            self.assertEqual(archive.field(value), archive.CHECK)
        for value in ("", "1755-03", "1912", "1920-02-29", "Acting", "Temporary",
                      "Prior to 1832", "Spring of 1755"):
            self.assertEqual(archive.field(value), value)
        self.assertIsNone(archive.parsed("Prior to 1832"))

    def test_reversal_only_when_the_source_precision_proves_it(self):
        stats = Counter()
        for a, b in [("1899-12-30", "1899"), ("1902-03-19", "1902-03"), ("1930", "")]:
            self.assertEqual(archive.pair(a, b, stats, "backwards"), [a, b])
        self.assertEqual(archive.pair("1902-04", "1902-03-31", stats, "backwards"),
                         [archive.CHECK, archive.CHECK])
        self.assertEqual(stats["backwards"], 1)

    def test_workbook_skips_sensitive_columns_and_formula_results(self):
        xml = f'''<worksheet xmlns="{archive.XML[1:-1]}"><sheetData><row r="2">
          <c r="G2"><v>23</v></c><c r="H2" t="s"><v>0</v></c>
          <c r="I2" s="1"><v>3000</v></c><c r="J2" t="s"><v>1</v></c>
          <c r="K2" s="2"><v>1904</v></c><c r="L2"><f>1+1</f><v>2</v></c>
        </row></sheetData></worksheet>'''
        with ZipFile(io.BytesIO(), "w") as book:
            book.writestr("xl/worksheets/sheet6.xml", xml)
            row, = archive.sheet_rows(book, 6, ["Sample", "private"])
        self.assertEqual(row[6:12], ["23", "Sample", "", "", "1905-03", archive.CHECK])
        self.assertEqual(archive.display_name("Sample (born 1890)"), "Sample")
        self.assertEqual(archive.display_name("Sample 1890-07-02"), archive.CHECK)
        for text in ("Mail route - Town, phone 555-3333", "Location - Lot 7, birth 1890"):
            self.assertFalse(archive.remark(text))

    def test_supplement_uses_both_keys_and_keeps_names_paired(self):
        fields = ["IdNumber", "TitleEn", "TitleFr", "SourceMikan", "ProvinceEn",
                  "SubsequentOfficeInformation"] + [f"unused{i}" for i in range(36)]
        row = ["8", "Bay", "Bay", "PSFDS03-(92)", "Ontario", "East|1880|West|1910-07"]
        with tempfile.TemporaryDirectory() as directory:
            path = Path(directory) / "names.csv"

            def try_rows(*rows):
                with path.open("w", newline="", encoding="utf-8-sig") as stream:
                    csv.writer(stream).writerows([fields] + [r + [""] * 36 for r in rows])
                offices = {8: [8, "Bay", "ON", [], "", [], [], [], 0]}
                archive.supplement(path, offices, {8: 92}, Counter())
                return offices[8][7]

            self.assertEqual(try_rows(row), [["East", "1880"], ["West", "1910-07"]])
            for bad in [(), (row, row), (row[:3] + ["PSFDS03-(8)"] + row[4:],),
                        (row[:2] + ["Other"] + row[3:],), (row[:-1] + ["East|1880|West"],)]:
                with self.assertRaises(ValueError):
                    try_rows(*bad)


class PublishedArchive(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.root = archive.DEST
        cls.meta = json.loads((cls.root / "manifest.json").read_bytes())
        cls.counts = cls.meta["counts"]
        cls.rows = []
        for i in range(cls.meta["officeFiles"]):
            cls.rows.extend((i, row) for row in json.loads((cls.root / f"offices-{i}.json").read_bytes()))
        cls.offices = {row[0]: row for _, row in cls.rows}

    def test_reviewed_edition_and_complete_file_inventory(self):
        m = self.meta
        self.assertEqual(m["delivered"], "2026-12-18")
        self.assertEqual(m["tables"], dict(zip(archive.SHEETS, archive.TOTALS)))
        self.assertEqual(sum(m["tables"].values()), 339743)
        expected = {"notes-0.json", "flagged.json"}
        for prefix, count in (("offices", m["officeFiles"]), ("people", m["peopleFiles"])):
            expected.update(f"{prefix}-{n}.json" for n in range(count))
        self.assertEqual(set(m["assets"]), expected)
        self.assertEqual({f.name for f in self.root.iterdir()}, expected | {"manifest.json"})
        for filename, digest in m["assets"].items():
            self.assertEqual(hashlib.sha256((self.root / filename).read_bytes()).hexdigest(),
                             digest, filename)

    def test_offices_periods_and_distinct_same_name_records(self):
        offices, counts = self.offices, self.counts
        self.assertEqual(len(offices), 29404)
        self.assertEqual(counts["csvMatched"], len(offices))
        for shard, row in self.rows:
            self.assertEqual(row[0] % self.meta["officeFiles"], shard)
            self.assertEqual(len(row), 9)
        self.assertEqual(len(self.rows), len(offices))
        provinces = Counter(r[2] for r in offices.values())
        self.assertEqual(set(provinces), set(self.meta["provinces"]))
        self.assertEqual(provinces["NL"], 826)
        self.assertEqual(counts["newfoundlandCode"], provinces["NL"])
        names = Counter((r[1], r[2]) for r in offices.values())
        self.assertEqual(sum(n > 1 for n in names.values()), 1292)
        self.assertEqual(offices[4224][1:3], offices[20374][1:3])
        self.assertEqual(offices[4224][5], [["1911-05-16", ""]])
        self.assertIn(["Murrayville", "1911-05-16"], offices[20374][7])
        self.assertIn(["Pelly", "1939-09-21"], offices[23192][6])
        self.assertEqual(offices[28012][5], [["1755-03", ""]])
        self.assertEqual(offices[27724][5][0][1], archive.CHECK)
        self.assertEqual(offices[26579][6], [])  # Private address in an alias field.
        self.assertEqual(sum(len(r[3]) for r in offices.values()) + counts["excludedDistrict"], 31334)
        self.assertEqual(sum(len(r[6]) for r in offices.values()) + counts["excludedFormer"], 5783)
        self.assertEqual(sum(len(r[7]) for r in offices.values()), counts["subsequent"])
        self.assertEqual(sum(not r[5] for r in offices.values()), 1815)
        self.assertEqual(sum(len(r[5]) > 1 for r in offices.values()), 2868)
        periods = [pair for office in offices.values() for pair in office[5]]
        self.assertEqual(len(periods), 31176)
        self.assertEqual(sum(b == "" for a, b in periods), 12302)
        for col, key in enumerate(("openingYears", "closingYears")):
            self.assertEqual(sum(bool(archive.parsed(pair[col])) for pair in periods), counts[key])

    def test_flagged_rows_only_link_to_their_withheld_slots(self):
        rows = json.loads((self.root / "flagged.json").read_bytes())
        archive.validate_flags(rows, self.offices, self.counts)
        self.assertEqual(self.meta["assets"]["flagged.json"],
                         "9c265cf12a8cacdda0a61a462f4b552a386f6e7c659f69f556d9da751a6fd500")
        self.assertEqual(Counter(Counter(r[0] for r in rows).values()), {1: 58, 2: 2, 4: 3})
        self.assertIn([20501, 24632, 2, "1966-10-27", "1966-07-26"], rows)
        self.assertEqual([(oid, b) for oid, _, _, _, b in rows if len(b) < 10],
                         [(2655, "1837"), (28137, "1931")])
        # Both dates can be withheld for reasons other than a reversal.
        hidden = {(oid, i) for oid, office in self.offices.items() for i, p in enumerate(office[5])
                  if p == [archive.CHECK, archive.CHECK]}
        self.assertEqual(hidden - {(r[0], r[2]) for r in rows}, {(8743, 0), (14372, 1)})
        self.assertEqual((self.counts["openingYears"], self.counts["closingYears"]), (29668, 18703))
        oid, rid, index, opening, closing = rows[0]
        for bad in (rows[1], [oid, rid, -1, opening, closing], [oid, rid, index, closing, opening],
                    [oid, rid, index, "text in a date field", closing]):
            with self.assertRaises(ValueError):
                archive.validate_flags([bad, *rows[1:]], self.offices, self.counts)

    def test_exact_matches_use_screened_dates_at_the_same_office(self):
        rows = json.loads((self.root / "flagged.json").read_bytes())
        wanted = {r[0] for r in rows}
        appointments, vacancies = set(), set()
        for path in self.root.glob("people-*.json"):
            for pid, oid, _, start, end, _ in json.loads(path.read_bytes()):
                if oid not in wanted:
                    continue
                if pid == 149425:  # The personnel dates themselves run backwards.
                    self.assertEqual((oid, start, end), (1053, archive.CHECK, archive.CHECK))
                appointments.add((oid, start))
                vacancies.add((oid, end))
        matched = Counter(((oid, a) in appointments, (oid, b) in vacancies)
                          for oid, _, _, a, b in rows if len(a) == len(b) == 10)
        self.assertEqual(matched, {(True, True): 16, (True, False): 43,
                                   (False, True): 5, (False, False): 8})
        self.assertNotIn((1053, "1959-05-21"), appointments)
        self.assertIn((20501, "1966-07-26"), vacancies)
        self.assertIn((20501, "1966-10-27"), appointments)

    def test_personnel_have_unique_ids_complete_links_and_no_private_fields(self):
        ids, per_office, causes, political_offices = set(), Counter(), Counter(), set()
        for i in range(self.meta["peopleFiles"]):
            for pid, oid, name, start, end, cause in json.loads((self.root / f"people-{i}.json").read_bytes()):
                self.assertGreater(pid, 0)
                self.assertNotIn(pid, ids)
                ids.add(pid)
                self.assertIn(oid, self.offices)
                self.assertEqual(oid % self.meta["peopleFiles"], i)
                per_office[oid] += 1
                self.assertNotRegex(name, r"[0-9@]")
                self.assertEqual([start, end], [archive.field(start), archive.field(end)])
                if cause:
                    causes[cause] += 1
                if cause == "Dismissal, political partisanship":
                    political_offices.add(oid)
                # Source rows with birth details in dates or unstructured reasons.
                if pid in (67649, 158496):
                    self.assertEqual(cause, "")
                if pid == 154454:
                    self.assertEqual(start, archive.CHECK)
                if pid == 81352:
                    self.assertEqual(end, archive.CHECK)
        self.assertTrue({67649, 158496, 154454, 81352} <= ids)
        self.assertEqual(len(ids), 170111)
        self.assertEqual(len(ids), self.counts["personnel"])
        self.assertEqual(self.meta["tables"]["PostMaster"] - len(ids), 547)
        self.assertEqual(self.counts["personPlaceholders"], 547)
        self.assertEqual(len(self.offices) - len(per_office), 547)
        for oid, office in self.offices.items():
            self.assertEqual(per_office[oid], office[8], oid)
        self.assertEqual(causes, self.meta["causes"])
        self.assertEqual(causes["Dismissal, political partisanship"], 1146)
        self.assertEqual(len(political_offices), 932)
        self.assertEqual(causes["Resignation"], 69065)
        self.assertEqual(causes["Retirement"], 2595)
        self.assertEqual(causes["Death"], 13571)

    def test_only_selected_notes_are_linked(self):
        notes = json.loads((self.root / "notes-0.json").read_bytes())
        counts = Counter()
        for oid, kind, text in notes:
            self.assertIn(oid, self.offices)
            self.assertIn(kind, {"location", "premises", "route"})
            self.assertEqual(archive.remark(text), kind)
            counts[kind] += 1
        self.assertIn([26709, "route", "Mail route - Halifax and Railway Station"], notes)
        for kind, total in counts.items():
            self.assertEqual(total, self.counts[kind])
