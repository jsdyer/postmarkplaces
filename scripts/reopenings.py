"""Four reviewed readings of closure and reopening dates in RG3-D-3."""
from dataclasses import dataclass
from datetime import date, timedelta
from html import escape
import json


@dataclass(frozen=True)
class Reading:
    slug: str
    route: str
    heading: str
    text: str
    example: str


# Each interpretation belongs to one public IdNumber in this dated extract.
READINGS = {
    5045: Reading(
        "ns-meat-cove", "Meat Cove and Bay St. Lawrence",
        "Which Meat Cove district should you search?",
        "The card gives two electoral districts. It does not say when each applied. "
        "Try both district headings if a catalogue search for Meat Cove comes up short. "
        "Bay St. Lawrence is another clue to look for on the back of an envelope. "
        "The route note pairs the two places without giving a schedule.",
        "A January 1964 mark needs a day. January 20 falls in the first period, "
        "while January 30 falls after the recorded closure."),
    5225: Reading(
        "ns-hillsvale", "Mount Uniacke and Upper Rawdon",
        "Why look for Mount Uniacke or Upper Rawdon?",
        "The mail route on the Hillsvale card names two other places and leaves out "
        "Hillsvale itself. Try those names when looking for a route in a postal guide. "
        "The card gives no dates for the route and does not say where mail went during the eight-year gap.",
        "The office closed and reopened on the same day of the year. "
        "A faint May 1 mark could be either event. The last digit of the year distinguishes 1890 from 1898."),
    27829: Reading(
        "bc-murdale", "Murdale and Montney",
        "Two opening dates, two survey sections",
        "The first opening has a location note for section 6. The reopening has one for "
        "section 7 in the same township and range. If you are comparing a land map with a letter, "
        "use the section recorded for that opening. The notes do not identify a particular building. "
        "Montney is the other place named on the mail route.",
        "A Murdale mark from 1936 falls between the two entries. "
        "Check the year against a receiving stamp on the reverse before assigning it to this office."),
    28204: Reading(
        "bc-gold-bar", "Finlay Forks, Gold Bar and Hudson Hope",
        "How the lot references fit the second period",
        "The Gold Bar card gives an unsurveyed lot on the reopening date. "
        "A different lot number appears with four later dates in 1935, 1948, 1953 and 1954. "
        "All four fall within the second period. The card does not establish that the office "
        "moved four times. For route research, the card spells the last place “Hudson Hope”.",
        "A March 1927 mark falls in the gap. An April 1927 mark fits the second period, "
        "which began on the first day of the month."),
}


@dataclass(frozen=True)
class Card:
    number: int
    name: str
    province: str
    districts: list
    office: str
    dates: tuple
    reading: Reading

    @property
    def gap(self):
        return (self.dates[2] - self.dates[1]).days

    @property
    def path(self):
        return "records/reopenings/" + self.reading.slug + "/"


def reviewed_cards(data, manifest):
    if manifest["delivered"] != "2026-12-18" or manifest["schema"] != 1:
        raise ValueError("Review the reopening histories against the new archive edition")
    cards = {}
    for index in range(manifest["officeFiles"]):
        for number, name, code, districts, office, periods, *_ in json.loads(
                (data / f"offices-{index}.json").read_text(encoding="utf-8")):
            if number not in READINGS:
                continue
            reading = READINGS[number]
            dates = tuple(date.fromisoformat(day) for pair in periods for day in pair)
            slug = (code + "-" + name.replace(" ", "-")).lower()
            if (slug != reading.slug or number in cards or len(periods) != 2
                    or len(dates) != 4 or sorted(set(dates)) != list(dates)):
                raise ValueError(f"Review reopening card {number}")
            cards[number] = Card(number, name, manifest["provinces"][code], districts, office, dates, reading)
    notes = json.loads((data / "notes-0.json").read_text(encoding="utf-8"))
    for number, reading in READINGS.items():
        if number not in cards or [number, "route", "Mail route - " + reading.route] not in notes:
            raise ValueError(f"Missing card or route for reopening {number}")
    return [cards[number] for number in READINGS]


def full(day):
    return f"{day:%B} {day.day}, {day.year}"


def links(cards, rel):
    return " · ".join(f'<a href="{rel}{c.path}">{escape(c.name)} ({c.reading.slug[:2].upper()})</a>'
                      for c in cards)


