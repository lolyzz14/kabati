# Stage 6d UI test: saved riders in the "Send it" form, the rider link buttons (free vs Pro), and the rider page.
# Run against a fresh: npx wrangler dev --local --test-scheduled --var DEV_SHOW_CODES:1 --port 8787
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
res = []; errs = []
def ok(c, msg): res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + msg)
FETCH = "([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json())}))"
def signin(b, email):
    pg = b.new_page(viewport={'width': 390, 'height': 844}); pg.on('pageerror', lambda e: errs.append(str(e))); pg.goto(BASE); pg.wait_for_timeout(1000)
    def c(sel): pg.locator(sel).first.click(); pg.wait_for_timeout(400)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail', email); c('[data-a=siSend]'); pg.wait_for_timeout(500)
    code = pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode', code); pg.wait_for_timeout(300); pg.wait_for_timeout(1200)
    return (lambda path, method='GET', body=None: pg.evaluate(FETCH, [path, method, body])), pg, c

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    s, sp, c = signin(b, 'uirider@x.com')
    s('/api/myshop', 'POST', {'name': 'Mtumba Queen', 'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': ''})
    s('/api/myshop/pay', 'PUT', {'pay': {'kind': 'till', 'num': '512384', 'name': 'Mtumba Queen', 'rule': 'full', 'hold': 3, 'opts': [{'id': 'home', 'how': 'home', 'label': 'Home delivery', 'mode': 'dm', 'on': True}]}})
    ad, _, _ = signin(b, '19kabati88@gmail.com')
    k = [x for x in ad('/api/admin/paychecks')['list'] if x['shop'] == 'Mtumba Queen'][0]['key']; ad('/api/admin/paychecks', 'POST', {'key': k, 'ok': True})
    bu, _, _ = signin(b, 'achieng@x.com')
    ship = {'name': 'Achieng Odhiambo', 'phone': '0722 640 640', 'how': 'home', 'area': 'South B', 'spot': 'Mukoma Rd, Hse 12', 'map': 'https://maps.app.goo.gl/xyz', 'note': 'Blue gate'}
    def order(name, price, code=True, n=0):
        it = s('/api/items', 'POST', {'name': name, 'price': price, 'cat': 'top', 'size': 'M', 'cond': 'Good'})['item']
        rq = s('/api/reqs', 'POST', {'buyer': '@achieng', 'items': [{'id': it['id'], 'price': price}], 'opt': 'home', 'deliv': 200, 'codeMode': 'on' if code else 'off'})['req']
        bu('/api/req/%s/pay' % rq['code'], 'POST', {'mpesa': 'TKR4X9AB%02d' % n, 'ship': ship})
        o = s('/api/reqs/%d/paid' % rq['sid'], 'POST')['order']; s('/api/orders/%d/step' % o, 'POST', {'status': 'packing'}); return o
    O1 = order('Satin blouse', 650, n=1); O2 = order('Knit top', 450, code=False, n=2); O0 = order('Old order', 300, n=3)
    s('/api/orders/%d/step' % O0, 'POST', {'status': 'onway', 'details': {'type': 'rider', 'name': 'Brian', 'phone': '0712 345 678', 'plate': 'KMDB 123B', 'eta': '3pm'}})

    def orders():
        sp.goto(BASE); sp.wait_for_timeout(1500)
        while sp.locator('.scrim[data-a=closeSheet]').count(): sp.locator('.scrim[data-a=closeSheet]').first.click(position={'x': 5, 'y': 5}); sp.wait_for_timeout(400)
        c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); sp.wait_for_timeout(600)
        c('[data-a=sNav][data-v=orders]'); sp.wait_for_timeout(1200)
    orders()
    # Free shop: saved riders are Pro
    c('[data-a=sForm][data-v="s%d|delivery"]' % O1); sp.wait_for_timeout(600)
    ok(sp.locator('[data-a=riderPick]').count() == 0 and sp.locator('text=Save your riders with Pro').count() == 1, 'free shop: "🔒 Save your riders with Pro", no rider buttons')
    sp.fill('#fname', 'Brian'); sp.fill('#fphone', '0712 345 678'); sp.fill('#feta', 'about 4pm')
    c('[data-a=sSend][data-v="s%d"]' % O1); sp.wait_for_timeout(1200)
    ok(sp.locator('[data-a=riderPro]').count() >= 1 and sp.locator('[data-a=riderLink]').count() == 0, 'free shop: 🔒 Rider link · Pro')
    c('[data-a=riderPro]'); sp.wait_for_timeout(900)
    ok(sp.locator('text=/Your plan/').count() >= 1, 'locked button opens the Plan screen')
    s('/api/myshop/plan/trial', 'POST', {})
    O3 = order('Wrap dress', 800, n=4); orders()
    # Pro: the saved rider fills the fields
    c('[data-a=sForm][data-v="s%d|delivery"]' % O3); sp.wait_for_timeout(1000)
    ok(sp.locator('text=Your riders').count() == 1 and sp.locator('[data-a=riderPick]').count() == 1, 'send form: "Your riders" with Brian')
    c('[data-a=riderPick]')
    ok(sp.input_value('#fname') == 'Brian' and sp.input_value('#fphone') == '0712 345 678' and sp.input_value('#fplate') == 'KMDB 123B', 'tap Brian: name, phone, plate filled')
    sp.fill('#feta', 'about 5pm'); sp.screenshot(path='/tmp/r_form.png', full_page=True)
    c('[data-a=sSend][data-v="s%d"]' % O3); sp.wait_for_timeout(1200)
    s('/api/orders/%d/step' % O2, 'POST', {'status': 'onway', 'details': {'type': 'rider', 'name': 'Brian', 'phone': '0712 345 678', 'eta': '4pm'}})
    orders()
    ok(sp.locator('[data-a=riderLink]').count() == 4, 'Pro: "Send the rider a link" on each of Brian’s orders (code and no-code)')
    c('[data-a=riderLink][data-v="s%d"]' % O1); sp.wait_for_timeout(1500)
    wa = sp.locator('a:has-text("Send on WhatsApp")')
    href = wa.first.get_attribute('href') if wa.count() else ''
    ok(href.startswith('https://wa.me/254712345678?text=') and '%2Fr%2F' in href and '(4)' in __import__('urllib.parse').parse.unquote(href), 'WhatsApp button to Brian’s number with the link, 4 drops')
    ok(sp.locator('text=/Rider link is on · 4 drops/').count() >= 1 and sp.locator('[data-a=riderStop]').count() == 4, 'all 4 orders show "Rider link is on · 4 drops"')
    sp.screenshot(path='/tmp/r_seller.png', full_page=True)
    token = [o for o in s('/api/reqs')['orders'] if o['id'] == O1][0]['rlink']

    # The rider page on a small phone
    rp = b.new_page(viewport={'width': 360, 'height': 740}); rp.on('pageerror', lambda e: errs.append(str(e)))
    rp.goto(BASE + '/r/' + token); rp.wait_for_timeout(1500)
    ok(rp.locator('h1').inner_text() == 'Hi Brian. Deliveries for Mtumba Queen' and rp.locator('article').count() == 4, 'rider page: greeting and 4 drops')
    ok(rp.locator('a[href="tel:0722640640"]').count() == 4 and rp.locator('a:has-text("Open map")').count() == 4, 'call and map buttons')
    rp.screenshot(path='/tmp/r_page.png', full_page=True)
    dc = [o for o in bu('/api/orders')['orders'] if o['id'] == O1][0]['dc']
    rp.fill('#c%d' % O1, '0000' if dc != '0000' else '1111'); rp.locator('[data-a=code][data-v="%d"]' % O1).click(); rp.wait_for_timeout(1200)
    ok('4 tries left' in rp.locator('#msg').inner_text(), 'wrong code: "4 tries left"')
    rp.fill('#c%d' % O1, dc); rp.locator('[data-a=code][data-v="%d"]' % O1).click(); rp.wait_for_timeout(1500)
    ok(rp.locator('article').count() == 3 and rp.locator('text=Delivered ✓').count() == 1, 'right code: moves to Done ✓')
    rp.locator('[data-a=handed][data-v="%d"]' % O2).click(); rp.wait_for_timeout(300)
    ok(rp.locator('text=Tap again to confirm').count() == 1, 'handed over asks for a second tap')
    rp.locator('[data-a=handed][data-v="%d"]' % O2).click(); rp.wait_for_timeout(1500)
    ok(rp.locator('text=Handed over').count() >= 1 and rp.locator('article').count() == 2, 'handed over: moves to Done')
    rp.locator('[data-a=late][data-v="%d"]' % O0).click(); rp.fill('#l%d' % O0, 'about 7pm'); rp.locator('[data-a=lateSend]').click(); rp.wait_for_timeout(1200)
    ok('buyer and the shop have been told' in rp.locator('#msg').inner_text() and 'Arriving: about 7pm' in rp.content(), 'running late: sent, new time shown')
    rp.screenshot(path='/tmp/r_page2.png', full_page=True)

    # Stop: the rider page says so
    orders(); c('[data-a=riderStop][data-v="s%d"]' % O0); sp.wait_for_timeout(1200)
    rp.reload(); rp.wait_for_timeout(1200)
    ok('stopped this link' in rp.locator('main').inner_text(), 'stopped link: rider sees "Mtumba Queen stopped this link"')
    rp.screenshot(path='/tmp/r_stopped.png')
    ok(not errs, 'no page errors ' + str(errs[:2]))
    b.close()
print('%d/%d passed' % (sum(res), len(res)))
