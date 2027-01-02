"""Exercise the built starter at a project subpath in Chromium."""
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
import shutil
import tempfile
import threading
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class QuietHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass


def check_saskatoon(page, base):
    from playwright.sync_api import expect
    page.goto(base + "saskatoon/")
    expect(page.locator("#verdict")).to_contain_text("east bank")
    page.click('[data-day="1902-01-01"]')
    expect(page.locator("#verdict")).to_contain_text("west bank")
    expect(page.locator("#west a")).to_have_attribute("href", "../archive/#office=11250")
    page.select_option("#mark", label="Nutana")
    expect(page.locator("#east.match a")).to_contain_text("20064")
    page.fill("#day", "1895-10-17")
    page.click("#lookup button")
    expect(page.locator("#verdict")).to_contain_text("Neither office")
    expect(page.locator("#west a")).to_be_hidden()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert "1895" not in page.url
    page.click("#east a")
    expect(page.locator('#record a[href="../saskatoon/"]')).to_be_visible(timeout=15000)


def check_counter(page, base):
    page.goto(base + "postal-directory-1874/money-orders/")
    page.locator("#receipt strong").wait_for()
    result = page.locator("#receipt")
    assert "Save 9¢ with 4 orders" in result.inner_text()
    assert "20¢ fee" in result.inner_text() and "11¢ fee" in result.inner_text()
    page.click('[data-step="-1"]')
    assert page.locator("#amount").input_value() == "20.00"
    assert "10¢ fee" in result.inner_text() and "Save" not in result.inner_text()
    page.click('[data-step="1"]')
    assert "Save 9¢" in result.inner_text()
    page.click('[data-send="24.01"]')
    assert "Save 7¢ with 5 orders" in result.inner_text()
    assert "13¢ fee" in result.inner_text()
    page.click('[data-send="101"]')
    assert "$101.52" in result.inner_text()
    page.locator("#amount").fill("4")
    assert "2¢ fee" in page.locator("#receipt").inner_text()
    page.locator("#amount").fill("4.01")
    assert "5¢ fee" in page.locator("#receipt").inner_text()
    page.locator('[data-send="20.01"]').click()
    assert "Save 9¢" in page.locator("#receipt").inner_text()
    page.locator("#amount").fill("-1")
    assert "$20" not in page.locator("#receipt").inner_text()
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.locator('a[href="../nova-scotia/?service=money"]').click()
    page.wait_for_function("document.querySelector('#office-service')?.value === 'money'")
    assert "79 matching" in page.locator("#office-count").inner_text()


def check_reopenings(page, base):
    page.goto(base + "records/")
    links = page.locator("#reopenings a")
    assert links.count() == 4
    urls = links.evaluate_all("links => links.map(a => a.href)")
    for url in urls:
        page.goto(url)
        dates = page.locator(".reopening time").evaluate_all("times => times.map(t => t.dateTime)")
        field = page.locator("#mark-date")
        page.locator('.sample-marks button').first.click()
        assert "in the gap" in page.locator("#mark-result").inner_text()
        page.locator('.sample-marks button').last.click()
        assert field.input_value() == dates[2]
        assert "reopening date" in page.locator("#mark-result").inner_text()
        field.fill(dates[1])
        assert "closing date" in page.locator("#mark-result").inner_text()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    page.locator('.reopening a[href*="#office="]').click()
    page.locator('#record').get_by_text("Gold Bar", exact=True).first.wait_for(timeout=20000)


