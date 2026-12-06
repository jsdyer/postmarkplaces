"""Reproduce the selected Manitoba facts from the pinned provincial PDF (requires pdftotext)."""
from hashlib import sha256
import json
from pathlib import Path
import re
import subprocess
import sys
import unicodedata

ROOT = Path(__file__).resolve().parents[1]
URL = "https://www.gov.mb.ca/nrnd/forest/pubs/forest_lands/cdgnm.pdf"
SHA = "9d95f824b6e39d7ec3513456a59532ae0c9fcae8fd2759cc36850f34a520e6e3"

# Explicit name changes transcribed from each cited entry. Year precision matters.
CHANGES = {
    "Bede": [("Shilson", "1897"), ("Ruth", "1908"), ("Bede", "1925")],
    "Bénard": [("Beaudryville", "1908"), ("Bénard", "1912")],
    "Birchview": [("Oatseed", "1936"), ("Birchview", "1947")],
    "Crescent": [("Sinclair", "1893"), ("Crescent", "1905")],
    "Delta Beach": [("Delta Station", "1914"), ("Delta Beach", "1958")],
    "Howard": [("Valley River", "1896"), ("Howard", "1898")],
    "Keyes": [("Midway", "1893"), ("Keyes", "1900")],
    "Lyonshall": [("Ninga", "1884"), ("Lyonshall", "1889")],
    "Netley": [("Netley Lake", "1890"), ("Netley", "1949")],
    "Rembrandt": [("Broadlight", "1910"), ("Rembrandt", "1911")],
    "Royal": [("Delorme", "1880"), ("Naas", "1882"), ("Royal", "1883")],
    "Shadeland": [("Alexandria", "1877"), ("Shadeland", "1885")],
    "Silver Bay": [("Moose Horn Bay", "1904"), ("Silver Bay", "1913")],
    "Spring Well": [("Taras", "1930"), ("Spring Well", "1931")],
    "Ste. Elizabeth": [("Jérôme", "1900"), ("Ste. Elizabeth", "1904")],
    "Tummel": [("Tumbell", "1886"), ("Tummel", "1922")],
    "Two Rivers": [("Souris Mouth", "1880"), ("Two Rivers", "1883")],
}
ENTRY = re.compile(
    r"^([A-Z][\w.’' -]{1,45}) \((\d\d [A-Z]/\d{1,2})\) ([^.]{1,90})\. "
    r"(?:The |A former )?Post Office (?:which )?(?:was )?opened in (\d{4})(.{0,150}?)closed in (\d{4})"
)
COMPLEX = re.compile(
    r"re-?open|renam|changed|closed again|opened as |transferred|contradict|re-established|"
    r"originally|spelling|opened under|alternate|variant|formerly|name of the Post Office|"
    r"replaced|different|later known|re-named|temporar|discontinued|moved from|also known|"
    r"previously|closing date|error|postal guide.*listed", re.I)


def extract(text):
    rows = []
    for page, body in enumerate(text.split("\f"), 1):
        for entry in re.split(r'(?m)(?=^[A-Z][^()\n]{0,55} \([0-9]{2} [A-Z]/)', body):
            entry = ' '.join(entry.split())
            match = ENTRY.match(entry)
            if not match:
                continue
            place, sheet, location, start, middle, end = match.groups()
            changes = CHANGES.get(place)
            if changes:
                if changes[0][1] != start or any(n not in entry or y not in entry for n, y in changes):
                    raise ValueError("Check name changes for " + place)
            elif (COMPLEX.search(entry) or re.search(r" as |became|under the name", middle, re.I)
                  or start >= end):
                continue
            # Retain a nearby reference place only for clear compass directions.
            near = re.search(r"(?i)\b(north|south|east|west|northwest|northeast|southwest|southeast) of ([A-Z][\w’'-]*(?: [\w’'-]+){0,3})$", location)
            hint = near[1].capitalize() + " of " + near[2] if near else ""
            rows.append([place, sheet, page, hint, changes or [(place, start)], end])
    if not CHANGES.keys() <= {row[0] for row in rows}:
        raise ValueError("Missing a reviewed name change")
    return rows


def offices():
    for place, sheet, page, hint, names, end in json.loads((ROOT/'sources/manitoba.json').read_text()):
        plain = unicodedata.normalize('NFKD', place).encode('ascii', 'ignore').decode().lower()
        slug = re.sub('[^a-z0-9]+', '-', plain).strip('-')
        yield dict(id='mb-'+slug, region='Manitoba', place=place,
                   location=(hint+' · ' if hint else '')+'Map sheet '+sheet,
                   names=[{'name': n, 'from': year} for n, year in names], closed=end,
                   source=f'{URL}#page={page}', sourceLabel=f'Geographical Names of Manitoba · PDF p. {page}')


if __name__ == '__main__':
    pdf = Path(sys.argv[1])
    if sha256(pdf.read_bytes()).hexdigest() != SHA:
        raise SystemExit("Different PDF edition. Review the extraction and page references first.")
    text = subprocess.check_output(['pdftotext', '-layout', str(pdf), '-']).decode()
    rows = extract(text)
    (ROOT/'sources/manitoba.json').write_text('[\n  '+',\n  '.join(json.dumps(row, ensure_ascii=False) for row in rows)+'\n]\n')
    print(len(rows), "Manitoba entries")
