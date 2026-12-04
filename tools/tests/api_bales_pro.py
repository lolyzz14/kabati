# Stage 6b test: bales move to Pro. Free shops open bales and link pieces, but only see the money-back bar
# for their current bale plus the upgrade note. Starting the free month shows every number; nothing is lost.
# Run against: npx wrangler dev --local --var DEV_SHOW_CODES:1 --port 8787 (after rm -rf .wrangler/state)
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
ok = lambda c, msg: print(('PASS ' if c else 'FAIL ') + msg)
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width': 390, 'height': 844}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_timeout(1000)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    def home():
        pg.reload(); pg.wait_for_timeout(1500)
        while pg.locator('.scrim[data-a=closeSheet]').count(): pg.screenshot(path='/tmp/b6_sheet.png'); pg.locator('.scrim[data-a=closeSheet]').first.click(position={'x':5,'y':5}); pg.wait_for_timeout(400)
        c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); pg.wait_for_timeout(600); pg.locator('[data-a=sNav][data-v=home]').first.click(); pg.wait_for_timeout(900)
    def api(path, method='GET', body=None): return pg.evaluate("([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json())}))", [path, method, body])
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail', 'balepro@x.com'); c('[data-a=siSend]'); pg.wait_for_timeout(500)
    code = pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode', code); pg.wait_for_timeout(300); pg.wait_for_timeout(1200)
    api('/api/myshop', 'POST', {'name': 'Bale Pro Shop', 'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': ''})

    # Free shop: open two bales, link pieces, sell some
    r = api('/api/bales', 'POST', {'cost': 2000, 'grade': 'Grade B', 'supplier': 'Otieno'}); old = r['current']
    ok(r['status'] == 200 and r['pro'] is False, 'free shop can open a bale')
    i = api('/api/items', 'POST', {'name': 'Polo', 'price': 900, 'cat': 'top', 'size': 'M', 'cond': 'Good'})['item']; api('/api/items/%d' % i['id'], 'PATCH', {'status': 'sold'})
    r = api('/api/bales', 'POST', {'cost': 3000, 'extra': 500, 'grade': 'Grade A', 'supplier': 'Mama Njeri'}); cur = r['current']
    ids = []
    for nm, pr in [('Blouse', 600), ('Crop top', 400), ('Shirt', 500)]:
        it = api('/api/items', 'POST', {'name': nm, 'price': pr, 'cat': 'top', 'size': 'M', 'cond': 'Like new'})['item']; ids.append(it['id'])
    ok(it['bale'] == cur, 'pieces still link to the current bale on Free')
    api('/api/items/%d' % ids[0], 'PATCH', {'status': 'sold'}); api('/api/items/%d' % ids[1], 'PATCH', {'status': 'sold', 'off': True})
    r = api('/api/bales'); bl = {x['id']: x for x in r['bales']}
    st = bl[cur]['stats']
    ok(st and st.get('locked') and st['revenue'] == 1000 and st['cost'] == 3500 and st['back'] == 29, 'free: money-back bar for the current bale (KSh 1,000 of 3,500)')
    ok('toBreakEven' not in st and 'bestSizes' not in st and 'avgSale' not in st, 'free: full numbers hidden')
    ok(bl[old]['stats'] is None and bl[old]['supplier'] == 'Otieno', 'free: past bale numbers hidden, details kept')

    # Front end: home card and Bales sheet show the upgrade note
    home()
    ok(pg.locator('text=/More numbers with Pro/').count() == 1, 'home card: "More numbers with Pro"')
    c('[data-a=balesOpen]'); pg.wait_for_timeout(700)
    ok(pg.locator('text=/See all your bale numbers with Pro/').count() == 1 and pg.locator('text=/To get your money back/').count() == 0, 'Bales sheet: upgrade note, no full tiles')
    ok(pg.locator('[data-a=baleGoPro]').inner_text() == 'Try Pro free for 1 month', 'button offers the free month')
    pg.screenshot(path='/tmp/b6_free.png', full_page=True)
    c('[data-a=baleView][data-v="%d"]' % old); pg.wait_for_timeout(300)
    ok(pg.locator('text=/Numbers for past bales are on Pro/').count() == 0 and pg.locator('text=/Make this the current bale/').count() == 1, 'open past bale: hint to make it current')
    c('[data-a=baleGoPro]'); pg.wait_for_timeout(900)
    ok(pg.locator('text=/Your plan/').count() >= 1, 'upgrade button opens the Plan screen')

    # Start the free month: everything is back, including what was recorded on Free
    api('/api/myshop/plan/trial', 'POST', {})
    r = api('/api/bales'); bl = {x['id']: x for x in r['bales']}
    ok(r['pro'] is True and 'toBreakEven' in bl[cur]['stats'] and bl[cur]['stats']['sold'] == 2 and bl[cur]['stats']['soldOff'] == 1, 'Pro: full numbers, sales made on Free counted')
    ok(bl[old]['stats'] and bl[old]['stats']['revenue'] == 900, 'Pro: past bale numbers back')
    home()
    c('[data-a=balesOpen]'); pg.wait_for_timeout(900)
    ok(pg.locator('text=/To get your money back/').count() == 1 and pg.locator('text=/See all your bale numbers with Pro/').count() == 0 and pg.locator('text=/Bale vs bale/').count() == 1, 'Pro: full Bales sheet, no upgrade note')
    pg.screenshot(path='/tmp/b6_pro.png', full_page=True)
    ok(not errs, 'no page errors ' + str(errs[:2]))
