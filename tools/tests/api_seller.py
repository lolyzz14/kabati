# Stage 7d test: the seller message (invite wording, Join page, welcome/Open your shop points, today card,
# notes after actions, Instagram caption, bio reminder, weekly round-up, Help).
# Run against: npx wrangler dev --local --test-scheduled --var DEV_SHOW_CODES:1 --port 8787 (fresh state, or after api_pilot/ui_pilot).
# Run from the repo root (it uses `npx wrangler d1 execute`).
import subprocess, json
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
res = []
def ok(c, msg): res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + msg)
def sql(q):
    r = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', q], capture_output=True, text=True, cwd='.')
    return json.loads(r.stdout)[0]['results'] if r.stdout.strip().startswith('[') else r.stderr
FETCH = "([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json().catch(()=>({})))}))"

def signin(b, email):
    pg = b.new_page(viewport={'width': 375, 'height': 800}); pg.goto(BASE); pg.wait_for_timeout(900)
    r = pg.evaluate(FETCH, ['/api/auth/email/start', 'POST', {'email': email}])
    pg.evaluate(FETCH, ['/api/auth/email/verify', 'POST', {'email': email, 'code': r['devCode']}])
    pg.reload(); pg.wait_for_timeout(1500); pg.evaluate("c=>window.__kb.ev(c)", "S.sheet=null;render()")
    return (lambda path, method='GET', body=None: pg.evaluate(FETCH, [path, method, body])), pg

