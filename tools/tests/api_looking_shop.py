# Stage 8a-4: Looking For for sellers. Free shops get a live count only; Pro shops see posts for what they sell
# (never who posted), the demand summary, "I have this" with its limits, reporting, and the 7am/7pm line.
# Run against: npx wrangler dev --local --test-scheduled --var DEV_SHOW_CODES:1 --port 8787 (fresh state).
import subprocess, json, time
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
def sql(q):
    r = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', q], capture_output=True, text=True, cwd='.')
    try: return json.loads(r.stdout)[0]['results']
    except Exception: print('SQL ERR', r.stdout[-300:], r.stderr[-300:]); return []
P = F = 0
def ok(c, msg):
    global P, F
    if c: P += 1
    else: F += 1
    print(('PASS ' if c else 'FAIL ') + msg)
def signin(b, email):
    pg = b.new_page(); pg.goto(BASE); pg.wait_for_timeout(900)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(300)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail', email); c('[data-a=siSend]'); pg.wait_for_timeout(400)
    code = pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode', code); pg.wait_for_timeout(1200)
    return lambda path, method='GET', body=None: pg.evaluate("([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json())}))", [path, method, body])

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    subprocess.run(['curl', '-s', BASE + '/api/me'], capture_output=True)
    sql("INSERT OR REPLACE INTO config (key, value) VALUES ('pilot', '{\"gate\":false}')")
    A = signin(b, 'shopa@x.com'); Z = signin(b, 'shopz@x.com'); B = signin(b, 'buyb@x.com'); C = signin(b, 'buyc@x.com')
    shop = lambda name: {'name': name, 'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': '', 'stall': True, 'area': 'Ngara', 'location': 'Stall 4'}
    handleA = A('/api/myshop', 'POST', shop('Denim Den'))['shop']['handle']
    Z('/api/myshop', 'POST', shop('Zed Closet'))
    def piece(who, name, price, size, type, det=None, g='w'):
        return who('/api/items', 'POST', {'name': name, 'price': price, 'size': size, 'cond': 'Good', 'photos': [], 'g': g, 'type': type, 'det': det or {}})['item']
    a1 = piece(A, 'Blue flares', 1000, 10, 'jeans', {'leg': 'flared', 'rise': 'high'})
    a2 = piece(A, 'Flares 12', 900, 12, 'jeans', {'leg': 'flared'})
    piece(A, 'Red dress', 800, 10, 'dress')
    Z('/api/items', 'POST', {'name': 'Old top', 'price': 300, 'size': 10, 'cond': 'Good', 'photos': [], 'cat': 'top'})
    post = lambda who, **k: who('/api/wants', 'POST', dict({'g': 'w', 'type': 'jeans', 'det': {}, 'sizes': [10], 'max': 1500}, **k))['id']
    w1 = post(B, det={'leg': ['flared']}, note='For a trip')
    w2 = post(B, type='shoes', sizes=[38], max=0)
    w3 = post(C, det={'leg': ['skinny', 'flared']})
    w4 = post(C, sizes=[14])
    wown = post(A)

    # ---------- free shop ----------
    d = A('/api/shop/wants')
    ok(d['status'] == 200 and d['pro'] is False and d['count'] == 2 and 'posts' not in d, 'a free shop gets only a count of buyers in its sizes this week: %s' % d.get('count'))
    ok(A('/api/shop/wants/%d/pieces' % w1)['status'] == 403 and A('/api/shop/wants/%d/have' % w1, 'POST', {'item': a1['id']})['status'] == 403, 'and can’t open or answer posts')
    ok(B('/api/shop/wants')['status'] == 400, 'someone without a shop gets nothing')

    # ---------- Pro shop ----------
    A('/api/myshop/plan/trial', 'POST', {}); Z('/api/myshop/plan/trial', 'POST', {})
    d = A('/api/shop/wants')
    ids = sorted(x['id'] for x in d['posts'])
    ok(d['pro'] and d['scope'] == 'mine' and d['typed'] and ids == sorted([w1, w3]), 'a Pro shop sees posts in the types and sizes it sells: %s' % ids)
    p1 = [x for x in d['posts'] if x['id'] == w1][0]
    ok('who' not in p1 and 'user_id' not in p1 and 'email' not in json.dumps(d) and p1['note'] == 'For a trip', 'a post never says who posted it or who it is for')
    ok(p1['fits'] == 1 and p1['offered'] == [], 'each post says how many of the shop’s pieces fit')
    ok(d['demand'] == [{'g': 'w', 'type': 'jeans', 'n': 2, 'top': {'row': 'leg', 'opt': 'flared', 'n': 2}}], 'the summary counts buyers per type and their most shared wish: %s' % d['demand'])
    d = A('/api/shop/wants?scope=all')
    ok(sorted(x['id'] for x in d['posts']) == sorted([w1, w2, w3, w4]) and wown not in [x['id'] for x in d['posts']], '“All posts” shows every open post but the owner’s own')
    ok([x['id'] for x in A('/api/shop/wants?scope=all&type=w.shoes')['posts']] == [w2], 'the type filter')
    ok(A('/api/shop/wants?scope=all&sort=wanted')['posts'][0]['type'] == 'jeans' and A('/api/shop/wants?scope=all')['posts'][0]['id'] == w4, 'Most wanted puts the busiest type first; Newest the latest post')
    d = Z('/api/shop/wants')
    ok(d['pro'] and d['scope'] == 'all' and d['typed'] is False and len(d['posts']) == 5, 'a shop with no styled pieces sees all posts')

    # ---------- I have this ----------
    d = A('/api/shop/wants/%d/pieces' % w1)
    ok([x['name'] for x in d['pieces']] == ['Blue flares'] and d['pieces'][0]['met'] == 1 and d['pieces'][0]['of'] == 1, 'the picker lists the shop’s pieces that fit the size and price: %s' % [x['name'] for x in d['pieces']])
    ok(A('/api/shop/wants/%d/have' % w1, 'POST', {'item': a2['id']})['status'] == 400, 'a piece in the wrong size can’t be sent')
    ok(Z('/api/shop/wants/%d/have' % w1, 'POST', {'item': a1['id']})['status'] == 400, 'nor another shop’s piece')
    ok(A('/api/shop/wants/%d/have' % wown, 'POST', {'item': a1['id']})['status'] == 400, 'a shop can’t answer its owner’s own post')
    r = A('/api/shop/wants/%d/have' % w1, 'POST', {'item': a1['id']}); time.sleep(1)
    n = [x for x in B('/api/notes')['list'] if x['type'] == 'want']
    ok(r['status'] == 200 and len(n) == 1 and ('@%s has a piece for your Looking For (jeans)' % handleA.lstrip('@')) in n[0]['t'] and 'Blue flares' in n[0]['t'] and n[0]['item'] == a1['id'], '“I have this” tells the buyer, with the piece: %s' % (n and n[0]['t']))
    ok(A('/api/shop/wants/%d/have' % w1, 'POST', {'item': a1['id']})['status'] == 400, 'the same piece can’t be sent twice')
    m = B('/api/wants/%d/matches' % w1)
    ok(m['scores'][0]['id'] == a1['id'] and m['scores'][0]['offered'] is True, 'the buyer’s list marks it “The shop says: I have this”')
    ok([x for x in A('/api/shop/wants')['posts'] if x['id'] == w1][0]['offered'] == [a1['id']] and A('/api/shop/wants')['left'] == 9, 'the shop sees what it sent, and how many answers are left today')
    a3 = piece(A, 'Flares B', 1100, 10, 'jeans', {'leg': 'flared'}); a4 = piece(A, 'Flares C', 1200, 10, 'jeans', {'leg': 'flared'}); time.sleep(1)
    r3 = A('/api/shop/wants/%d/have' % w1, 'POST', {'item': a3['id']}); r4 = A('/api/shop/wants/%d/have' % w1, 'POST', {'item': a4['id']})
    ok(r3['status'] == 200 and r4['status'] == 400 and '2 pieces' in r4['error'], '2 pieces for one post: %s' % r4.get('error'))
    now = int(time.time() * 1000)
    sql('INSERT INTO want_offers (want_id, item_id, shop_id, created_at) VALUES ' + ','.join("(%d, 1, (SELECT shop_id FROM want_offers LIMIT 1), %d)" % (9000 + k, now) for k in range(8)))
    r = A('/api/shop/wants/%d/have' % w3, 'POST', {'item': a1['id']})
    ok(r['status'] == 400 and 'a day' in r['error'], '10 answers a day: %s' % r.get('error'))
    r = A('/api/shop/wants/%d/report' % w3, 'POST', {'why': 'Spam'})
    ok(r['status'] == 200 and 'Looking For post %d reported' % w3 in sql("SELECT text FROM feedback ORDER BY id DESC LIMIT 1")[0]['text'], 'a post can be reported to Kabati')

    # ---------- 7am / 7pm ----------
    subprocess.run(['curl', '-s', BASE + '/__scheduled?cron=0+4+*+*+*'], capture_output=True); time.sleep(2)
    n = [x for x in A('/api/notes')['list'] if x['type'] == 'lfshop']
    ok(len(n) == 1 and '2 new Looking For posts fit what you sell' in n[0]['t'], 'a Pro shop hears about new posts for what it sells: %s' % (n and n[0]['t']))
    ok(not [x for x in Z('/api/notes')['list'] if x['type'] == 'lfshop'], 'a shop with no styled pieces doesn’t')
    B('/api/wants/%d' % w1, 'DELETE')
    ok(sql('SELECT COUNT(*) AS c FROM want_offers WHERE want_id = %d' % w1)[0]['c'] == 0 and A('/api/shop/wants/%d/pieces' % w1)['status'] == 404, 'a removed post takes its answers with it')
    b.close()
print('\n%d passed, %d failed' % (P, F))
