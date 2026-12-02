# Stage 7b test: pilot invites, Join the pilot, the open-shop gate, Admin → Pilot, feedback, the 7pm summary.
# Run against: npx wrangler dev --local --test-scheduled --var DEV_SHOW_CODES:1 --port 8787 (after rm -rf .wrangler/state)
# Run from the repo root (it uses `npx wrangler d1 execute`).
import subprocess, json, datetime
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
res = []
def ok(c, msg): res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + msg)
def sql(q):
    r = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', q], capture_output=True, text=True, cwd='.')
    return json.loads(r.stdout)[0]['results'] if r.stdout.strip().startswith('[') else r.stderr
FETCH = "([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json().catch(()=>({})))}))"
SHOP = {'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': ''}

def signin(b, email):
    ctx = b.new_context(); pg = ctx.new_page(); pg.goto(BASE); pg.wait_for_timeout(900)
    r = pg.evaluate(FETCH, ['/api/auth/email/start', 'POST', {'email': email}])
    pg.evaluate(FETCH, ['/api/auth/email/verify', 'POST', {'email': email, 'code': r['devCode']}])
    return (lambda path, method='GET', body=None: pg.evaluate(FETCH, [path, method, body])), pg

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ad, _ = signin(b, '19kabati88@gmail.com')
    anonpg = b.new_context().new_page(); anonpg.goto(BASE); anonpg.wait_for_timeout(600)
    A = lambda path, method='GET', body=None: anonpg.evaluate(FETCH, [path, method, body])

    # ---------- 1. defaults and the gate
    me = A('/api/me')['pilot']
    ok(me['gate'] and me['listMode'] and me['notice'] and me['waGroup'] == '' and not me['canOpen'], 'defaults: invites needed, Google list on, notice on')
    ok(ad('/api/me')['pilot']['canOpen'], 'admin can always open a shop')
    x, xpg = signin(b, 'stranger@gmail.com')
    ok(not x('/api/me')['pilot']['canOpen'], 'uninvited person: canOpen false')
    r = x('/api/myshop', 'POST', {'name': 'Stranger Shop', **SHOP})
    ok(r['status'] == 403 and r.get('pilot') and 'invite' in r['error'], 'uninvited person cannot open a shop: ' + r.get('error', ''))
    ok(A('/api/admin/pilot')['status'] == 403 and x('/api/admin/pilot')['status'] == 403, 'Admin → Pilot is admin-only')

    # ---------- 2. invites and joining (before sign-in)
    pu = (datetime.date.today() + datetime.timedelta(days=60)).isoformat()
    ok(ad('/api/admin/pilot', 'POST', {'do': 'settings', 'settings': {'proUntil': pu}})['settings']['proUntil'] == pu, 'pilot Pro gift date saved')
    inv1 = ad('/api/admin/pilot', 'POST', {'do': 'invite', 'name': 'Wanjiru Kamau', 'note': '@wanjis, Gikomba'})
    inv2 = ad('/api/admin/pilot', 'POST', {'do': 'invite', 'name': 'Achieng'})
    inv3 = ad('/api/admin/pilot', 'POST', {'do': 'invite', 'name': 'Stopped One'})
    ok(len(inv1['code']) == 8 and inv1['code'] != inv2['code'], 'invite codes made (8 letters, different)')
    ok(ad('/api/admin/pilot', 'POST', {'do': 'invite', 'name': ''})['status'] == 400, 'invite needs a name')
    g = A('/api/pilot/invite?code=' + inv1['code'])
    ok(g['status'] == 200 and g['name'] == 'Wanjiru Kamau' and g['listMode'], 'invite link greets the seller by name')
    ok(A('/api/pilot/invite?code=nope1234')['status'] == 404, 'unknown invite code refused')
    j = A('/api/pilot/join', 'POST', {'email': 'Wanjiru@Gmail.com ', 'name': 'Wanjiru', 'code': inv1['code']})
    ok(j['status'] == 200 and j['email'] == 'wanjiru@gmail.com' and j['listMode'] and not j['added'], 'seller joins with the invite (email cleaned, waiting to be added)')
    ok(A('/api/pilot/join', 'POST', {'email': 'bad-email', 'code': inv1['code']})['status'] == 400, 'bad email refused')
    jb = A('/api/pilot/join', 'POST', {'email': 'buyer1@gmail.com', 'name': 'Buyer One', 'shop': 'some_shop'})
    ok(jb['status'] == 200 and not jb['added'], 'buyer joins without an invite')
    jk = A('/api/pilot/join', 'POST', {'email': 'stranger@gmail.com'})
    ok(jk['added'], 'someone who has already signed in counts as added')
    D = ad('/api/admin/pilot')
    pe = {x['email']: x for x in D['people']}
    ok(pe.get('wanjiru@gmail.com', {}).get('role') == 'seller' and pe.get('buyer1@gmail.com', {}).get('role') == 'buyer' and pe['buyer1@gmail.com']['via_shop'] == 'some_shop', 'Gmails list: roles and shop link kept')
    ok('stranger@gmail.com' not in pe, 'already-signed-in person not in the to-add list')
    iv = {i['code']: i for i in D['invites']}
    ok(iv[inv1['code']]['email'] == 'wanjiru@gmail.com' and not iv[inv1['code']]['shop'], 'invite shows "joined as", no shop yet')

    # ---------- 3. marking Gmails as added
    ad('/api/admin/pilot', 'POST', {'do': 'added', 'emails': ['buyer1@gmail.com']})
    D = ad('/api/admin/pilot')
    ok('buyer1@gmail.com' not in [x['email'] for x in D['people']] and D['added'] >= 2, 'marked as added: off the list, counted (' + str(D['added']) + ')')
    ad('/api/admin/pilot', 'POST', {'do': 'remove', 'email': 'wanjiru@gmail.com'})
    ok('wanjiru@gmail.com' not in [x['email'] for x in ad('/api/admin/pilot')['people']], 'remove takes a Gmail off the list')
    A('/api/pilot/join', 'POST', {'email': 'wanjiru@gmail.com', 'name': 'Wanjiru', 'code': inv1['code']})

    # ---------- 4. invited seller signs in and opens a shop; Pro gift; invite used
    s1, s1pg = signin(b, 'wanjiru@gmail.com')
    ok(s1('/api/me')['pilot']['canOpen'], 'invited seller: canOpen after sign-in')
    r = s1('/api/myshop', 'POST', {'name': 'Wanjis Closet', **SHOP})
    ok(r['status'] == 200 and r['shop']['key'] == 'wanjis_closet', 'invited seller opens a shop')
    ok(s1('/api/myshop', 'POST', {'name': 'Wanjis Closet', 'area': 'Gikomba'})['status'] == 200, 'existing shop can still be edited with the gate on')
    pp = sql("SELECT kind, reason, end_at FROM pro_periods p JOIN shops s ON s.id = p.shop_id WHERE s.handle = 'wanjis_closet'")
    ok(isinstance(pp, list) and len(pp) == 1 and pp[0]['kind'] == 'gift' and pp[0]['reason'] == 'Pilot shop' and pp[0]['end_at'] == pu, 'Pro gifted until the pilot date')
    ok(A('/api/pilot/invite?code=' + inv1['code'])['status'] == 409, 'used invite link says it was already used')
    ok(A('/api/pilot/join', 'POST', {'email': 'other@gmail.com', 'code': inv1['code']})['status'] == 409, 'used invite cannot be joined again')
    ok(not s1('/api/me')['pilot']['canOpen'], 'invite is used up once the shop is open')
    ad('/api/admin/pilot', 'POST', {'do': 'settings', 'settings': {'proUntil': ''}})  # next invited shop opens without a gift

    # ---------- 5. claim while signed in (different Gmail), and a stopped invite
    s2, _ = signin(b, 'achieng.shop@gmail.com')
    ok(s2('/api/pilot/claim', 'POST', {'code': inv2['code'].upper()})['status'] == 200, 'signed-in seller claims an invite (code case ignored)')
    ok(s2('/api/myshop', 'POST', {'name': 'Achieng Styles', **SHOP})['status'] == 200, 'claimed invite opens a shop')
    ad('/api/admin/pilot', 'POST', {'do': 'revoke', 'code': inv3['code']})
    ok(x('/api/pilot/claim', 'POST', {'code': inv3['code']})['status'] == 404, 'stopped invite refused')
    ok(x('/api/pilot/claim', 'POST', {'code': inv1['code']})['status'] == 409, 'someone else cannot claim a used invite')
    ok(s1('/api/pilot/claim', 'POST', {'code': inv1['code']}).get('already'), 'opening your own used invite again is fine')

    # ---------- 6. Admin → Pilot shops: steps, order (your turn first), last seen
    sql("UPDATE shops SET data = json_set(data, '$.pay', json('{\"kind\":\"phone\",\"num\":\"0712345678\",\"name\":\"ACHIENG O\"}'), '$.payCheck', json('{\"state\":\"pending\",\"at\":1}')) WHERE handle = 'achieng_styles'")
    D = ad('/api/admin/pilot')
    rows = {r['key']: r for r in D['shops']}
    ok(rows['wanjis_closet']['step']['k'] == 'pay' and rows['wanjis_closet']['step']['who'] == 'seller', 'shop without payment details: waiting on the seller')
    ok(rows['achieng_styles']['step']['who'] == 'kabati' and D['shops'][0]['key'] == 'achieng_styles', 'name check waiting: your turn, listed first')
    ok(rows['wanjis_closet']['pro'] and rows['wanjis_closet']['invite'] == 'Wanjiru Kamau' and not rows['achieng_styles']['pro'], 'Pro and invite shown per shop')
    ok(rows['wanjis_closet']['seen'] and rows['wanjis_closet']['email'] == 'wanjiru@gmail.com', 'last seen recorded from opening the app')
    sql("UPDATE shops SET data = json_set(data, '$.payCheck', json('{\"state\":\"ok\",\"at\":1}')) WHERE handle = 'achieng_styles'")
    ok({r['key']: r for r in ad('/api/admin/pilot')['shops']}['achieng_styles']['step']['k'] == 'pieces', 'name checked, no pieces: "Add first pieces"')
    gp = ad('/api/admin/pilot', 'POST', {'do': 'giftPilot', 'until': pu})
    ok(gp.get('n') == 1 and {r['key']: r for r in ad('/api/admin/pilot')['shops']}['achieng_styles']['pro'], 'Gift Pro to invited shops not on Pro (1 shop)')
    ok(ad('/api/admin/pilot', 'POST', {'do': 'giftPilot', 'until': '2020-01-01'})['status'] == 400, 'gift needs a future date')

    # ---------- 7. feedback
    ok(s1('/api/feedback', 'POST', {'text': 'The size filter is great!', 'where': 'seller / home · version test'})['status'] == 200, 'signed-in feedback sent')
    ok(A('/api/feedback', 'POST', {'text': 'Hi', 'email': ''})['status'] == 400, 'too-short feedback refused')
    ok(A('/api/feedback', 'POST', {'text': 'Could not sign in', 'email': 'anon@gmail.com'})['status'] == 200, 'signed-out feedback with an email')
    F = ad('/api/admin/pilot')['feedback']
    f1 = [f for f in F if f['text'].startswith('The size')]
    ok(f1 and f1[0]['email'] == 'wanjiru@gmail.com' and 'Chrome' in f1[0]['phone'] and f1[0]['where'].startswith('seller / home'), 'feedback shows who, screen and phone')
    ad('/api/admin/pilot', 'POST', {'do': 'fbDone', 'id': f1[0]['id']})
    ok(not [f for f in ad('/api/admin/pilot')['feedback'] if f['text'].startswith('The size')], 'Done hides feedback')

    # ---------- 8. settings
    ok(ad('/api/admin/pilot', 'POST', {'do': 'settings', 'settings': {'waGroup': 'https://evil.example/x'}})['status'] == 400, 'WhatsApp group link must be a chat.whatsapp.com link')
    wg = 'https://chat.whatsapp.com/AbCdEfGhIj1234'
    ok(ad('/api/admin/pilot', 'POST', {'do': 'settings', 'settings': {'waGroup': wg, 'listMode': False}})['settings']['waGroup'] == wg, 'group link saved, Google list off')
    ok(s1('/api/me')['pilot']['waGroup'] == wg and A('/api/me')['pilot']['waGroup'] == '' and not A('/api/me')['pilot']['listMode'], 'group link only for signed-in people; list mode off')
    ok(A('/api/pilot/join', 'POST', {'email': 'late@gmail.com'})['listMode'] is False, 'join after publishing says "sign in now"')
    ad('/api/admin/pilot', 'POST', {'do': 'settings', 'settings': {'gate': False}})
    ok(x('/api/me')['pilot']['canOpen'] and x('/api/myshop', 'POST', {'name': 'Stranger Shop', **SHOP})['status'] == 200, 'gate off: anyone can open a shop')
    ad('/api/admin/pilot', 'POST', {'do': 'settings', 'settings': {'gate': True, 'listMode': True}})

    # ---------- 9. 7pm summary (button and cron)
    sm = ad('/api/admin/pilot', 'POST', {'do': 'summary'})['summary']
    ok(sm['text'].startswith('Today:') and 'To do:' in sm['text'] and 'Gmail' in sm['text'], 'summary: ' + sm['text'])
    sql("DELETE FROM config WHERE key = 'pilot_summary'")
    anonpg.goto(BASE + '/__scheduled?cron=0+16+*+*+*'); anonpg.wait_for_timeout(3000)
    cr = sql("SELECT value FROM config WHERE key = 'pilot_summary'")
    ok(isinstance(cr, list) and len(cr) == 1 and 'Today:' in cr[0]['value'], 'the 7pm cron makes the summary')
    anonpg.goto(BASE); anonpg.wait_for_timeout(600)
    ok(not [e for e in ad('/api/admin/errors')['list'] if e['kind'] == 'cron'], 'no cron errors')

    # ---------- 10. delete account clears pilot records
    A('/api/pilot/join', 'POST', {'email': 'achieng.shop@gmail.com'})
    s2('/api/feedback', 'POST', {'text': 'Bye feedback'})
    d = s2('/api/me/delete', 'POST', {'confirm': 'DELETE'})
    ok(d['status'] == 200, 'account deleted')
    ok(sql("SELECT COUNT(*) AS n FROM pilot_people WHERE email = 'achieng.shop@gmail.com'")[0]['n'] == 0, 'pilot list entry deleted')
    fb = sql("SELECT email, user_id FROM feedback WHERE text = 'Bye feedback'")
    ok(fb and fb[0]['email'] is None and fb[0]['user_id'] is None, 'feedback kept without who sent it')
    ok(not [e for e in ad('/api/admin/errors')['list'] if e['kind'] == 'server'], 'no server errors logged')
    b.close()

print(f'\n{sum(res)}/{len(res)} passed')
