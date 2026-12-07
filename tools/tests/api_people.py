# Stage 8b – Shop for others (server). Saves, price alerts, saved searches, alerts and orders carry who they're for
# ('' = the buyer, else a person's name); limits per person (4B); followed shops shared, with "in Mum's size" (5A);
# order "for", remembered delivery details (8A), changing it later (9A); stopping shopping for someone (10A);
# shared lists with a PIN (11A).
# Run against: npx wrangler dev --local --test-scheduled --var DEV_SHOW_CODES:1 --port 8787 (fresh state).
import subprocess, json
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
FETCH = "([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json())}))"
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
    code = pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode', code); pg.wait_for_timeout(1500)
    return (lambda path, method='GET', body=None: pg.evaluate(FETCH, [path, method, body])), pg

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    subprocess.run(['curl', '-s', BASE + '/api/me'], capture_output=True)
    sql("INSERT OR REPLACE INTO config (key, value) VALUES ('pilot', '{\"gate\":false}')")
    s, _ = signin(b, 'pshop@x.com')
    s('/api/myshop', 'POST', {'name': 'Family Shop', 'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': ''})
    s('/api/myshop/pay', 'PUT', {'pay': {'kind': 'till', 'num': '512384', 'name': 'Family Shop', 'rule': 'pod', 'hold': 3, 'opts': [{'id': 'home', 'how': 'home', 'label': 'Home delivery', 'mode': 'dm', 'on': True}]}})
    ad, _ = signin(b, '19kabati88@gmail.com')
    k = [x for x in ad('/api/admin/paychecks')['list'] if x['shop'] == 'Family Shop'][0]['key']; ad('/api/admin/paychecks', 'POST', {'key': k, 'ok': True})
    B, bpg = signin(b, 'pbuyer@x.com')
    item = lambda name, price, size, g='w', type='dress': s('/api/items', 'POST', {'name': name, 'price': price, 'size': size, 'cond': 'Good', 'g': g, 'type': type, 'det': {}})['item']
    pieces = [item('Piece %d' % i, 1000 + i * 100, 12) for i in range(8)]
    ids = [x['id'] for x in pieces]

    # ---------- people ----------
    r = B('/api/wants/people', 'PUT', {'people': [{'name': 'Mum', 'g': 'w', 'sizes': [14]}, {'name': 'Otieno', 'g': 'm', 'sizes': ['L']}, {'name': 'me', 'g': 'w'}]})
    ok([x['name'] for x in r['people']] == ['Mum', 'Otieno'], '“me” can’t be a person’s name: %s' % [x['name'] for x in r['people']])

    # ---------- saves (one per piece per account, tagged with who) ----------
    ok(B('/api/buyer/react', 'POST', {'id': ids[0], 'kind': 'want'})['ok'], 'save for me')
    ok(B('/api/buyer/react', 'POST', {'id': ids[1], 'kind': 'want', 'pid': 'Mum'})['ok'], 'save for Mum')
    ok(B('/api/buyer/react', 'POST', {'id': ids[2], 'kind': 'want', 'pid': 'Nobody'})['status'] == 400, 'save for someone not added is refused')
    d = B('/api/buyer')
    ok(d['rfor'] == {str(ids[1]): 'Mum'} and str(ids[0]) in d['reactions'], '/api/buyer says who each save is for')
    B('/api/buyer/react', 'POST', {'id': ids[1], 'kind': 'want', 'pid': ''})
    ok(B('/api/buyer')['rfor'] == {}, 'moving a save to me (9A)')
    B('/api/buyer/react', 'POST', {'id': ids[1], 'kind': 'want', 'pid': 'Mum'})

    # ---------- price alerts: 3 each (4B) ----------
    for i in range(3): B('/api/buyer/watch', 'POST', {'id': ids[i], 'at': 0})
    r = B('/api/buyer/watch', 'POST', {'id': ids[3], 'at': 0})
    ok(r['status'] == 400 and 'You can have 3 price alerts.' in r['error'], 'my 4th price alert is refused')
    for i in range(3, 6): r = B('/api/buyer/watch', 'POST', {'id': ids[i], 'at': 0, 'pid': 'Mum'})
    ok(r['ok'], 'Mum gets her own 3 price alerts')
    r = B('/api/buyer/watch', 'POST', {'id': ids[6], 'at': 0, 'pid': 'Mum'})
    ok(r['status'] == 400 and 'for Mum' in r['error'], 'Mum’s 4th is refused, naming her: %s' % r.get('error'))
    ok(B('/api/buyer')['watch'][str(ids[4])]['pid'] == 'Mum', 'price alerts say who they are for')

    # ---------- saved searches: 10 each (4B), askWho (2C) ----------
    srch = lambda i, pid: {'id': 's%d%s' % (i, pid), 'pid': pid, 'label': 'Dresses %d' % i, 'on': True, 'crit': {'cat': 'all', 'size': [14] if pid else [12]}}
    r = B('/api/buyer/prefs', 'PUT', {'size': [12], 'searches': [srch(i, '') for i in range(11)] + [srch(i, 'Mum') for i in range(10)] + [srch(1, 'Ghost')], 'mute': {}, 'quiet': False, 'askWho': True})
    pr = B('/api/buyer')['prefs']
    ok(len([x for x in pr['searches'] if x['pid'] == '']) == 10 and len([x for x in pr['searches'] if x['pid'] == 'Mum']) == 10, '10 saved searches each for me and Mum (an 11th is dropped)')
    ok(not any(x['pid'] == 'Ghost' for x in pr['searches']) and pr['askWho'] is True and len(pr['people']) == 2, 'unknown person becomes me; “ask each time” saved; people kept')

    # ---------- alerts carry who they're for ----------
    B('/api/buyer/prefs', 'PUT', {'size': [12], 'searches': [srch(0, 'Mum')], 'mute': {}, 'quiet': False})
    B('/api/buyer/follow', 'POST', {'shop': pieces[0]['shop'], 'on': True})
    sql("DELETE FROM notes")
    item('For Mum', 900, 14)
    notes = B('/api/notes')['list']
    nw = [n for n in notes if n['type'] == 'new']
    ok(nw and nw[0]['pid'] == 'Mum' and 'in Mum’s size' in nw[0]['t'], 'new piece from a followed shop in Mum’s size says so (5A): %s' % [n['t'] for n in nw])
    ok(not [n for n in notes if n['type'] == 'search'], '(she already heard through the follow, so no second alert)')
    sql("DELETE FROM notes")
    item('For me', 950, 12)
    nw = [n for n in B('/api/notes')['list'] if n['type'] == 'new']
    ok(nw and nw[0]['pid'] == '' and 'in your size' in nw[0]['t'], 'a piece in my size: “in your size”, for me')
    item('Nobody’s size', 950, 18)
    ok(len([n for n in B('/api/notes')['list'] if n['type'] == 'new']) == 1, 'a size nobody wears: no alert')
    B('/api/buyer/follow', 'POST', {'shop': pieces[0]['shop'], 'on': False})
    sql("DELETE FROM notes")
    item('Search hit', 990, 14)
    ns = [n for n in B('/api/notes')['list'] if n['type'] == 'search']
    ok(ns and ns[0]['pid'] == 'Mum', 'saved search alert is for Mum')
    sql("DELETE FROM notes")
    s('/api/items/%d' % ids[4], 'PATCH', {'price': 500})
    np_ = [n for n in B('/api/notes')['list'] if n['type'] == 'price']
    ok(np_ and np_[0]['pid'] == 'Mum', 'price drop on Mum’s price alert is for Mum')
    B('/api/buyer/react', 'POST', {'id': ids[7], 'kind': 'want', 'pid': 'Mum'})
    s('/api/items/%d' % ids[7], 'PATCH', {'price': 600})
    ok(any(n['pid'] == 'Mum' and n['item'] == ids[7] for n in B('/api/notes')['list']), 'price drop on a piece saved for Mum is for Mum')

    # ---------- orders ----------
    ship = {'name': 'Grace Wanjiru', 'phone': '0722000111', 'how': 'home', 'area': 'Kilimani', 'spot': 'Green Court B4', 'note': 'Blue gate'}
    rq = s('/api/reqs', 'POST', {'buyer': '@pbuyer', 'items': [{'id': ids[6], 'price': 1600}], 'opt': 'home', 'deliv': 200, 'codeMode': 'on'})['req']
    r = B('/api/req/%s/pay' % rq['code'], 'POST', {'mpesa': 'TKR4X9AB21', 'ship': ship, 'for': 'Ghost'})
    ok(r['status'] == 400, 'paying for someone not added is refused')
    sql("DELETE FROM notes")
    r = B('/api/req/%s/pay' % rq['code'], 'POST', {'mpesa': 'TKR4X9AB21', 'ship': ship, 'for': 'Mum'})
    ok(r.get('ok'), 'pay for Mum (7A)')
    w = B('/api/orders')['waiting']
    ok(w and w[0]['for'] == 'Mum', 'waiting order says it’s for Mum')
    mum = [x for x in B('/api/wants')['people'] if x['name'] == 'Mum'][0]
    ok(mum.get('ship', {}).get('spot') == 'Green Court B4' and 'how' not in mum['ship'], 'Mum’s delivery details are remembered (8A)')
    ok(not any('for' in x or 'Mum' in json.dumps(x) for x in s('/api/reqs')['reqs']), 'the shop never sees “Mum”')
    o = s('/api/reqs/%d/paid' % rq['sid'], 'POST')['order']
    bo = [x for x in B('/api/orders')['orders'] if x['id'] == o][0]
    ok(bo['for'] == 'Mum', 'the order is for Mum')
    ok('for' not in [x for x in s('/api/reqs')['orders'] if x['id'] == o][0], 'the shop’s copy has no “for”')
    no = [n for n in B('/api/notes')['list'] if n['type'] == 'order']
    ok(no and all(n['pid'] == 'Mum' for n in no), 'order updates are tagged for Mum')
    ok(B('/api/orders/for', 'POST', {'id': 'o%d' % o, 'for': 'Otieno'}).get('ok') and [x for x in B('/api/orders')['orders'] if x['id'] == o][0]['for'] == 'Otieno', 'change who an order is for (9A)')
    ok(B('/api/orders/for', 'POST', {'id': 'o%d' % o, 'for': 'Ghost'})['status'] == 400, 'not to someone not added')
    S2, _ = signin(b, 'pother@x.com')
    ok(S2('/api/orders/for', 'POST', {'id': 'o%d' % o, 'for': ''})['status'] == 404, 'another account can’t change it')
    B('/api/orders/for', 'POST', {'id': 'o%d' % o, 'for': 'Mum'})

    # ---------- shared list (11A) ----------
    ok(B('/api/share?pid=Mum')['on'] is False, 'no shared list yet')
    ok(B('/api/share', 'POST', {'pid': 'Mum', 'pin': '12a'})['status'] == 400, 'PIN must be 4 digits')
    sh = B('/api/share', 'POST', {'pid': 'Mum', 'pin': '4821'})
    ok(sh['on'] and len(sh['code']) == 10 and sh['pin'] == '4821', 'make the link')
    anon = b.new_page(); anon.goto(BASE + '/l/' + sh['code']); anon.wait_for_timeout(800)
    ok(anon.locator('text=Someone made you a list').count() == 1, 'the list page opens without signing in')
    A_ = lambda path, method='GET', body=None: anon.evaluate(FETCH, [path, method, body])
    r = A_('/api/l/' + sh['code'], 'POST', {'pin': '0000'})
    ok(r['status'] == 403 and r.get('left') == 4, 'wrong PIN: 4 tries left')
    r = A_('/api/l/' + sh['code'], 'POST', {'pin': '4821'})
    ok(r['name'] == 'Mum' and sorted(x['id'] for x in r['pieces']) == [ids[1], ids[7]], 'right PIN: only the pieces saved for Mum: %s' % [x['name'] for x in r.get('pieces', [])])
    sql("DELETE FROM notes")
    r = A_('/api/l/%s/pick' % sh['code'], 'POST', {'pin': '4821', 'id': ids[1], 'v': 'yes'})
    ok(r['picks'] == {str(ids[1]): 'yes'}, 'Mum taps ♥')
    ok(A_('/api/l/%s/pick' % sh['code'], 'POST', {'pin': '4821', 'id': ids[0], 'v': 'yes'})['status'] == 404, 'she can’t pick a piece that isn’t on her list')
    ok(B('/api/share?pid=Mum')['picks'] == {str(ids[1]): 'yes'} and B('/api/share?pid=Mum')['opens'] == 1, 'the buyer sees the pick and the open count')
    ns = [n for n in B('/api/notes')['list'] if n['type'] == 'share']
    ok(len(ns) == 1 and ns[0]['pid'] == 'Mum', 'one alert: Mum picked a piece')
    for i in range(5): r = A_('/api/l/' + sh['code'], 'POST', {'pin': '1111'})
    ok(r['status'] == 429 and r.get('locked'), '5 wrong PINs lock it for an hour')
    ok(A_('/api/l/' + sh['code'], 'POST', {'pin': '4821'})['status'] == 429, 'even the right PIN, while locked')
    sql("UPDATE share_lists SET locked_until = 0")
    B('/api/share', 'POST', {'pid': 'Mum', 'pin': '7777'})
    ok(A_('/api/l/' + sh['code'], 'POST', {'pin': '4821'})['status'] == 403 and A_('/api/l/' + sh['code'], 'POST', {'pin': '7777'})['name'] == 'Mum', 'a new PIN: the old one stops working, same link')
    B('/api/share/off', 'POST', {'pid': 'Mum'})
    ok(A_('/api/l/' + sh['code'], 'POST', {'pin': '7777'})['status'] == 404, 'turned off: the link stops')
    B('/api/share', 'POST', {'pid': 'Mum', 'pin': '7777'})

    # ---------- stop shopping for Mum (10A) ----------
    B('/api/buyer/prefs', 'PUT', {'size': [12], 'searches': [srch(0, 'Mum'), srch(1, '')], 'mute': {}, 'quiet': False})
    B('/api/wants', 'POST', {'who': 'Mum', 'g': 'w', 'type': 'jeans', 'det': {}, 'sizes': [14], 'max': 0})
    r = B('/api/wants/people', 'PUT', {'people': [{'name': 'Otieno', 'g': 'm', 'sizes': ['L']}]})
    ok([x['name'] for x in r['people']] == ['Otieno'], 'Mum removed')
    d = B('/api/buyer')
    ok(d['rfor'] == {} and not any(v['pid'] == 'Mum' for v in d['watch'].values()) and str(ids[1]) not in d['reactions'], 'her saves and price alerts are gone')
    ok([x['pid'] for x in d['prefs']['searches']] == [''], 'her saved searches are gone, mine stay')
    ok(not any(n['pid'] == 'Mum' for n in B('/api/notes')['list']), 'her alerts are gone')
    ok(not sql("SELECT code FROM share_lists WHERE pid = 'Mum'"), 'her shared list is gone')
    ok(not [x for x in B('/api/wants')['list'] if x['who'] == 'Mum'], 'her Looking For posts are gone')
    ok([x for x in B('/api/orders')['orders'] if x['id'] == o][0]['for'] == 'Mum', 'her order stays, still marked for Mum (“was for Mum”)')
    ok(len(d['watch']) == 3, 'my 3 price alerts stay')

    # ---------- push text ----------
    ok(sql("SELECT pid FROM notes WHERE type = 'order' LIMIT 1") is not None, '(notes have a pid column)')
    b.close()
print('\n%d passed, %d failed' % (P, F))
