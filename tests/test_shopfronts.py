import copy
from collections import Counter
import json
from pathlib import Path
import sys
import unittest

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT / 'scripts'))
from shopfronts import prepare, read_archive


class CounterClues(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.meta, cls.offices, cls.notes, cls.days = read_archive(ROOT / 'web/archive/data')
        cls.groups = json.loads((ROOT / 'web/data/counters.json').read_text())
        cls.art = {row['art'] for group in cls.groups for row in group}

    def test_grouping_counts_each_office_once_on_exact_days(self):
        self.assertEqual(6986, len(self.days))
        self.assertEqual(29500, sum(map(len, self.days.values())))
        self.assertEqual({2440, 523, 10339}, {row[0] for row in self.days['1966-02-14']})
        self.assertNotIn('1755-03', self.days)
        self.assertTrue(all(len(rows) == len({r[0] for r in rows}) for rows in self.days.values()))
        self.assertEqual(['1874-07-01'], [day for day, rows in self.days.items() if len(rows) >= 177])
        self.assertEqual(Counter(PE=145, ON=17, NS=11, NB=3, MB=1),
                         Counter(r[2] for r in self.days['1874-07-01']))

    def test_archive_match_retains_additional_notes_and_distinct_offices(self):
        cards = prepare(self.groups, self.offices, self.notes, self.art)
        self.assertEqual(881, len(self.notes))
        self.assertEqual(883, sum(map(len, self.notes.values())))
        self.assertEqual(cards[0]['id'],2440)
        self.assertEqual(cards[0]['date'],'1966-02-14')
        self.assertEqual(cards[0]['notes'],['Nature of premises - Florist'])
        self.assertEqual(len(cards[0]['periods']),3)
        self.assertEqual(len(cards[2]['notes']),2)
        self.assertEqual(cards,prepare(self.groups,dict(reversed(self.offices.items())),self.notes,self.art))

    def test_unknown_and_inconsistent_clues_fail_before_publication(self):
        for key, bad in [('id', 1222222), ('date','1927-06-30'), ('note','Tavern'), ('art','unknown')]:
            with self.subTest(key=key):
                groups = copy.deepcopy(self.groups)
                groups[0][0][key] = bad
                with self.assertRaises(ValueError):
                    prepare(groups,self.offices,self.notes,self.art)
        notes = copy.deepcopy(self.notes)
        notes[28640].append(notes[2440][0])
        with self.assertRaisesRegex(ValueError,'premises'):
            prepare(self.groups,self.offices,notes,self.art)

    def test_another_set_can_use_existing_art(self):
        group = copy.deepcopy(self.groups[0])
        offices, notes = dict(self.offices), dict(self.notes)
        for clue in group:
            new = clue['id'] + 100000
            offices[new] = [new, *offices[clue['id']][1:]]
            notes[new] = notes[clue['id']]
            clue['id'] = new
        cards = prepare(self.groups + [group],offices,notes,self.art)
        self.assertEqual(cards[-1]['options'], [102440,128640,127836])
