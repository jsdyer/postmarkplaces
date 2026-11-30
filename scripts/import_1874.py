"""Extract factual records from the 1874 Post Office Department directory."""
import argparse
from collections import Counter
from hashlib import sha256
from html.parser import HTMLParser
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
SOURCE = "https://www.gutenberg.org/files/60516/60516-h/60516-h.htm"
PAGE_SOURCE = "https://mirrors.xmission.com/gutenberg/6/0/5/1/60516/60516-h/60516-h.htm"
PROVINCES = {"O": "ON", "Q": "QC", "NS": "NS", "NB": "NB", "PEI": "PE", "BC": "BC", "M": "MB"}


class DirectoryParser(HTMLParser):
    def __init__(self):
        super().__init__()
        self.section = ""
        self.table = ""
        self.page = 0
        self.row = []
        self.cell = None
        self.money_order = False
        self.records = {"offices": [], "closures": [], "renames": []}

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        identifier = attrs.get("id", "")
        if identifier.startswith("Page_"):
            self.page = int(identifier.split("_")[1])
        if tag == "h2":
            self.section = {"POST_OFFICES": "offices", "CLOSED": "closures",
                            "NAME_CHANGES": "renames"}.get(identifier, "")
        if tag == "table":
            self.table = self.section
        if not self.table:
            return
        if tag == "tr":
            self.row = []
            self.money_order = False
        elif tag == "td":
            self.cell = []
        elif tag == "i" and self.cell is not None and not self.row:
            self.money_order = True

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if not self.table:
            return
        if tag == "td" and self.cell is not None:
            text = re.sub(r"\[\d+\]", "", "".join(self.cell))
            self.row.append(" ".join(text.split()))
            self.cell = None
        elif tag == "tr" and self.row:
            if self.table == "offices":
                name, place, county, region, postmaster = self.row
                row = [name.lstrip("* ").strip(), place, county, self.province(region), postmaster,
                       self.page, self.money_order, "*" in name]
            else:
                name, county, region, detail = self.row
                row = [name, county, self.province(region), detail, self.page]
            self.records[self.table].append(row)
        elif tag == "table":
            self.table = ""
            self.section = ""

    @staticmethod
    def province(value):
        return PROVINCES[value.replace(" ", "")]


def extract(path):
    raw = path.read_bytes()
    parser = DirectoryParser()
    parser.feed(raw.decode("utf-8-sig"))
    records = parser.records
    counts = Counter(r[3] for r in records["offices"])
    expected = {"ON": 1965, "QC": 920, "NS": 849, "NB": 621, "PE": 180, "BC": 45, "MB": 34}
    if counts != expected or not records["closures"] or not records["renames"]:
        raise ValueError(f"Edition has an unexpected structure or coverage: {counts}")
    return {"edition": "1874-07-01", "source": SOURCE, "pageSource": PAGE_SOURCE, "sourceSha256": sha256(raw).hexdigest(), **records}


if __name__ == "__main__":
    cli = argparse.ArgumentParser(description=__doc__)
    cli.add_argument("html", type=Path, help="Gutenberg ebook 60516 HTML, downloaded from Gutenberg or a mirror")
    cli.add_argument("--output", type=Path, default=ROOT / "web/postal-directory-1874/edition.json")
    args = cli.parse_args()
    data = extract(args.html)
    args.output.write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    print({key: len(data[key]) for key in ("offices", "closures", "renames")})
