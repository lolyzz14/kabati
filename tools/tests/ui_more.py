# Stage 7c (faster first open): the seller and admin screens that now load a moment later (public/app-more.js),
# the radio removed, and the fully compressed page. Every seller tab, the add and batch screens, bales, and every admin
# tab at 360, 375 and 390 px: no page errors, no "Couldn't load", no sideways scrolling.
# Run against: npx wrangler dev --local --test-scheduled --var DEV_SHOW_CODES:1 --port 8787 (fresh state).
import subprocess, json, urllib.request
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
P = F = 0
def ok(c, msg):
    global P, F
    if c: P += 1
    else: F += 1
    print(('PASS ' if c else 'FAIL ') + msg)
def sql(q): subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--command', q], capture_output=True, text=True)
def signin(b, email, w=375):
    pg = b.new_page(viewport={'width': w, 'height': 780}); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_timeout(900)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(300)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail', email); c('[data-a=siSend]'); pg.wait_for_timeout(400)
    code = pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode', code); pg.wait_for_timeout(300); pg.wait_for_timeout(1200)
    return pg, errs

r = urllib.request.urlopen(urllib.request.Request(BASE + '/', headers={'Accept-Encoding': 'br'}))
ok(r.headers.get('content-encoding') == 'br' and int(r.headers.get('content-length') or len(r.read())) < 166000, 'the page comes fully compressed (Brotli)')  # 159 KB before Stage 8a; the Looking for tab and type names added about 1.5 KB; Stage 8b (shopping for others) about 2.9 KB
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    urllib.request.urlopen(BASE + '/api/me').read()
    sql("INSERT OR REPLACE INTO config (key, value) VALUES ('pilot', '{\"gate\":false}')")
    pg, errs = signin(b, '19kabati88@gmail.com')
    f = lambda path, method='GET', body=None: pg.evaluate("([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json())}))", [path, method, body])
    f('/api/myshop', 'POST', {'name': 'Admin Shop', 'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': ''})
    for k in range(3): f('/api/items', 'POST', {'name': 'Dress %d' % k, 'price': 500 + k, 'cat': 'dress', 'size': 12, 'cond': 'Good'})
    pg.goto(BASE); pg.wait_for_timeout(2500)
    ev = lambda c: pg.evaluate("c=>window.__kb.ev(c)", c)
    ok(ev("KBMORE") == 2, 'the seller and admin screens arrive after the first screen')
    ok(ev("typeof A.toggleRadio==='undefined'&&typeof A.aLive==='undefined'&&document.getElementById('app').innerText.indexOf('Radio')<0"), 'radio removed')
    for w in (360, 375, 390):
        pg.set_viewport_size({'width': w, 'height': 780}); bad = []
        screens = [("S.mode='seller';S.sTab='%s';S.sheet=null;S.addF=null;render();true" % t, 'seller ' + t) for t in ['home', 'stock', 'orders', 'sales', 'sold', 'plan', 'launch', 'issues']]
        screens += [("S.mode='seller';S.sTab='home';A.addOpen&&A.addOpen();render();true", 'add pieces'), ("S.mode='seller';S.sheet='bales';render();true", 'bales')]
        screens += [("S.mode='admin';S.sheet=null;S.aView='%s';render();true" % v, 'admin ' + v) for v in ['checks', 'cases', 'later', 'ring', 'pilot', 'errors']]
        screens += [("S.mode='buyer';S.sheet=null;S.screen='feed';render();true", 'buyer feed')]
        for code, name in screens:
            try: ev(code)
            except Exception as e: bad.append(name + ': ' + str(e)[:80]); continue
            pg.wait_for_timeout(350)
            t = pg.inner_text('body')
            if 'Couldn’t load this screen' in t or 'Something went wrong on this screen' in t: bad.append(name + ': failed to draw')
            if pg.evaluate("document.documentElement.scrollWidth>window.innerWidth+1"): bad.append(name + ': sideways scroll')
        ok(not bad, '%dpx: every seller, admin and buyer screen draws %s' % (w, bad[:4]))
    ok(not errs, 'no page errors: %s' % errs[:3])
    # A seller who opens her shop straight away sees "Loading…" for a moment, then her shop.
    pg2 = b.new_page(viewport={'width': 375, 'height': 780})
    pg2.goto(BASE); pg2.wait_for_timeout(300)
    early = pg2.evaluate("c=>window.__kb.ev(c)", "KBMORE===0?sellerView():'already loaded'")
    pg2.wait_for_timeout(2500)
    late = pg2.evaluate("c=>window.__kb.ev(c)", "sellerView()")
    ok('Loading…' in early and 'Loading…' not in late and len(late) > 200, 'early tap: "Loading…", then the screen')
    print('%d/%d passed' % (P, P + F))