def check_archive(page, base):
    from playwright.sync_api import expect
    archive = base + "archive/"
    requests = []
    def track(request):
        requests.append(request.url)
    page.on("request", track)
    page.goto(base)
    query = page.locator('#archive-query')
    query.wait_for()
    assert query.bounding_box()['y'] < 285
    assert not any('/archive/data/offices-' in url for url in requests)
    query.fill('Murrayville')
    query.fill('Meat Cove')
    preview = page.locator('#office-preview')
    expect(preview.locator('.dates').first).to_contain_text('1965-02-15', timeout=15000)
    assert preview.locator('.dates').first.bounding_box()['y'] < 455
    assert 'Meat Cove' in preview.inner_text() and 'Murrayville' not in preview.inner_text()
    assert not any('Meat' in url for url in requests)
    assert not any('people-' in url for url in requests)
    page.locator('input[value=people]').check()
    expect(preview).to_be_hidden()
    page.locator('input[value=offices]').check()
    preview.locator('a[href*="office=5045"]').first.press('Enter')
    expect(page.locator('#record .of-history')).to_contain_text('1965-02-15', timeout=15000)
    assert 'Meat+Cove' in page.url
    assert page.locator('#record .of-pair').nth(1).bounding_box()['y'] < 550
    page.locator('#record .of-list > summary').click()
    expect(page.locator('#record .of-entries li').first).to_be_visible()
    page.locator('#record').get_by_role('button',name='New search').click()
    expect(page.locator('#q')).to_be_focused()
    page.goto(base)
    requests.clear()
    query.fill('ZZZnopezzz')
    expect(preview).to_contain_text('No match', timeout=15000)
    query.fill('')
    expect(preview).to_be_hidden()
    page.locator('.letter-days a').first.click()
    expect(page.locator('#nm-date')).to_have_value('1911-05-15')
    expect(page.locator('#nm-left .stamp')).to_have_text('Langley Prairie')
    page.locator('.letter-days a').last.click()
    expect(page.locator('#nm-date')).to_have_value('1911-05-16')
    expect(page.locator('#nm-left .stamp')).to_have_text('Murrayville')
    page.locator('#archive-query').fill('Langley Prairie')
    page.locator('#archive-search button').click()
    count = page.locator('#resultCount')
    expect(count).to_have_text('4 offices', timeout=20000)
    assert not any('people-' in url for url in requests)
    page.locator('#office-filters > summary').click()
    page.select_option('#category','title')
    expect(count).to_have_text('2 offices')
    filtered_url = page.url
    page.locator('.postal-top a[href="#sources"]').click()
    expect(page.locator('#sources summary')).to_be_focused()
    page.locator('.postal-top a[href="#desk"]').click()
    expect(page.locator('#q')).to_be_focused()
    assert page.url == filtered_url
    page.locator('#results a[href*="office=20374"]').press('Enter')
    expect(page.locator('#record')).to_contain_text('Murrayville',timeout=12000)
    assert len(set(url for url in requests if '/data/people-' in url)) == 1
    assert 'IdNumber=20374' in page.locator('#record .of-tools a').get_attribute('href')
    page.locator('#record .of-return').first.click()
    expect(count).to_have_text('2 offices')
    page.locator('[data-mode="time"]').click()
    page.fill('#chosenYear','1755')
    page.locator('#chosenYear').press('Enter')
    expect(count).to_have_text('1 office in 1755')
    expect(page.locator('#results')).to_contain_text('1755-03')
    page.locator('#later').click()
    expect(count).to_have_text('0 offices in 1756')
    page.locator('#uncertain').check()
    expect(count).to_have_text('1 office in 1756')
    page.locator('[data-mode="map"]').click()
    expect(count).to_have_text('29,668 openings')
    page.select_option('.pm-heading select','1910')
    expect(count).to_have_text('4,619 openings')
    page.locator('[data-map-control="p-SK"]').click()
    expect(count).to_have_text('1,037 openings')
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.locator('[data-mode="routes"]').click()
    page.fill('#q','Halifax and Railway Station')
    page.locator('#q').press('Enter')
    page.locator('#results a[href*="office=26709"]').first.click()
    expect(page.locator('#record')).to_contain_text('Mail route - Halifax and Railway Station')
    page.locator('[data-mode="people"]').click()
    expect(count).to_have_text('170,111 entries', timeout=30000)
    page.locator('#examples').get_by_text('Political dismissals').click()
    expect(count).to_have_text('1,146 entries')
    expect(page.locator('#summary')).to_contain_text('932 distinct offices')
    page.fill('#eventYear','1911')
    page.locator('#eventYear').press('Enter')
    expect(count).to_have_text('74 entries')
    page.locator('#clear').click()
    page.locator('#q').fill('Mulligan')
    expect(count).to_have_text('28 entries')
    page.select_option('#province','BC')
    expect(count).to_have_text('8 entries')
    page.locator('#results a').first.click()
    selected=page.locator('#record li[aria-current="true"]')
    expect(selected).to_contain_text('Mulligan')
    selected.locator('summary').click()
    selected.locator('input').fill('Mulligan')
    selected.locator('button').click()
    expect(count).to_have_text('28 entries')
    page.get_by_role('button', name='Next →').click()
    expect(page.locator('#summary')).to_contain_text('19–28')
    page.reload()
    expect(page.locator('#summary')).to_contain_text('19–28',timeout=30000)
    assert not any('Mulligan' in url.split('#')[0] for url in requests)
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.goto(archive+'#office=999999')
    expect(page.locator('#problem')).to_contain_text('could not be matched')
    page.locator('#retry').click()
    expect(count).to_have_text('29,404 offices')
    page.locator('.archive-trails a[href*="category=flagged"]').click()
    expect(count).to_have_text('63 offices')
    expect(page.locator('#summary')).to_contain_text('74 pairs under review')
    page.locator('#breakdown a[href*="office=20501"]').press('Enter')
    review = page.locator('#record .of-review')
    expect(review.locator('[data-source-row]')).to_have_count(4)
    expect(review).to_contain_text('Under review')
    pair = review.locator('[data-source-row="24632"]')
    expect(pair.locator('time')).to_have_text(['1966-07-26','1966-10-27'])
    expect(pair.locator('.of-match')).to_have_text(['Vacancy on this day','Appointment on this day'])
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    pair.locator('a').last.press('Enter')
    expect(page.locator('[data-postmaster="136416"]')).to_have_attribute('aria-current','true')
    page.get_by_text('Back to date comparison',exact=True).click()
    expect(page.locator('#record .of-list')).to_be_visible()
    page.locator('#record .of-return').first.click()
    expect(count).to_have_text('63 offices')
    page.goto(archive+'#office=2655')
    expect(review).to_contain_text('Year only')
    expect(review.locator('time').first).to_have_text('1837')
    page.remove_listener("request",track)


