"""Index fully dated pairs on the same LAC card, never inferred across rows."""
from collections import Counter
from datetime import date
from html import escape
import json
import re


def spans(offices, rounds):
    periods = []
    for number, name, region, _, _, pairs, *_ in offices.values():
        for start, end in pairs:
            if not all(isinstance(s, str) and re.fullmatch(r"\d{4}-\d{2}-\d{2}", s) for s in (start, end)):
                continue
            days = (date.fromisoformat(end) - date.fromisoformat(start)).days
            if days >= 0:
                periods.append(dict(id=number, name=name, region=region, start=start, end=end, days=days))
    counts = Counter(p['days'] for p in periods)
    cards = []
    for entry in rounds:
        key, choices = entry['key'], entry['choices']
        rows = [p for p in periods if p['id'] == entry['id'] and p['start'] == entry['start']]
        if (len(rows) != 1 or not re.fullmatch('[a-z-]+', key) or any(c['key'] == key for c in cards)
                or len(choices) != 3 or len(set(choices)) != 3 or rows[0]['days'] not in choices
                or any(type(c) is not int or c < 0 for c in choices)):
            raise ValueError(f'Check dated pair and choices for {key}')
        card = rows[0]
        cards.append(dict(**card, key=key, choices=choices, matches=counts[card['days']],
                          pairs=[p for p in periods if p['id'] == card['id']]))
    if not cards:
        raise ValueError('No date puzzles')
    short = sorted((p for p in periods if p['days'] <= 7), key=lambda p: (p['days'], p['start'], p['id']))
    return dict(cards=cards, total=len(periods), offices=len(offices), short=short)


def embed(stage, offices):
    config = json.loads((stage / 'data/date-puzzles.json').read_text(encoding='utf-8'))
    return escape(json.dumps(spans(offices, config), ensure_ascii=False, separators=(',', ':')), quote=True)
