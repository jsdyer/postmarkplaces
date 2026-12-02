"""Draw repeated printed names as province and electoral-district branches."""
from collections import defaultdict
from html import escape
import re
import unicodedata
from urllib.parse import urlencode


def name_key(name):
    letters = unicodedata.normalize("NFKD", name.casefold()).encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]+", "-", letters).strip("-")


def repeated_groups(offices):
    by_name = defaultdict(list)
    for row in offices:
        by_name[row[0].casefold()].append(row)
    groups = {}
    for name, rows in sorted(by_name.items()):
        if len(rows) < 2:
            continue
        # Names that differ in punctuation still describe separate printed groups.
        stem = name_key(name)
        key = stem
        suffix = 2
        while key in groups:
            key = f"{stem}-{suffix}"
            suffix += 1
        groups[key] = rows
    return groups


def office_slip(row, source):
    _, place, district, _, master, page, _, _ = row
    return (f'<li class="case-slip"><div><span class="slip-heading">{escape(district) or "District unprinted"}</span>'
            + (f'<span>{escape(place)} · township or parish</span>' if place else '')
            + f'<span>{escape(master) or "Name unprinted"} · postmaster</span></div>'
            + f'<a href="{escape(source, quote=True)}#Page_{page}" aria-label="Open printed page {page} for {escape(row[0], quote=True)}'
              f' in {escape(district, quote=True)}">p. {page}</a></li>')


def branch_chart(key, rows, regions, source, directory_path, default):
    provinces = defaultdict(list)
    for row in rows:
        provinces[row[3]].append(row)
    branches = []
    for code, entries in sorted(provinces.items(), key=lambda pair: regions[pair[0]][1]):
        label = regions[code][1]
        slips = "".join(office_slip(row, source) for row in sorted(entries, key=lambda row: (row[2], row[1], row[4])))
        branches.append(f'<li class="case-lane" data-province="{code}"><div class="case-province">'
                        f'<span>{code}</span><b>{escape(label)}</b></div><ul class="case-slips">{slips}</ul></li>')
    name = rows[0][0]
    link = directory_path + "?" + urlencode({"office": name})
    province_count = len(provinces)
    return (f'<article class="name-case" id="{key}" aria-labelledby="name-{key}"'
            + (' data-default' if key == default else '') + '>'
            + f'<div class="case-face"><div class="case-root"><span>Office name</span><h2 id="name-{key}">{escape(name)}</h2>'
            + f'<strong>{len(rows)} entries</strong></div><ul class="case-lanes">{"".join(branches)}</ul></div>'
            + f'<div class="case-foot"><span>{province_count} {"province" if province_count == 1 else "provinces"} in the directory</span>'
            + f'<a href="{escape(link, quote=True)}">Search the directory for this name</a></div></article>')


def render_shared_names(render, offices, regions, source, directory, credit):
    groups = repeated_groups(offices)
    default = 'kingston' if 'kingston' in groups else next(iter(groups), None)
    if not default:
        return
    total = sum(len(rows) for rows in groups.values())
    options = "".join(f'<option value="{key}"{" selected" if key == default else ""}>{escape(rows[0][0])} ({len(rows)})</option>'
                      for key, rows in groups.items())
    index = "".join(f'<li><a href="#{key}">{escape(rows[0][0])}</a></li>' for key, rows in groups.items())
    examples = " · ".join(f'<a href="#{key}">{escape(groups[key][0][0])}</a>'
                          for key in ("kingston", "springfield", "little-river-w-o") if key in groups)

    def body(rel):
        base = rel + directory
        charts = "".join(branch_chart(key, rows, regions, source, base, default) for key, rows in groups.items())
        return (f'<div class="case-controls" id="case-controls" hidden><label>Printed office name<select id="case-picker">{options}</select></label>'
                '<label>Province clue<select id="province-clue"><option value="">All listed provinces</option></select></label>'
                '<span id="case-status" role="status"></span></div>'
                f'<p class="case-examples">Try {examples}.</p>'
                '<div class="sorting-case" aria-label="Office names grouped by province and electoral district">'
                '<div class="case-lid"><span>Post office directory</span><time datetime="1874-07-01">1 July 1874</time></div>'
                f'{charts}</div><details class="case-index"><summary>Browse all {len(groups)} repeated names</summary><ul>{index}</ul></details>'
                f'<section><h2>Reading an address on an envelope</h2><p>Follow the office name to its province, then compare the printed electoral district and postmaster. '
                'Kingston appears in two New Brunswick districts. A provincial clue alone still leaves two possibilities.</p>'
                f'<p>The directory has {len(offices):,} entries. {total:,} share a printed office name with another entry. '
                'The grouping keeps spellings, punctuation and qualifiers such as W. O. (way office). Similar spellings can have separate entries. '
                'The branches follow the book’s fields. Its July listing gives no delivery route or opening date.</p>'
                f'<p><a href="{base}">Search all office names and postmasters</a> · <a href="{base}changes/">Check names changed in 1873–1874</a></p></section>'
                f'<script src="{base}shared-names.js" defer></script>')

    render(directory + 'shared-names/', 'Canadian post offices with the same name in 1874',
           f'Compare {len(groups)} repeated names in the 1 July 1874 postal directory. Follow each office to its province, electoral district, postmaster and printed page.',
           body, credit, stylesheet=directory + "shared-names.css")
