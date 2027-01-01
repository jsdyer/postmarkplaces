import json
from pathlib import Path
import shutil
import sys
import tempfile
import unittest
from xml.etree import ElementTree
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "scripts"))
from build import ROOT, build, metadata
from shared_names import repeated_groups


class BuildTests(unittest.TestCase):
    def setUp(self):
        self.temporary = tempfile.TemporaryDirectory()
        self.addCleanup(self.temporary.cleanup)
        self.root = Path(self.temporary.name)
        shutil.copytree(ROOT / "web", self.root / "web")
        shutil.copyfile(ROOT / "tool.json", self.root / "tool.json")
        shutil.copyfile(ROOT / "README.md", self.root / "README.md")

    def edit(self, **changes):
        tool = json.loads((self.root / "tool.json").read_text())
        tool.update(changes)
        (self.root / "tool.json").write_text(json.dumps(tool))

    def test_build_is_scoped_to_web_and_escapes_metadata(self):
        (self.root / "private.txt").write_text("must not publish")
        self.edit(title='<img src=x onerror="bad()">')
        build(self.root)
        page = (self.root / "dist/index.html").read_text()
        self.assertIn('&lt;img', page)
        self.assertNotIn('<img', page)
        self.assertNotIn('{{', page)
        self.assertIn('href="./style.css"', page)
        self.assertFalse((self.root / "dist/private.txt").exists())
        self.assertTrue((self.root / "dist/.nojekyll").exists())

    def test_sitemap_covers_offices_and_preserves_the_two_name_histories(self):
        build(self.root)
        site = self.root / "dist"
        import re
        for html in site.rglob("*.html"):
            icon = re.search(r'<link rel="icon" type="image/svg\+xml" href="([^"]+)"', html.read_text())
            self.assertIsNotNone(icon, html)
            self.assertEqual((html.parent / icon[1]).resolve(), site / "stamp.svg")
        self.assertTrue((site / "stamp.svg").is_file())
        office_ids = {o["id"] for o in json.loads((site / "data/edition.json").read_text())["offices"]}
        ns = "{http://www.sitemaps.org/schemas/sitemap/0.9}"
        pages = [e.text for e in ElementTree.parse(site / "sitemap.xml").iter(ns + "loc")]
        base = "https://coolcode.ca/postmarkplaces/"
        self.assertEqual(office_ids, {u.split("/")[-2] for u in pages if "/offices/" in u})
        self.assertEqual(len(set(pages)), len(pages))
        self.assertIn(base + 'saskatoon/', pages)
        saskatoon = (site / "saskatoon/index.html").read_text()
        for number in [11370, 20064, 20331, 11250, 4906]:
            self.assertIn(f'../archive/#office={number}', saskatoon)
        for url in pages:
            page = (site / url.removeprefix(base) / "index.html").read_text()
            self.assertIn(f'<link rel="canonical" href="{url}">', page)
        timeline = (site / "records/names/langley-prairie/index.html").read_text()
        self.assertIn("records/offices/station-innes/", timeline)
        self.assertIn("records/offices/station-prairie/", timeline)
        self.assertIn("date=1911-05-15", timeline)
        self.assertIn("date=1911-05-16", timeline)

    def test_reopenings_use_reviewed_cards_and_are_discoverable(self):
        build(self.root)
        site = self.root / "dist"
        paths = {
            "ns-meat-cove": (5045, "1964-01-28", "1965-02-15", "384", "Bay St. Lawrence"),
            "ns-hillsvale": (5225, "1890-05-01", "1898-05-01", "2,922", "Upper Rawdon"),
            "bc-murdale": (27829, "1935-05-02", "1937-09-18", "870", "Montney"),
            "bc-gold-bar": (28204, "1925-06-01", "1927-04-01", "669", "Hudson Hope"),
        }
        for directory in ("records", "archive"):
            page = (site / directory / "index.html").read_text()
            for slug in paths:
                self.assertIn(f'../records/reopenings/{slug}/', page)
        sitemap = (site / "sitemap.xml").read_text()
        self.assertEqual(sitemap.count("/records/reopenings/"), len(paths))
        for slug, (number, closed, reopened, gap, route) in paths.items():
            path = f"records/reopenings/{slug}/"
            self.assertIn(path, sitemap)
            page = (site / path / "index.html").read_text()
            for value in (f'archive/#office={number}', f'IdNumber={number}', closed, reopened,
                          f'{gap} days later', route, 'December 18, 2026'):
                self.assertIn(value, page)
            self.assertEqual(page.count("<time "), 4)
            self.assertNotIn("people-", page)

    def test_provincial_histories_rebuild_and_link_to_source_pages(self):
        from refresh import add_manitoba
        edition = json.loads((ROOT / "sources/records.json").read_text())
        add_manitoba(edition)
        actual = json.loads((ROOT / "web/data/edition.json").read_text())
        actual.pop("retrieved")
        self.assertEqual(edition, actual)
        self.assertEqual(edition["count"], 312)
        mb = [o for o in edition["offices"] if o["region"] == "Manitoba"]
        self.assertEqual(len(mb), 292)
        for office in mb:
            years = [n["from"] for n in office["names"]] + [office["closed"]]
            self.assertEqual(years, sorted(set(years)))
            self.assertRegex(office["source"], r"cdgnm[.]pdf#page=[0-9]+$")
        build(self.root)
        records = self.root / "dist/records"
        chart = (records / "areas/manitoba/index.html").read_text()
        self.assertEqual(chart.count('class="span-track"'), 292)
        self.assertIn("records/offices/mb-bede/", chart)
        self.assertIn("cdgnm.pdf#page=58", (records / "offices/mb-bede/index.html").read_text())

    def test_1874_pages_preserve_dates_and_regional_coverage(self):
        build(self.root)
        base = self.root / "dist/postal-directory-1874"
        mb = (base / "manitoba/index.html").read_text()
        self.assertIn("34 offices", mb)
        self.assertIn("Fort Garry", mb)
        self.assertIn("John Macdougall", mb)
        self.assertNotIn("Luther Sterns", mb)
        changes = (base / "changes/index.html").read_text()
        self.assertIn("Etobicoke", changes)
        self.assertIn("Lambton Mills", changes)
        self.assertIn("1 March, 1874.", changes)
        self.assertIn("PosOffPosMas", changes)

    def test_sorting_case_keeps_every_repeated_entry_and_preserves_printed_qualifiers(self):
        catalog = json.loads((ROOT / "web/postal-directory-1874/edition.json").read_text())["offices"]
        groups = repeated_groups(catalog)
        self.assertEqual(len(groups), 137)
        self.assertEqual(sum(map(len, groups.values())), 291)
        self.assertEqual({(r[3], r[2]) for r in groups["kingston"]}, {("NB", "King’s"), ("NB", "Kent"), ("ON", "Kingston")})
        def pair(name):
            return [[name, "", "", "", "", 1, False, False]] * 2
        punctuation = repeated_groups(pair("Little River") + pair("Little River, W. O.") + pair("Été") + pair("Ete"))
        self.assertEqual(len(punctuation), 4)
        self.assertIn("little-river-w-o", punctuation)
        self.assertEqual({row[0] for group in punctuation.values() for row in group}, {"Little River", "Little River, W. O.", "Été", "Ete"})
        build(self.root)
        dist = self.root / "dist"
        path = "postal-directory-1874/shared-names/"
        chart = (dist / path / "index.html").read_text()
        self.assertIn('id="springfield"', chart)
        self.assertIn("Richard P. Bagnall", chart)
        self.assertIn("#Page_132", chart)
        self.assertIn(path, (dist / "sitemap.xml").read_text())
        self.assertIn(path, (dist / "index.html").read_text())

    def test_url_matches_tool_id(self):
        self.edit(url="/different/")
        with self.assertRaises(ValueError): metadata(self.root)

    def test_requires_a_source_sentence_and_a_guide_note(self):
        (self.root / "README.md").write_text("# A tool")
        with self.assertRaisesRegex(ValueError, "README note"):
            metadata(self.root)
        self.edit(data_info={"mode": "local", "detail": ""})
        with self.assertRaisesRegex(ValueError, "homepage card"):
            metadata(self.root)

    def test_browser_access_is_explicit(self):
        self.edit(access="install")
        with self.assertRaisesRegex(ValueError, "immediately usable"):
            metadata(self.root)

    def test_failed_build_keeps_existing_output(self):
        build(self.root)
        existing = (self.root / "dist/index.html").read_bytes()
        self.edit(source="javascript:bad()")
        with self.assertRaises(ValueError): build(self.root)
        self.assertEqual((self.root / "dist/index.html").read_bytes(), existing)


if __name__ == "__main__": unittest.main()
