# Posting photos to Instagram from Kabati (5 Dec 2026), against the pretend Instagram.
# Run against: npx wrangler dev --local --test-scheduled --var DEV_SHOW_CODES:1 --var IG_FAKE:1 --port 8787 (fresh state).
# Run from the repo root (it uses `npx wrangler d1 execute`).
import subprocess, json, base64, time
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
res = []
def ok(c, msg): res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + msg)
def sql(q):
    r = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', q], capture_output=True, text=True)
    return json.loads(r.stdout)[0]['results'] if r.stdout.strip().startswith('[') else r.stderr
def cron(c): subprocess.run(['curl', '-s', BASE + '/__scheduled?cron=' + c], capture_output=True)
FETCH = "([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json().catch(()=>({})))}))"
UP = "([p,type,b64])=>fetch(p,{method:'POST',headers:{'content-type':type},body:Uint8Array.from(atob(b64),c=>c.charCodeAt(0))}).then(async r=>({status:r.status,...(await r.json().catch(()=>({})))}))"
EV = "c=>window.__kb.ev(c)"
from PIL import Image
Image.new('RGB', (1080, 1350), (180, 90, 60)).save('/tmp/ig1.jpg')
JPG = base64.b64encode(open('/tmp/ig1.jpg', 'rb').read()).decode()

def signin(b, email):
    pg = b.new_context(viewport={'width': 390, 'height': 800}).new_page(); pg.goto(BASE); pg.wait_for_timeout(900)
    r = pg.evaluate(FETCH, ['/api/auth/email/start', 'POST', {'email': email}])
    pg.evaluate(FETCH, ['/api/auth/email/verify', 'POST', {'email': email, 'code': r['devCode']}])
    pg.reload(); pg.wait_for_timeout(1500); pg.evaluate(EV, "S.sheet=null;render()")
    return (lambda path, method='GET', body=None: pg.evaluate(FETCH, [path, method, body])), pg
def piece(s, pg, name, n=2):
    photos = [pg.evaluate(UP, ['/api/photos', 'image/jpeg', JPG])['url'] for _ in range(n)]
    return s('/api/items', 'POST', {'name': name, 'price': 900, 'cat': 'dress', 'size': 10, 'cond': 'Good', 'photos': photos})['item']
def posts(s): return s('/api/ig')['posts']
def post_of(s, rid):
    L = [p for p in posts(s) if p['rid'] == rid]; return max(L, key=lambda p: p['id']) if L else None
def wait_status(s, rid, want, secs=40):
    t = time.time()
    while time.time() - t < secs:
        p = post_of(s, rid)
        if p and p['status'] in want: return p
        time.sleep(1)
    return post_of(s, rid)
