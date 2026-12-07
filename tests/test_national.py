from pathlib import Path
import unittest
class Postal(unittest.TestCase):
    def test_distinct_offices_and_restricted_query(self):
        html=(Path(__file__).resolve().parents[1]/'web/index.html').read_text()
        for part in ['Archives|PosOffPosMas','name="q_type_1" value="q"','name="q_1"','STAD','IdNumber=20374','IdNumber=4224','1911','1955']:
            self.assertIn(part,html)