def check_shopfronts(page, base):
    from playwright.sync_api import expect
    requests = []

    def track(request):
        requests.append(request.url)

    page.on("request", track)
    page.goto(base)
    page.locator('.trail a[href="#shopfronts"]').click()
    expect(page.locator('#shop-place')).to_contain_text("Québec Sub no.4")
    row = page.locator('#shop-row button')
    expect(row).to_have_count(3)
    assert not any('openings-' in u for u in requests)
    row.first.press('Enter')
    answer = page.locator('#shop-answer')
    expect(answer).to_contain_text("Pine Confectionery Coffee Shop")
    expect(answer).to_contain_text("Try again")
    page.locator('[data-premises="2440"]').click()
    expect(answer).to_contain_text("Nature of premises - Florist")
    expect(answer).to_contain_text("1966-02-14")
    assert 'IdNumber=2440' in answer.locator('a').last.get_attribute('href')
    assert page.url.endswith('?counter=2440&pick=2440#shopfronts')
    page.reload()
    expect(answer).to_contain_text("A match")
    page.click('#shop-same summary')
    expect(page.locator('#shop-total')).to_contain_text("3 office records")
    expect(page.locator('#shop-matches')).to_contain_text("Saskatoon Sub No.29")
    page.click('#shop-peak')
    expect(page.locator('#shop-total')).to_contain_text("177 office records")
    assert page.url.endswith('&day=peak#shopfronts')
    page.reload()
    expect(page.locator('#shop-regions')).to_contain_text("Prince Edward Island · 145")
    page.locator('#shop-regions button').filter(has_text='Prince Edward Island').click()
    page.click('#shop-more')
    assert page.locator('#shop-matches li').count() == 20
    assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
    page.fill('#shop-day', '1968-09-03')
    page.click('#shop-form button:first-of-type')
    expect(page.locator('#shop-total')).to_contain_text("4 office records")
    assert all('1968-09-03' not in u for u in requests+[page.url])
    assert 'day=' not in page.url
    page.click('#shop-reset')
    page.click('#shop-next')
    for target in ['Terrace-Sub no.4', 'Sydney-Ashby', 'Montréal Sub Daniel',
                   'Québec-Everell', 'Montréal Sub no.208 P.2']:
        expect(page.locator('#shop-place')).to_contain_text(target)
        page.click('#shop-show')
        expect(answer).to_contain_text('A match')
        assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
        page.click('#shop-next')
    page.click('#shop-show')
    page.locator('#shop-answer a').first.click()
    expect(page.locator('#record')).to_contain_text('Nature of premises - Florist', timeout=15000)
    page.goto(base+'?counter=27836&pick=1042#shopfronts')
    expect(page.locator('#shop-place')).to_contain_text("Sydney-Ashby")
    expect(answer).to_be_empty()
    page.click('#shop-show')
    expect(answer).to_contain_text("Store furniture")
    page.locator('.shop-note a[href*="note=premises"]').click()
    expect(page.locator('#resultCount')).to_contain_text('883', timeout=15000)
    page.remove_listener("request",track)


