import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / "scripts"))
from date_puzzles import spans
from shopfronts import read_archive


class DatePuzzleTests(unittest.TestCase):
    def test_lac_dates(self):
        offices = read_archive(ROOT / "web/archive/data")[1]
        deck = spans(offices, json.loads((ROOT / 'web/data/date-puzzles.json').read_text()))
        self.assertEqual((deck['offices'], deck['total']), (29404, 17971))
        self.assertEqual({p['id'] for p in deck['short'] if p['days'] == 1}, {19774, 26239})
        self.assertEqual(sum(p['days'] == 0 for p in deck['short']), 5)
        first = deck['cards'][0]
        self.assertEqual((first['key'], first['days'], len(first['pairs'])), ('halifax', 1, 3))
        self.assertEqual(first['pairs'][2]['days'], 984)

    def test_partial_missing_and_reversed_dates_are_never_joined(self):
        pairs = [('1900', '1901-02-01'), ('1900-01-31', ''), ('', '1900-02-01'),
                 ('1968-02-29','1968-02-28'), ('1968-02-28','1968-03-01')]
        offices = {1:[1,'Sample','AB',[],None,pairs]}
        clue = dict(key='extra', id=1, start='1968-02-28', choices=[0,1,2])
        self.assertEqual(spans(offices, [clue])['total'], 1)
        for choices in ([0,1,3],[1,2,2]):
            with self.assertRaises(ValueError):
                spans(offices, [dict(clue, choices=choices)])
