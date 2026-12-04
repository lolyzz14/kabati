# Stage 7c: feed pages. Filters, search and order on the server, 40 pieces at a time; shop pages, ids and keys.
# Run against: npx wrangler dev --local --test-scheduled --var DEV_SHOW_CODES:1 --port 8787 (fresh state).
import subprocess, json, time, random
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
def sql(q):
    r = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', q], capture_output=True, text=True, cwd='.')
    try: return json.loads(r.stdout)[0]['results']
    except Exception: print('SQL ERR', r.stdout[-300:], r.stderr[-300:]); return []
def sqlfile(lines):
    open('/tmp/fp_seed.sql', 'w').write('\n'.join(lines))
    subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--file', '/tmp/fp_seed.sql'], capture_output=True, text=True, cwd='.')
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
    code = pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode', code); pg.wait_for_timeout(300); pg.wait_for_timeout(900)
    f = lambda path, method='GET', body=None: pg.evaluate("([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json())}))", [path, method, body])
    return f, pg

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    get = lambda path: json.loads(subprocess.run(['curl', '-s', BASE + path], capture_output=True, text=True).stdout)
    get('/api/me')
    sql("INSERT OR REPLACE INTO config (key, value) VALUES ('pilot', '{\"gate\":false}')")
    shops = []
    for n, (name, area) in enumerate([('Denim Den', 'Ngara'), ('Mama Mtumba', 'Gikomba'), ('Kids Corner', 'Ngara')]):
        s, _ = signin(b, 'fp%d@x.com' % n)
        r = s('/api/myshop', 'POST', {'name': name, 'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': '', 'stall': True, 'area': area, 'location': 'Stall 4'})
        shops.append((s, r['shop']['key']))
    ids = {k: sql("SELECT id FROM shops WHERE handle = '%s'" % k)[0]['id'] for _, k in shops}
    # 150 pieces: shop 0 gets 70 (so a shop page passes one page), the others 40 each. Sizes 8-16, a few men's (letters) and home.
    random.seed(7); now = int(time.time() * 1000); lines = []; n = 0
    names = ['Denim jacket', 'Floral dress', 'Linen shirt', 'Wool cardigan', 'Pleated skirt', 'Mom jeans', 'Silk top', 'Cushion cover']
    for si, cnt in [(0, 70), (1, 40), (2, 40)]:
        k = shops[si][1]
        for j in range(cnt):
            n += 1
            nm = names[(n * 3 + si) % len(names)]
            cat = 'pillow' if nm == 'Cushion cover' else ('outer' if 'jacket' in nm else 'dress' if 'dress' in nm else 'top')
            size = None if cat == 'pillow' else (['M', 'L'][n % 2] if n % 11 == 0 else [8, 10, 12, 14, 16][n % 5])
            d = json.dumps({'cat': cat, 'size': size, 'cond': 'Good'})
            lines.append("INSERT INTO items (id, shop_id, code, name, price, data, photos, status, created_at) VALUES ('fp%d', '%s', 'X%03d', '%s', %d, '%s', '[]', 'live', %d);" % (n, ids[k], n, nm, 200 + (n * 37) % 1500, d, now - n * 60000))
    sqlfile(lines)
    total = len(lines)
    want = lambda cond: sql("SELECT COUNT(*) AS c FROM items i WHERE status = 'live' AND " + cond)[0]['c']

    # ---------- pages ----------
    seen, o, pages = [], 0, 0
    while True:
        d = get('/api/feed?g=w&o=%d' % o); pages += 1
        seen += [x['id'] for x in d['items']]; o = d['next']
        if d['done'] or pages > 10: break
    women = want("(json_type(data, '$.size') != 'text' OR json_type(data, '$.size') IS NULL)")
    ok(len(get('/api/feed?g=w')['items']) == 40, 'first page has 40 pieces')
    ok(len(seen) == women and len(set(seen)) == len(seen), 'paging reaches every piece once: %d of %d (%d pages)' % (len(seen), women, pages))
    d0 = get('/api/feed?g=w')
    ok(all(x['created'] >= y['created'] for x, y in zip(d0['items'], d0['items'][1:])), 'newest first')
    ok(set(s['key'] for s in d0['shops']) == set(x['shop'] for x in d0['items']), 'only the shops the page needs are sent')

    # ---------- filters ----------
    def all_pages(qs):
        out, o = [], 0
        for _ in range(20):
            d = get('/api/feed?' + qs + '&o=%d' % o); out += d['items']; o = d['next']
            if d['done']: break
        return out
    s14 = all_pages('g=w&size=14')
    exp = want("(json_extract(data, '$.size') = 14 OR json_extract(data, '$.cat') IN ('home','pillow'))")
    ok(len(s14) == exp and all(x['size'] in (14, None) for x in s14), 'size 14 (plus home pieces): %d of %d' % (len(s14), exp))
    sz = all_pages('g=w&size=10,12')
    ok(all(x['size'] in (10, 12, None) for x in sz) and len(sz) == want("(json_extract(data, '$.size') IN (10,12) OR json_extract(data, '$.cat') IN ('home','pillow'))"), 'two sizes')
    men = all_pages('g=m')
    ok(len(men) == want("(json_type(data, '$.size') = 'text' OR json_extract(data, '$.cat') IN ('home','pillow'))") and all(x['size'] in ('M', 'L', None) for x in men), "men's sizes only for men")
    jk = all_pages('g=w&cat=clothes&sub=jacket&size=14')
    ok(len(jk) > 0 and all('jacket' in x['name'].lower() and x['size'] == 14 for x in jk) and len(jk) == want("name LIKE '%jacket%' AND json_extract(data, '$.size') = 14"), 'size 14 jackets, from every shop: %d' % len(jk))
    hm = all_pages('g=w&cat=home')
    ok(len(hm) > 0 and all(x['cat'] == 'pillow' for x in hm), 'home pieces')
    q = all_pages('g=w&q=denim')
    ok(len(q) > 0 and all('denim' in x['name'].lower() or x['shop'] == shops[0][1] for x in q), 'search "denim" (name or shop): %d' % len(q))
    qs = all_pages('g=w&q=' + 'mama')
    ok(len(qs) > 0 and all(x['shop'] == shops[1][1] for x in qs), 'search by shop name')
    ar = all_pages('g=w&area=Gikomba')
    ok(len(ar) > 0 and all(x['shop'] == shops[1][1] for x in ar), 'area filter')
    mx = all_pages('g=w&max=500')
    ok(len(mx) > 0 and all(x['price'] < 500 for x in mx), 'under 500')
    lo = all_pages('g=w&sort=low')
    ok([x['price'] for x in lo] == sorted(x['price'] for x in lo), 'cheapest first, across pages')
    ex = all_pages('g=w&x=' + shops[0][1])
    ok(len(ex) > 0 and not any(x['shop'] == shops[0][1] for x in ex), "a seller doesn't get her own pieces in the feed")

    # ---------- shop page, ids, keys ----------
    sp = get('/api/feed?shop=' + shops[0][1])
    ok(len(sp['items']) == 70 and [s['key'] for s in sp['shops']] == [shops[0][1]], 'shop page: all 70 pieces of that shop')
    sn, _ = signin(b, 'fpnew@x.com'); nk = sn('/api/myshop', 'POST', {'name': 'Brand New', 'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': ''})['shop']['key']
    e = get('/api/feed?shop=' + nk)
    ok([s['key'] for s in e['shops']] == [nk] and not e['items'], 'a new shop with no pieces yet still has a shop page')
    pick = [seen[0], seen[60], seen[100]]
    di = get('/api/feed?ids=' + ','.join(map(str, pick)))
    ok(sorted(x['id'] for x in di['items']) == sorted(pick), 'pieces by number (saved pieces, links)')
    dk = get('/api/feed?keys=' + shops[2][1])
    ok([s['key'] for s in dk['shops']] == [shops[2][1]] and not dk['items'], 'shops by key (followed shops)')

    # ---------- hidden pieces ----------
    rid = pick[0] - 100000
    sql("INSERT INTO sold_reports (item_rid, shop_id, user_id, why, status, created_at) VALUES (%d, '%s', 'a', 'x', 'noans', %d)" % (rid, ids[shops[0][1]], now))
    ok(pick[0] not in [x['id'] for x in all_pages('g=w')], 'a piece with an unanswered "Already sold?" is hidden')

    # ---------- the app ----------
    pg = b.new_page(viewport={'width': 375, 'height': 760}); reqs = []
    pg.on('request', lambda r: reqs.append(r.url) if '/api/feed' in r.url else None)
    pg.goto(BASE); pg.wait_for_timeout(1500)
    ev = lambda c: pg.evaluate("c=>window.__kb.ev(c)", c)
    n1 = ev("ITEMS.length")
    ok(n1 == 40 or n1 == ev("FQ.done?ITEMS.length:-1"), 'app loads one page first: %s pieces' % n1)
    ev("S.size=0;S.idx=0;render();true"); pg.wait_for_timeout(1200)  # all sizes, so there are several pages
    ev("S.mode='buyer';S.screen='feed';S.idx=34;render();true"); pg.wait_for_timeout(1500)
    ok(ev("ITEMS.length") >= 80 and any('o=40' in u for u in reqs), 'swiping near the end loads the next 40: %s' % ev("ITEMS.length"))
    ev("S.size=14;S.idx=0;render();true"); pg.wait_for_timeout(1200)
    L = ev("feedList().map(function(x){return x.size})")
    ok(len(L) > 0 and all(z in (14, None) for z in L) and any('size=14' in u for u in reqs), 'changing the size asks the server: %d pieces' % len(L))
    ev("S.size=0;S.query='zzzz-nothing';S.idx=0;render();true"); pg.wait_for_timeout(1200)
    ok('Nothing fits these filters yet' in pg.inner_text('body'), 'no matches: the usual "Nothing fits" card')
    ev("S.query='';render();true"); pg.wait_for_timeout(800)
    ev("A.goShop('%s');true" % shops[0][1]); pg.wait_for_timeout(1500)
    ok(ev("items().filter(function(x){return x.shop==='%s'}).length" % shops[0][1]) == 69, 'opening a shop loads all its pieces (70, less the hidden one)')
    pg2 = b.new_page(viewport={'width': 375, 'height': 760}); pg2.goto(BASE + '/?shop=' + shops[2][1]); pg2.wait_for_timeout(2500)
    ok(pg2.evaluate("c=>window.__kb.ev(c)", "S.screen==='shop'&&S.shopId==='%s'" % shops[2][1]), 'a shop link (?shop=) opens that shop')
    errs = []; pg3 = b.new_page(); pg3.on('pageerror', lambda e: errs.append(str(e))); pg3.goto(BASE); pg3.wait_for_timeout(1500)
    ok(not errs, 'no page errors: %s' % errs[:2])
    print('%d/%d passed' % (P, P + F))