def check_date_puzzles(page, base):
    page.set_viewport_size({"width": 320, "height": 568})
    page.goto(base + "#stamp=halifax&view=play")
    picks = page.locator("#stamp-picks button")
    picks.nth(1).click()
    assert "Correct!" in page.locator("#stamp-result").inner_text()
    assert page.url.endswith("#stamp=halifax&view=answer")
    page.reload()
    page.locator("#stamp-after").wait_for()
    assert page.locator("#stamp-end").text_content() == "Dec 1 1954"
    page.locator("#stamp-pair-title").click()
    assert "984 days" in page.locator("#stamp-rows").inner_text()
    page.locator("#stamp-short summary").click()
    assert page.locator("#stamp-list a").count() == 2
    assert page.locator("#stamp-list a[href$='office=19774']").count() == 1
    page.locator("#stamp-filters button").first.click()
    assert page.locator("#stamp-list a").count() == 5
    page.locator("#stamp-reset").click()
    for n in [1, 0, 2, 2, 0, 1, 2, 0]:
        assert page.locator("#stamp-picks").evaluate('e=>e.getBoundingClientRect().bottom <= innerHeight')
        picks.nth(n).click()
        assert "Correct!" in page.locator("#stamp-result").inner_text()
        assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
        page.locator("#stamp-next").click()
    assert page.url.endswith("#stamp=halifax&view=play")
    page.locator("#postgame a[href='#postal-home']").click()
    page.locator('#postgame').wait_for(state='hidden')
    page.locator('#stamp-open').click()
    page.locator('#stamp-picks').wait_for()
    assert page.evaluate("scrollY") == 0
    page.set_viewport_size({"width": 1280, "height": 1000})



