# Stage 6a test, with Safaricom connected (pretend): the M-Pesa prompt, and typed codes matched to Till payments.
# Run against: npx wrangler dev --local --test-scheduled --var DEV_SHOW_CODES:1 --var MPESA_ENV:fake --var MPESA_CB:testcb --port 8787
# Was: plans. Free month, paying with an M-Pesa code (Till set by admin), admin confirm / not received,
# stacking a paid period after the free month, renewal reminders, gifts (dated and forever), ending a gift,
# and the real Plan screen and admin Pro screen in the browser.
# Run against (no Safaricom keys, like the live app today): npx wrangler dev --local --test-scheduled --var DEV_SHOW_CODES:1 --port 8787 (after rm -rf .wrangler/state)
import subprocess, json, datetime
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
def signin(b, email):
    pg = b.new_page(viewport={'width': 390, 'height': 844}); pg.goto(BASE); pg.wait_for_timeout(900)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(300)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail', email); c('[data-a=siSend]'); pg.wait_for_timeout(400)
    code = pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode', code); pg.wait_for_timeout(300); pg.wait_for_timeout(900)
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


    # ---- typed codes matched to Till payments (C2B)
    ad('/api/admin/plans/till', 'PUT', {'num': '5123456', 'name': 'KABATI'})
    r = ad('/api/admin/plans/c2b', 'POST', {}); ok(r.get('c2b'), 'admin connects the Till')
    s6, s6pg = shop('p6@x.com', 'Plan Six'); id6 = sql("SELECT id FROM shops WHERE name='Plan Six'")[0]['id']
    # A pop-up payment with no code: Safaricom's payment notice (same phone, hashed) attaches the code to it
    import hashlib
    k = sql("SELECT * FROM pro_stk WHERE status='paid' AND mpesa IS NULL")[0]
    s6('/api/pay/c2b/testcb/confirm', 'POST', {'TransID': 'TKH5H5H5H5', 'TransAmount': str(k['amount']), 'MSISDN': hashlib.sha256(k['phone'].encode()).hexdigest()})
    ok(sql("SELECT mpesa FROM pro_stk WHERE id=%d" % k['id'])[0]['mpesa'] == 'TKH5H5H5H5', 'pop-up payment gets its code from the payment notice')
    ok(s6('/api/myshop/plan/pay', 'POST', {'type': 'month', 'mpesa': 'TKH5H5H5H5'})['status'] == 409, 'that code cannot be typed in again for more Pro')
    conf = lambda code, amt: s6('/api/pay/c2b/testcb/confirm', 'POST', {'TransactionType': 'Buy Goods', 'TransID': code, 'TransAmount': str(amt), 'BusinessShortCode': '5123456', 'FirstName': 'JANE'})
    ok(s6('/api/pay/c2b/wrong/confirm', 'POST', {'TransID': 'TKX1X1X1X1', 'TransAmount': '180'})['status'] == 403, 'payment notice with the wrong secret refused')
    ok(s6('/api/myshop/plan/pay', 'POST', {'type': 'month', 'mpesa': 'TKR4X9AB2'})['status'] == 400, '9 characters refused')
    conf('TKA6A6A6A6', 180)
    r = s6('/api/myshop/plan/pay', 'POST', {'type': 'month', 'mpesa': 'tka6a6a6a6'})
    ok(r['plan']['state'] == 'active' and not r['plan']['pending'] and r['receipts'][0]['status'] == 'ok', 'code already paid in: Pro on at once, no admin check')
    ok(any('Payment received' in x['t'] for x in s6('/api/notes')['list']), 'seller told: payment received')
    ok(s6('/api/myshop/plan/pay', 'POST', {'type': 'month', 'mpesa': 'TKA6A6A6A6'})['status'] == 409, 'same code cannot be used again')
    r = s6('/api/myshop/plan/pay', 'POST', {'type': 'week', 'mpesa': 'TKB6B6B6B6'})
    w = r['plan']['pending'][0]; ok(w['status'] == 'waiting' and r['plan']['queued'] is None, 'code not paid in yet: waiting, no extra Pro yet')
    conf('TKB6B6B6B6', 50)
    r = s6('/api/myshop/plan'); ok(not r['plan']['pending'] and r['plan']['queued'] and r['plan']['queued']['type'] == 'week', 'payment arrives later: matched, weekly queued after monthly')
    conf('TKC6C6C6C6', 100)
    r = s6('/api/myshop/plan/pay', 'POST', {'type': 'month', 'mpesa': 'TKC6C6C6C6'})
    ok(r['receipts'][0]['status'] == 'rejected' and not r['plan']['pending'], 'short payment refused')
    ok(any('was KSh 100' in x['t'] for x in s6('/api/notes')['list']), 'seller told about the short payment')
    r = s6('/api/myshop/plan/pay', 'POST', {'type': 'month', 'mpesa': 'TKD6D6D6D6'})
    sql("UPDATE pro_periods SET created_at = created_at - 1900000 WHERE mpesa='TKD6D6D6D6'")
    subprocess.run(['curl', '-s', BASE + '/__scheduled?cron=*/15+*+*+*+*'], capture_output=True); s6pg.wait_for_timeout(1500)
    r = s6('/api/myshop/plan'); ok(r['plan']['pending'][0]['flag'], 'not found after 30 minutes: flagged')
    ok(any('can’t find payment TKD6D6D6D6' in x['t'] for x in s6('/api/notes')['list']), 'seller told: can’t find payment')
    A = ad('/api/admin/plans'); f = [x for x in A['payments'] if x['mpesa'] == 'TKD6D6D6D6'][0]
    ok(A['payments'][0]['mpesa'] == 'TKD6D6D6D6' and f['flag'], 'admin sees it flagged, at the top')
    subprocess.run(['curl', '-s', BASE + '/__scheduled?cron=*/15+*+*+*+*'], capture_output=True); s6pg.wait_for_timeout(1000)
    ok(len([x for x in s6('/api/notes')['list'] if 'can’t find' in x['t']]) == 1, 'seller told only once')
    conf('TKD6D6D6D6', 180)
    r = s6('/api/myshop/plan'); ok(not r['plan']['pending'] and [x for x in r['receipts'] if x['ref'] == 'TKD6D6D6D6'][0]['status'] == 'ok', 'late payment still matches and clears the flag')
    nb = len(sql("SELECT * FROM notes")) if False else 0
    # browser: type a code, see "looking", then the payment arrives
    s6pg.evaluate("fetch('/api/me/welcomed',{method:'POST'})"); s6pg.wait_for_timeout(300)
    s6pg.goto(BASE + '/?plan=1'); s6pg.wait_for_timeout(2500)
    s6pg.locator('[data-a=choose][data-v=year]').click(); s6pg.wait_for_timeout(400)
    s6pg.locator('[data-a=planManual]').click(); s6pg.wait_for_timeout(400)
    s6pg.fill('[data-in=planPayIn]', 'tke6e6e6e6'); s6pg.locator('[data-a=planPaySend]').click(); s6pg.wait_for_timeout(1500)
    ok('Looking for your payment' in s6pg.locator('main').inner_text(), 'screen: looking for your payment')
    s6pg.screenshot(path='/tmp/plan_looking.png', full_page=True)
    conf('TKE6E6E6E6', 1800); s6pg.wait_for_timeout(6000)
    txt = s6pg.locator('main').inner_text(); ok('Looking for your payment' not in txt and 'yearly Pro from' in txt, 'screen: found, yearly queued')
    adpg.evaluate("fetch('/api/me/welcomed',{method:'POST'})"); adpg.wait_for_timeout(300); adpg.reload(); adpg.wait_for_timeout(1500)
    adpg.locator('[data-a=openMode]').click(); adpg.wait_for_timeout(300); adpg.locator('[data-a=setMode][data-v=admin]').click(); adpg.wait_for_timeout(800)
    adpg.locator('[data-a=aView][data-v=pro]').click(); adpg.wait_for_timeout(1500)
    ok('Connected ✓' in adpg.locator('main').inner_text(), 'admin: Till shows connected')
    adpg.screenshot(path='/tmp/plan_admin2.png', full_page=True)
    b.close()