def notes(api): return api('/api/notes')['list']

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    an = b.new_page(viewport={'width': 375, 'height': 800}); an.goto(BASE + '/api/me'); an.goto(BASE); an.wait_for_timeout(900)
    sql("INSERT OR REPLACE INTO config (key, value) VALUES ('pilot', '{\"gate\":false}')")
    ad, adp = signin(b, '19kabati88@gmail.com')

    # ---------- 1a. invite message and Join page
    msg = adp.evaluate("c=>window.__kb.ev(c)", "inviteMsg('Njeri Wambui','abcdefgh')")
    lines = msg.split('\n')
    ok(lines[0] == '*Kabati: your Instagram shop, organised*' and lines[1] == '', 'invite: bold heading on its own line')
    ok(lines[2].startswith('Hi Njeri! 👋 I’d love you to be one of the first shops on Kabati.'), 'invite: greeting sentence without the heading')
    ok('*For you:* upload your pieces once' in msg and '*For your buyers:* they find your pieces in their size' in msg, 'invite: For you / For your buyers lines')
    ok('Listing is free' in msg and '/?pilot=abcdefgh' in msg, 'invite: free listing and the link kept')
    inv = ad('/api/admin/pilot', 'POST', {'do': 'invite', 'name': 'Njeri Wambui'})
    jp = b.new_page(viewport={'width': 375, 'height': 800}); jp.goto(BASE + '/?pilot=' + inv['code']); jp.wait_for_timeout(1500)
    t = jp.locator('.sheet').inner_text()
    ok('YOUR INSTAGRAM SHOP, ORGANISED' in t.upper() and 'Hi Njeri!' in t, 'Join page (invite): heading and greeting')
    ok(0 <= t.find('For shops') < t.find('For buyers'), 'Join page (invite): shop block first')
    ok(jp.evaluate("c=>window.__kb.ev(c)", "document.documentElement.scrollWidth<=375"), 'Join page fits a 375px phone')
    bh = an.evaluate("c=>window.__kb.ev(c)", "pjWhy(false)")
    ok(bh.find('For buyers') < bh.find('For shops') and 'pay the shop directly' in bh, 'Join page (buyer): buyer block first')

    # ---------- 2a. welcome and Open your shop
    an.evaluate("c=>window.__kb.ev(c)", "S.sheet='welcome';render()"); wt = an.locator('.sheet').inner_text()
    ok(('Your Instagram shop, organised' in wt or 'Your stock and orders in one place' in wt) and 'Instagram shops, in your size' in wt, 'welcome screen: seller and buyer lines')
    an.evaluate("c=>window.__kb.ev(c)", "S.sheet=null;A.setMode('seller')"); an.wait_for_timeout(300); st = an.locator('main').first.inner_text()
    ok('Your stock and orders in one place. Keep posting on Instagram.' in st and 'Post to Instagram straight from Kabati' in st, 'signed-out Sell page: the 3 points')

    s, sp = signin(b, 'njeri@x.com')
    sp.evaluate("c=>window.__kb.ev(c)", "A.setMode('seller')"); sp.wait_for_timeout(500)
    ot = sp.locator('main').first.inner_text()
    ok('Open your shop' in ot and 'Orders and payments in one list' in ot and 'Where do you sell?' in ot, 'Open your shop: the 3 points above "Where do you sell?"')
    ok(sp.evaluate("c=>window.__kb.ev(c)", "document.documentElement.scrollWidth<=375"), 'Open your shop fits a 375px phone')

    # ---------- 3b. today card only once ready
    s('/api/myshop', 'POST', {'name': 'Njeri Closet', 'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': ''})
    s('/api/myshop/pay', 'PUT', {'pay': {'kind': 'till', 'num': '512384', 'name': 'Njeri Closet', 'rule': 'pod', 'hold': 3, 'opts': [{'id': 'home', 'how': 'home', 'label': 'Home delivery', 'mode': 'dm', 'on': True}]}})
    it1 = s('/api/items', 'POST', {'name': 'Satin blouse', 'price': 650, 'cat': 'top', 'size': 'M', 'cond': 'Good'})['item']
    it2 = s('/api/items', 'POST', {'name': 'Linen shirt', 'price': 550, 'cat': 'top', 'size': 'L', 'cond': 'Good'})['item']
    sp.reload(); sp.wait_for_timeout(1500); sp.evaluate("c=>window.__kb.ev(c)", "A.setMode('seller');A.sNav('home')"); sp.wait_for_timeout(600)
    ok(sp.locator('[data-sm=today]').count() == 0 and 'Get ready to sell' in sp.locator('main').first.inner_text(), 'not ready (name check waiting): checklist, no today card')
    k = [x for x in ad('/api/admin/paychecks')['list'] if x['shop'] == 'Njeri Closet'][0]['key']; ad('/api/admin/paychecks', 'POST', {'key': k, 'ok': True})
    bu, _ = signin(b, 'buyer7d@x.com')
    ship = {'name': 'Akinyi', 'phone': '0711222333', 'how': 'home', 'area': 'Kilimani', 'spot': 'Green Court', 'map': '', 'note': ''}
    rq = s('/api/reqs', 'POST', {'buyer': '@akinyi', 'items': [{'id': it1['id'], 'price': 650}], 'opt': 'home', 'deliv': 200, 'podAll': False, 'codeMode': 'on'})['req']
    bu('/api/req/%s/pay' % rq['code'], 'POST', {'mpesa': 'TKR4X9AB7D', 'ship': ship})
    rq2 = s('/api/reqs', 'POST', {'buyer': '@otieno', 'items': [{'id': it2['id'], 'price': 550}], 'opt': 'home', 'deliv': 200, 'podAll': False, 'codeMode': 'off'})['req']
    bu('/api/req/%s/pay' % rq2['code'], 'POST', {'mpesa': 'TKR4X9AB8E', 'ship': ship})
    o1 = s('/api/reqs/%d/paid' % rq['sid'], 'POST')['order']
    it3 = s('/api/items', 'POST', {'name': 'Denim skirt', 'price': 700, 'cat': 'bottom', 'size': 'M', 'cond': 'Good'})['item']
    ok(s('/api/items/' + str(it3['id']), 'PATCH', {'status': 'sold'}).get('status', 200) == 200, 'piece marked sold by the shop')
    mine = {x['id']: x for x in s('/api/myshop')['items']}
    ok(mine[it3['id']].get('soldAt') and mine[it1['id']].get('soldAt'), 'sold pieces carry when they sold')
    sp.reload(); sp.wait_for_timeout(1500); sp.evaluate("c=>window.__kb.ev(c)", "A.setMode('seller');A.sNav('home')"); sp.wait_for_timeout(1200); sp.evaluate("c=>window.__kb.ev(c)", "render()")
    tc = sp.locator('[data-sm=today]')
    ok(tc.count() == 1, 'ready: today card shows')
    tt = tc.inner_text() if tc.count() else ''
    ok('Your shop this week' in tt and 'live' in tt and 'order to send' in tt and 'KSh 850' in tt and '1 order to confirm' in tt, 'today card: live, sold, 1 order to send, KSh 850 paid, 1 to confirm: ' + tt.replace('\n', ' | '))
    nums = sp.evaluate("c=>window.__kb.ev(c)", "smWeek()")
    ok(nums['live'] == 1 and nums['sold'] == 2 and nums['send'] == 1 and nums['money'] == 850 and nums['confirm'] == 1, 'today numbers right: %s' % nums)
    ok(sp.evaluate("c=>window.__kb.ev(c)", "document.documentElement.scrollWidth<=375"), 'seller home fits a 375px phone')

    # ---------- 5c. bio reminder until the link is copied
    ok('📌 Put your Kabati link in your Instagram bio' in sp.locator('main').first.inner_text(), 'bio link reminder shows')
    sp.evaluate("c=>window.__kb.ev(c)", "navigator.share=undefined;A.copyShopLink()"); sp.wait_for_timeout(300)
    ok('📌 Put your Kabati link' not in sp.locator('main').first.inner_text() and 'Link for your Instagram bio' in sp.locator('main').first.inner_text(), 'after copying: plain bio link box')

    # ---------- 4a / 5ab. notes after actions and the Instagram bridge
    sp.evaluate("c=>window.__kb.ev(c)", "SM.just={sids:[S.stock.filter(function(k){return k.status!=='sold';})[0].sid]};render()"); sp.wait_for_timeout(200)
    jc = sp.locator('[data-sm=just]')
    ok(jc.count() == 1 and 'Ready to post on Instagram' in jc.inner_text() and jc.locator('[data-a=igPrep]').count() == 1, 'after upload: "Ready to post on Instagram" card with 📸 Post')
    sp.locator('[data-a=smJustX]').click(); sp.wait_for_timeout(200)
    ok(sp.locator('[data-sm=just]').count() == 0, 'the card can be closed')
    cap = sp.evaluate("c=>window.__kb.ev(c)", "igCaption(S.stock.filter(function(k){return k.status!=='sold';})[0])")
    ok('Find it on Kabati: search ' in cap and 'Link in bio: see all my pieces in your size' in cap, 'Instagram caption has "Find it on Kabati: search <code>" + "link in bio"')
    sp.evaluate("c=>window.__kb.ev(c)", "A.sNav('stock')"); sp.wait_for_timeout(400)
    ok(sp.locator('text=📸 Post on Instagram').count() >= 1, 'stock: "📸 Post on Instagram" on a piece')
    src = open('public/index.html').read()
    ok('Marked sold everywhere on Kabati.' in src and 'Pieces marked sold everywhere, and the order is in your Orders list.' in src and 'your shop numbers are updated' in src and 'Ready to post on Instagram: see Home.' in src, 'notes after mark sold, payment confirmed, delivery code, batch save')

    # ---------- 6a. weekly round-up
    before = len([n for n in notes(s) if n['type'] == 'weekly'])
    subprocess.run(['curl', '-s', BASE + '/__scheduled?cron=0+16+*+*+*'], capture_output=True)
    import datetime
    sunday = datetime.datetime.utcnow().weekday() == 6
    after = len([n for n in notes(s) if n['type'] == 'weekly'])
    ok(after == before + (1 if sunday else 0), '7pm cron: weekly round-up only on Sundays (today Sunday: %s)' % sunday)
    r = ad('/api/admin/pilot', 'POST', {'do': 'weekly'})
    ok(r.get('sent', 0) >= 1, 'admin "Send it now" sends round-ups: %s' % r.get('sent'))
    w = [n for n in notes(s) if n['type'] == 'weekly']
    wt = w[0]['t'] if w else ''
    ok(wt == 'Your week on Kabati: 3 pieces added, 2 sold, KSh 850 paid to you. Waiting: 1 order to send, 1 order to confirm.', 'round-up text: ' + wt)
    ok(not [n for n in notes(bu) if n['type'] == 'weekly'], 'buyers without a shop get no round-up')
    sp.evaluate("c=>window.__kb.ev(c)", "loadNotes()"); sp.wait_for_timeout(600)
    ok('data-a="smHome"' in sp.evaluate("c=>window.__kb.ev(c)", "alertsView()"), 'in Alerts: "See your shop" link')
    sp.evaluate("c=>window.__kb.ev(c)", "A.smHome()"); sp.wait_for_timeout(300)
    ok(sp.evaluate("c=>window.__kb.ev(c)", "S.mode==='seller'&&S.sTab==='home'"), '"See your shop" opens the seller home')
    sp.goto(BASE + '/?seller=home'); sp.wait_for_timeout(1500)
    ok(sp.evaluate("c=>window.__kb.ev(c)", "S.mode==='seller'&&S.sTab==='home'&&location.search===''"), 'push link /?seller=home opens the seller home')
    ok('Sellers’ weekly round-up' in adp.evaluate("c=>window.__kb.ev(c)", "PILA.d={settings:{}};plaSettings({settings:{}})"), 'Admin → Pilot → Settings: weekly round-up "Send it now"')

    # ---------- 7a. Help
    hq = sp.evaluate("c=>window.__kb.ev(c)", "HELPQ.map(function(q){return q[1]})")
    ok('I already sell on Instagram. Why Kabati?' in hq and hq.index('I already sell on Instagram. Why Kabati?') < hq.index('How do I open a shop?'), 'Help: "Why Kabati?" at the top of Selling')
    ok('What is the Sunday round-up?' in hq, 'Help: Sunday round-up question')

    errs = sql("SELECT COUNT(*) AS n FROM errors WHERE kind != 'client'")
    ok(isinstance(errs, list) and errs[0]['n'] == 0, 'no server errors logged')
    b.close()
print('\n%d/%d passed' % (sum(res), len(res)))
