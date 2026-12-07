# Stage 8a-4: the sellers' Looking for tab on a phone-size screen: the free page, the Pro page, "I have this".
# Run against the local app on port 8787 with test codes shown (fresh state).
import subprocess, json
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
def sql(q):
    r = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', q], capture_output=True, text=True, cwd='.')
    try: return json.loads(r.stdout)[0]['results']
    except Exception: return []
P = F = 0
def ok(c, msg):
    global P, F
    if c: P += 1
    else: F += 1
    print(('PASS ' if c else 'FAIL ') + msg)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    subprocess.run(['curl', '-s', BASE + '/api/me'], capture_output=True)
    sql("INSERT OR REPLACE INTO config (key, value) VALUES ('pilot', '{\"gate\":false}')")
    errs = []
    def login(email, w=360):
        ctx = b.new_context(viewport={'width': w, 'height': 780}, device_scale_factor=2)
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE); pg.wait_for_timeout(900)
        def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
        c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail', email); c('[data-a=siSend]'); pg.wait_for_timeout(400)
        code = pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode', code); pg.wait_for_timeout(2500)
        f = lambda path, method='GET', body=None: pg.evaluate("([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json())}))", [path, method, body])
        return pg, c, f
    wide = lambda pg: pg.evaluate('document.documentElement.scrollWidth > window.innerWidth + 1')
    bp, bc, B = login('uibuy@x.com')
    if bp.locator('[data-a=welcomeGo]').count(): bc('[data-a=welcomeGo]')
    w1 = B('/api/wants', 'POST', {'g': 'w', 'type': 'jeans', 'det': {'leg': ['flared'], 'rise': ['high']}, 'sizes': [10], 'max': 1500, 'note': 'For a trip'})['id']
    B('/api/wants', 'POST', {'g': 'w', 'type': 'dress', 'det': {}, 'sizes': [16]})
    pg, c, A = login('uishop@x.com')
    A('/api/myshop', 'POST', {'name': 'Flare House', 'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': '', 'stall': True, 'area': 'Ngara', 'location': 'Stall 4'})
    A('/api/items', 'POST', {'name': 'Blue flares', 'price': 1000, 'size': 10, 'cond': 'Good', 'photos': [], 'g': 'w', 'type': 'jeans', 'det': {'leg': 'flared'}})
    pg.goto(BASE + '/?seller=looking'); pg.wait_for_timeout(3500)
    if pg.locator('[data-a=welcomeGo]').count(): c('[data-a=welcomeGo]', 1); pg.goto(BASE + '/?seller=looking'); pg.wait_for_timeout(3500)
    t = pg.locator('main').inner_text()
    ok('1 buyer is looking for pieces in your sizes this week' in t and 'Try Pro free for 1 month' in t and 'For a trip' not in t and 'seller=' not in pg.url, 'a free shop sees the count and “Try Pro free”, not the posts: %s' % t[:120].replace('\n', ' | '))
    ok(pg.locator('.tabbar [data-v=looking]').count() == 1 and not wide(pg), 'the seller’s bottom bar has “Looking for”')
    pg.screenshot(path='/tmp/shots/z1.png')
    A('/api/myshop/plan/trial', 'POST', {}); pg.reload(); pg.wait_for_timeout(2500)
    c('.tabbar [data-v=looking]'); pg.wait_for_timeout(2500)
    t = pg.locator('main').inner_text()
    ok('What buyers want' in t and '1 buyer wants jeans' in t and 'Leg: flared' in t and 'For a trip' in t and 'up to KSh 1,500' in t and 'uibuy' not in t, 'on Pro: the summary and the post, without the buyer: %s' % t[:160].replace('\n', ' | '))
    ok(pg.locator('[data-a=lfZPick]').count() == 1 and '1 of your pieces fits' in t and 'Dress' not in t and not wide(pg), '“I have this” shows on a post the shop can answer; other sizes are left out')
    pg.screenshot(path='/tmp/shots/z2.png', full_page=True)
    c('[data-a=lfZScope][data-v=all]'); pg.wait_for_timeout(1500)
    ok('Dress' in pg.locator('main').inner_text() and 'None of your live pieces fit' in pg.locator('main').inner_text(), '“All posts” shows the rest')
    c('[data-a=lfZPick]'); pg.wait_for_timeout(1500)
    t = pg.locator('main').inner_text()
    ok('I have this' in t and 'Blue flares' in t and '1 of 2 wishes · 1 not said yet' in t and not wide(pg), 'the picker lists the shop’s pieces with how they fit')
    pg.screenshot(path='/tmp/shots/z3.png')
    c('[data-a=lfZHave]'); pg.wait_for_timeout(1500)
    ok('Sent ✓' in pg.locator('main').inner_text() and 'told about your piece' in pg.locator('.toast').inner_text(), 'Send tells the buyer')
    c('[data-a=lfZBack]'); pg.wait_for_timeout(1500)
    ok('You sent 1 piece ✓' in pg.locator('main').inner_text(), 'the post shows what was sent')
    bp.goto(BASE + '/?looking=%d' % w1); bp.wait_for_timeout(3500)
    ok('The shop says: I have this' in bp.locator('main').inner_text(), 'the buyer’s list marks the piece')
    bc('.tabbar [data-v=alerts]'); bp.wait_for_timeout(1000)
    ok('has a piece for your Looking For (jeans)' in bp.locator('#app').inner_text(), 'and the buyer has an alert')
    ok(not errs, 'no page errors: %s' % errs[:3])
    b.close()
print('\n%d passed, %d failed' % (P, F))
