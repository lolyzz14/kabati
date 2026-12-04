# Stage 6d test: the rider link (Pro) and saved riders.
# Run against: npx wrangler dev --local --test-scheduled --var DEV_SHOW_CODES:1 --port 8787 (after rm -rf .wrangler/state)
# Run from the repo root (it uses `npx wrangler d1 execute` to fast-forward the 3-day end and to end Pro).
import subprocess, json
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
res = []
def ok(c, msg): res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + msg)
def sql(q):
    r = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', q], capture_output=True, text=True, cwd='.')
    return json.loads(r.stdout)[0]['results'] if r.stdout.strip().startswith('[') else r.stderr
FETCH = "([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json())}))"

def signin(b, email):
    pg = b.new_page(); pg.goto(BASE); pg.wait_for_timeout(1000)
    def c(sel): pg.locator(sel).first.click(); pg.wait_for_timeout(350)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail', email); c('[data-a=siSend]'); pg.wait_for_timeout(500)
    code = pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode', code); pg.wait_for_timeout(300); pg.wait_for_timeout(1200)
    return (lambda path, method='GET', body=None: pg.evaluate(FETCH, [path, method, body])), pg

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    s, sp = signin(b, 'riders@x.com')
    s('/api/myshop', 'POST', {'name': 'Rider Shop', 'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': ''})
    s('/api/myshop/pay', 'PUT', {'pay': {'kind': 'till', 'num': '512384', 'name': 'Rider Shop', 'rule': 'pod', 'hold': 3, 'opts': [{'id': 'home', 'how': 'home', 'label': 'Home delivery', 'mode': 'dm', 'on': True}]}})
    ad, _ = signin(b, '19kabati88@gmail.com')
    k = [x for x in ad('/api/admin/paychecks')['list'] if x['shop'] == 'Rider Shop'][0]['key']; ad('/api/admin/paychecks', 'POST', {'key': k, 'ok': True})
    bu, _ = signin(b, 'wanjiru@x.com')
    anon = b.new_page(); anon.goto(BASE + '/r/AAAAAAAAAAAAAAAA'); anon.wait_for_timeout(600)
    r_ = lambda path, method='GET', body=None: anon.evaluate(FETCH, [path, method, body])

    ship = {'name': 'Wanjiru Kamau', 'phone': '0711222333', 'how': 'home', 'area': 'Kilimani', 'spot': 'Green Court, Apt B4', 'map': 'https://maps.app.goo.gl/abc123', 'note': 'Blue gate'}
    def order(name, price, code=True, pod=False):
        it = s('/api/items', 'POST', {'name': name, 'price': price, 'cat': 'top', 'size': 'M', 'cond': 'Good'})['item']
        rq = s('/api/reqs', 'POST', {'buyer': '@wanjiru', 'items': [{'id': it['id'], 'price': price}], 'opt': 'home', 'deliv': 200, 'podAll': pod, 'codeMode': 'on' if code else 'off'})['req']
        bu('/api/req/%s/pay' % rq['code'], 'POST', {'mpesa': '' if pod else 'TKR4X9AB%02d' % (price % 97), 'ship': ship})
        return s('/api/reqs/%d/paid' % rq['sid'], 'POST')['order']
    brian = {'type': 'rider', 'name': 'Brian Otieno', 'phone': '0712 345 678', 'plate': 'KMDB 123B', 'eta': 'about 4pm'}
    O1 = order('Satin blouse', 650); O2 = order('Linen shirt', 550, pod=True); O3 = order('Knit top', 450, code=False); O4 = order('Denim skirt', 700)
    for o in (O1, O2, O3): s('/api/orders/%d/step' % o, 'POST', {'status': 'onway', 'details': brian})
    s('/api/orders/%d/step' % O4, 'POST', {'status': 'onway', 'details': {'type': 'rider', 'name': 'Kevo', 'phone': '0799 000 111', 'eta': '6pm'}})

    # Saved riders (every shop) and the Pro gate
    r = s('/api/myshop/riders')
    ok(r['riders'] == [] and r['pro'] is False, 'free shop: saved riders are Pro (none shown)')
    r = s('/api/orders/%d/riderlink' % O1, 'POST', {'action': 'make'})
    ok(r['status'] == 403 and r.get('pro'), 'free shop: rider link is Pro')
    s('/api/myshop/plan/trial', 'POST', {})
    rs = s('/api/myshop/riders')['riders']
    ok(len(rs) == 2 and any(x['plate'] == 'KMDB 123B' for x in rs), 'on Pro: riders used while on Free are there (2)')

    # One link per rider per day
    L = s('/api/orders/%d/riderlink' % O1, 'POST', {'action': 'make'})
    ok(L['status'] == 200 and L['drops'] == 3 and L['phone'] == '254712345678' and L['path'] == '/r/' + L['token'], 'link made: 3 drops for Brian, phone for WhatsApp')
    ok(s('/api/orders/%d/riderlink' % O3, 'POST', {'action': 'make'})['token'] == L['token'], 'same rider, same day: same link')
    K = s('/api/orders/%d/riderlink' % O4, 'POST', {'action': 'make'})
    ok(K['token'] != L['token'] and K['drops'] == 1, 'other rider: own link')
    so = {o['id']: o for o in s('/api/reqs')['orders']}
    ok(so[O1].get('rlink') == L['token'] and so[O4].get('rlink') == K['token'], 'seller orders show the live link')
    T = '/api/rider/' + L['token']

    # What the rider sees
    v = r_(T); d = {x['id']: x for x in v['drops']}
    ok(v['shop'] == 'Rider Shop' and v['rider'] == 'Brian Otieno' and len(d) == 3 and O4 not in d, 'rider sees only their 3 drops')
    x = d[O1]
    ok(x['first'] == 'Wanjiru' and x['phone'] == '0711222333' and x['area'] == 'Kilimani' and x['map'].startswith('https://maps.app') and x['note'] == 'Blue gate' and x['pieces'][0]['name'] == 'Satin blouse', 'drop: first name, phone, place, map, pieces')
    ok('total' not in json.dumps(v) and 'price' not in json.dumps(v) and 'dcode' not in json.dumps(v) and 'mpesa' not in json.dumps(v).lower(), 'no prices, codes or M-Pesa details on the rider page')
    ok(d[O2]['pod'] == {'due': 750, 'paid': False, 'sent': False}, 'pay on delivery: collect KSh 750, not paid yet')
    ok(d[O3]['code'] is False and d[O1]['code'] is True and d[O1]['triesLeft'] == 5, 'code / no-code drops')

    # Code: wrong, then right
    r = r_(T + '/%d/code' % O1, 'POST', {'code': '0000'})
    dc = [o for o in bu('/api/orders')['orders'] if o['id'] == O1][0]['dc']
    if dc == '0000': r = r_(T + '/%d/code' % O1, 'POST', {'code': '1111'})
    ok(r['status'] == 400 and '4 tries left' in r['error'], 'wrong code: 4 tries left')
    ok({o['id']: o for o in s('/api/reqs')['orders']}[O1]['codeTries'] == 1, 'shares the 5-try count with the shop')
    r = r_(T + '/%d/code' % O1, 'POST', {'code': dc})
    ok(r.get('ok') and {o['id']: o for o in s('/api/reqs')['orders']}[O1]['status'] == 'done', 'right code: order complete')
    bn = json.dumps(bu('/api/notes'), ensure_ascii=False)
    sn = json.dumps(s('/api/notes'), ensure_ascii=False)
    ok('Delivered ✓' in bn, 'buyer told: Delivered ✓')
    ok('The code matched' in sn, 'shop told: Brian delivered, code matched')
    ok(r_(T + '/%d/code' % O1, 'POST', {'code': dc})['status'] == 400, 'completed drop can’t be used again')

    # Pay on delivery: code only after the shop confirms
    ok('dc' not in [o for o in bu('/api/orders')['orders'] if o['id'] == O2][0], 'POD: buyer has no code yet')
    bu('/api/orders/%d/podpay' % O2, 'POST', {'mpesa': 'QWE1234RTY'})
    ok({x['id']: x for x in r_(T)['drops']}[O2]['pod'] == {'due': 750, 'paid': False, 'sent': True}, 'POD: rider sees "they’ve paid, waiting for the shop"')
    s('/api/orders/%d/podok' % O2, 'POST')
    ok({x['id']: x for x in r_(T)['drops']}[O2]['pod']['paid'] is True, 'POD: rider sees Paid ✓')
    dc2 = [o for o in bu('/api/orders')['orders'] if o['id'] == O2][0]['dc']
    ok(r_(T + '/%d/code' % O2, 'POST', {'code': dc2}).get('ok'), 'POD: code completes it')

    # Running late, can't reach them
    ok(r_(T + '/%d/late' % O3, 'POST', {'eta': ''})['status'] == 400, 'late needs a time')
    ok(r_(T + '/%d/late' % O3, 'POST', {'eta': 'about 6pm'}).get('ok') and 'New time: about 6pm' in json.dumps(bu('/api/notes'), ensure_ascii=False), 'late: buyer told the new time')
    ok(r_(T + '/%d/notin' % O3, 'POST', {}).get('ok'), 'can’t reach them: sent')
    ok(r_(T + '/%d/notin' % O3, 'POST', {})['status'] == 429, 'can’t reach them: not twice in 5 minutes')
    ok('call Brian Otieno on 0712 345 678' in json.dumps(bu('/api/notes'), ensure_ascii=False), 'buyer asked to call the rider')

    # No-code order: handed over, then the buyer confirms
    ok(r_(T + '/%d/code' % O3, 'POST', {'code': '1234'})['status'] == 400, 'no-code drop: code box refused')
    ok(r_(T + '/%d/handed' % O3, 'POST', {}).get('ok') and {o['id']: o for o in s('/api/reqs')['orders']}[O3]['status'] == 'delivered', 'handed over: order marked delivered')
    v = r_(T); fin = {x['id']: x for x in v['drops']}
    ok(all(fin[i]['status'] in ('done', 'delivered') and 'phone' not in fin[i] and 'area' not in fin[i] for i in (O1, O2, O3)), 'finished drops: no phone or address')

    # A new order with Brian today joins the same link by itself
    O5 = order('Midi dress', 900)
    s('/api/orders/%d/step' % O5, 'POST', {'status': 'onway', 'details': brian})
    ok(O5 in [x['id'] for x in r_(T)['drops'] if x['status'] == 'onway'], 'new order with the same rider joins today’s link')
    ok(r_('/api/rider/%s/%d/code' % (K['token'], O5), 'POST', {'code': '1234'})['status'] == 404, 'another rider’s link can’t touch it')

    # New link, stop, 3-day end, Pro ends
    N = s('/api/orders/%d/riderlink' % O5, 'POST', {'action': 'new'})
    ok(N['token'] != L['token'] and r_(T)['status'] == 410 and r_('/api/rider/' + N['token'])['status'] == 200, 'new link: old one stops, new one works')
    s('/api/orders/%d/riderlink' % O5, 'POST', {'action': 'stop'})
    g = r_('/api/rider/' + N['token'])
    ok(g['status'] == 410 and 'stopped' in g['error'], 'stop link: "Rider Shop stopped this link"')
    ok(r_('/api/rider/' + K['token'])['status'] == 200, 'Kevo’s link still works')
    sql("UPDATE rider_links SET expires_at = 1 WHERE token = '%s'" % K['token'])
    ok(r_('/api/rider/' + K['token'])['status'] == 410, 'link ends after 3 days')
    rid = [x for x in s('/api/myshop/riders')['riders'] if x['name'] == 'Kevo'][0]['id']
    s('/api/myshop/riders/%d/delete' % rid, 'POST', {})
    ok([x['name'] for x in s('/api/myshop/riders')['riders']] == ['Brian Otieno'], 'saved rider removed')
    M = s('/api/orders/%d/riderlink' % O5, 'POST', {'action': 'make'})
    sql("UPDATE pro_periods SET status = 'rejected'")
    g = r_('/api/rider/' + M['token'])
    ok(g['status'] == 410 and 'off' in g['error'], 'Pro ended: link is off')
    ok(r_('/api/rider/xx')['status'] == 404 and r_('/api/rider/BBBBBBBBBBBBBBBB')['status'] == 404, 'made-up links: not found')

    ok(s('/api/myshop/riders')['riders'] == [], 'Pro ended: saved riders hidden')
    b.close()
print('%d/%d passed' % (sum(res), len(res)))