def history(card, cards, rel):
    start, closed, reopened, end = card.dates
    spans = [(closed-start).days, card.gap, (end-reopened).days]
    widths = " ".join(f"{days}fr" for days in spans)
    rows = []
    for label, first, last in (("First", start, closed), ("Second", reopened, end)):
        cells = "".join(f'<td><time datetime="{day}">{day.day} {day:%b %Y}</time></td>'
                        for day in (first, last))
        rows.append(f'<tr><th scope="row">{label}</th>{cells}</tr>')
    others = sorted((other for other in cards if other != card), key=lambda c: c.province != card.province)
    compare = "".join(
        f'<li><a href="{rel}{c.path}">{escape(c.name)}, {escape(c.province)}</a> · '
        f'{c.dates[1].year} to {c.dates[2].year} · {c.gap:,} days</li>' for c in others)
    name = escape(card.name)
    before = reopened - timedelta(days=1)
    return f'''<div class="reopening">
<section aria-labelledby="periods">
<h2 id="periods">When was the office open?</h2>
<div class="ruler" aria-hidden="true" style="grid-template-columns:{widths}"><i></i><i></i><i></i></div>
<div class="scale" aria-hidden="true"><span>{start.year}</span><b>{card.gap:,} days between periods</b><span>{end.year}</span></div>
<table aria-label="{name} post office dates"><thead><tr><th scope="col">Period</th><th scope="col">Opened</th><th scope="col">Closed</th></tr></thead>
<tbody>{"".join(rows)}</tbody></table>
<p>{escape(card.reading.example)}</p>
<div class="date-desk" hidden>
<label for="mark-date">Check a {name} postmark</label>
<input id="mark-date" type="date" min="0001-01-01" max="9999-12-31" autocomplete="off">
<div class="sample-marks">Try
<button type="button" data-day="{before}">{before.day} {before:%b %Y}</button>
<button type="button" data-day="{reopened}">{reopened.day} {reopened:%b %Y}</button>
</div>
<output for="mark-date" id="mark-result"></output>
<small>The date stays in your browser. A match alone cannot authenticate a postmark.</small>
</div>
</section>
<section aria-labelledby="route">
<p class="kicker">Mail route</p><h2 id="route">{escape(card.reading.route)}</h2>
<p>Office number {escape(card.office)} · Electoral district{"s" if len(card.districts)>1 else ""} · {escape(" / ".join(card.districts))}</p>
<h3>{escape(card.reading.heading)}</h3><p>{escape(card.reading.text)}</p>
<p><a href="{rel}archive/#office={card.number}">Open the full {name} card in the national index</a></p>
</section>
<section><h2>Compare other reopenings</h2><ul>{compare}</ul>
<p>Each gap counts elapsed days from the recorded closing date to the reopening date. The dates describe one office. Other mail service in the community may have continued.</p></section>
</div><script type="module" src="{rel}reopenings.mjs"></script>'''


def render_reopenings(stage, render):
    data = stage / "archive/data"
    manifest = json.loads((data / "manifest.json").read_text(encoding="utf-8"))
    cards = reviewed_cards(data, manifest)
    for card in cards:
        start, closed, reopened, end = card.dates
        title = f"{card.name} post office, {card.province} ({start.year}–{end.year})"
        summary = (f"{card.name} post office closed on {full(closed)} and reopened on {full(reopened)}, "
                   f"{card.gap:,} days later. Check a postmark against both periods.")
        footer = (f'<a href="https://recherche-collection-search.bac-lac.gc.ca/eng/Home/Record?app=posoffposmas&amp;IdNumber={card.number}">'
                  f'Library and Archives Canada record {card.number}</a> · '
                  f'<a href="{escape(manifest["guide"])}">Post offices and postmasters, 1851 to 1981</a> · RG3-D-3. '
                  f'Excerpts from the LAC catalogue, extract supplied {full(date.fromisoformat(manifest["delivered"]))}. '
                  'Interpretation and calculations by CoolCode. '
                  '<a href="https://www.canada.ca/en/library-archives/terms-conditions.html">LAC terms and conditions</a>')
        render(card.path, title, summary, lambda rel: history(card, cards, rel), footer, "reopenings.css")
    return cards
