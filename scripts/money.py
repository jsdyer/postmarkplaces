"""Domestic commissions from the 1876 Year Book, printed page 150."""
YEARBOOK = "https://publications.gc.ca/collections/collection_2017/statcan/11-202/CS11-202-1876-eng.pdf#page=153"
BANDS = [(4, 2), (10, 5), (20, 10), (40, 20), (60, 30), (80, 40), (100, 50)]


def render_money(render, offices, regions, path, credit):
    def body(rel):
        bands = "".join(f'<tr data-cap="{cap * 100}" data-fee="{fee}"><th scope="row">${cap}</th><td>{fee}¢</td></tr>'
                        for cap, fee in BANDS)

        def count_link(code, field, service):
            count = sum(bool(row[field]) for row in offices if row[3] == code)
            if not count:
                return "0"
            slug, label, _ = regions[code]
            return f'<a href="../{slug}/?service={service}" aria-label="{label}, {count} {service} listings">{count}</a>'

        places = "".join(f'<tr><th scope="row">{label}</th><td>{count_link(code, 6, "money")}</td>'
                         f'<td>{count_link(code, 7, "savings")}</td></tr>'
                         for code, (_, label, _) in regions.items())
        def fee(cents):
            return next(cost for cap, cost in BANDS if cents <= cap * 100)

        return f"""<section class="counter" aria-label="Compare domestic postal fees">
<div class="choose" hidden>
<label for="amount">Send within Canada ($)</label>
<div class="step"><button type="button" data-step="-1" aria-label="Subtract one cent">−1¢</button>
<input id="amount" inputmode="decimal" value="20.01" aria-describedby="limit" autocomplete="off">
<button type="button" data-step="1" aria-label="Add one cent">+1¢</button></div>
<div class="presets">{''.join(f'<button type="button" data-send="{n}">${n}</button>' for n in ('20', '20.01', '24.01', '100', '101', '250'))}</div>
<small id="limit">Try $0.01 to $10,000 in 1876 dollars.</small></div>
<div class="stub" role="status" aria-atomic="true">
<div id="receipt"><strong>One extra cent doubled the fee</strong>
<p>$20 cost {fee(2000)}¢ to send. At $20.01, the fee rose to {fee(2001)}¢. Four orders of $10, $4, $4 and $2.01 cost {fee(1000) + 2 * fee(400) + fee(201)}¢ in fees.</p></div>
</div></section>
<section class="ledgers"><div><h2>What did it cost?</h2>
<p>The 1876 Year Book lists a $100 limit per order. A sender could buy several. Sending $101 as $100 and $1 cost 50¢ plus 2¢ in commission. The sender paid $101.52.</p>
<table id="bands"><caption>Domestic commission per order</caption><thead><tr><th scope="col">Up to and including</th><th scope="col">Fee</th></tr></thead><tbody>{bands}</tbody></table>
<p>Use the first row that covers the amount. The first receipt fills $100 orders first, then puts the balance on one order. The second finds the lowest fee across all splits, favouring fewer orders in a tie. These examples exclude incidental costs and make no adjustment for inflation.</p></div>
<div><h2>Which offices handled money?</h2>
<p>Go back two years to the directory of 1 July 1874. Choose a count to see the offices, their postmasters and the original printed pages.</p>
<table><caption>Listings marked in the 1874 directory</caption><thead><tr><th scope="col">Province</th><th scope="col">Money orders</th><th scope="col">Savings bank</th></tr></thead><tbody>{places}</tbody></table>
<p>Zero means we found no mark in this transcription. An office could still have offered the service. The later fee table cannot tell us what a particular office charged in 1874.</p>
<a href="../">Search all offices in the directory</a></div></section>
<p>Rates checked 6 December 2026 against <a href="{YEARBOOK}">the Year Book and Almanac of Canada for 1876, printed page 150 (PDF)</a>. Follow the archive notice if prompted. Look for “Money Orders within the Dominion” in the left column.</p>
<p>The first dollar limit is faint in the scan. We read it as $4. The <a href="https://electriccanadian.com/pioneering/peterboroughrevi00unse.pdf#page=59">1875 Canadian Farmer’s Almanac, printed page 33 (PDF)</a>, also gives 2¢ through $4 and 5¢ above that through $10.</p>
<p data-coolcode-commitments>No CoolCode account · No ads · <a href="/about/#our-commitments">How CoolCode works</a></p>
<script type="module" src="../money.mjs?v=split"></script>"""

    render(path + "money-orders/", "Money orders in 1876",
           "One order for $20 cost 10¢. For $20.01 it cost 20¢.",
           body, credit, stylesheet=path + "money.css?v=split")
