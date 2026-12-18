import sys
import tempfile
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from lac import read_tables, summary, SAMPLE


class LinkedCards(unittest.TestCase):
    def test_repeated_terms_and_office_periods(self):
        with tempfile.TemporaryDirectory() as tmp:
            o, a = Path(tmp)/"o", Path(tmp)/"a"
            o.write_text("\ufeffoffice,Key,established,closed\nA,001,1900,1901\nA,001,1902,1910\n")
            a.write_text("postmaster,postmaster_id,office_id,appointed,vacated,notes\nN,02,001,1900-02,Acting,one\nN,02,001,1902,1902-01-01,two\n")
            data = read_tables(o, a, {"offices":{"Key":"office_id"}})
            self.assertEqual(summary(data)["office_ids"], 1)
            self.assertEqual(len(data["offices"]), 2)
            self.assertEqual(len(data["appointments"]), 2)
            self.assertEqual(data["appointments"][1]["notes"], "two")
            self.assertEqual(data["appointments"][0]["postmaster_id"], "02")
            for row in ("1,N,1900,1901", "001,N,1901,1900", "001,N,1901-02-29,", "001,N,1901", "001,,1900,"):
                a.write_text("office_id,postmaster,appointed,vacated\n"+row+"\n")
                with self.assertRaises(ValueError):
                    read_tables(o, a, {"offices":{"Key":"office_id"}})
            a.write_text("office_id,postmaster,postmaster\n001,A,A\n")
            with self.assertRaises(ValueError):
                read_tables(o,a, {"offices":{"Key":"office_id"}})

    def test_published_cards(self):
        data = read_tables(SAMPLE/"offices.csv", SAMPLE/"appointments.csv")
        self.assertEqual(summary(data)["appointment_rows"], 67)
        self.assertEqual({r["office_id"]: r["appointed"] for r in data["appointments"]
                          if "Mulligan" in r["postmaster"]}, {"4224":"1949-07-30", "28023":"1948-07-30"})
