# Stage 8a: Looking For on a phone-size screen. Sellers: the type and details on upload and from Stock.
# Buyers: the Looking for tab, a new post in 3 steps, the ranked list, opening a piece, Found it. No "Plus" anywhere.
# Run against: npx wrangler dev --local --test-scheduled --var DEV_SHOW_CODES:1 --port 8787 (fresh state). Needs /tmp/px.png.
import subprocess, json, os
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
if not os.path.exists('/tmp/px.png'):
    from PIL import Image; Image.new('RGB', (600, 750), (200, 160, 120)).save('/tmp/px.png')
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
        def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
        c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail', email); c('[data-a=siSend]'); pg.wait_for_timeout(400)
        code = pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode', code); pg.wait_for_timeout(2500)
        f = lambda path, method='GET', body=None: pg.evaluate("([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json())}))", [path, method, body])
        return pg, c, f
    wide = lambda pg: pg.evaluate('document.documentElement.scrollWidth > window.innerWidth + 1')

    # ---------- seller ----------
    pg, c, api = login('uiseller@x.com')
    api('/api/myshop', 'POST', {'name': 'Flare House', 'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': '', 'stall': True, 'area': 'Ngara', 'location': 'Stall 4'})
    api('/api/items', 'POST', {'name': 'Old trousers', 'price': 700, 'size': 10, 'cond': 'Good', 'photos': [], 'cat': 'bottom'})
    pg.reload(); pg.wait_for_timeout(1500)
    if pg.locator('[data-a=welcomeGo]').count(): c('[data-a=welcomeGo]', 1)
    c('[data-a=openMode]'); ok('Plus' not in pg.locator('.sheet').inner_text(), 'the ⋯ menu doesn’t mention Plus')
    c('[data-a=setMode][data-v=seller]'); pg.wait_for_timeout(2500)
    c('.tabbar [data-v=stock]'); pg.wait_for_timeout(600)
    ok(pg.locator('[data-a=lfKOpen]').count() == 1 and '+ Add style' in pg.locator('[data-a=lfKOpen]').inner_text(), 'Stock shows “+ Add style” on a piece with no type')
    c('[data-a=lfKOpen]')
    ok('What is it?' in pg.locator('.sheet').inner_text() and pg.locator('.sheet .lft').count() == 19 and pg.locator('.sheet .lft.on').inner_text().startswith('Trousers'), 'the type sheet opens with the 19 women’s types, its guess picked')
    c('[data-a=lfSG][data-v=m]'); ok(pg.locator('.sheet .lft').count() == 16, 'Men shows the 16 men’s types'); c('[data-a=lfSG][data-v=w]')
    c('[data-a=lfST][data-v=jeans]')
    ok(pg.locator('.sheet .lft').count() == 9 and pg.locator('.sheet .lft svg').count() == 9, 'Jeans shows Leg and Rise as drawings')
    c('[data-a=lfSD][data-v="leg|skinny"]'); c('[data-a=lfSD][data-v="leg|flared"]')
    ok(pg.locator('.sheet .lft.on').count() == 1 and 'Flared' in pg.locator('.sheet .lft.on').inner_text(), 'a seller picks one per row')
    c('[data-a=lfSD][data-v="rise|high"]'); c('[data-a=lfSDMore]'); c('[data-a=lfSD][data-v="fabric|denim"]'); c('[data-a=lfSD][data-v="colour|blue"]'); c('[data-a=lfSD][data-v="pattern|plain"]')
    ok(not wide(pg), 'the details sheet fits the screen')
    c('[data-a=lfSDone]'); pg.wait_for_timeout(1200)
    t = pg.locator('[data-a=lfKOpen]').inner_text()
    ok('Jeans' in t and 'Flared' in t and 'High' in t and 'Denim' in t and 'Change' in t, 'Stock shows the saved style: %s' % t)
    it = api('/api/myshop')['items'][0]
    ok(it['type'] == 'jeans' and it['g'] == 'w' and it['det'] == {'leg': 'flared', 'rise': 'high', 'fabric': 'denim', 'colour': ['blue'], 'pattern': 'plain'}, 'and it is saved on the piece: %s' % it['det'])
    # a new piece
    c('[data-a=stockAdd]'); pg.set_input_files('[data-file=stockNew]', '/tmp/px.png'); pg.wait_for_timeout(1500)
    c('[data-a=addStep]'); pg.wait_for_timeout(700); c('[data-a=addStep][data-v=details]'); pg.wait_for_timeout(500)
    t = pg.locator('main').inner_text()
    ok('Women' in t and 'Men' in t and 'Home' in t and 'Choose the type' in t and 'Bottoms' not in t, 'the add form asks Women / Men / Home, then the type')
    c('[data-a=addNext]'); ok('Choose what it is' in pg.locator('.toast').inner_text(), 'a piece needs a type')
    c('[data-a=lfAG][data-v=m]'); ok(pg.locator('.sheet .lft').count() == 16, 'tapping Men opens the men’s types')
    c('[data-a=lfST][data-v=shoes]'); c('[data-a=lfSD][data-v="style|sneakers"]'); c('[data-a=lfSDone]')
    ok(pg.locator('#adn').get_attribute('placeholder') == 'Sneakers', 'the name is suggested from the style')
    ok([x.inner_text() for x in pg.locator('[data-a=addSize]').all()][:3] == ['35 · UK 2.5', '36 · UK 3.5', '37 · UK 4'] and 'Shoe size (EU · UK)' in pg.locator('main').inner_text(), 'shoes ask for a shoe size')
    c('[data-a=lfAOpen]'); c('[data-a=lfSBack]'); c('[data-a=lfST][data-v=bag]'); c('[data-a=lfSDone]')
    ok(pg.locator('[data-a=addSize]').count() == 0, 'a bag asks for no size')
    c('[data-a=lfAOpen]'); c('[data-a=lfSBack]'); c('[data-a=lfSG][data-v=w]'); c('[data-a=lfST][data-v=jeans]'); c('[data-a=lfSD][data-v="leg|flared"]'); c('[data-a=lfSD][data-v="rise|high"]'); c('[data-a=lfSDone]')
    ok(pg.locator('#adn').get_attribute('placeholder') == 'Flared jeans' and 'Flared, High' not in t and 'Flared · High' in pg.locator('.lfpick').inner_text(), 'the picked type and details show in the form')
    ok(not wide(pg), 'the add form fits the screen')
    c('[data-a=addSize][data-v="10"]'); c('[data-a=addPrice]', 2); c('[data-a=addCond]', 3); c('[data-a=addNext]'); pg.wait_for_timeout(400)
    if pg.locator('[data-a=addShow][data-v=now]').count(): c('[data-a=addShow][data-v=now]')
    c('[data-a=addSave]'); pg.wait_for_timeout(3500)
    items = api('/api/myshop')['items']
    new = [x for x in items if x['name'] == 'Flared jeans']
    ok(len(new) == 1 and new[0]['type'] == 'jeans' and new[0]['det'] == {'leg': 'flared', 'rise': 'high'} and new[0]['size'] == 10, 'the new piece is saved with its type and details')
    c('[data-a=stockAdd]'); pg.set_input_files('[data-file=stockNew]', '/tmp/px.png'); pg.wait_for_timeout(1500)
    c('[data-a=addStep]'); pg.wait_for_timeout(700); c('[data-a=addStep][data-v=details]'); pg.wait_for_timeout(500)
    c('[data-a=addCat][data-v=home]'); ok(pg.locator('[data-a=addSize]').count() == 0 and pg.locator('[data-a=lfAOpen]').count() == 0, 'Home pieces work as before')
    c('[data-a=addCancel]')

    # ---------- buyer ----------
    for w in (360, 390):
        pg, c, api = login('uibuyer%d@x.com' % w, w)
        if pg.locator('[data-a=welcomeGo]').count(): c('[data-a=welcomeGo]')
        ok(pg.locator('.tabbar [data-v=looking]').count() == 1, '%dpx: the bottom bar has “Looking for”' % w)
        c('[data-a=openPeople]'); t = pg.locator('.sheet').inner_text(); ok('Plus' not in t and 'Shopping for' in t, '%dpx: the “Shopping for” sheet has no Plus' % w); c('.sheetx')
        c('.tabbar [data-v=alerts]'); pg.wait_for_timeout(600); t = pg.locator('#app').inner_text(); ok('Plus' not in t and 'Coming soon' not in t, '%dpx: Alerts has no “Plus · Coming soon”' % w)
        c('.tabbar [data-v=looking]'); pg.wait_for_timeout(2000)
        ok('0 of 5 posts' in pg.locator('main').inner_text() and not wide(pg), '%dpx: the Looking for page opens: 0 of 5 posts' % w)
        if w == 390:
            c('[data-a=lfPAdd]'); c('[data-a=lfPSave]'); ok('name first' in pg.locator('.toast').inner_text(), 'a person needs a name')
            pg.fill('#lfpn', 'Mum'); c('[data-a=lfPSave]'); pg.wait_for_timeout(1200)
            t = pg.locator('main').inner_text()
            ok('New post for Mum' in t and '0 of 5 posts for Mum' in t and 'Stop shopping for Mum' in t, 'Mum gets her own Looking for page with 5 posts')
        c('[data-a=lfNew]')
        ok(pg.locator('.lft').count() == 19 and 'Kids · later' in pg.locator('main').inner_text() and not wide(pg), '%dpx: step 1 has Women / Men / Kids · later and the type grid' % w)
        if w == 390: ok('What is Mum looking for?' in pg.locator('main').inner_text(), 'the new post is for Mum')
        c('[data-a=lfFT][data-v=jeans]')
        c('[data-a=lfFD][data-v="leg|flared"]'); c('[data-a=lfFD][data-v="leg|skinny"]'); c('[data-a=lfFD][data-v="rise|high"]')
        ok(pg.locator('.lft.on').count() == 3 and pg.locator('[data-a=lfFMust]').count() == 2, '%dpx: a buyer ticks several, and can mark a row “Must have”' % w)
        c('[data-a=lfFDMore]'); c('[data-a=lfFD][data-v="colour|blue"]'); c('[data-a=lfFD][data-v="colour|black"]')
        ok(not wide(pg), '%dpx: the details step fits the screen' % w)
        c('[data-a=lfFStep][data-v=size]')
        if w == 360:
            ok(pg.locator('[data-a=lfFSize].on').inner_text() == '10', 'my own size is already picked')
            c('[data-a=lfFSize][data-v="10"]')
        else: ok(pg.locator('[data-a=lfFSize].on').count() == 0, 'no size is picked yet for Mum')
        c('[data-a=lfFSave]'); ok('size' in pg.locator('.toast').inner_text(), '%dpx: a post needs a size' % w)
        c('[data-a=lfFSize][data-v="10"]'); c('[data-a=lfFMax][data-v="2000"]'); pg.fill('#lfnt', 'For a trip')
        if w == 360:
            pg.set_input_files('[data-lff]', '/tmp/px.png'); pg.wait_for_timeout(2500)
            ok(pg.locator('[data-a=lfFNoPhoto]').count() == 1, 'a photo can be added')
        ok('Shops will see this photo. A screenshot is fine.' in pg.locator('main').inner_text() and not wide(pg), '%dpx: the last step fits, with the photo note' % w)
        c('[data-a=lfFSave]'); pg.wait_for_timeout(2500)
        t = pg.locator('main').inner_text()
        ok('1 of 5 posts' in t and 'Leg: flared or skinny' in t and 'Rise: high' in t and 'Colour: black or blue' in t.replace('blue or black', 'black or blue') and 'up to KSh 2,000' in t and '“For a trip”' in t, '%dpx: the post shows on the page: %s' % (w, t[:400].replace('\n', ' | ')))
        ok('2 pieces fit' in t and '1 very close' in t, '%dpx: with how many pieces fit' % w)
        if w == 390: ok('for Mum' in t and [x['name'] for x in api('/api/wants')['people']] == ['Mum'], 'the post is for Mum, and Mum is remembered')
        if w == 360: ok(api('/api/wants')['list'][0]['photo'].startswith('/photos/'), 'the photo is saved with the post')
        c('[data-a=lfOpen]'); pg.wait_for_timeout(1500)
        t = pg.locator('main').inner_text()
        ok(t.index('Old trousers') < t.index('Flared jeans') and 'Every wish ✓' in t and 'not known yet' in t and not wide(pg), '%dpx: the list is closest first, with a tag on each piece' % w)
        c('[data-a=lfSee]'); pg.wait_for_timeout(1200)
        t = pg.locator('#app').inner_text()
        ok('Browsing: Looking for: jeans' in t and 'Old trousers' in t, '%dpx: tapping a piece opens it' % w)
        c('.tabbar [data-v=looking]'); pg.wait_for_timeout(800)
        c('[data-a=lfBack]'); c('[data-a=lfEdit]')
        ok(pg.locator('.lft.on').count() == 3 and 'Change your post' in pg.locator('main').inner_text(), '%dpx: Change opens the post with its picks' % w)
        c('[data-a=lfFStep][data-v=size]'); c('[data-a=lfFMax][data-v="500"]'); c('[data-a=lfFSave]'); pg.wait_for_timeout(2500)
        ok('up to KSh 500' in pg.locator('main').inner_text() and 'Nothing fits yet' in pg.locator('main').inner_text(), '%dpx: a changed post is checked again' % w)
        c('[data-a=lfFound]'); pg.wait_for_timeout(2000)
        ok('0 of 5 posts' in pg.locator('main').inner_text(), '%dpx: Found it closes the post' % w)
        if w == 390:
            ok(api('/api/wants')['people'][0]['sizes'] == [10], 'Mum’s size is remembered from her first post')
            c('[data-a=lfTab][data-v=""]'); ok('for Mum' not in pg.locator('main').inner_text().replace('Mum\n', ''), 'my own page is separate')
            c('[data-a=lfTab][data-v=Mum]'); c('[data-a=lfPDel]'); c('[data-a=lfPDel]'); pg.wait_for_timeout(1800)
            ok(api('/api/wants')['people'] == [] and pg.locator('[data-a=lfTab]').count() == 1, '“Stop shopping for Mum” removes her page')
    # an alert's link opens the post
    r = api('/api/wants', 'POST', {'g': 'w', 'type': 'jeans', 'det': {}, 'sizes': [10]})
    pg.goto(BASE + '/?looking=%d' % r['id']); pg.wait_for_timeout(3500)
    ok('closest first' in pg.locator('main').inner_text() and 'looking=' not in pg.url, 'an alert’s link opens that post’s pieces')
    # signed out
    ctx = b.new_context(viewport={'width': 375, 'height': 780}); pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_timeout(1200); pg.locator('.tabbar [data-v=looking]').click(); pg.wait_for_timeout(600)
    ok('Sign in to post' in pg.locator('main').inner_text(), 'signed out, the page explains and asks to sign in')
    ok(not errs, 'no page errors: %s' % errs[:3])
    b.close()
print('\n%d passed, %d failed' % (P, F))