def fake(): r = sql("SELECT value FROM config WHERE key = 'ig_fake'"); return json.loads(r[0]['value']) if r else {'calls': []}

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    an = b.new_page(); an.goto(BASE + '/api/me'); an.goto(BASE); an.wait_for_timeout(800)
    sql("INSERT OR REPLACE INTO config (key, value) VALUES ('pilot', '{\"gate\":false}')")
    ad, adp = signin(b, '19kabati88@gmail.com')
    s, sp = signin(b, 'igseller@x.com')
    s('/api/myshop', 'POST', {'name': 'Gram Closet', 'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': ''})
    handle = sql('SELECT handle FROM shops')[0]['handle']

    # ---------- 1. who can use it
    d = s('/api/ig'); ok(d['can'] is False and d['acc'] is None, 'a shop not on the test list can’t use it yet')
    r = sp.evaluate("()=>fetch('/api/ig/connect',{redirect:'manual'}).then(r=>r.status)"); ok(r == 403, 'connect refused while not open')
    ok(s('/api/admin/ig')['status'] == 403, 'admin settings are for admins only')
    r = ad('/api/admin/ig', 'POST', {'open': False, 'test': '@nobody, kabati.co.ke/?shop=%s' % handle})
    ok(r['settings']['test'] == ['nobody', handle], 'admin adds test shops (handles or shop links): %s' % r['settings']['test'])
    d = s('/api/ig'); ok(d['can'] and d['ready'], 'the test shop can use it')

    # ---------- 2. connect
    sp.goto(BASE + '/api/ig/connect'); sp.wait_for_timeout(2500)
    ok('ig=' not in sp.url and 'Instagram connected' in sp.locator('body').inner_text(), 'connect: back in Kabati with "Instagram connected"')
    d = s('/api/ig'); ok(d['acc'] and d['acc']['username'] == 'test_shop' and d['acc']['state'] == 'ok' and d['acc']['auto'] is False, 'account saved (@test_shop), automatic posting off by default')
    tok = sql("SELECT token FROM ig_accounts")[0]['token']; ok('long-token' not in tok and '.' in tok, 'the key is stored encrypted')
    ok(sql("SELECT COUNT(*) AS n FROM ig_states")[0]['n'] == 0, 'the one-time connect code is used up')
    sp.goto(BASE + '/api/ig/callback?code=x&state=forged'); sp.wait_for_timeout(1500)
    ok('Couldn’t connect Instagram' in sp.locator('body').inner_text(), 'a forged return from Instagram is refused')

    # ---------- 3. Post now
    a = piece(s, sp, 'Floral midi dress')
    fake_before = len(fake().get('calls', []))
    r = s('/api/ig', 'POST', {'do': 'post', 'rids': [a['rid']], 'when': 'now', 'caption': 'Floral midi dress\nSize 10\nKSh 900'})
    ok(r.get('queued') == 1, 'Post now: queued')
    pp = wait_status(s, a['rid'], ['posted', 'failed'])
    ok(pp and pp['status'] == 'posted' and pp['permalink'].startswith('https://www.instagram.com/p/'), 'posted, with the Instagram link: %s' % (pp and (pp['permalink'] or pp['error'])))
    calls = fake()['calls'][fake_before:]
    media = [c for c in calls if c['path'].endswith('/media')]
    ok(len(media) == 3 and all(m['params'].get('is_carousel_item') == 'true' for m in media[:2]) and media[2]['params'].get('media_type') == 'CAROUSEL', '2 photos → a carousel of 2')
    ok(all(m['params']['image_url'].startswith('https://kabati.co.ke/photos/') for m in media[:2]), 'Instagram is given the public photo addresses')
    ok(media[2]['params']['caption'] == 'Floral midi dress\nSize 10\nKSh 900', 'the seller’s changed caption is used')
    ok(any(c['path'].endswith('/media_publish') for c in calls), 'published')
    r = s('/api/ig', 'POST', {'do': 'post', 'rids': [a['rid']], 'when': 'now'})
    ok(r.get('queued') == 1, 'a posted piece can be posted again if she wants')
    wait_status(s, a['rid'], ['posted', 'failed'])
    one = piece(s, sp, 'Denim jacket', 1)
    fb = len(fake()['calls'])
    s('/api/ig', 'POST', {'do': 'post', 'rids': [one['rid']], 'when': 'now'})
    pp = wait_status(s, one['rid'], ['posted', 'failed'])
    m1 = [c for c in fake()['calls'][fb:] if c['path'].endswith('/media')]
    ok(pp['status'] == 'posted' and len(m1) == 1 and 'is_carousel_item' not in m1[0]['params'], '1 photo → a single photo post')
    cap = m1[0]['params']['caption']
    ok(cap.startswith('Denim jacket\nSize 10 · Good\nKSh 900\n\nFind it on Kabati: search ') and cap.endswith('\nLink in bio: see all my pieces in your size'), 'default caption: name, size · condition, price, "search <code>", "link in bio": %r' % cap)

    # ---------- 4. failures
    f = piece(s, sp, 'Fail top', 1)
    s('/api/ig', 'POST', {'do': 'post', 'rids': [f['rid']], 'when': 'now', 'caption': 'oops [fail]'})
    pp = wait_status(s, f['rid'], ['posted', 'failed'])
    ok(pp['status'] == 'failed' and pp['error'] == 'Instagram couldn’t get the photos.', 'a refused post: plain reason "%s"' % pp['error'])
    w = piece(s, sp, 'Webp top', 1)
    sql("UPDATE items SET photos = '[\"/photos/none.webp\"]' WHERE name = 'Webp top'")
    s('/api/ig', 'POST', {'do': 'post', 'rids': [w['rid']], 'when': 'now'})
    pp = wait_status(s, w['rid'], ['posted', 'failed'])
    ok(pp['status'] == 'failed' and 'no photos Instagram can use' in pp['error'], 'no JPEG photos: refused before Instagram')

    # ---------- 5. Post later, cancel, the 15-minute job
    l = piece(s, sp, 'Later skirt', 1)
    r = s('/api/ig', 'POST', {'do': 'post', 'rids': [l['rid']], 'when': 'later', 'at': int(time.time() * 1000) + 30000})
    ok(r['status'] == 400 and 'few minutes' in r['error'], 'a time too soon is refused')
    at = int(time.time() * 1000) + 3 * 3600000
    r = s('/api/ig', 'POST', {'do': 'post', 'rids': [l['rid']], 'when': 'later', 'at': at})
    pp = post_of(s, l['rid']); ok(r.get('queued') == 1 and pp['status'] == 'queued' and pp['run_at'] == at, 'Post later: waiting for its time')
    r = s('/api/ig', 'POST', {'do': 'post', 'rids': [l['rid']], 'when': 'now'}); ok(r['status'] == 400 and 'already waiting' in r['error'], 'can’t queue the same piece twice')
    s('/api/ig', 'POST', {'do': 'cancel', 'id': pp['id']}); ok(post_of(s, l['rid'])['status'] == 'cancelled', 'Cancel works')
    s('/api/ig', 'POST', {'do': 'post', 'rids': [l['rid']], 'when': 'later', 'at': at})
    sql("UPDATE ig_posts SET run_at = %d WHERE status = 'queued'" % (int(time.time() * 1000) - 1000))
    cron('*/15+*+*+*+*')
    pp = wait_status(s, l['rid'], ['posted', 'failed'])
    ok(pp['status'] == 'posted', 'when its time comes, the 15-minute job posts it')

    # ---------- 6. after a batch: all at once, or spaced
    ks = [piece(s, sp, 'Batch %d' % i, 1) for i in range(3)]
    t0 = int(time.time() * 1000)
    r = s('/api/ig', 'POST', {'do': 'post', 'rids': [k['rid'] for k in ks], 'when': 'spaced', 'gap': 30})
    runs = sorted(post_of(s, k['rid'])['run_at'] for k in ks)
    ok(r['queued'] == 3 and abs(runs[1] - runs[0] - 1800000) < 5 and abs(runs[2] - runs[0] - 3600000) < 5 and runs[0] - t0 < 5000, 'One every 30 minutes: now, +30 min, +60 min')
    pp = wait_status(s, ks[0]['rid'], ['posted', 'failed']); ok(pp['status'] == 'posted' and post_of(s, ks[1]['rid'])['status'] == 'queued', 'the first goes up now, the others wait')
    for k in ks[1:]: s('/api/ig', 'POST', {'do': 'cancel', 'id': post_of(s, k['rid'])['id']})
    ks2 = [piece(s, sp, 'All %d' % i, 1) for i in range(2)]
    r = s('/api/ig', 'POST', {'do': 'post', 'rids': [k['rid'] for k in ks2], 'when': 'all'})
    st = [wait_status(s, k['rid'], ['posted', 'failed'])['status'] for k in ks2]
    ok(r['queued'] == 2 and st == ['posted', 'posted'], 'All now: both posted')

    # ---------- 7. Post new pieces automatically
    r = s('/api/ig', 'POST', {'do': 'settings', 'auto': True, 'gap': 15}); ok(r.get('auto') is True and r['gap'] == 15, 'automatic posting on, every 15 minutes')
    n1 = piece(s, sp, 'Auto one', 1); n2 = piece(s, sp, 'Auto two', 1)
    p1 = post_of(s, n1['rid']); p2 = post_of(s, n2['rid'])
    ok(p1 and p1['kind'] == 'auto' and 100000 < p1['run_at'] - int(time.time() * 1000) <= 121000, 'a new piece is queued by itself, 2 minutes ahead (time for the labelled photo)')
    ok(p2 and p2['kind'] == 'auto' and abs(p2['run_at'] - p1['run_at'] - 900000) < 2000, 'the next waits its turn: 15 minutes after the first')
    sql("UPDATE ig_posts SET run_at = %d WHERE kind = 'auto' AND item_id = (SELECT id FROM items WHERE name = 'Auto one')" % (int(time.time() * 1000) - 1000)); cron('*/15+*+*+*+*')
    ok(wait_status(s, n1['rid'], ['posted', 'failed'])['status'] == 'posted', 'when its time comes it posts')
    s('/api/items/%d' % n2['id'], 'PATCH', {'status': 'sold'})
    sql("UPDATE ig_posts SET run_at = %d WHERE status = 'queued'" % (int(time.time() * 1000) - 1000)); cron('*/15+*+*+*+*'); time.sleep(4)
    ok(post_of(s, n2['rid'])['status'] == 'cancelled', 'a piece that sold before its turn isn’t posted')
    s('/api/ig', 'POST', {'do': 'settings', 'auto': False}); n3 = piece(s, sp, 'Manual again', 1); time.sleep(2)
    ok(post_of(s, n3['rid']) is None, 'with automatic posting off, new pieces aren’t posted')

    # ---------- 8. stuck, key renewal
    sql("INSERT INTO ig_posts (shop_id, item_id, kind, run_at, status, polls, started_at, created_at) SELECT shop_id, id, 'later', 1, 'posting', 0, 1, %d FROM items WHERE name = 'Manual again'" % int(time.time() * 1000))
    sql("UPDATE ig_accounts SET token_at = token_at - 8*86400000")
    old_tok = sql("SELECT token FROM ig_accounts")[0]['token']
    cron('*/15+*+*+*+*'); time.sleep(3)
    pp = post_of(s, n3['rid']); ok(pp['status'] == 'failed' and 'Check your Instagram' in pp['error'], 'a post stuck half-way is never retried; she’s told to check Instagram')
    ok(sql("SELECT COUNT(*) AS n FROM notes WHERE type = 'ig'")[0]['n'] >= 1, 'she gets an alert about it')
    ok(sql("SELECT token FROM ig_accounts")[0]['token'] != old_tok, 'the key is renewed after 7 days')

    # ---------- 9. the app
    sp.goto(BASE); sp.wait_for_timeout(1500); sp.evaluate(EV, "S.sheet=null;A.setMode('seller');S.sTab='home';render()"); sp.wait_for_timeout(2500)
    t = sp.locator('#app').inner_text()
    ok('Instagram: @test_shop' in t and 'Post new pieces automatically' in t and 'Disconnect' in t, 'seller home: the Instagram card')
    sid = sp.evaluate(EV, "S.stock.filter(function(k){return k.name==='Denim jacket'})[0].sid")
    sp.evaluate(EV, "A.igPrep('%s')" % sid); sp.wait_for_timeout(1500)
    t = sp.locator('.sheet').inner_text()
    ok('Post to @test_shop' in t and 'Post now' in t and 'Post later' in t and 'Or post it yourself' in t and 'Save photos' in t, 'Post on Instagram sheet: Post now, Post later, and posting by hand')
    ok('Posted to Instagram' in t, 'the sheet shows the piece was posted')
    # the labelled first photo ("SH001 · Kabati"), made by the phone when it posts
    fb = len(fake()['calls'])
    sp.evaluate(EV, "IGS.d=null;igLoad()"); sp.wait_for_timeout(1200)
    sp.evaluate(EV, "A.igPrep('%s')" % sid); sp.wait_for_timeout(1500)
    sp.click('[data-a=igNow]'); sp.wait_for_timeout(500)
    dj = [x for x in s('/api/myshop')['items'] if x['name'] == 'Denim jacket'][0]
    t0 = time.time()
    while time.time() - t0 < 30 and not [c for c in fake()['calls'][fb:] if c['path'].endswith('/media_publish')]: time.sleep(1)
    m2 = [c for c in fake()['calls'][fb:] if c['path'].endswith('/media')]
    ok(dj.get('igFirst') and dj['igFirst'] != dj['photos'][0] and m2 and m2[0]['params']['image_url'].endswith(dj['igFirst'].replace('/photos/', '/photos/', 1).split('/photos/')[1]), 'posting from the app: a labelled first photo is made once and Instagram gets it')
    lab = sp.evaluate("u=>fetch(u).then(r=>r.blob()).then(b=>createImageBitmap(b)).then(im=>{const c=document.createElement('canvas');c.width=im.width;c.height=im.height;const x=c.getContext('2d');x.drawImage(im,0,0);const d=x.getImageData(42,im.height-60,1,1).data;return [im.width,im.height,d[0],d[1],d[2]]})", dj['igFirst'])
    ok(lab[0] == 1080 and lab[1] == 1350 and lab[2] < 90, 'the label sits dark in the bottom-left corner of a 1080×1350 photo: %s' % lab)
    r = s('/api/items/%d' % dj['id'], 'PATCH', {'igFirst': '/photos/someone/else.jpg'})
    ok([x for x in s('/api/myshop')['items'] if x['name'] == 'Denim jacket'][0].get('igFirst') is None, 'a photo that isn’t hers can’t be set as the labelled photo')
    sp.evaluate(EV, "S.sheet=null;IGPREP=null;render()"); sp.evaluate(EV, "A.igPrep('%s')" % sid); sp.wait_for_timeout(1500)
    sp.click('[data-a=igLater]'); sp.wait_for_timeout(300)
    ok(sp.locator('#igat').count() == 1, 'Post later shows a day-and-time box')
    ok(sp.evaluate(EV, "document.documentElement.scrollWidth<=390"), 'sheet fits a 390px phone')
    sp.evaluate(EV, "S.sheet=null;IGPREP=null;SM.just={sids:S.stock.slice(0,3).map(function(k){return k.sid})};S.sTab='home';render()"); sp.wait_for_timeout(500)
    t = sp.locator('#app').inner_text()
    ok('to Instagram' in t and ('All now' in t or 'posting to Instagram' in t), 'after a batch: Post all now / one every N minutes')
    sp.evaluate(EV, "A.igSave&&0"); s('/api/ig/used', 'POST', {'k': 'photos'}); s('/api/ig/used', 'POST', {'k': 'video'})
    an.goto(BASE + '/?shop=' + handle); an.wait_for_timeout(1500); an.reload(); an.wait_for_timeout(1000)
    c = ad('/api/admin/ig')
    ok(c['week'].get('ig_posted', 0) >= 7 and c['week'].get('ig_failed', 0) >= 1 and c['week'].get('helper_photos') == 1 and c['week'].get('helper_video') == 1 and c['week'].get('shop_link') == 1 and c['connected'] == 1,
       'Admin counts: posted %s, failed %s, Save photos 1, Save video 1, shop link visits %s (once per visit)' % (c['week'].get('ig_posted'), c['week'].get('ig_failed'), c['week'].get('shop_link')))
    adp.evaluate(EV, "A.setMode('admin');S.aView='pilot';render()"); adp.wait_for_timeout(800)
    adp.evaluate(EV, "PILA.tab='set';render()"); adp.wait_for_timeout(1500)
    t = adp.locator('#app').inner_text()
    ok('Instagram posting' in t and 'Open to all shops' in t and 'Posted through Kabati' in t, 'Admin → Pilot → Settings: the Instagram card with counts')

    # ---------- 10. disconnect, delete account
    x = piece(s, sp, 'Waiting piece', 1)
    s('/api/ig', 'POST', {'do': 'post', 'rids': [x['rid']], 'when': 'later', 'at': int(time.time() * 1000) + 3600000})
    s('/api/ig', 'POST', {'do': 'disconnect'})
    ok(s('/api/ig')['acc'] is None and post_of(s, x['rid'])['status'] == 'cancelled' and not sql("SELECT shop_id FROM ig_accounts"), 'Disconnect deletes the key and cancels waiting posts')
    sp.goto(BASE + '/api/ig/connect'); sp.wait_for_timeout(2000)
    r = s('/api/me/delete', 'POST', {'confirm': 'DELETE'})
    ok(r['status'] == 200 and not sql("SELECT shop_id FROM ig_accounts") and not sql("SELECT id FROM ig_posts"), 'Delete my account deletes the key and the posts')
    b.close()
print('%d/%d passed' % (sum(res), len(res)))