def main():
    from playwright.sync_api import expect
    screenshots = ROOT / "browser-checks"
    screenshots.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory() as temporary:
        shutil.copytree(ROOT / "dist", Path(temporary) / "example-tool")
        server = ThreadingHTTPServer(("127.0.0.1", 0), partial(QuietHandler, directory=temporary))
        threading.Thread(target=server.serve_forever, daemon=True).start()
        try:
            with sync_playwright() as p:
                browser = p.chromium.launch(executable_path=__import__("os").environ.get("CHROMIUM_PATH"))
                page = browser.new_page(viewport={"width": 1280, "height": 1000})
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                check_date_puzzles(page, f"http://127.0.0.1:{server.server_port}/example-tool/")
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/")
                page.wait_for_function("document.querySelector('#metadata').textContent.includes('Local heritage PDFs checked')")
                page.set_viewport_size({"width": 320, "height": 800})
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                page.locator('#card-results article').first.wait_for()
                assert page.locator('#card-results article').count() == 2
                assert "1949-07-30" in page.locator('#card-results').inner_text()
                page.locator('#card-year').fill("1948")
                assert page.locator('#card-results article').count() == 1
                assert '28023' in page.locator('#card-results a[href*="IdNumber="]').get_attribute('href')
                assert page.locator('#card-results a[href="./archive/#office=28023"]').count() == 1
                page.locator('[data-surname=""]').click()
                assert page.locator('.term').count() == 67
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                page.locator('[data-surname="Mulligan"]').click()
                page.locator('#month-example').click()
                assert page.locator('#cards article').count() == 2
                assert 'changed offices on May 16, 1911' in page.locator('#span-note').inner_text()
                assert page.locator('#cards .in-span').count() == 2
                assert page.locator('#day').get_attribute('min') == '1911-05-01'
                assert page.locator('#day').get_attribute('max') == '1911-05-31'
                note = page.locator('#span-note')
                expect(note).to_contain_text('Why do I see two offices?')
                expect(note).to_contain_text('became Murrayville')
                start_url = page.url
                note.get_by_role('button',name='Try May 17, 1911').press('Enter')
                expect(page.locator('#date')).to_have_value('1911-05-17')
                expect(page.locator('#summary')).to_be_focused()
                expect(page.locator('#summary')).to_contain_text('1 matching office history')
                expect(note.locator('a').first).to_have_attribute('href','./records/offices/station-innes/')
                expect(note).to_contain_text('became Murrayville')
                expect(page.locator('#cards a').first).to_have_attribute('href','./records/offices/station-prairie/')
                assert page.url == start_url
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                page.locator('#widen').click()
                expect(page.locator('#date')).to_have_value('May 1911')
                page.locator('#day').fill('1911-05-15')
                page.locator('#narrow button').click()
                expect(note).to_contain_text('still used the name Langley Prairie')
                expect(page.locator('#cards a').first).to_have_attribute('href','./records/offices/station-innes/')
                page.locator('#widen').click()
                page.locator('#day').fill('1911-05-17')
                page.locator('#narrow button').click()
                assert page.locator('#cards article').count() == 1
                assert 'Murrayville' not in page.locator('#cards').inner_text()
                assert page.locator('#narrow').is_hidden()
                page.locator('#widen').click()
                assert page.locator('#cards article').count() == 2
                page.locator('#date').fill('1911-02-29')
                expect(note).to_be_hidden()
                expect(note.locator('button')).to_have_count(0)
                assert 'between 1700 and 1981' in page.locator('#summary').inner_text()
                page.locator('#date').fill('1911')
                assert page.locator('#cards article').count() == 2
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
                page.locator('#book-query').fill('Luther Sterns')
                page.locator('#book-query').press('Enter')
                page.wait_for_function("document.querySelector('#office-query')?.value === 'Luther Sterns'")
                assert 'Dartmouth' in page.locator('#office-rows').inner_text()
                assert '?office=' not in page.url
                page.go_back()
                page.locator('#search').fill('Fort Garry')
                page.locator('#search').press('Enter')
                assert page.locator('#summary').evaluate("e => e === document.activeElement")
                page.locator('#try-book').click()
                page.wait_for_function("document.querySelector('#office-query')?.value === 'Fort Garry'")
                assert 'John Macdougall' in page.locator('#office-rows').inner_text()
                page.go_back()
                page.set_viewport_size({"width": 1280, "height": 1000})
                page.locator('#examples summary').click()
                page.locator('#earlier').click()
                page.locator('#any-date').click()
                assert page.locator('#cards article').count() == 2
                page.locator('#earlier').click()
                assert 'Murrayville' in page.locator('#cards').inner_text()
                page.locator('#later').click()
                assert 'Murrayville' not in page.locator('#cards').inner_text()
                page.locator('#dart').click()
                assert 'Ochterloney' in page.locator('#cards').inner_text()
                page.locator('#all').click()
                assert page.locator('#cards article').count() == 12
                assert '312 matching' in page.locator('#summary').inner_text()
                page.locator('#more').click()
                assert page.locator('#cards article').count() == 24
                page.locator('#prairie').click()
                assert 'Ruth or Bede' in page.locator('#cards').inner_text()
                page.locator('#osprey').click()
                assert 'Osprey Lake' in page.locator('#cards').inner_text()
                page.screenshot(path=str(screenshots / "desktop.png"), full_page=True)
                page.set_viewport_size({"width": 390, "height": 844})
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                page.screenshot(path=str(screenshots / "mobile.png"), full_page=True)
                base = f"http://127.0.0.1:{server.server_port}/example-tool/"
                page.goto(base + "records/names/langley-prairie/")
                page.get_by_role("link", name="Match an envelope dated 1911-05-15").click()
                page.wait_for_selector("#cards article")
                assert "Murrayville" in page.locator("#cards").inner_text()
                page.locator("#cards a", has_text="related records").click()
                assert page.url.endswith("/records/offices/station-innes/")
                page.get_by_role("link", name="Open this office in the postmark finder").click()
                page.wait_for_selector("#selected-office:visible")
                assert page.locator("#cards article").count() == 1
                static = browser.new_context(java_script_enabled=False, viewport={"width":390,"height":844})
                view = static.new_page()
                view.goto(base)
                view.get_by_role("link", name="browse postal histories").click()
                view.get_by_role("link", name="Willoughby", exact=True).click()
                assert "1927-12-15" in view.locator("main").inner_text()
                assert view.get_by_text("Previous recorded opening", exact=False).count() == 1
                assert view.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                view.goto(base + "records/areas/manitoba/")
                assert view.locator(".span-track").count() == 292
                assert view.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                view.get_by_role("link", name="Shilson → Ruth → Bede", exact=True).click()
                assert view.locator('a[href$="cdgnm.pdf#page=58"]').count() == 1
                view.goto(base + "records/archival-office-cards/")
                assert "Port Morien" in view.locator("main").inner_text()
                view.get_by_role("link", name="Pelly → Fort Selkirk", exact=True).click()
                assert "PSFDS03-(14810)" in view.locator("main").inner_text()
                assert view.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                cases = base + "postal-directory-1874/shared-names/"
                view.goto(cases + "#springfield")
                assert view.locator(".name-case:visible").count() == 1
                assert view.locator("#springfield .case-lane:visible").count() == 4
                assert "W. R. Dick" in view.locator("#springfield").inner_text()
                view.locator(".case-index summary").click()
                view.locator('.case-index a[href="#kingston"]').click()
                assert view.locator("#kingston .case-slip:visible").count() == 3
                assert view.evaluate("document.documentElement.scrollWidth <= innerWidth")
                static.close()
                page.goto(cases)
                page.locator("#case-picker").select_option("springfield")
                page.wait_for_function("location.hash === '#springfield' && document.querySelector('#province-clue').options.length === 5")
                page.locator("#province-clue").select_option("MB")
                assert page.locator(".case-slip:visible").count() == 1
                assert "W. R. Dick" in page.locator(".case-slip:visible").inner_text()
                assert page.locator(".case-slip:visible a").get_attribute("href").endswith("#Page_132")
                page.go_back()
                page.wait_for_function("document.querySelector('#case-picker').value === 'kingston'")
                assert page.locator(".case-slip:visible").count() == 3
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/postal-directory-1874/")
                page.locator("#office-query").fill("Dartmouth")
                assert "Luther Sterns" in page.locator("#office-rows").inner_text()
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/postal-directory-1874/manitoba/?office=Fort%20Garry")
                page.wait_for_function("document.querySelector('#office-query').value === 'Fort Garry'")
                assert "John Macdougall" in page.locator("#office-rows").inner_text()
                page.select_option("#office-service", "savings")
                assert "No matching listings" in page.locator("#office-count").inner_text()
                assert page.evaluate("document.documentElement.scrollWidth <= window.innerWidth")
                check_counter(page, base)
                assert not errors, errors
                page.goto(f"http://127.0.0.1:{server.server_port}/example-tool/#names")
                page.locator('#nm-shift').click()
                assert 'Before first record' in page.locator('#nm-summary').inner_text()
                page.locator('#nm-next').click()
                assert 'Murrayville' in page.locator('#nm-summary').inner_text()
                page.locator('#nm-move').click()
                assert 'Mazama' in page.locator('#nm-left .stamp').text_content()
                page.locator('#nm-next').click()
                page.reload()
                assert 'Osprey Lake' in page.locator('#nm-left .stamp').text_content()
                page.set_viewport_size({"width":320,"height":720})
                assert page.evaluate('document.documentElement.scrollWidth <= innerWidth')
                page.locator('#names a[href="#finder"]').click()
                page.locator('#finder').wait_for(state='visible')
                for width in (320, 1280):
                    page.set_viewport_size(dict(width=width, height=880))
                    check_saskatoon(page, base)
                    check_shopfronts(page, base)
                    check_reopenings(page, base)
                    check_archive(page, base)
                assert not errors,errors
                browser.close()
            print("Browser checks passed: project subpath, filters, records and mobile layout")
        finally:
            server.shutdown()


if __name__ == "__main__":
    main()
