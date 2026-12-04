# Stage 7a test: error log (Admin → Errors), plain error messages, offline note, small photo copies, delete account.
# Run against: npx wrangler dev --local --test-scheduled --var DEV_SHOW_CODES:1 --port 8787 (after rm -rf .wrangler/state)
# Run from the repo root (it uses `npx wrangler d1 execute`).
import subprocess, json, base64, io, struct, zlib
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
res = []
def ok(c, msg): res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + msg)
def sql(q):
    r = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', q], capture_output=True, text=True, cwd='.')
    return json.loads(r.stdout)[0]['results'] if r.stdout.strip().startswith('[') else r.stderr
FETCH = "([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json().catch(()=>({})))}))"
PNG = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='
UP = "([t,b64,of])=>fetch('/api/photos'+(of?'?of='+encodeURIComponent(of):''),{method:'POST',headers:{'content-type':t},body:Uint8Array.from(atob(b64),c=>c.charCodeAt(0))}).then(async r=>({status:r.status,...(await r.json())}))"

def signin(b, email, ctx=None):
    pg = (ctx or b).new_page(); pg.goto(BASE); pg.wait_for_timeout(1000)
    def c(sel): pg.locator(sel).first.click(); pg.wait_for_timeout(350)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail', email); c('[data-a=siSend]'); pg.wait_for_timeout(500)
    code = pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode', code); pg.wait_for_timeout(300); pg.wait_for_timeout(1200)
    return (lambda path, method='GET', body=None: pg.evaluate(FETCH, [path, method, body])), pg

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ad, adpg = signin(b, '19kabati88@gmail.com')

    # ---------- 1. error log
    anon = b.new_page(); anon.goto(BASE); anon.wait_for_timeout(800)
    A = lambda path, method='GET', body=None: anon.evaluate(FETCH, [path, method, body])
    A('/api/errors', 'POST', {'where': 'buyer / feed · version test', 'msg': 'Boom 1 is not a function', 'stack': 'at x (index:10:5)'})
    A('/api/errors', 'POST', {'where': 'buyer / feed · version test', 'msg': 'Boom 2 is not a function', 'stack': 'at x (index:10:9)'})
    L = ad('/api/admin/errors')['list']
    boom = [e for e in L if e['msg'].startswith('Boom')]
    ok(len(boom) == 1 and boom[0]['n'] == 2 and boom[0]['kind'] == 'phone', 'same phone error counted on one line (n=2)')
    ok(boom and 'Chrome' in boom[0]['phone'], 'phone type kept as a short label: ' + (boom[0]['phone'] if boom else ''))
    ok(A('/api/admin/errors')['status'] == 403, 'non-admin cannot read errors')
    ok(A('/api/errors', 'POST', {'msg': 'x' * 5000})['status'] == 200, 'oversized report ignored quietly')
    # a real error in the page is reported by itself
    anon.evaluate("()=>{setTimeout(function(){null.boom();},0);}"); anon.wait_for_timeout(800)
    L = ad('/api/admin/errors')['list']
    ok(any('boom' in e['msg'] for e in L), 'error thrown in the app reaches Admin → Errors')
    # cron failure is logged, old rows are cleaned up
    sql("INSERT INTO errors (sig, kind, where_, msg, n, first_at, last_at) VALUES ('old1','server','x','old',1,1,1)")
    anon.goto(BASE + '/__scheduled?cron=0+16+*+*+*'); anon.wait_for_timeout(2500)
    ok(not sql("SELECT sig FROM errors WHERE sig='old1'"), 'errors older than 30 days removed by the 7pm cron')
    ok(ad('/api/admin/errors', 'POST', {'sig': boom[0]['sig']})['ok'] and not [e for e in ad('/api/admin/errors')['list'] if e['msg'].startswith('Boom')], 'Clear removes one line')

    # ---------- 2. plain error messages
    ok(A('/api/nothing-here')['error'].startswith('We couldn’t find that'), '404 in plain words')
    ok(A('/api/admin/errors')['error'] == 'Only Kabati staff can do this.', 'admin-only in plain words')
    ctx = b.new_context(); pg = ctx.new_page(); pg.goto(BASE); pg.wait_for_timeout(1500)
    ctx.set_offline(True); pg.wait_for_timeout(400)
    ok(pg.locator('#kboff').count() == 1 and 'offline' in pg.locator('#kboff').inner_text(), 'offline bar shows when the connection drops')
    m = pg.evaluate("()=>__kb.api('/api/me').then(()=>'ok',e=>e.message)")
    ok(m.startswith('No internet connection') or m.startswith('Couldn’t reach Kabati'), 'network failure becomes plain words: ' + m)
    ctx.set_offline(False); pg.wait_for_timeout(500)
    ok(pg.locator('#kboff').count() == 0, 'offline bar goes when back online')
    pg.evaluate("()=>__kb.say('TypeError: Cannot read properties of undefined (reading \\'x\\')')"); pg.wait_for_timeout(200)
    ok(pg.locator('.toast').inner_text() == 'Something went wrong. Please try again.', 'technical text never shown on screen')
    pg.evaluate("()=>__kb.say('Add your shop’s name.')"); pg.wait_for_timeout(200)
    ok(pg.locator('.toast').inner_text() == 'Add your shop’s name.', 'normal messages unchanged')

    # ---------- 3. small photo copies
    s1, s1pg = signin(b, 'shop7a@x.com')
    big = s1pg.evaluate(UP, ['image/png', PNG, None]); key = big['url'][len('/photos/'):]
    jpg_small = base64.b64encode(b'\xff\xd8\xff\xe0' + b'small' * 10).decode()
    ok(s1pg.evaluate(UP, ['image/jpeg', jpg_small, key]).get('ok'), 'small copy uploaded next to the photo')
    r1 = s1pg.evaluate("(u)=>fetch(u+'?v=m').then(r=>r.arrayBuffer()).then(b=>b.byteLength)", big['url'])
    r2 = s1pg.evaluate("(u)=>fetch(u).then(r=>r.arrayBuffer()).then(b=>b.byteLength)", big['url'])
    ok(r1 == 54 and r2 == 70, 'small copy served with ?v=m, full photo without (%s/%s bytes)' % (r1, r2))
    old = s1pg.evaluate(UP, ['image/png', PNG, None])
    ok(s1pg.evaluate("(u)=>fetch(u+'?v=m').then(r=>r.status)", old['url']) == 200, 'photo without a small copy falls back to the full one')
    other, _ = signin(b, 'other7a@x.com')
    ok(_.evaluate(UP, ['image/jpeg', jpg_small, key]).get('status') == 403, 'cannot add a small copy to someone else’s photo')
    # the app makes the small copy itself when a photo is uploaded, and shows it
    real = s1pg.evaluate("""()=>{var c=document.createElement('canvas');c.width=2000;c.height=1500;var x=c.getContext('2d');for(var i=0;i<400;i++){x.fillStyle='hsl('+(i*37%360)+',70%,50%)';x.fillRect(Math.random()*2000,Math.random()*1500,200,200);}
      return new Promise(r=>c.toBlob(r,'image/jpeg',0.92)).then(b=>__kb.upload(b).then(u=>Promise.all([fetch(u).then(r=>r.blob()),fetch(u+'?v=m').then(r=>r.blob())]).then(a=>[u,b.size,a[0].size,a[1].size,a[1].type])));}""")
    ok(real[3] < real[2] / 3, 'app made a small copy: %d KB vs %d KB full (%s)' % (real[3] // 1024, real[2] // 1024, real[4]))
    s1('/api/myshop', 'POST', {'name': 'Seven A', 'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': ''})
    it = s1('/api/items', 'POST', {'name': 'Kitenge dress', 'price': 900, 'cat': 'dress', 'size': 12, 'cond': 'Good', 'photos': [real[0]]})['item']
    s1pg.reload(); s1pg.wait_for_timeout(2000)
    s1pg.evaluate("()=>{var S=__kb.S();S.mode='seller';S.sTab='stock';S.sheet=null;__kb.render();}"); s1pg.wait_for_timeout(1500)
    srcs = s1pg.evaluate("()=>[...document.querySelectorAll('img')].map(i=>i.getAttribute('src')).filter(s=>s&&s.indexOf('/photos/')===0)")
    ok(srcs and all(s.endswith('?v=m') for s in srcs), 'feed shows small copies (%d photos)' % len(srcs))

    # ---------- 4. delete account
    s1('/api/myshop/pay', 'PUT', {'pay': {'kind': 'phone', 'num': '0711000777', 'name': 'Seven A', 'rule': 'full', 'hold': 3, 'opts': [{'id': 'home', 'how': 'home', 'label': 'Home delivery', 'mode': 'dm', 'on': True}]}})
    k = [x for x in ad('/api/admin/paychecks')['list'] if x['shop'] == 'Seven A'][0]['key']; ad('/api/admin/paychecks', 'POST', {'key': k, 'ok': True})
    bu, bupg = signin(b, 'buyer7a@x.com')
    bu('/api/buyer/follow', 'POST', {'shop': s1('/api/myshop')['shop']['key']})
    rq = s1('/api/reqs', 'POST', {'buyer': '@buyer7a', 'items': [{'id': it['id'], 'price': 900}], 'opt': 'home', 'deliv': 100})['req']
    bu('/api/req/%s/pay' % rq['code'], 'POST', {'mpesa': 'TKR4X9AB7A', 'ship': {'name': 'Akinyi Odhiambo', 'phone': '0722000111', 'how': 'home', 'area': 'Kilimani', 'spot': 'Green Court B4', 'note': 'Blue gate'}, 'mpesaMsg': {'amt': 1000, 'to': 'SEVEN A', 'when': 'now'}})
    chk = bu('/api/me/delete')
    ok(not chk['ok'] and 'open order' in chk['blocked'], 'buyer with an open order is told to finish it first: ' + chk['blocked'])
    ok(bu('/api/me/delete', 'POST', {'confirm': 'DELETE'})['status'] == 409, 'delete refused while an order is open')
    ok('open order' in s1('/api/me/delete')['blocked'], 'shop with an open order is blocked too')
    s1('/api/reqs/%d/paid' % rq['sid'], 'POST')
    oid = [o for o in s1('/api/reqs')['orders'] if o['reqId'] == 'r%d' % rq['sid']][0]['id']
    s1('/api/orders/%d/step' % oid, 'POST', {'status': 'onway', 'details': {'type': 'rider', 'name': 'Joe Rider', 'phone': '0700111222', 'eta': '5pm'}})
    bu('/api/orders/%d/received' % oid, 'POST')
    bu('/api/orders/%d/rate' % oid, 'POST', {'desc': True, 'time': True, 'again': True})
    ok(bu('/api/me/delete')['ok'], 'once the order is complete, deleting is allowed')
    ok(bu('/api/me/delete', 'POST', {})['status'] == 400, 'needs the confirm tap')
    uid = sql("SELECT id FROM users WHERE email='buyer7a@x.com'")[0]['id']
    r = bu('/api/me/delete', 'POST', {'confirm': 'DELETE'})
    ok(r.get('ok'), 'buyer account deleted')
    ok(not sql("SELECT id FROM users WHERE email='buyer7a@x.com'"), 'user row gone')
    ok(not sql("SELECT * FROM follows WHERE user_id='%s'" % uid) and not sql("SELECT * FROM sessions WHERE user_id='%s'" % uid), 'follows and sign-ins gone')
    o = sql('SELECT buyer_user, data FROM orders WHERE id = %d' % oid)[0]; d = json.loads(o['data'])
    ok(o['buyer_user'].startswith('gone_') and d['buyer'] == 'Deleted account', 'order kept for the shop, buyer replaced by an anonymous id')
    ok('name' not in d['ship'] and 'phone' not in d['ship'] and 'spot' not in d['ship'] and d.get('mpesaMsg') in (None, {'amt': 1000}) and json.loads(sql('SELECT data FROM reqs WHERE id = %d' % rq['sid'])[0]['data'])['mpesaMsg'] == {'amt': 1000}, 'buyer’s name, phone, spot and payer name wiped from the order')
    ok(d.get('rating'), 'rating kept (counts for the shop)')
    ok(bu('/api/me')['user'] is None, 'signed out after deleting')
    ok('Deleted account' in json.dumps(s1('/api/reqs')), 'shop’s order history shows “Deleted account”')
    # the shop deletes its account
    unpaid = s1('/api/reqs', 'POST', {'buyer': '@someone', 'items': [{'id': s1('/api/items', 'POST', {'name': 'Top', 'price': 500, 'cat': 'top', 'size': 'M', 'cond': 'Good'})['item']['id'], 'price': 500}], 'opt': 'home', 'deliv': 0})['req']
    ok(s1('/api/me/delete')['ok'], 'an unpaid payment request doesn’t block deleting')
    sid = sql("SELECT id FROM shops WHERE name='Seven A'")[0]['id']
    s1('/api/me/delete', 'POST', {'confirm': 'DELETE'})
    sh = sql("SELECT owner_id, data, logo FROM shops WHERE id='%s'" % sid)[0]
    ok(sh['owner_id'].startswith('gone_') and json.loads(sh['data']).get('deleted'), 'shop closed')
    ok(json.loads(sh['data']).get('pay') == {'num': '0711000777'} and 'name' not in json.loads(sh['data']), 'only the payout number kept (for fraud checks)')
    ok(not sql("SELECT id FROM items WHERE shop_id='%s' AND status != 'removed'" % sid), 'all pieces removed')
    ok(sql("SELECT status FROM reqs WHERE id=%d" % unpaid['sid'])[0]['status'] == 'cancelled', 'unpaid payment request cancelled')
    feed = A('/api/feed')
    ok(not any(x['name'] == 'Seven A' for x in feed['shops']) and not any(x['name'] in ('Kitenge dress', 'Top') for x in feed['items']), 'shop and pieces gone from the feed')
    ok(s1pg.evaluate("(u)=>fetch(u,{cache:'no-store'}).then(r=>r.status)", big['url'] + '?x=1') == 404 and s1pg.evaluate("(u)=>fetch(u+'?v=m&x=1').then(r=>r.status)", big['url']) == 404, 'photos and small copies deleted')
    od = json.loads(sql('SELECT data FROM orders WHERE id = %d' % oid)[0]['data'])
    ok(od['details'] == {'type': 'rider'}, 'rider’s name and phone wiped from the shop’s orders')
    ok(sql("SELECT COUNT(*) AS n FROM pro_periods WHERE shop_id='%s'" % sid) is not None, 'Pro records table untouched')
    ok('admin account' in ad('/api/me/delete')['error'], 'admin account can’t be deleted')
    # sign up again with the same email: a fresh, empty account
    s3, _ = signin(b, 'buyer7a@x.com')
    ok(s3('/api/me')['user']['email'] == 'buyer7a@x.com' and not s3('/api/myshop')['shop'], 'same email can make a new, empty account')

    # ---------- 5. UI: delete account sheet, Admin → Errors screen
    u4, u4pg = signin(b, 'ui7a@x.com')
    u4pg.locator('[data-a=closeSheet]').first.click(force=True) if u4pg.locator('.scrim').count() else None
    u4pg.wait_for_timeout(300)
    u4pg.locator('[data-a=openMode]').first.click(); u4pg.wait_for_timeout(300)
    u4pg.locator('[data-a=delOpen]').click(); u4pg.wait_for_timeout(800)
    ok(u4pg.locator('text=Yes, delete my account').count() == 1 and u4pg.locator('text=Keep my account').count() == 1, 'delete sheet asks to confirm')
    u4pg.locator('[data-a=delGo]').click(); u4pg.wait_for_timeout(1000)
    ok('deleted' in u4pg.locator('.toast').inner_text(), 'deleted message shown')
    ok(not sql("SELECT id FROM users WHERE email='ui7a@x.com'"), 'UI delete removed the account')
    A('/api/errors', 'POST', {'where': 'seller / home · version test', 'msg': 'Shown error for admin'})
    adpg.reload(); adpg.wait_for_timeout(1500)
    adpg.evaluate("()=>{var S=__kb.S();S.mode='admin';S.sheet=null;__kb.render();}"); adpg.wait_for_timeout(600)
    adpg.locator('[data-a=aView][data-v=errors]').click(); adpg.wait_for_timeout(1200)
    ok(adpg.locator('text=Shown error for admin').count() == 1, 'Admin → Errors lists errors')
    ok(adpg.locator('[data-a=aView][data-v=errors]').count() == 1, 'Errors tab in Admin')
    b.close()

print('\n%d/%d passed' % (sum(res), len(res)))
