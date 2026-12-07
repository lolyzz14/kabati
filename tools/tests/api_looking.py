# Stage 8a: Looking For. Style details on pieces, the feed's Women/Men and type filters, buyers' posts,
# the ranked list (20C), must-haves, close-match alerts, the 5-post limit, "Still looking?" and people.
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
    f = lambda path, method='GET', body=None: pg.evaluate("([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json())}))", [path, method, body])
    return f, pg

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    get = lambda path: json.loads(subprocess.run(['curl', '-s', BASE + path], capture_output=True, text=True).stdout)
    get('/api/me')
    sql("INSERT OR REPLACE INTO config (key, value) VALUES ('pilot', '{\"gate\":false}')")
    A, _ = signin(b, 'lfseller@x.com')
    r = A('/api/myshop', 'POST', {'name': 'Denim Den', 'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': '', 'stall': True, 'area': 'Ngara', 'location': 'Stall 4'})
    keyA = r['shop']['key']
    B, _ = signin(b, 'lfbuyer@x.com')
    C, _ = signin(b, 'lfbuyer2@x.com')
    def piece(name, price, size, g=None, type=None, det=None, cat=None):
        body = {'name': name, 'price': price, 'size': size, 'cond': 'Good', 'photos': []}
        if g: body.update({'g': g, 'type': type, 'det': det or {}})
        if cat: body['cat'] = cat
        return A('/api/items', 'POST', body)

    # ---------- style details on pieces ----------
    r = piece('Blue flares', 1000, 10, 'w', 'jeans', {'leg': 'flared', 'rise': 'high', 'colour': ['blue', 'navy', 'black', 'red'], 'fabric': 'denim', 'bad key!': 'x', 'stretch': 'NOT OK'})
    a = r.get('item', {})
    ok(r['status'] == 200 and a.get('g') == 'w' and a.get('type') == 'jeans' and a.get('cat') == 'bottom', 'a piece saves its Women/Men, type and old group')
    ok(a.get('det') == {'leg': 'flared', 'rise': 'high', 'colour': ['blue', 'navy', 'black'], 'fabric': 'denim'}, 'details are cleaned: one pick a row, 3 colours at most, odd keys and values dropped: %s' % a.get('det'))
    r = piece('Old style top', 500, 12, cat='top')
    old = r.get('item', {})
    ok(r['status'] == 200 and old.get('type') == '' and old.get('cat') == 'top', 'a piece without a type still saves (older phones)')
    r = piece('No type', 500, 12, 'w', 'spaceship')
    ok(r['status'] == 400, 'an unknown type with no group is refused')
    r = piece('Sun hat', 400, None, 'w', 'hat', {'style': 'sun_hat'})
    hat = r.get('item', {})
    ok(r['status'] == 200 and hat.get('size') is None and hat.get('cat') == 'acc', 'a hat needs no size')
    r = piece('Mens sneakers', 1800, 42, 'm', 'shoes', {'style': 'sneakers'})
    shoe = r.get('item', {})
    ok(r['status'] == 200 and shoe.get('g') == 'm', 'men’s shoes with a number size save as men’s')
    r = A('/api/items/%d' % old['id'], 'PATCH', {'style': {'g': 'w', 'type': 'shirt', 'det': {'style': 'blouse'}}})
    ok(r['status'] == 200 and r['item']['type'] == 'shirt' and r['item']['det'] == {'style': 'blouse'} and r['item']['cat'] == 'top', 'Stock → Add style saves the type and details on an old piece')
    ok(sql("SELECT json_extract(data, '$.srt') AS t FROM items WHERE rowid = %d" % (old['id'] - 100000))[0]['t'] > 0, 'and marks it sorted')
    r = A('/api/items/%d' % old['id'], 'PATCH', {'style': {'g': 'w', 'type': 'nope'}})
    ok(r['status'] == 400, 'a bad type is refused on a change')
    r = C('/api/items/%d' % old['id'], 'PATCH', {'style': {'g': 'w', 'type': 'dress'}})
    ok(r['status'] in (400, 404), 'someone else can’t change a piece’s style')

    # ---------- the feed ----------
    piece('Mom jeans', 900, 10, cat='bottom')  # no type: the name says jeans
    d = get('/api/feed?g=w&cat=clothes&sub=jeans')
    ok(sorted(x['name'] for x in d['items']) == ['Blue flares', 'Mom jeans'], 'the Jeans filter finds typed jeans and pieces named jeans: %s' % [x['name'] for x in d['items']])
    d = get('/api/feed?g=w&cat=clothes&sub=shirt')
    ok([x['name'] for x in d['items']] == ['Old style top'], 'a picked type wins over the name')
    dw = [x['name'] for x in get('/api/feed?g=w')['items']]; dm = [x['name'] for x in get('/api/feed?g=m')['items']]
    ok('Mens sneakers' in dm and 'Mens sneakers' not in dw and 'Blue flares' in dw and 'Blue flares' not in dm, 'Women/Men comes from the piece, not the kind of size')
    d = [x['name'] for x in get('/api/feed?g=w&size=10')['items']]
    ok('Sun hat' in d and 'Blue flares' in d and 'Old style top' not in d, 'a clothes size never hides hats: %s' % d)
    d = [x['name'] for x in get('/api/feed?g=m&size=L')['items']]
    ok('Mens sneakers' in d, 'or shoes')

    # ---------- posts ----------
    ok(get('/api/wants').get('error') == 'Sign in first.', 'posts need a sign-in')
    post = {'g': 'w', 'type': 'jeans', 'det': {'leg': ['flared', 'skinny'], 'rise': ['high'], 'junk row': ['x'], 'fabric': ['not_sure']}, 'sizes': [10], 'max': 1500, 'note': 'For a trip', 'who': ''}
    r = B('/api/wants', 'POST', dict(post, sizes=[]))
    ok(r['status'] == 400 and 'size' in r['error'], 'a post needs a size: %s' % r.get('error'))
    r = B('/api/wants', 'POST', dict(post, type='spaceship'))
    ok(r['status'] == 400, 'and a real type')
    r = B('/api/wants', 'POST', dict(post, g='x'))
    ok(r['status'] == 400, 'and Women or Men')
    r = B('/api/wants', 'POST', post)
    ok(r['status'] == 200 and r.get('id'), 'a post saves')
    wid = r['id']
    r = B('/api/wants', 'POST', {'g': 'w', 'type': 'bag', 'det': {}, 'sizes': []})
    ok(r['status'] == 200, 'a bag post needs no size')
    bagid = r['id']

    # more pieces: b = flared, rise not said; c = straight + high; d = wrong size; e = too dear; f = men's
    pb = piece('Flares no rise', 1200, 10, 'w', 'jeans', {'leg': 'flared'})['item']
    pc = piece('Straight high', 800, 10, 'w', 'jeans', {'leg': 'straight', 'rise': 'high'})['item']
    piece('Flares size 12', 800, 12, 'w', 'jeans', {'leg': 'flared', 'rise': 'high'})
    piece('Dear flares', 2000, 10, 'w', 'jeans', {'leg': 'flared', 'rise': 'high'})
    piece('Mens jeans', 800, 10, 'm', 'jeans', {'leg': 'slim'})
    pn = piece('Jeans nothing said', 700, 10, 'w', 'jeans', {})['item']
    time.sleep(0.5)
    d = B('/api/wants')
    mine = [x for x in d['list'] if x['id'] == wid][0]
    ok(mine['det'] == {'leg': ['flared', 'skinny'], 'rise': ['high']} and mine['max'] == 1500 and mine['sizes'] == [10] and mine['note'] == 'For a trip', 'the post is cleaned and kept: %s' % mine['det'])
    ok(mine['n'] == 4 and mine['close'] == 1 and mine['top'][0] == a['id'], 'the list counts pieces that fit type, size and price: n=%s close=%s' % (mine['n'], mine['close']))
    ok(len(d['items']) >= 3 and any(s['key'] == keyA for s in d['shops']), 'and sends the closest pieces with their shop')
    m = B('/api/wants/%d/matches' % wid)
    order = [x['name'] for x in m['items']]
    ok(order == ['Blue flares', 'Flares no rise', 'Straight high', 'Jeans nothing said'], 'closest first; a skipped detail scores half, and a met wish beats a guess: %s' % order)
    sc = {s['id']: s for s in m['scores']}
    ok(sc[a['id']]['met'] == 2 and sc[a['id']]['of'] == 2 and sc[a['id']]['close'] and sc[pb['id']]['met'] == 1 and sc[pb['id']]['unknown'] == 1 and not sc[pb['id']]['close'], 'each piece says how many wishes it meets')
    ok(C('/api/wants/%d/matches' % wid)['status'] == 404, 'only the buyer sees their post')
    r = B('/api/wants/%d' % wid, 'PATCH', dict(post, must=['leg']))
    order = [x['name'] for x in B('/api/wants/%d/matches' % wid)['items']]
    ok(r['status'] == 200 and order == ['Blue flares', 'Flares no rise'], '“must have” hides pieces that miss it, or where the shop hasn’t said: %s' % order)
    B('/api/wants/%d' % wid, 'PATCH', dict(post, must=['rise']))
    order = [x['name'] for x in B('/api/wants/%d/matches' % wid)['items']]
    ok(order == ['Blue flares', 'Straight high'], 'must-have on another row: %s' % order)
    B('/api/wants/%d' % wid, 'PATCH', post)
    # a seller's own post never lists their own pieces
    r = A('/api/wants', 'POST', post)
    ok(A('/api/wants/%d/matches' % r['id'])['n'] == 0, 'a shop’s own pieces are not in its owner’s list')

    # ---------- alerts ----------
    notes = lambda who: [n for n in who('/api/notes')['list'] if n['type'] == 'want']
    ok(len(notes(B)) == 0, 'no alert for pieces that were there before the post')
    px = piece('Skinny high', 1100, 10, 'w', 'jeans', {'leg': 'skinny', 'rise': 'high'})['item']
    time.sleep(1.2)
    n = notes(B)
    ok(len(n) == 1 and 'Skinny high' in n[0]['t'] and '2 of 2 wishes' in n[0]['t'] and n[0]['item'] == px['id'], 'a new piece that meets every wish tells the buyer: %s' % (n and n[0]['t']))
    ok(len(notes(A)) == 0, 'but not the shop’s own owner')
    A('/api/items/%d' % px['id'], 'PATCH', {'style': {'g': 'w', 'type': 'jeans', 'det': {'leg': 'skinny', 'rise': 'high'}}}); time.sleep(1)
    ok(len(notes(B)) == 1, 'the same piece is never told twice')
    piece('Wide high', 900, 10, 'w', 'jeans', {'leg': 'wide_leg', 'rise': 'high'}); time.sleep(1)
    ok(len(notes(B)) == 1, 'a piece that misses a wish is not told')
    B('/api/wants/%d' % wid, 'PATCH', dict(post, near=True))
    piece('Baggy high', 900, 10, 'w', 'jeans', {'leg': 'baggy', 'rise': 'high'}); time.sleep(1)
    n = notes(B)
    ok(len(n) == 2 and '1 of 2 wishes' in n[0]['t'], 'unless the buyer asked for “miss just one”: %s' % (n and n[0]['t']))
    A('/api/items/%d' % pn['id'], 'PATCH', {'style': {'g': 'w', 'type': 'jeans', 'det': {'leg': 'flared', 'rise': 'high'}}}); time.sleep(1)
    ok(len(notes(B)) == 3, 'sorting an old piece in Stock tells the buyer too')
    piece('Tote', 600, None, 'w', 'bag', {'style': 'tote'}); time.sleep(1)
    n = notes(B)
    ok(len(n) == 4 and 'bag' in n[0]['t'], 'a post with no wishes hears about every new piece of its type: %s' % (n and n[0]['t']))

    # ---------- limits, found, still looking ----------
    for k in range(3): r = B('/api/wants', 'POST', dict(post, type='dress', det={}))
    ok(r['status'] == 200 and len(B('/api/wants')['list']) == 5, '5 posts')
    r = B('/api/wants', 'POST', dict(post, type='skirt', det={}))
    ok(r['status'] == 400 and '5' in r['error'], 'a 6th is refused: %s' % r.get('error'))
    ok(B('/api/wants/%d' % bagid, 'PATCH', {'found': True})['status'] == 200 and len(B('/api/wants')['list']) == 4, '“Found it” closes a post and frees a place')
    sql("UPDATE wants SET expires_at = %d WHERE id = %d" % (int(time.time() * 1000) - 1000, wid))
    mine = [x for x in B('/api/wants')['list'] if x['id'] == wid][0]
    ok(mine['ended'] and mine['n'] == 0, 'a post ends after 30 days')
    piece('Late flares', 900, 10, 'w', 'jeans', {'leg': 'flared', 'rise': 'high'}); time.sleep(1)
    ok(len(notes(B)) == 4, 'an ended post gets no alerts')
    subprocess.run(['curl', '-s', BASE + '/__scheduled?cron=0+16+*+*+*'], capture_output=True); time.sleep(1.5)
    n = notes(B)
    ok(len(n) == 5 and 'Still looking' in n[0]['t'], 'at 7pm the buyer is asked “Still looking?”: %s' % (n and n[0]['t']))
    subprocess.run(['curl', '-s', BASE + '/__scheduled?cron=0+16+*+*+*'], capture_output=True); time.sleep(1.5)
    ok(len(notes(B)) == 5, 'only once')
    ok(B('/api/wants/%d' % wid, 'PATCH', {'renew': True})['status'] == 200 and not [x for x in B('/api/wants')['list'] if x['id'] == wid][0]['ended'], '“Yes, keep looking” gives it another 30 days')

    # ---------- people ----------
    r = B('/api/wants/people', 'PUT', {'people': [{'name': 'P%d' % k, 'g': 'w'} for k in range(6)]})
    ok(r['status'] == 400, 'more than 5 people are refused')
    r = B('/api/wants/people', 'PUT', {'people': [{'name': 'Mum', 'g': 'w', 'sizes': [14]}, {'name': 'Otieno', 'g': 'm', 'sizes': ['L']}, {'name': '', 'g': 'w'}]})
    ok(r['status'] == 200 and [x['name'] for x in B('/api/wants')['people']] == ['Mum', 'Otieno'], 'people are saved with their sizes')
    ok(B('/api/buyer')['prefs'].get('people') and True, 'next to the buyer’s other settings')
    # 5 posts for me, and 5 for each person (Liz, 7 Dec 2026)
    ok(B('/api/wants', 'POST', dict(post, who='Stranger'))['status'] == 400, 'a post can only be for me or a saved person')
    rs = [B('/api/wants', 'POST', dict(post, who='Mum', type='dress', det={})) for k in range(6)]
    ok([r['status'] for r in rs] == [200] * 5 + [400] and 'for Mum' in rs[5]['error'], 'Mum has her own 5 posts: %s' % rs[5].get('error'))
    ok(B('/api/wants', 'POST', dict(post, who='Otieno', g='m', type='jeans', det={}, sizes=['L']))['status'] == 200, 'and so does Otieno')
    r1 = B('/api/wants', 'POST', dict(post, type='skirt', det={})); r2 = B('/api/wants', 'POST', dict(post, type='skirt', det={}))
    ok(r1['status'] == 200 and r2['status'] == 400, 'my own 5 are counted on their own')
    B('/api/wants/%d' % r1['id'], 'PATCH', dict(post, who='Otieno'))
    ok([x for x in B('/api/wants')['list'] if x['id'] == r1['id']][0]['who'] == '', 'a changed post stays with its person')
    B('/api/wants/people', 'PUT', {'people': [{'name': 'Otieno', 'g': 'm', 'sizes': ['L']}]})
    L = B('/api/wants')['list']
    ok(not [x for x in L if x['who'] == 'Mum'] and len([x for x in L if x['who'] == 'Otieno']) == 1 and len([x for x in L if not x['who']]) == 5, 'removing a person removes their posts, and nobody else’s')
    ok(B('/api/wants/%d' % wid, 'DELETE')['status'] == 200 and wid not in [x['id'] for x in B('/api/wants')['list']], 'a post can be removed')
    ok(sql('SELECT COUNT(*) AS c FROM want_told WHERE want_id = %d' % wid)[0]['c'] == 0, 'with its records')
    b.close()
print('\n%d passed, %d failed' % (P, F))
