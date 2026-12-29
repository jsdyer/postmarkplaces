"""Make the counter clues and date lookup from the reviewed public LAC derivative."""
from collections import defaultdict
from datetime import date
from hashlib import sha256
from html import escape
import json
from xml.etree import ElementTree

LAC = 'https://recherche-collection-search.bac-lac.gc.ca/eng/Home/Record?app=posoffposmas&IdNumber='


def read_archive(folder):
    manifest = json.loads((folder / 'manifest.json').read_text(encoding='utf-8'))

    def read(file):
        raw = (folder / file).read_bytes()
        if sha256(raw).hexdigest() != manifest['assets'][file]:
            raise ValueError(f'Postal archive checksum changed for {file}')
        return json.loads(raw)

    offices = {}
    days = defaultdict(dict)
    for i in range(manifest['officeFiles']):
        for row in read(f'offices-{i}.json'):
            number, name, province, _, _, periods, *_ = row
            if number in offices:
                raise ValueError(f'Duplicate office {number}')
            offices[number] = row
            for start, _ in periods:
                if len(start) == 10 and start[4] == start[7] == '-':
                    date.fromisoformat(start)
                    days[start][number] = [number, name, province]
    if len(offices) != manifest['tables']['PostOffice(Main)']:
        raise ValueError('Incomplete office archive')
    notes = defaultdict(list)
    for number, kind, text in read('notes-0.json'):
        if kind == 'premises':
            if number not in offices:
                raise ValueError('Premises note has no office')
            notes[number].append(text)
    if sum(map(len, notes.values())) != manifest['counts']['premises']:
        raise ValueError('Incomplete premises notes')
    by_date = {key: sorted(group.values(), key=lambda x: (x[1], x[0])) for key, group in days.items()}
    return manifest, offices, notes, by_date


def prepare(groups, offices, notes, art):
    choices = {}
    if not groups:
        raise ValueError('Choose a set of postal clues')
    for group in groups:
        if len(group) != 3 or any(len({c[key] for c in group}) != 3 for key in ('label', 'note', 'art')):
            raise ValueError('Choose three distinct storefronts per set')
        for clue in group:
            number = clue['id']
            if number not in offices or number in choices:
                raise ValueError(f'Check office ID {number}')
            _, name, province, _, _, periods, *_ = offices[number]
            expected = 'Nature of premises - ' + clue['note']
            matches = [c['id'] for c in group if expected in notes.get(c['id'], [])]
            if matches != [number]:
                raise ValueError(f'Check the premises for {number}')
            day = date.fromisoformat(clue['date']).isoformat()
            if day not in [start for start, _ in periods]:
                raise ValueError(f'Check the opening for {number}')
            if clue['art'] not in art or not clue['label'].strip():
                raise ValueError(f'Check the storefront for {number}')
            choices[number] = dict(id=number, name=name, province=province, date=day, periods=periods,
                                    label=clue['label'], art=clue['art'], notes=notes[number],
                                    options=[c['id'] for c in group])
    return list(choices.values())


def counters(stage, archive=None):
    manifest, offices, notes, days = archive or read_archive(stage / 'archive/data')
    groups = json.loads((stage / 'data/counters.json').read_text(encoding='utf-8'))
    art = {element.get('id') for element in ElementTree.parse(stage / 'shops.svg').iter('{http://www.w3.org/2000/svg}symbol')}
    cards = prepare(groups, offices, notes, art)
    raw = json.dumps(days, ensure_ascii=False, separators=(',', ':'), sort_keys=True).encode()
    file = f"openings-{sha256(raw).hexdigest()[:12]}.json"
    (stage / 'data' / file).write_bytes(raw)
    first = cards[0]
    number = first['id']
    count = manifest['counts']['premises']
    peak = min(days, key=lambda day: (-len(days[day]), day))
    payload = dict(cards=cards, days=file, peak=peak, provinces=manifest['provinces'], lac=LAC)
    digest = escape(json.dumps(payload, ensure_ascii=False), quote=True)
    areas = sorted({offices[number][2] for number in notes})
    return f'''<section id="shopfronts" data-counters="{digest}" aria-labelledby="shop-title">
      <div class="shop-head"><span>Post office match</span><span id="shop-number"></span></div>
      <h2 id="shop-title" tabindex="-1">Which place is on the post office card?</h2>
      <div id="shop-static">
        <p>{escape(first["name"])}, {escape(first["province"])} lists {first["date"]} as an opening date.</p>
        <details><summary>Read the undated premises note</summary>
          <p>{escape(" · ".join(first["notes"]))}. The card gives no date for these premises.</p>
          <a href="./archive/#office={number}">Office record</a> · <a href="{escape(LAC)}{number}">LAC #{number}</a>
        </details>
      </div>
      <div id="shop-play" hidden>
        <div class="shop-slip">
          <strong id="shop-place"></strong><span id="shop-date"></span>
        </div>
        <p id="shop-hint">Choose the place named in the notes. The opening has a date, but the notes don’t.</p>
        <div id="shop-row" role="group" aria-label="Choose a premises note"></div>
        <div id="shop-answer" role="status" aria-live="polite" aria-atomic="true"></div>
        <div class="shop-turn">
          <button type="button" id="shop-show">Show me</button>
          <button type="button" id="shop-next">Next office →</button>
          <a id="shop-link">Link to this turn</a>
        </div>
        <details id="shop-same">
          <summary id="shop-same-label">Which offices share this date?</summary>
          <p>Look for the same opening date, including reopenings. Each office ID counts once per day. Only exact dates in this extract qualify. A missing date can hide a match.</p>
          <form id="shop-form" autocomplete="off">
            <label for="shop-day">Try a day from {min(days)[:4]} to {max(days)[:4]}</label>
            <input id="shop-day" type="date" min="{min(days)}" max="{max(days)}" required>
            <button>Look up</button>
            <button type="button" id="shop-reset">Use card date</button>
          </form>
          <p class="shop-small">Custom dates stay in your browser and never appear in shared links.</p>
          <button type="button" id="shop-peak">Find the day with the most records</button>
          <p id="shop-total" role="status"></p>
          <p id="shop-admin" hidden>Several offices can share a date for administrative reasons. A recorded opening may be a reopening. These dates alone can’t tell us how many buildings were new.</p>
          <div id="shop-regions" role="group" aria-label="Filter this date by province"></div>
          <ul id="shop-matches"></ul>
          <button id="shop-more" type="button" hidden>Show more</button>
        </details>
      </div>
      <div class="shop-note">
        <a href="./archive/#mode=routes&amp;note=premises">Browse {count:,} premises notes</a>
        <span><a href="{escape(manifest["guide"])}">Library and Archives Canada</a> · RG3-D-3 · Extract <time class="shop-iso">{escape(manifest["delivered"])}</time></span>
      </div>
      <small>CoolCode illustrations. The notes cover {len(notes):,} office records in {", ".join(areas)} in this extract. <a href="./archive/#sources">Source notes and terms</a></small>
    </section>'''
