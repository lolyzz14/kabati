# Stage 5 API test: complaints, ratings, "Already sold?", reports, admin decisions, health/verified data, ring check.
# Run against: npx wrangler dev --local --test-scheduled --var DEV_SHOW_CODES:1 --port 8787 (after rm -rf .wrangler/state)
import subprocess, json
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
def signin(b, email):
    pg = b.new_page(); pg.goto(BASE); pg.wait_for_timeout(900)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(300)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail', email); c('[data-a=siSend]'); pg.wait_for_timeout(400)
    code = pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode', code); pg.wait_for_timeout(300); pg.wait_for_timeout(900)
    f = lambda path, method='GET', body=None: pg.evaluate("([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json())}))", [path, method, body])
    return f, pg
def sql(q):
    r = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', q], capture_output=True, text=True, cwd='.')
    try: return json.loads(r.stdout)[0]['results']
    except Exception: print('SQL ERR', r.stdout[-300:], r.stderr[-300:]); return []
import urllib.request
def tick(): urllib.request.urlopen(BASE + '/__scheduled?cron=*/15+*+*+*+*').read(); __import__('time').sleep(1.5)  # the 15-minute job now runs the trust checks (Stage 7c)
ok = lambda c, msg: print(('PASS ' if c else 'FAIL ') + msg)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ad, _ = signin(b, '19kabati88@gmail.com')
    def shop(email, name, pay):
        s, pg = signin(b, email)
        s('/api/myshop', 'POST', {'name': name, 'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': ''})
        s('/api/myshop/pay', 'PUT', {'pay': {'kind': 'phone', 'num': pay, 'name': name, 'rule': 'full', 'hold': 3, 'opts': [{'id': 'home', 'how': 'home', 'label': 'Home delivery', 'mode': 'dm', 'on': True}]}})
        k = [x for x in ad('/api/admin/paychecks')['list'] if x['shop'] == name][0]['key']; ad('/api/admin/paychecks', 'POST', {'key': k, 'ok': True})
        return s, pg
    def order(s, buyer, bname, done=True, code='TKR4X9AB2C'):
        it = s('/api/items', 'POST', {'name': 'Dress', 'price': 1000, 'cat': 'dress', 'size': 12, 'cond': 'Good'})['item']
        r = s('/api/reqs', 'POST', {'buyer': bname, 'items': [{'id': it['id'], 'price': 1000}], 'opt': 'home', 'deliv': 100})
        assert 'req' in r, r
        r = r['req']
        x = buyer('/api/req/%s/pay' % r['code'], 'POST', {'mpesa': code, 'ship': {'name': 'B', 'phone': '0722000111', 'how': 'home', 'area': 'Kilimani'}}); assert x.get('ok'), x
        s('/api/reqs/%d/paid' % r['sid'], 'POST')
        oid = [o for o in s('/api/reqs')['orders'] if o['reqId'] == 'r%d' % r['sid']][0]['id']
        s('/api/orders/%d/step' % oid, 'POST', {'status': 'onway', 'details': {'type': 'rider', 'name': 'Joe', 'eta': '5pm'}})
        if done: buyer('/api/orders/%d/received' % oid, 'POST')
        return oid, it
    codes = iter(['QA%08d' % i for i in range(1, 200)])
    nc = lambda: next(codes)

    s1, s1pg = shop('s1@x.com', 'Shop One', '0711111111')
    s2, _ = shop('s2@x.com', 'Shop Two', '0722222222')
    b1, b1pg = signin(b, 'b1@x.com'); b2, b2pg = signin(b, 'b2@x.com')
    k1 = s1('/api/myshop')['shop']['key']; k2 = s2('/api/myshop')['shop']['key']

    # --- complaint, not received yet: "never arrived" -> seller asks for time -> buyer gives a week -> seller sorted -> buyer yes
    o1, _ = order(s1, b1, '@bee', done=False, code=nc())
    ok(b1('/api/orders/%d/case' % o1, 'POST', {'act': 'open', 'type': 'notlike'}).get('error') == 'Tap what’s different.', 'notlike needs what is different')
    r = b1('/api/orders/%d/case' % o1, 'POST', {'act': 'open', 'type': 'never', 'contact': 'wa', 'note': 'Nothing came'}); ok(r.get('ok'), 'open never-arrived case')
    bo = [o for o in b1('/api/orders')['orders'] if o['id'] == o1][0]; ok(bo['status'] == 'issue' and bo['case']['status'] == 'shop', 'buyer sees issue, waiting for shop')
    so = [o for o in s1('/api/reqs')['orders'] if o['id'] == o1][0]; ok(so['case']['type'] == 'never', 'seller sees the case')
    ok(s2('/api/orders/%d/case' % o1, 'POST', {'act': 'timeask'}).get('error') is not None, 'another shop cannot act')
    ok(s1('/api/orders/%d/case' % o1, 'POST', {'act': 'timeask'}).get('ok'), 'seller asks for time')
    r = b1('/api/orders/%d/case' % o1, 'POST', {'act': 'time', 'days': 7}); ok(r.get('until'), 'buyer gives 7 days: until ' + str(r.get('until')))
    ok(s1('/api/orders/%d/case' % o1, 'POST', {'act': 'sorted', 'agreed': 'Refunded in full'}).get('ok'), 'seller says sorted')
    ok(b1('/api/orders/%d/case' % o1, 'POST', {'act': 'answer', 'yes': True}).get('ok'), 'buyer confirms sorted')
    so = [o for o in s1('/api/reqs')['orders'] if o['id'] == o1][0]; ok(so['case']['status'] == 'settled', 'case settled')

    # --- complaint after delivery with photo, shop disagrees with proof, admin upholds
    o2, _ = order(s1, b2, '@cee', code=nc())
    ok(b2('/api/orders/%d/case' % o2, 'POST', {'act': 'open', 'type': 'never'}).get('error', '').startswith('You received'), 'cannot say never arrived after receiving')
    ok(b2('/api/orders/%d/case' % o2, 'POST', {'act': 'open', 'type': 'damaged', 'diff': ['Stains or holes'], 'photos': ['/photos/other/x.jpg']}).get('error') == 'Add at least one photo of what you received.', 'photo must be your own upload')
    up = b2pg.evaluate("()=>fetch('/api/photos',{method:'POST',headers:{'content-type':'image/png'},body:Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='),c=>c.charCodeAt(0))}).then(r=>r.json())")
    ok(b2('/api/orders/%d/case' % o2, 'POST', {'act': 'open', 'type': 'damaged', 'diff': ['Stains or holes'], 'photos': [up['url']], 'contact': 'ig'}).get('ok'), 'damaged case with photo')
    up2 = s1pg.evaluate("()=>fetch('/api/photos',{method:'POST',headers:{'content-type':'image/png'},body:Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='),c=>c.charCodeAt(0))}).then(r=>r.json())")
    ok(s1('/api/orders/%d/case' % o2, 'POST', {'act': 'proof', 'photos': [up2['url']]}).get('ok'), 'shop sends proof -> Kabati')
    C = ad('/api/admin/trust/cases'); c2 = [x for x in C['cases'] if x['id'] == o2][0]
    ok(c2['case']['status'] == 'kabati' and len(c2['case']['photoUrls']) == 1 and len(c2['case']['proof']) == 1, 'admin sees case with both sides')
    ok(b1('/api/admin/trust/cases').get('status') == 403, 'non-admin blocked')
    ok(ad('/api/admin/trust/cases/%d' % o2, 'POST', {'decide': 'up'}).get('ok'), 'admin upholds')
    bo = [o for o in b2('/api/orders')['orders'] if o['id'] == o2][0]; ok(bo['case']['status'] == 'up', 'buyer sees upheld')

    # --- rating, and a rejected complaint for the buyer's history
    o3, _ = order(s1, b1, '@bee', code=nc())
    ok(b1('/api/orders/%d/rate' % o3, 'POST', {'desc': True, 'time': False, 'again': True, 'tags': ['Packed well', 'Hacked']}).get('ok'), 'rating saved')
    ok(b1('/api/orders/%d/rate' % o3, 'POST', {'desc': True, 'time': True, 'again': True}).get('error') == 'You already rated this order.', 'only one rating per order')
    b1('/api/orders/%d/case' % o3, 'POST', {'act': 'open', 'type': 'wrong', 'diff': ['Different item'], 'photos': [b1pg.evaluate("()=>fetch('/api/photos',{method:'POST',headers:{'content-type':'image/png'},body:Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='),c=>c.charCodeAt(0))}).then(r=>r.json())")['url']]})
    ad('/api/admin/trust/cases/%d' % o3, 'POST', {'decide': 'no'})
    o4, _ = order(s1, b1, '@bee', code=nc())
    b1('/api/orders/%d/case' % o4, 'POST', {'act': 'open', 'type': 'never'}) if False else None
    C = ad('/api/admin/trust/cases'); ok(any(x['badCases'] == 1 for x in C['cases'] if x['buyer'] == '@bee'), 'buyer history shows 1 rejected complaint')

    # --- feed trust numbers for Shop One
    sql("DELETE FROM config WHERE key='trust_at'"); tick()
    F = b2('/api/feed?keys=' + k1); t1 = [x for x in F['shops'] if x['key'] == k1][0]['trust']  # Stage 7c: shops by key
    ok(t1['sales'] == 3 and t1['upheld'] == 1 and t1['n'] > 0 and 'health' not in t1 and 'ring' not in t1, 'public trust: %s' % json.dumps(t1))
    T = s1('/api/myshop/trust')['trust']; ok(T['health']['young'] and T['upheld'] == 1, 'seller health (young shop): %s' % json.dumps(T['health']))

    # --- "Already sold?": two reports hide it; shop answers "still"
    it = s2('/api/items', 'POST', {'name': 'Skirt', 'price': 700, 'cat': 'bottom', 'size': 10, 'cond': 'Good'})['item']
    ok(b1('/api/items/%d/soldreport' % it['id'], 'POST', {'why': 'Saw “sold” on Instagram'}).get('ok'), 'buyer 1 reports sold')
    ok(b1('/api/items/%d/soldreport' % it['id'], 'POST', {'why': 'Saw “sold” on Instagram'}).get('error', '').startswith('You already'), 'no double report')
    ok(any(x['id'] == it['id'] for x in b2('/api/feed')['items']), 'still shown after 1 report')
    b2('/api/items/%d/soldreport' % it['id'], 'POST', {'why': 'I tried to buy it'})
    ok(not any(x['id'] == it['id'] for x in b2('/api/feed')['items']), 'hidden after 2 reports')
    T = s2('/api/myshop/trust')['trust']; ok(len(T['soldReps'][str(it['id'])]) == 2 and T['soldDueAt'][str(it['id'])], 'seller sees 2 reports with a deadline')
    ok(s2('/api/myshop/sold/%d' % it['id'], 'POST', {'ans': 'still'}).get('ok'), 'seller: still available')
    ok(any(x['id'] == it['id'] for x in b2('/api/feed')['items']), 'shown again')
    ok(s2('/api/myshop/trust')['trust']['stale'] == [], 'still available does not count as out of date')
    it2 = s2('/api/items', 'POST', {'name': 'Top', 'price': 500, 'cat': 'top', 'size': 10, 'cond': 'Good'})['item']
    b1('/api/items/%d/soldreport' % it2['id'], 'POST', {'why': 'The shop told me'})
    sql("UPDATE sold_reports SET created_at = created_at - 5*86400000 WHERE item_rid = %d" % (it2['id'] - 100000)); sql("DELETE FROM config WHERE key='trust_at'"); tick()
    ok(not any(x['id'] == it2['id'] for x in b2('/api/feed')['items']), 'no answer in 24 working hours: hidden')
    T = s2('/api/myshop/trust')['trust']; ok(len(T['stale']) == 1 and T['noAns'].get(str(it2['id'])), 'counts as out of date: ' + T['stale'][0]['why'])
    s2('/api/myshop/sold/%d' % it2['id'], 'POST', {'ans': 'sold'}); ok(len(s2('/api/myshop/trust')['trust']['stale']) == 1, 'answering after no-answer does not count twice')

    # --- report a shop
    ok(b1('/api/shops/%s/report' % k2, 'POST', {'reason': 'Spam or fake shop'}).get('ok'), 'report a shop')
    ok(s2('/api/shops/%s/report' % k2, 'POST', {'reason': 'Spam or fake shop'}).get('error') == 'This is your own shop.', 'cannot report own shop')
    R = ad('/api/admin/trust/cases')['reports']; ok(len(R) == 1 and R[0]['reason'] == 'Spam or fake shop', 'admin sees the report')
    ad('/api/admin/trust/reports/%d' % R[0]['id'], 'POST', {'done': True}); ok(ad('/api/admin/trust/cases')['reports'][0]['status'] == 'done', 'report marked done')

    # --- timers: 48 hours without a shop reply goes to Kabati
    o5, _ = order(s2, b2, '@cee', done=False, code=nc())
    b2('/api/orders/%d/case' % o5, 'POST', {'act': 'open', 'type': 'never'})
    sql("UPDATE orders SET data = json_set(data, '$.case.dueAt', 1) WHERE id = %d" % o5); sql("DELETE FROM config WHERE key='trust_at'"); tick()
    b2('/api/feed'); bo = [o for o in b2('/api/orders')['orders'] if o['id'] == o5][0]; ok(bo['case']['status'] == 'kabati', 'no reply in 48h -> Kabati reviews')

    # --- ring: two shops with the same payout number, whose buyers only buy from each other
    k3s, _ = shop('k3@x.com', 'Ring A', '0799000777'); k4s, _ = shop('k4@x.com', 'Ring B', '0799000777')
    for i in range(3):
        f, _ = signin(b, 'f%d@x.com' % i)
        order(k3s, f, '@f%d' % i, code=nc()); order(k4s, f, '@f%d' % i, code=nc())
        oo = [o for o in f('/api/orders')['orders']]
        for o in oo: f('/api/orders/%d/rate' % o['id'], 'POST', {'desc': True, 'time': True, 'again': True})
    G = ad('/api/admin/trust/rings?fresh=1'); rings = G['rings']
    ok(len(rings) == 1 and len(rings[0]['shops']) == 2 and rings[0]['only'] == 3, 'ring found: %s' % json.dumps(rings[0] if rings else None))
    ok(not any(r for r in rings if k1 in r['shops']), 'Shop One not flagged')
    per = {x['shop']: x for x in G['per']}; ra = [v for k, v in per.items() if 'ring' in k][0]
    ok(ra['n'] < ra['rawN'], 'ring ratings count less: %s of %s' % (ra['n'], ra['rawN']))
    ad('/api/admin/trust/rings', 'POST', {'key': rings[0]['key'], 'act': 'wiped'})
    F = b2('/api/feed?keys=ring_a,ring_b'); ok(len(F['shops']) == 2 and all(x['trust']['n'] == 0 for x in F['shops'] if 'ring' in x['key']), 'wiped: ratings gone from shop pages')
    print('ERRORS?', [l for l in open('/tmp/wr.log').read().splitlines() if 'Error' in l or 'error' in l][-5:])
