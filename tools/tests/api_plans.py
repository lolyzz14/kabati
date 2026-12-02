# Stage 6a test: plans. Free month, paying with an M-Pesa code (Till set by admin), admin confirm / not received,
# stacking a paid period after the free month, renewal reminders, gifts (dated and forever), ending a gift,
# and the real Plan screen and admin Pro screen in the browser.
# Run against: npx wrangler dev --local --var DEV_SHOW_CODES:1 --port 8787 (after rm -rf .wrangler/state)
import subprocess, json, datetime
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
def signin(b, email):
    pg = b.new_page(viewport={'width': 390, 'height': 844}); pg.goto(BASE); pg.wait_for_timeout(900)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(300)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail', email); c('[data-a=siSend]'); pg.wait_for_timeout(400)
    code = pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode', code); c('[data-a=siVerify]'); pg.wait_for_timeout(900)
    f = lambda path, method='GET', body=None: pg.evaluate("([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json())}))", [path, method, body])
    return f, pg
def sql(q):
    r = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', q], capture_output=True, text=True, cwd='.')
    try: return json.loads(r.stdout)[0]['results']
    except Exception: print('SQL ERR', r.stdout[-300:], r.stderr[-300:]); return []
ok = lambda c, msg: print(('PASS ' if c else 'FAIL ') + msg)
T = (datetime.datetime.utcnow() + datetime.timedelta(hours=3)).date()
D = lambda n: (T + datetime.timedelta(days=n)).isoformat()

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ad, adpg = signin(b, '19kabati88@gmail.com')
    def shop(email, name):
        s, pg = signin(b, email)
        s('/api/myshop', 'POST', {'name': name, 'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': ''})
        return s, pg
    s1, s1pg = shop('p1@x.com', 'Plan One')
    s2, _ = shop('p2@x.com', 'Plan Two')
    s3, _ = shop('p3@x.com', 'Plan Three')
    id1 = sql("SELECT id FROM shops WHERE name='Plan One'")[0]['id']

    r = s1('/api/myshop/plan'); ok(r['plan']['state'] == 'none' and not r['plan']['trialUsed'] and r['plan']['till'] is None, 'new shop: Free, trial available, no Till yet')
    r = s1('/api/myshop/plan/pay', 'POST', {'type': 'month', 'mpesa': 'TKA1B2C3D4'}); ok(r['status'] == 503, 'paying blocked until the Till is set: ' + r.get('error', ''))
    r = s1('/api/myshop/plan/trial', 'POST', {}); ok(r['plan']['state'] == 'active' and r['plan']['plan']['trial'] and r['plan']['plan']['end'] > D(27), 'free month starts, ends ' + str(r['plan']['plan']['end']))
    ok(s1('/api/myshop/plan/trial', 'POST', {})['status'] == 400, 'free month only once')
    ok(s1('/api/admin/plans')['status'] == 403, 'sellers cannot use admin')

    ok(ad('/api/admin/plans/till', 'PUT', {'num': '12ab', 'name': 'X'})['status'] == 400, 'bad Till refused')
    r = ad('/api/admin/plans/till', 'PUT', {'num': '5123456', 'name': 'KABATI'}); ok(r['till']['num'] == '5123456', 'admin sets Till')
    ok(s1('/api/myshop/plan')['plan']['till']['num'] == '5123456', 'seller sees the Till')

    ok(s1('/api/myshop/plan/pay', 'POST', {'type': 'month', 'mpesa': 'nope'})['status'] == 400, 'bad code refused')
    ok(s1('/api/myshop/plan/pay', 'POST', {'type': 'month', 'mpesa': 'TKA1B2C3D4', 'msg': {'amt': 50}})['status'] == 400, 'amount too small refused')
    r = s1('/api/myshop/plan/pay', 'POST', {'type': 'month', 'mpesa': 'TKA1B2C3D4', 'msg': {'amt': 180, 'to': 'KABATI'}})
    trial_end = r['plan']['plan']['end']
    ok(r['plan']['queued'] and r['plan']['queued']['start'] == trial_end and len(r['plan']['pending']) == 1, 'paid month queued after the free month, pending check')
    ok(s2('/api/myshop/plan/pay', 'POST', {'type': 'week', 'mpesa': 'TKA1B2C3D4'})['status'] == 409, 'same M-Pesa code cannot be reused')
    r = s2('/api/myshop/plan/pay', 'POST', {'type': 'week', 'mpesa': 'TKW9W9W9W9'}); ok(r['plan']['state'] == 'soon' and r['plan']['plan']['type'] == 'week', 'weekly Pro starts today while being checked')
    ok(not r['plan']['trialUsed'] is False, 'paying uses up the free month')

    A = ad('/api/admin/plans'); pend = [x for x in A['payments'] if x['status'] == 'pending']
    ok(len(pend) == 2, 'admin sees 2 payments to check')
    p2 = [x for x in pend if x['mpesa'] == 'TKW9W9W9W9'][0]; p1 = [x for x in pend if x['mpesa'] == 'TKA1B2C3D4'][0]
    ad('/api/admin/plans/pay/%d' % p1['id'], 'POST', {'ok': True}); ad('/api/admin/plans/pay/%d' % p2['id'], 'POST', {'ok': False})
    r = s1('/api/myshop/plan'); ok(not r['plan']['pending'] and r['receipts'][0]['status'] == 'ok', 'confirmed payment, receipt ok')
    r = s2('/api/myshop/plan'); ok(r['plan']['state'] == 'none' and r['receipts'][0]['status'] == 'rejected', 'not received: Pro stops, receipt shows not received')
    n = s2('/api/notes')['list']; ok(any('couldn’t find your Pro payment' in x['t'] for x in n) and n[0]['type'] == 'pro', 'seller told about the missing payment')
    ok(any('confirmed' in x['t'] for x in s1('/api/notes')['list']), 'seller told about the confirmed payment')

    # renewal reminders: move the paid month to end in 7 days, then 1, then 0, then off
    sql("UPDATE pro_periods SET start='%s', end_at='%s' WHERE shop_id='%s' AND kind='trial'" % (D(-30), D(-23), id1))
    sql("UPDATE pro_periods SET start='%s', end_at='%s' WHERE shop_id='%s' AND kind='paid'" % (D(-23), D(7), id1))
    def cron():
        subprocess.run(['curl', '-s', BASE + '/cdn-cgi/handler/scheduled?cron=0+4+*+*+*'], capture_output=True)
        subprocess.run(['curl', '-s', BASE + '/__scheduled?cron=0+4+*+*+*'], capture_output=True)
        s1pg.wait_for_timeout(1500)
    cnt = lambda: len([x for x in s1('/api/notes')['list'] if 'Pro ends' in x['t']])
    cron(); c7 = cnt(); cron(); ok(c7 == 1 and cnt() == 1, '7-day reminder sent once (got %d)' % c7)
    sql("UPDATE pro_periods SET end_at='%s' WHERE shop_id='%s' AND kind='paid'" % (D(1), id1)); cron(); ok(cnt() == 2, '1-day reminder')
    r = s1('/api/myshop/plan'); ok(r['plan']['state'] == 'soon', 'state is "soon"')
    s1('/api/myshop/plan/renew', 'PUT', {'on': False})
    sql("UPDATE pro_periods SET end_at='%s' WHERE shop_id='%s' AND kind='paid'" % (D(0), id1)); cron(); ok(cnt() == 2, 'no reminder when reminders are off')
    s1('/api/myshop/plan/renew', 'PUT', {'on': True}); cron(); ok(cnt() == 3, 'on-the-day reminder')
    sql("UPDATE pro_periods SET end_at='%s' WHERE shop_id='%s' AND kind='paid'" % (D(-2), id1))
    r = s1('/api/myshop/plan'); ok(r['plan']['state'] == 'grace', 'ended 2 days ago: still working (grace)')
    sql("UPDATE pro_periods SET end_at='%s' WHERE shop_id='%s' AND kind='paid'" % (D(-4), id1))
    r = s1('/api/myshop/plan'); ok(r['plan']['state'] == 'ended' and r['plan']['endedOn'] == D(-4), 'ended 4 days ago: Pro has ended')

    # gifts
    A = ad('/api/admin/plans'); ids = {x['handle']: x['id'] for x in A['shops']}
    h3 = [h for h in ids if 'three' in h.lower() or 'plan_three' in h.lower() or 'planthree' in h.lower()]
    sid3 = sql("SELECT id FROM shops WHERE name='Plan Three'")[0]['id']; sid2 = sql("SELECT id FROM shops WHERE name='Plan Two'")[0]['id']
    ok(ad('/api/admin/plans/gift', 'POST', {'shops': [sid3], 'until': D(-1)})['status'] == 400, 'gift end date must be after today')
    ad('/api/admin/plans/gift', 'POST', {'shops': [sid3], 'until': D(90), 'reason': 'Launch partner'})
    ad('/api/admin/plans/gift', 'POST', {'shops': [sid2], 'until': 'forever', 'reason': 'Founding seller'})
    r = s3('/api/myshop/plan'); ok(r['plan']['plan']['gift'] and r['plan']['plan']['end'] == D(90), 'dated gift')
    r = s2('/api/myshop/plan'); ok(r['plan']['plan']['gift'] and r['plan']['plan']['end'] is None and r['plan']['state'] == 'active', 'forever gift')
    ok(s2('/api/myshop/plan/pay', 'POST', {'type': 'month', 'mpesa': 'TKZ1Z1Z1Z1'})['status'] == 400, 'nothing to pay with a forever gift')
    A = ad('/api/admin/plans'); g = {x['id']: x for x in A['shops']}
    ok(g[sid2]['plan'] == 'gift' and g[sid2]['until'] == 'forever' and g[sid2]['reason'] == 'Founding seller', 'admin list shows the gift')
    ok(any('Gifted Pro forever' in l for l in A['log']), 'history logged')
    ad('/api/admin/plans/endgift', 'POST', {'shops': [sid2]})
    ok(s2('/api/myshop/plan')['plan']['state'] in ('ended', 'none'), 'ending a gift: back to Free straight away')

    # ---- M-Pesa pop-up (fake Safaricom: wrangler dev --var MPESA_ENV:fake --var MPESA_CB:testcb)
    s5, s5pg = shop('p5@x.com', 'Plan Five')
    ok(s5('/api/myshop/plan')['plan']['stk'] is True, 'pop-up switched on')
    ok(s5('/api/myshop/plan/stk', 'POST', {'type': 'month', 'phone': '12345'})['status'] == 400, 'bad phone refused')
    r = s5('/api/myshop/plan/stk', 'POST', {'type': 'month', 'phone': '0711 220 000'}); sid = r['id']
    ok(s5('/api/myshop/plan/stk', 'POST', {'type': 'month', 'phone': '0711220000'})['status'] == 409, 'one prompt at a time')
    s5pg.wait_for_timeout(9000); r = s5('/api/myshop/plan/stk/%d' % sid)
    ok(r['status'] == 'failed' and 'cancelled' in r['result'] and r['plan']['state'] == 'none', 'cancelled prompt: no Pro, plain message: ' + str(r.get('result')))
    r = s5('/api/myshop/plan/stk', 'POST', {'type': 'week', 'phone': '+254 711 223 344'}); sid = r['id']
    ok(r['status'] == 'waiting', 'prompt sent')
    chk = sql("SELECT checkout FROM pro_stk WHERE id=%d" % sid)[0]['checkout']
    cbody = {'Body': {'stkCallback': {'CheckoutRequestID': chk, 'ResultCode': 0, 'CallbackMetadata': {'Item': [{'Name': 'Amount', 'Value': 50}, {'Name': 'MpesaReceiptNumber', 'Value': 'TKS5S5S5S5'}]}}}}
    ok(s5('/api/mpesa/stk/wrong', 'POST', cbody)['status'] == 403, 'callback with the wrong secret refused')
    s5('/api/mpesa/stk/testcb', 'POST', cbody); s5('/api/mpesa/stk/testcb', 'POST', cbody)
    r = s5('/api/myshop/plan/stk/%d' % sid)
    ok(r['status'] == 'paid' and r['plan']['state'] == 'soon' and r['plan']['plan']['type'] == 'week' and not r['plan']['pending'], 'paid by prompt: weekly Pro on, no admin check needed')
    ok(len([x for x in r['receipts'] if x['status'] == 'ok']) == 1 and r['receipts'][0]['ref'] == 'TKS5S5S5S5', 'one receipt with the M-Pesa code (callback twice did not double it)')
    ok(any('Payment received' in x['t'] for x in s5('/api/notes')['list']), 'seller told')
    r = s5('/api/myshop/plan/stk', 'POST', {'type': 'month', 'phone': '0711223344'}); sid = r['id']; s5pg.wait_for_timeout(9000)
    r = s5('/api/myshop/plan/stk/%d' % sid); ok(r['status'] == 'paid' and r['plan']['queued'] and r['receipts'][0]['ref'] == 'M-Pesa prompt', 'no callback: status check settles it, monthly queued after weekly')
    s5pg.evaluate("fetch('/api/me/welcomed',{method:'POST'})"); s5pg.wait_for_timeout(300)
    s5pg.goto(BASE + '/?plan=1'); s5pg.wait_for_timeout(2500)
    s5pg.locator('[data-a=choose][data-v=year]').click(); s5pg.wait_for_timeout(400)
    s5pg.screenshot(path='/tmp/plan_stk1.png', full_page=True)
    s5pg.locator('[data-a=planStk]').click(); s5pg.wait_for_timeout(1200)
    ok('Check your phone' in s5pg.locator('main').inner_text(), 'screen: check your phone')
    s5pg.screenshot(path='/tmp/plan_stk2.png', full_page=True)
    s5pg.wait_for_timeout(14000)
    txt = s5pg.locator('main').inner_text(); ok('Check your phone' not in txt and 'yearly Pro from' in txt, 'screen: paid, yearly queued')

    # ---- browser: seller Plan screen (shop 3, gift) and admin Pro screen
    s4, s4pg = shop('p4@x.com', 'Plan Four')
    pg = s4pg; pg.evaluate("fetch('/api/me/welcomed',{method:'POST'})"); pg.wait_for_timeout(300)
    pg.goto(BASE + '/?plan=1'); pg.wait_for_timeout(2500)
    txt = pg.locator('main').inner_text()
    ok('Free plan' in txt and 'Try Pro free for 1 month' in txt, 'Plan screen: Free with the free-month offer')
    pg.locator('[data-a=proTrial]').click(); pg.wait_for_timeout(1200)
    txt = pg.locator('main').inner_text(); ok('Pro · free month' in txt, 'Plan screen: free month on')
    pg.locator('[data-a=choose][data-v=month]').click(); pg.wait_for_timeout(500)
    pg.locator('[data-a=planManual]').click(); pg.wait_for_timeout(400)
    pg.fill('[data-in=planPayIn]', 'TKP4P4P4P4 Confirmed. Ksh180.00 paid to KABATI. on 1/12/26 at 5:00 PM'); pg.locator('[data-a=planPaySend]').click(); pg.wait_for_timeout(1500)
    txt = pg.locator('main').inner_text(); ok('Checking your payment' in txt and 'Next:' in txt, 'Plan screen: payment being checked, monthly queued')
    pg.screenshot(path='/tmp/plan_seller.png', full_page=True)
    pg.locator('[data-a=planTab][data-v=receipts]').click(); pg.wait_for_timeout(500)
    txt = pg.locator('main').inner_text(); ok('checking' in txt and 'Pro · free month' in txt, 'Receipts tab')
    pg.screenshot(path='/tmp/plan_receipts.png', full_page=True)
    adpg.evaluate("fetch('/api/me/welcomed',{method:'POST'})"); adpg.wait_for_timeout(300); adpg.reload(); adpg.wait_for_timeout(1500)
    adpg.locator('[data-a=openMode]').click(); adpg.wait_for_timeout(300); adpg.locator('[data-a=setMode][data-v=admin]').click(); adpg.wait_for_timeout(800)
    adpg.locator('[data-a=aView][data-v=pro]').click(); adpg.wait_for_timeout(1500)
    txt = adpg.locator('main').inner_text(); ok('Pro payments to check · 1' in txt and 'TKP4P4P4P4' in txt and 'Till for Pro payments' in txt, 'admin Pro screen: payment to check and Till')
    adpg.screenshot(path='/tmp/plan_admin.png', full_page=True)
    adpg.locator('[data-a=aPay]').first.click(); adpg.wait_for_timeout(1500)
    ok('Pro payments to check · 0' in adpg.locator('main').inner_text(), 'admin confirms in the browser')
    b.close()
