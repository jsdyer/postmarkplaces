"""Build the postal office directory and name timelines from the reviewed edition."""
from collections import defaultdict
from datetime import date, timedelta
from html import escape
import json
import re
from urllib.parse import urlencode
from reopenings import render_reopenings, links as reopening_links
from postal_directory import render_1874, PATH as DIRECTORY_1874
from xml.etree import ElementTree as ET

BASE = "https://coolcode.ca/postmarkplaces/"
LAC = "https://www.canada.ca/en/library-archives/collection/research-help/postal-heritage/post-offices-postmasters.html"

# Reviewed against the 2026-12-18 RG3-D-3 extract. Keys on the left belong to
# the regional timelines. Links use public IdNumber, never the internal IsnIdNumber
# in a PSFDS03 reference. A timeline can span multiple national records.
ARCHIVE_CARDS = {
    "station-innes": (
        "The earlier Langley Prairie card dates the change to Murrayville to May 16, 1911.",
        [(20374, "Langley Prairie"), (6734, "Murrayville")]),
    "station-prairie": (
        "This Langley Prairie card begins on the day the other office became Murrayville. "
        "The subsequent name on this card is Langley.",
        [(4224, "Langley Prairie"), (28023, "Langley")]),
    "station-fort": (
        "The regional timeline moves directly to Fort Langley in 1912. The national cards "
        "give Langley Fort on July 1, 1912 and Fort Langley on July 1, 1925.",
        [(28022, "Langley"), (28024, "Langley Fort"), (17140, "Fort Langley")]),
    "pelly-fort-selkirk": (
        "The postal history tables used in this timeline give September 21, 1937. "
        "Both national cards place the name change on September 21, 1939. "
        "Check both sources before dating a postmark from the intervening years.",
        [(22893, "Pelly"), (23192, "Fort Selkirk")]),
    "oneills": (
        "The New Brunswick history cites PSFDS03-18128. Its national card is filed under "
        "O’Neil in Westmorland and gives January 1, 1887 and February 29, 1932. "
        "The local account used in this timeline gives only the opening month and closing year.",
        [(25212, "O’Neil")]),
    "cow-bay-port-morien": (
        "The Cape Breton card puts the opening before July 1, 1868 and names Port Morien "
        "as the subsequent office. The 1874 directory supplies a separate observation.",
        [(26085, "Cow Bay")]),
}


def compare_cards(office, rel):
    if office["id"] not in ARCHIVE_CARDS:
        return ""
    note, entries = ARCHIVE_CARDS[office["id"]]
    links = [a(f"{name} · {number}", f"{rel}archive/#office={number}") for number, name in entries]
    return ('<section><h2>Compare the national index</h2><p>' + escape(note)
            + '</p><p>Library and Archives Canada · RG3-D-3 · December 18, 2026</p>'
            + item_list(links) + '</section>')


def slug(text):
    return re.sub(r"[^a-z0-9]+", "-", text.lower()).strip("-")


def a(label, href):
    return f'<a href="{escape(href, quote=True)}">{escape(label)}</a>'


def name_of(office):
    return " → ".join(row["name"] for row in office["names"])


def start_date(office, row):
    return row["from"] or ("By " + office["documentedBy"] if office.get("documentedBy") else "Before " + office["before"][:4])


def events(office):
    timeline = {}
    for i, row in enumerate(office["names"]):
        verb = "Renamed " if i else ("Recorded as " if office.get("documentedBy") else "Opened as ")
        timeline[start_date(office, row)] = verb + row["name"] + "."
    if office.get("closed"):
        timeline[office["closed"]] = "Office closed."
    timeline.update(office.get("events", []))
    return timeline


def office_index(office):
    return "records/offices/" + office["id"] + "/"


def report(office):
    label = "Halifax heritage report, PDF page 23" if office["region"] == "Dartmouth, NS" else "Township of Langley heritage report, printed page 64"
    return a(office.get("sourceLabel", label), office["source"])


