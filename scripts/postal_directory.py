"""Generate the national edition and its province and changes pages."""
from html import escape
import json
from collections import Counter

from import_1874 import PAGE_SOURCE, SOURCE
from money import render_money
from shared_names import render_shared_names

LAC_GUIDE = "https://www.canada.ca/en/library-archives/collection/research-help/postal-heritage/post-offices-postmasters.html"
LAC_SEARCH = "https://recherche-collection-search.bac-lac.gc.ca/eng/home/searchadvanced?DataSource=Archives%7CPosOffPosMas"
PATH = "postal-directory-1874/"
REGIONS = {
    "BC": ("british-columbia", "British Columbia", "Langley"),
    "MB": ("manitoba", "Manitoba", "Fort Garry"),
    "NB": ("new-brunswick", "New Brunswick", "Kingston"),
    "NS": ("nova-scotia", "Nova Scotia", "Dartmouth"),
    "ON": ("ontario", "Ontario", "Ottawa"),
    "PE": ("prince-edward-island", "Prince Edward Island", "Charlottetown"),
    "QC": ("quebec", "Québec", "Montreal"),
}
HEADINGS = ("Office", "Township or parish", "Electoral district", "Province", "Postmaster", "Services marked", "Source page")


def source_link(page):
    return f'<a href="{PAGE_SOURCE}#Page_{page}" aria-label="Source page {page}">{page}</a>'


def row_html(row):
    name, place, district, province, master, page, money, savings = row
    services = ", ".join(s for s, present in (("Money orders", money), ("Savings bank", savings)) if present)
    fields = (name, place, district, province, master, services)
    return "<tr>" + "".join("<td>" + escape(field or "—") + "</td>" for field in fields) + f"<td>{source_link(page)}</td></tr>"


def table(headers, rows, identity=""):
    return (f'<div class="tablewrap" tabindex="0" role="region" aria-label="Directory rows"><table><thead><tr>'
            + "".join(f"<th>{h}</th>" for h in headers) + f'</tr></thead><tbody {identity}>'
            + "".join(rows) + "</tbody></table></div>")


def render_1874(stage, render):
    data = json.loads((stage / PATH / "edition.json").read_text(encoding="utf-8"))
    catalog = data["offices"]
    counts = Counter(row[3] for row in catalog)
    sample = {region: next(row for row in catalog if row[3] == region and row[0] == example)
              for region, (_, _, example) in REGIONS.items()}
    archive = f"""<h2>Follow the record into the archive</h2><p>The 1874 book records who held an office on 1 July. To investigate an opening, closure or appointment, enter the printed office spelling or postmaster in Library and Archives Canada’s Post Offices and Postmasters collection. Add the electoral district to distinguish names such as Kingston in Ontario and New Brunswick.</p>
<p>The archive uses historical place names. Its guide gives Fort Norman for present-day Tulita and Crane Island for Isle-aux-Grues. For present-day Nunavut, consult the Northwest Territories entries in the archive.</p>
<p><a href="{LAC_SEARCH}">Open the Post Offices and Postmasters search, 1851–1981</a> · <a href="{LAC_GUIDE}">Read Library and Archives Canada’s search tips</a></p>"""
    credit = (f'Canada Post Office Department, <a href="{SOURCE}#POST_OFFICES">List of Post Offices in Canada, '
              '1 July 1874</a>. Digital edition from Project Gutenberg. Source-page links open its XMission mirror.')

    render_money(render, catalog, REGIONS, PATH, credit)
    render_shared_names(render, catalog, REGIONS, data["pageSource"], PATH, credit)

    for region in ("", *REGIONS):
        rows = [row for row in catalog if not region or row[3] == region]
        if region:
            slug, label, example = REGIONS[region]
            selected = sample[region]
            path = PATH + slug + "/"
            title = label + " post offices and postmasters in 1874"
            description = (f"The 1 July 1874 directory lists {len(rows):,} offices in {label}. "
                           f"At {example}, it names {selected[4]} as postmaster in the district of {selected[2]}.")
            preview = [selected, *[row for row in rows if row != selected][:11]]
        else:
            path = PATH
            title = "Canadian post offices and postmasters in 1874"
            description = (f"Search {len(rows):,} post offices across seven provinces as recorded on 1 July 1874. "
                           "Find a postmaster, an old township or an electoral district and open the printed page.")
            preview = list(sample.values())

        def body(rel):
            base = rel + PATH
            links = " · ".join(f'<a href="{base}{slug}/">{label} ({counts[code]:,})</a>'
                               for code, (slug, label, _) in REGIONS.items() if code != region)
            if region:
                links = f'<a href="{base}">All seven provinces</a> · ' + links
            first = f'<section><h2>Find an office</h2><details class="province-links"><summary>Browse by province</summary><p>{links}</p></details>'
            lookup = f"""<div id="directory-tools" class="controls" hidden><label>Office, postmaster or district<input id="office-query" type="search" placeholder="Try a town or family name" autocomplete="off"></label>
<label>Marked service<select id="office-service"><option value="">Any service</option><option value="money">Money orders</option><option value="savings">Savings bank</option></select></label></div>
<p id="office-count" role="status">{len(preview)} examples from the directory. Each page number opens the digitized book.</p>"""
            details = f"""<p id="office-pages" hidden><button type="button" id="previous">Previous</button> <button type="button" id="next">Next</button></p>
<p><a href="{base}money-orders/">Price a money order at 1876 rates</a> · <a href="{base}shared-names/">Compare offices that share a printed name</a>.</p>
<p>W. O. means way office. Money-order and savings-bank labels follow the type and symbols in the book. A dash marks a blank or unmarked field.</p>
<p><a href="{base}changes/">See the 17 reported closures and 34 name changes, 1873–1874</a> · <a href="{base}edition.json" download>Download the searchable edition (JSON)</a></p>
</section><section>{archive}</section><script defer src="{base}directory.js" data-region="{region}" data-file="{base}edition.json"></script>"""
            return first + lookup + table(HEADINGS, (row_html(row) for row in preview), 'id="office-rows"') + details

        render(path, title, description, body, credit)

    def changes(rel):
        def change_row(row):
            name, district, region, detail, page = row
            fields = (name, district, region, detail)
            return '<tr>' + ''.join(f"<td>{escape(cell)}</td>" for cell in fields) + f'<td>{source_link(page)}</td></tr>'
        return (f'<section><h2>Offices recorded as closed</h2><p>The department lists offices closed and still closed at the end of the reporting interval, from 1 July 1873 to 1 July 1874.</p>'
                + table(("Office","Electoral district","Province","Date of closing","Source page"), map(change_row, data["closures"]))
                + '</section><section><h2>Former and new office names</h2><p>The book gives the reporting interval for these changes. Individual effective dates are absent.</p>'
                + table(("Earlier name","Electoral district","Province","New name","Source page"), map(change_row, data["renames"]))
                + f'<p><a href="{rel}{PATH}">Search offices in the July 1874 directory</a></p></section><section>{archive}</section>')
    render(PATH + "changes/", "Canadian post-office closures and name changes, 1873–1874",
           "Look up 17 dated closures and 34 changes of name in the 1874 Post Office Department appendices, including Etobicoke’s change to Lambton Mills.", changes, credit)
