# Stage 8b – Shop for others (app). The "Shopping for" pill and sheet, adding people, the coloured bar, Picks in
# their size, saves going to their list (and "ask each time"), moving a save, Saved per person, price alerts per
# person, Alerts and Orders tagged with chips, "Who is this order for?" with remembered delivery details, changing
# an order's person, sharing a list with a PIN, stopping shopping for someone, and phone sizes.
# Run against: npx wrangler dev --local --test-scheduled --var DEV_SHOW_CODES:1 --port 8787 (fresh state).
import subprocess, json, os
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
SHOTS = os.environ.get('SHOTS', '')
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

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    subprocess.run(['curl', '-s', BASE + '/api/me'], capture_output=True)
    sql("INSERT OR REPLACE INTO config (key, value) VALUES ('pilot', '{\"gate\":false}')")
    errs = []
    def login(email, w=375):
        ctx = b.new_context(viewport={'width': w, 'height': 780})
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto(BASE); pg.wait_for_timeout(900)
        def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(450)
        c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail', email); c('[data-a=siSend]'); pg.wait_for_timeout(400)
        code = pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode', code); pg.wait_for_timeout(2500)
        if pg.locator('[data-a=welcomeGo]').count(): c('[data-a=welcomeGo]')
        pg.wait_for_timeout(1500)
        f = lambda path, method='GET', body=None: pg.evaluate(FETCH, [path, method, body])
        return pg, c, f
    ev = lambda pg, code: pg.evaluate("(c)=>window.__kb.ev(c)", code)
    wide = lambda pg: pg.evaluate('document.documentElement.scrollWidth > window.innerWidth + 1')
    shot = lambda pg, n: SHOTS and pg.screenshot(path='%s/%s.png' % (SHOTS, n))

    # ---------- a shop with pieces in different sizes ----------
    spg, sc, s = login('ppshop@x.com')
    s('/api/myshop', 'POST', {'name': 'Family Shop', 'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': ''})
    s('/api/myshop/pay', 'PUT', {'pay': {'kind': 'till', 'num': '512384', 'name': 'Family Shop', 'rule': 'pod', 'hold': 3, 'opts': [{'id': 'home', 'how': 'home', 'label': 'Home delivery', 'mode': 'dm', 'on': True}]}})
    apg, _, ad = login('19kabati88@gmail.com')
    k = [x for x in ad('/api/admin/paychecks')['list'] if x['shop'] == 'Family Shop'][0]['key']; ad('/api/admin/paychecks', 'POST', {'key': k, 'ok': True})
    apg.context.close()
    it = {}
    for n, z, g, t, pr in [('Floral dress', 14, 'w', 'dress', 1500), ('Red midi dress', 12, 'w', 'dress', 1300), ('Linen shirt', 'L', 'm', 'shirt', 1100), ('Blue maxi dress', 14, 'w', 'dress', 1700)]:
        it[n] = s('/api/items', 'POST', {'name': n, 'price': pr, 'size': z, 'cond': 'Good', 'g': g, 'type': t, 'det': {}})['item']['id']

    # ---------- the pill and the sheet ----------
    pg, c, B = login('ppbuyer@x.com')
    ev(pg, "S.size=12;render()"); pg.wait_for_timeout(600)
    pill = pg.locator('[data-a=openPeople]').first
    ok(pill.inner_text().strip().startswith('Me'), 'the top bar shows “Me ▾”')
    c('[data-a=openPeople]'); pg.wait_for_timeout(1500)
    sh = pg.locator('.sheet')
    ok('Shopping for' in sh.inner_text() and pg.locator('[data-a=pplAddOpen]').count() == 1, 'the sheet: “Shopping for”, “+ Add a person”')
    ok(sh.get_attribute('aria-label') == 'Shopping for', 'the sheet is labelled for screen readers')
    c('[data-a=pplAddOpen]')
    ok(pg.locator('#pplname').count() == 1 and pg.locator('[data-a=pplAddSz]').count() == 7, 'the add form: name, Women’s/Men’s, women’s sizes')
    c('[data-a=pplAdd]')
    ok(pg.locator('.toast, [role=status]').filter(has_text='Type their name').count() >= 1 or 'Type their name' in pg.content(), 'no name: “Type their name first…”')
    pg.fill('#pplname', 'me'); c('[data-a=pplAdd]')
    ok('already have that name' in pg.content(), '“me” is taken')
    pg.fill('#pplname', 'Mum'); c('[data-a=pplAddSz][data-v="14"]'); shot(pg, 'p1-add')
    c('[data-a=pplAdd]'); pg.wait_for_timeout(1500)
    st = json.loads(ev(pg, "JSON.stringify({PW:PW,size:S.size,men:isMen()})"))
    ok(st['PW'] == 'Mum' and st['size'] == 14 and not st['men'], 'added Mum and switched to her: size 14, women’s (3A)')
    ok('Shopping for Mum' in pg.inner_text('body') and pg.locator('[data-a=pplPick][data-v=""]').count() == 1, 'the coloured bar: “Shopping for Mum … Back to me”')
    ok(pg.locator('[data-a=openPeople]').first.inner_text().strip().startswith('Mum'), 'the pill says Mum')
    ok(pg.locator('text=Floral dress').count() + pg.locator('text=Blue maxi dress').count() >= 1 and pg.locator('text=Red midi dress').count() == 0, 'Picks show size 14, not 12')
    shot(pg, 'p2-mum')
    ok(not wide(pg), 'no sideways scrolling with the bar')

    # ---------- saves go to the person ----------
    first = ev(pg, "String(cur().id)")
    c('[data-a=react][data-v=want]'); pg.wait_for_timeout(1500)
    ok(B('/api/buyer')['rfor'].get(first) == 'Mum', 'a save while shopping for Mum is hers')
    ok('Saved to Mum’s list' in pg.content(), 'the piece says “Saved to Mum’s list”')
    c('.tabbar [data-v=saved]'); pg.wait_for_timeout(1200)
    ok('Mum’s list' in pg.content() and pg.locator('[data-a=pplShareOpen]').count() >= 1, 'Saved: Mum’s list, with Share')
    ok(pg.locator('.tabbar [data-v=saved] .new').inner_text() == '1', 'the Saved count is Mum’s')
    shot(pg, 'p3-saved-mum')
    c('[data-a=pplPick][data-v=""]'); pg.wait_for_timeout(1000)
    st = json.loads(ev(pg, "JSON.stringify({PW:PW,size:S.size})"))
    ok(st['PW'] == '' and st['size'] == 12, 'Back to me: my size 12 again')
    ok('Saved for others' in pg.content() and pg.locator('[data-a=pplPick][data-v=Mum]').count() == 1, 'my Saved: “Saved for others · Mum · 1”')
    ok(B('/api/buyer')['prefs']['size'] == 12, 'my size on the server stayed 12 the whole time')
    ok([x['sizes'] for x in B('/api/wants')['people'] if x['name'] == 'Mum'] == [[14]], 'Mum’s sizes saved')

    # ---------- a second person; ask each time (2C); move (9A) ----------
    c('[data-a=openPeople]'); pg.wait_for_timeout(800); c('[data-a=pplAddOpen]'); pg.fill('#pplname', 'Otieno'); c('[data-a=pplAddG][data-v=m]')
    ok(pg.locator('[data-a=pplAddSz]').count() == 5, 'men’s sizes S–XXL')
    c('[data-a=pplAddSz][data-v=L]'); c('[data-a=pplAdd]'); pg.wait_for_timeout(1500)
    ok(json.loads(ev(pg, "JSON.stringify({PW:PW,men:isMen()})")) == {'PW': 'Otieno', 'men': True} and pg.locator('text=Linen shirt').count() >= 1, 'Otieno: men’s L, Picks show the linen shirt')
    c('[data-a=openPeople]'); pg.wait_for_timeout(600); c('[data-a=pplAsk]')
    ok(pg.locator('[data-a=pplAsk]').get_attribute('aria-checked') == 'true', '“Ask who it’s for each time I save” on')
    c('.sheetx'); pg.wait_for_timeout(400)
    shirt = ev(pg, "String(cur().id)")
    c('[data-a=react][data-v=want]'); pg.wait_for_timeout(800)
    ok(pg.locator('.sheet').count() == 1 and 'Who is it for?' in pg.locator('.sheet').inner_text(), 'saving asks “Who is it for?”')
    shot(pg, 'p4-ask')
    c('[data-a=pplFor][data-v=Mum]'); pg.wait_for_timeout(1500)
    ok(B('/api/buyer')['rfor'].get(shirt) == 'Mum', 'picked Mum: saved to her list')
    ok(B('/api/buyer')['prefs']['askWho'] is True, '“ask each time” is saved on the account')
    c('[data-a=pplMoveOpen]'); pg.wait_for_timeout(600); c('[data-a=pplFor][data-v=""]'); pg.wait_for_timeout(1500)
    ok(shirt not in B('/api/buyer')['rfor'] and shirt in B('/api/buyer')['reactions'], '“Move it” to me (9A)')
    c('[data-a=openPeople]'); pg.wait_for_timeout(600); c('[data-a=pplAsk]'); c('.sheetx')

    # ---------- price alerts per person (4B) ----------
    c('[data-a=openPeople]'); pg.wait_for_timeout(600); c('[data-a=pplPick][data-v=Mum]'); pg.wait_for_timeout(1200)
    c('.tabbar [data-v=feed]'); pg.wait_for_timeout(800)
    wid = ev(pg, "String(cur().id)")
    c('[data-a=watchOn]'); pg.wait_for_timeout(1500)
    w = B('/api/buyer')['watch']
    ok(w.get(wid, {}).get('pid') == 'Mum', 'a price alert while shopping for Mum is hers')
    ok(ev(pg, "String(watchCount())") == '1', 'the count is Mum’s own (1 of 3)')

    # ---------- the Looking for tab follows, and switches ----------
    c('.tabbar [data-v=looking]'); pg.wait_for_timeout(2000)
    ok(pg.locator('[data-a=lfTab][data-v=Mum]').get_attribute('aria-pressed') == 'true', 'Looking for opens on Mum’s page')
    c('[data-a=lfTab][data-v=""]'); pg.wait_for_timeout(600)
    ok(ev(pg, "PW") == '' and pg.locator('[data-a=pplPick][data-v=""]').count() == 0, 'tapping “Me” there switches the app back to me')
    c('[data-a=lfTab][data-v=Mum]'); pg.wait_for_timeout(600)
    ok(ev(pg, "PW") == 'Mum', 'and “Mum” switches to Mum')

    # ---------- Alerts tagged, with chips (6A) ----------
    sql("DELETE FROM notes")
    s('/api/items/%s' % wid, 'PATCH', {'price': 900})
    pg.wait_for_timeout(500)
    pg.reload(); pg.wait_for_timeout(3000)
    c('.tabbar [data-v=alerts]'); pg.wait_for_timeout(1500)
    ok(pg.locator('[data-a=pplAF]').count() == 4, 'Alerts: chips Everyone · Me · Mum · Otieno')
    ok('For Mum' in pg.inner_text('body'), 'the price drop is tagged “For Mum”')
    shot(pg, 'p5-alerts')
    c('[data-a=pplAF][data-v=Otieno]'); pg.wait_for_timeout(500)
    ok('For Mum' not in pg.inner_text('body'), 'Otieno’s chip hides Mum’s alerts')
    c('[data-a=pplAF][data-v=all]')

    # ---------- an order for Mum (7A, 8A), Orders tagged (6A), change it (9A) ----------
    def req(name):
        return s('/api/reqs', 'POST', {'buyer': '@ppbuyer', 'items': [{'id': it[name], 'price': 1500}], 'opt': 'home', 'deliv': 200, 'codeMode': 'on'})['req']
    rq = req('Blue maxi dress')
    pg.goto(BASE + '/?p=' + rq['code']); pg.wait_for_timeout(3000)
    ok(pg.locator('[data-a=pplPayFor]').count() == 3, 'payment screen: “Who is this order for?” Me · Mum · Otieno')
    ok(pg.locator('[data-a=pplPayFor][data-v=Mum]').get_attribute('aria-pressed') == 'true', 'Mum is picked (shopping for her)')
    shot(pg, 'p6-pay')
    pg.fill('#shname', 'Grace Wanjiru'); pg.fill('#shphone', '0722000111')
    if pg.locator('#sharea').count(): pg.fill('#sharea', 'Kilimani')
    if pg.locator('#shspot').count(): pg.fill('#shspot', 'Green Court B4')
    pg.fill('#mpc', 'TKR4X9AB31'); pg.wait_for_timeout(300)
    c('[data-a=rqSend]'); pg.wait_for_timeout(2500)
    wt = B('/api/orders')['waiting']
    ok(wt and wt[0]['for'] == 'Mum' and wt[0]['ship']['name'] == 'Grace Wanjiru', 'sent: the order is for Mum, with her name on the parcel')
    ok(json.loads(ev(pg, "JSON.stringify(S.ship.name||'')")) != 'Grace Wanjiru', 'my own delivery details are back for next time')
    ok('For Mum' in pg.inner_text('body') and pg.locator('[data-a=pplOF]').count() == 4, 'Orders: the order says “For Mum ▾”, with chips')
    shot(pg, 'p7-orders')
    c('[data-a=pplOrdFor]'); pg.wait_for_timeout(600); c('[data-a=pplFor][data-v=Otieno]'); pg.wait_for_timeout(1500)
    ok(B('/api/orders')['waiting'][0]['for'] == 'Otieno', 'changed to Otieno (9A)')
    B('/api/orders/for', 'POST', {'id': wt[0]['reqId'], 'for': 'Mum'})
    rq2 = req('Floral dress')
    pg.goto(BASE + '/?p=' + rq2['code']); pg.wait_for_timeout(3000)
    ok(pg.input_value('#shname') == 'Grace Wanjiru' and pg.input_value('#shphone') == '0722000111', 'next order for Mum: her delivery details are filled in (8A)')
    c('[data-a=pplPayFor][data-v=""]')
    ok(pg.input_value('#shname') != 'Grace Wanjiru', 'switch to Me: my own details')
    c('.sheetx') if pg.locator('[data-a=closeSheet]').count() else None

    # ---------- share Mum's list (11A) ----------
    pg.goto(BASE); pg.wait_for_timeout(2500)
    c('.tabbar [data-v=saved]'); pg.wait_for_timeout(1200)
    c('[data-a=pplShareOpen]'); pg.wait_for_timeout(1200)
    ok('Share Mum’s list' in pg.locator('.sheet').inner_text(), 'the share sheet')
    pg.fill('#pplpin', '4821'); c('[data-a=pplShareMake]'); pg.wait_for_timeout(1200)
    shot(pg, 'p8-share')
    d = B('/api/share?pid=Mum')
    ok(d['on'] and pg.locator('[data-a=pplShareWa]').count() == 1, 'link made, with “Send on WhatsApp”')
    lp = b.new_context(viewport={'width': 360, 'height': 780}).new_page(); lp.on('pageerror', lambda e: errs.append(str(e)))
    lp.goto(BASE + '/l/' + d['code']); lp.wait_for_timeout(800)
    lp.fill('#pin', '4821'); lp.wait_for_timeout(1200)
    ok(lp.locator('h1').inner_text() == 'Mum’s list' and lp.locator('.piece').count() >= 1, 'the list page opens with the PIN')
    lp.locator('[data-v=yes]').first.click(); lp.wait_for_timeout(1200)
    ok('You like 1' in lp.content(), 'Mum taps ♥')
    ok(not lp.evaluate('document.documentElement.scrollWidth > window.innerWidth + 1'), 'list page: no sideways scrolling at 360px')
    if SHOTS: lp.screenshot(path=SHOTS + '/p9-list.png')
    c('.sheetx'); ev(pg, "PPL.shareAt={};render()"); pg.wait_for_timeout(1500)
    ok('Mum likes 1' in pg.inner_text('body'), 'Saved: “Mum likes 1”')

    # ---------- phone sizes ----------
    for wdt in (360, 390):
        pg.set_viewport_size({'width': wdt, 'height': 780})
        for tab in ('feed', 'saved', 'alerts', 'purchases'):
            c('.tabbar [data-v=%s]' % tab); pg.wait_for_timeout(500)
            ok(not wide(pg), '%dpx %s: no sideways scrolling' % (wdt, tab))
        c('[data-a=openPeople]'); pg.wait_for_timeout(500)
        ok(not wide(pg), '%dpx people sheet: no sideways scrolling' % wdt); c('.sheetx')
    pg.set_viewport_size({'width': 375, 'height': 780})

    # ---------- stop shopping for Otieno (10A) ----------
    c('[data-a=openPeople]'); pg.wait_for_timeout(600)
    c('[data-a=pplStopOpen]')
    c('[data-a=pplStop][data-v=Otieno]')
    ok('Tap again to stop shopping for Otieno' in pg.locator('.sheet').inner_text(), 'asks again first')
    c('[data-a=pplStop][data-v=Otieno]'); pg.wait_for_timeout(1500)
    ok([x['name'] for x in B('/api/wants')['people']] == ['Mum'], 'Otieno removed')
    ok(not any(x.get('for') == 'Otieno' for x in B('/api/orders')['waiting']), '(no orders were his)')

    ok(not errs, 'no page errors: %s' % errs[:3])
    b.close()
print('\n%d passed, %d failed' % (P, F))