def item_list(items):
    return '<ul class="record-list">' + "".join("<li>" + s + "</li>" for s in items) + "</ul>"


def write_records(stage):
    edition = json.loads((stage / "data/edition.json").read_text())
    offices = sorted(edition["offices"], key=lambda o: name_of(o).casefold())
    areas, names = defaultdict(list), defaultdict(list)
    pages = {}
    for office in offices:
        if not re.fullmatch(r"[a-z0-9]+(?:-[a-z0-9]+)*", office["id"]):
            raise ValueError("Invalid office ID")
        areas[office["region"]].append(office)
        for index, row in enumerate(office["names"]):
            names[row["name"]].append((office, index))
    shared = {n: v for n, v in names.items() if len({o["id"] for o, _ in v}) > 1}

    def render(path, title, summary, body, footer=None, stylesheet=None, intro=None):
        if path in pages:
            raise ValueError("Duplicate office directory URL: " + path)
        pages[path] = title
        rel = "../" * path.count("/")
        files = stage / path
        files.mkdir(parents=True, exist_ok=True)
        url = BASE + path
        if footer is None:
            footer = (f'Local heritage PDFs checked {escape(edition["retrieved"][:10])} · '
                      + a("Download the postal history data (JSON)", rel+"data/edition.json")
                      + " · " + a("Search Library and Archives Canada", LAC))
        extra_style = f'<link rel="stylesheet" href="{rel}{stylesheet}">' if stylesheet else ""
        content = f'''<!doctype html><html lang="en-CA"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1">
<title>{escape(title)} · Postmark Places</title><meta name="description" content="{escape(summary, quote=True)}"><link rel="canonical" href="{url}">
<link rel="icon" type="image/svg+xml" href="{rel}stamp.svg"><meta name="theme-color" content="#142e50"><link rel="stylesheet" href="{rel}style.css?v=dates">{extra_style}<script defer src="/assets/tool-metrics.js" referrerpolicy="no-referrer"></script></head><body data-tool-id="postmarkplaces">
<a href="#main" class="skip">Skip to record</a><header>{a("CoolCode","https://coolcode.ca/")}{a("National index",rel+"archive/")}{a("Postmark finder",rel)}</header>
<main id="main" class="postal-record"><div class="mast"><p class="kicker">{a("Postal histories",rel+"records/")}</p><h1>{escape(title)}</h1><p class="intro">{escape(intro or summary)}</p></div>{body(rel)}</main>
<footer>{footer} · {a("Report a correction","https://coolcode.ca/report/?tool=postmarkplaces")}</footer></body></html>'''
        (files / "index.html").write_text(content, encoding="utf-8")

    def office_link(office, rel):
        return a(name_of(office), rel + office_index(office))

    def area_link(region, rel):
        return a(region + " postal timeline", rel + "records/areas/" + slug(region) + "/")

    def name_link(name, rel):
        return a("Trace the “" + name + "” postmark", rel + "records/names/" + slug(name) + "/")

    def office_body(o, rel):
        history = events(o)
        html = '<section class="office-timeline"><h2>Office history</h2>' + item_list(f'<strong>{escape(when)}</strong> · {escape(what)}' for when, what in history.items())
        finder = a("Open this office in the postmark finder", rel + "?" + urlencode({"office":o["id"]}))
        if not o.get("closed"):
            html += "<p>This source gives no closure date.</p>"
        html += '<p class="record-action">' + finder + '</p>'
        if o.get("location"):
            html += '<p>'+escape(o["location"])+'</p>'
            if o.get("place"):
                html += ('<p>Look under '+escape(o["place"])+' in the provincial dictionary. '
                         'The place heading is the search name unless a separate postal name is given here. '
                         'Spellings on envelopes may vary. The source gives years. Exact days within those years are unknown.</p>')
            html += '<p>Provincial source edition added '+escape(edition["geographyReview"])+'.</p>'
        html += '<p>' + report(o) + '</p>'
        if o.get("note"):
            html += '<p>'+escape(o["note"])+'</p>' + item_list(a(label,url) for label,url in o["references"])
            html += '<p>Archival references reviewed '+escape(edition["archivalReview"])+'.</p>'
        html += '</section>' + compare_cards(o, rel) + '<section><h2>Follow this record</h2>'
        related = []
        related.extend(name_link(row["name"], rel) for row in o["names"] if row["name"] in shared)
        if o.get("closed"):
            label = "Same closure year" if len(o["closed"]) == 4 else "Closed on the same date"
            related.extend(label + " · " + office_link(other, rel) for other in areas[o["region"]]
                           if other["id"] != o["id"] and other.get("closed") == o["closed"])
        # Dated local openings give even single-name offices a route into other histories.
        first_date = o["names"][0]["from"]
        if first_date and len(first_date) == 10:
            dated = [(member["names"][0]["from"], member) for member in areas[o["region"]]
                     if member["id"] != o["id"] and len(member["names"][0]["from"] or "") == 10]
            before = [entry for entry in dated if entry[0] < first_date]
            after = [entry for entry in dated if entry[0] > first_date]
            for label, neighbours, nearest in (("Previous recorded opening", before, max), ("Next recorded opening", after, min)):
                if neighbours:
                    when = nearest(day for day, _ in neighbours)
                    related.extend(f"{label} in this area · {escape(when)} · " + office_link(member, rel)
                                   for day, member in neighbours if day == when)
        related.append(area_link(o["region"], rel))
        if o["id"] == "dartmouth":
            related.append(a("Look up Dartmouth’s 1874 postmaster and electoral district",
                             rel + DIRECTORY_1874 + "nova-scotia/?office=Dartmouth"))
        if any(row["name"] == "Langley" for row in o["names"]):
            related.append(a("See the Langley office listed in 1874",
                             rel + DIRECTORY_1874 + "british-columbia/?office=Langley"))
        if o["id"] == "aldergrove":
            related.append(a("See enrolment at Aldergrove’s school in Schoolhouse Ledger","https://coolcode.ca/schoolhouseledger/schools/aldergrove/"))
        if o["id"] == "dartmouth":
            related.append(a("See later aerial views near Dartmouth’s ferry landing in Halifax Time Lens","https://coolcode.ca/halifaxtimelens/records/dartmouth-ferry-landing/"))
        return html + item_list(related) + "</section>"

    for o in offices:
        initial = o["names"][0]
        start = start_date(o, initial)
        desc = f'{o["region"]}. Recorded as {initial["name"]} {start[0].lower() + start[1:] if not initial["from"] else "from " + start}.'
        if len(o["names"]) > 1:
            for change in o["names"][1:]:
                prep = "in" if len(change["from"]) < 10 else "on"
                desc += f' Renamed {change["name"]} {prep} {change["from"]}.'
        if o.get("closed"):
            desc += f' Its recorded closure was {o["closed"]}.'
        render(office_index(o), name_of(o) + " post office", desc, lambda rel: office_body(o, rel), intro=o["region"])

    for name, entries in sorted(shared.items()):
        def handovers(rel):
            rows = []
            names_ending, names_starting = set(), set()
            for o, i in sorted(entries, key=lambda v: v[0]["names"][v[1]]["from"] or ""):
                row = o["names"][i]
                end = o["names"][i+1]["from"] if i+1 < len(o["names"]) else o.get("closed")
                if row["from"]:
                    names_starting.add(row["from"])
                if end:
                    names_ending.add(end)
                bound = "until " + end if end else "no later change documented"
                rows.append(f'<tr><th scope="row">{office_link(o,rel)}</th><td>{escape(start_date(o,row))}</td><td>{escape(bound)}</td></tr>')
            switches = []
            for day in sorted(names_starting & names_ending):
                if len(day) == 10:
                    previous = (date.fromisoformat(day) - timedelta(days=1)).isoformat()
                    for sample in [previous, day]:
                        switches.append(a("Match an envelope dated " + sample,
                                          rel + "?" + urlencode({"name": name, "date": sample})))
            return ('<section><h2>When each office used the name</h2><div class="tablewrap"><table><thead><tr><th>Office history</th><th>From</th><th>Next change</th></tr></thead><tbody>'
                    + "".join(rows) + '</tbody></table></div><p>The new name applies on the recorded change date. An open end means the excerpt gives no later event.</p><p>'
                    + report(entries[0][0]) + '</p></section><section><h2>Match the date on an envelope</h2><p>'
                    + a("Find this postmark across all dates",rel + "?" + urlencode({"name": name}))
                    + ' · ' + a("Search this name in the national index", rel + "archive/#" + urlencode({"mode": "offices", "q": name})) + '</p>'
                    + (item_list(switches) if switches else '') + '</section>')
        render("records/names/" + slug(name) + "/", name + " on Canadian postmarks",
               f"{len(entries)} documented office histories use the name {name}. Compare when each used it and follow the individual office records.", handovers)

    def manitoba_chart(rel, members):
        first = min(int(o["names"][0]["from"]) for o in members)
        last = max(int(o["closed"]) for o in members)
        width = last - first + 1
        groups = defaultdict(list)
        for o in sorted(members, key=lambda row: row["place"].casefold()):
            groups[o["place"][0].upper()].append(o)
        jumps = " ".join(a(letter, "#mb-"+letter) for letter in groups)
        html = ('<section><h2>When each office operated</h2>'
                '<p>Each bar spans the reported opening and closing years on the same scale. '
                'The exact days are unknown. Select a history for earlier names, its map sheet and the source page.</p>'
                '<p>This selection comes from <cite>Geographical Names of Manitoba</cite>. '
                'The dictionary heading identifies the place. A postal marking may use another spelling. '
                'Coverage is partial and excludes many complicated histories.</p><p>'
                + a("Try the 1925 change from Ruth to Bede", rel+"?name=Ruth&date=1925-06-01")
                + " · " + a("Look up Manitoba postmasters in 1874", rel+DIRECTORY_1874+"manitoba/")
                + '</p><nav class="letters" aria-label="Jump to dictionary heading">'+jumps+'</nav></section>')
        for letter, rows in groups.items():
            html += f'<section id="mb-{letter}"><h2>{letter}</h2><div class="span-axis"><span>{first}</span><span>{last}</span></div><ul class="office-spans">'
            for o in rows:
                begin, end = int(o["names"][0]["from"]), int(o["closed"])
                left, size = 100*(begin-first)/width, 100*(end-begin+1)/width
                html += ('<li><div>'+office_link(o,rel)+f' · {begin}–{end}<small>'+escape(o["location"])+'</small></div>'
                         f'<div class="span-track" aria-hidden="true"><i style="margin-left:{left:.3f}%;width:{size:.3f}%"></i></div></li>')
            html += '</ul><a href="#main">Back to the alphabet</a></section>'
        return html

    for region, members in sorted(areas.items()):
        def chronology(rel):
            if region == "Manitoba":
                return manitoba_chart(rel, members)
            lines = sorted((date, o["id"], what, o) for o in members for date, what in events(o).items())
            lines.sort(key=lambda line: line[0].removeprefix("Before ").removeprefix("By ") + ("!" if line[0].startswith("Before ") else ""))
            return ('<section><h2>Documented changes</h2>' + item_list(f'<strong>{escape(d)}</strong> · {escape(w)} {office_link(o,rel)}' for d, _, w, o in lines)
                    + ('<p>' + report(members[0]) + '</p>' if len({o["source"] for o in members}) == 1 else '<p>Each office history links to its provincial source.</p>') + '</section>')
        render("records/areas/" + slug(region) + "/", "Manitoba post offices by opening and closing year" if region == "Manitoba" else region + " postal timeline",
               f"Follow the dates and places in {len(members)} documented post-office {'history' if len(members)==1 else 'histories'} from {region}.", chronology)

    reopenings = render_reopenings(stage, render)

    def directory(rel):
        return ('<section><h2>National index</h2><p>'
                + a("Browse Canada’s post office records", rel+"archive/") + ' · '
                + a("Search postmasters", rel+"archive/#mode=people") + ' · '
                + a("Map openings by decade", rel+"archive/#mode=map")
                + '</p><p>The timelines below follow selected histories. Open the national index to compare names, dates and districts across Canada.</p></section>'
                + '<section id="reopenings"><h2>Post offices that reopened</h2><p>Check a postmark against two periods on the same card.</p><p>'
                + reopening_links(reopenings, rel) + '</p></section>'
                + '<section><h2>Western postal histories</h2><p>' + a("Compare 292 Manitoba offices by year",rel+"records/areas/manitoba/") + " · " + a("Five more BC offices",rel+"records/areas/other-bc-offices/") + '</p></section><section><h2>Archival office cards</h2><p>' + a("Compare three Atlantic and Yukon office histories",rel+"records/archival-office-cards/") + '</p></section><section><h2>Canada in 1874</h2><p>'
                + a("Search all seven provinces in the July postal directory", rel + DIRECTORY_1874)
                + " · " + a("Price a money order at 1876 rates", rel + DIRECTORY_1874 + "money-orders/")
                + " · " + a("Sort offices with the same printed name", rel + DIRECTORY_1874 + "shared-names/")
                + '</p></section><section><h2>When a name changed hands</h2>' + item_list(name_link(n, rel) for n in sorted(shared))
                + '</section><section><h2>Office histories by area</h2>' + "".join('<h3>' + area_link(region, rel) + '</h3>' + (a('Browse all Manitoba offices by letter and year',rel+'records/areas/manitoba/') if region == 'Manitoba' else item_list(office_link(o,rel) for o in members))
                for region, members in sorted(areas.items())) + '</section>')
    historical = [o for o in offices if o.get("references")]
    def archival(rel):
        body = '<section><h2>Three records and their evidence</h2>'
        for office in historical:
            body += '<h3>'+office_link(office,rel)+'</h3><p>'+escape(office["region"])+'. '+escape(office["note"])+'</p>'
        body += ('</section><section><h2>Match a name around a change</h2><p>'
                 'The finder uses 1937 for Pelly. The '
                 + a("Fort Selkirk card in the national index", rel+"archive/#office=23192")
                 + ' gives 1939. Keep both dates in mind.</p><ul>')
        for name,day in [('Pelly','1937-09-20'),('Fort Selkirk','1937-09-21'),('Cow Bay','1894-06-30'),('Port Morien','1894-07-01')]:
            body += '<li>'+a(name+' · '+day,rel+'?'+urlencode({'name':name,'date':day}))+'</li>'
        return body+'</ul><p>'+a('Read the national archive’s guide to historical names and electoral districts',LAC)+'</p></section>'
    render("records/archival-office-cards/","Post-office cards from Atlantic Canada and Yukon Territory",
           "Trace Pelly to Fort Selkirk, Cow Bay to Port Morien and the opening and closure of O’Neill’s, with dates and references for each office.",archival)
    render("records/", "Canadian post-office histories", "Look up an office, follow a reused postmark name or read postal timelines from British Columbia, Manitoba, Atlantic Canada and Yukon Territory.", directory)
    render_1874(stage, render)
    if (stage / "archive/index.html").is_file():
        pages["archive/"] = "National index"
    if (stage / "saskatoon/index.html").is_file():
        pages["saskatoon/"] = "Saskatoon and Nutana"
    root = ET.Element("urlset", xmlns="http://www.sitemaps.org/schemas/sitemap/0.9")
    for path in sorted(pages):
        ET.SubElement(ET.SubElement(root,"url"), "loc").text = BASE + path
    ET.ElementTree(root).write(stage / "sitemap.xml", encoding="utf-8", xml_declaration=True)
    return len(pages)
