# Stage 8a-2: Sort my stock on a phone-size screen. The Stock card and chips, the Pro lock, one question a screen,
# "Trousers or jeans?", Undo, Not sure, Skip piece, the round-done screen and "All sorted".
# Run against the local app on port 8787 with test codes shown (fresh state).
import subprocess, json
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
def sql(q):
    r = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', q], capture_output=True, text=True, cwd='.')
    try: return json.loads(r.stdout)[0]['results']
    except Exception: return []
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
    ctx = b.new_context(viewport={'width': 360, 'height': 780}, device_scale_factor=2)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_timeout(900)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(450)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail', 'sorter@x.com'); c('[data-a=siSend]'); pg.wait_for_timeout(400)
    code = pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode', code); pg.wait_for_timeout(2500)
    A = lambda path, method='GET', body=None: pg.evaluate("([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json())}))", [path, method, body])
    wide = lambda: pg.evaluate('document.documentElement.scrollWidth > window.innerWidth + 1')
    A('/api/myshop', 'POST', {'name': 'Sort Shop', 'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': '', 'stall': True, 'area': 'Ngara', 'location': 'Stall 4'})
    for name, cat in (('Cushion', 'home'), ('Red dress', 'dress'), ('Grey trousers', 'bottom'), ('Blue denim', 'bottom')):
        A('/api/items', 'POST', {'name': name, 'price': 700, 'size': None if cat == 'home' else 10, 'cond': 'Good', 'photos': [], 'cat': cat})
    def stock():
        pg.goto(BASE + '/?seller=home'); pg.wait_for_timeout(3000)
        if pg.locator('[data-a=welcomeGo]').count(): c('[data-a=welcomeGo]', 1); pg.goto(BASE + '/?seller=home'); pg.wait_for_timeout(3000)
        c('.tabbar [data-v=stock]'); pg.wait_for_timeout(700)
    stock()
    t = pg.locator('main').inner_text()
    ok('Help buyers find your pieces' in t and '0 of 3 sorted' in t and '🔒 Sort my stock · Pro' in t and not wide(), 'Stock shows the card: 0 of 3 sorted (Home pieces don’t count), locked on Free')
    c('[data-a=lfQF][data-v=yes]'); ok(pg.locator('[data-a=lfKOpen]').count() == 0, 'the Sorted chip filters the list'); c('[data-a=lfQF][data-v=""]')
    A('/api/myshop/plan/trial', 'POST', {}); stock()
    ok('Sort 3 pieces' in pg.locator('main').inner_text(), 'on Pro: Sort 3 pieces')
    c('[data-a=lfQStart]')
    seen = {'tj': False}
    def answer_all(skip_after=None, notsure_once=False):
        used_ns = False
        for step in range(40):
            if pg.locator('[data-a=lfQSkip]').count() == 0: return
            piece = pg.locator('main').inner_text().split('\n')[0]
            h1 = pg.locator('main h1').inner_text()
            if skip_after is not None and step == skip_after: c('[data-a=lfQSkip]'); return
            if h1 == 'Trousers or jeans?': seen['tj'] = True; c('[data-a=lfQA][data-v=jeans]')
            elif h1 == 'What is it?': c('.lft.on') if pg.locator('.lft.on').count() else c('[data-a=lfQA][data-v=dress]')
            elif pg.locator('[data-a=lfQNext]').count(): c('[data-a=lfQCol][data-v=blue]'); c('[data-a=lfQNext]'); pg.wait_for_timeout(900)
            elif notsure_once and not used_ns and pg.locator('[data-a=lfQNot]').count(): used_ns = True; c('[data-a=lfQNot]')
            else: c('[data-a=lfQA]')
            if pg.locator('main').inner_text().split('\n')[0] != piece: return
    t = pg.locator('main').inner_text()
    ok('Piece 1 of 3' in t and 'KSh 700 · size 10' in t and not wide(), 'the sorting screen shows the piece, pinned, and one question')
    h1 = pg.locator('main h1').inner_text()
    c('[data-a=lfQA][data-v=jeans]') if h1 == 'Trousers or jeans?' else (c('.lft.on') if pg.locator('.lft.on').count() else c('[data-a=lfQA][data-v=dress]'))
    h2 = pg.locator('main h1').inner_text()
    ok(h2 != h1, 'tapping a drawing moves on by itself: %s → %s' % (h1, h2))
    c('[data-a=lfQUndo]'); ok(pg.locator('main h1').inner_text() == h1, 'Undo goes back a question')
    answer_all()
    ok('Piece 2 of 3' in pg.locator('main').inner_text(), 'after the last question the piece is saved and the next one opens')
    answer_all(skip_after=1)
    ok('Piece 3 of 3' in pg.locator('main').inner_text(), 'Skip piece leaves it for later')
    answer_all(notsure_once=True); pg.wait_for_timeout(1500)
    t = pg.locator('main').inner_text()
    ok('2 pieces sorted!' in t and '2 of 3 of your pieces are sorted' in t and 'Sort 1 more' in t and not wide(), 'the round-done screen: %s' % t[:90].replace('\n', ' | '))
    items = [x for x in A('/api/myshop')['items'] if x['cat'] != 'home']
    done = [x for x in items if x['srt']]
    ok(len(done) == 2 and all(x['type'] and x['det'].get('colour') == ['blue'] for x in done), 'the answers are saved on the pieces: %s' % [(x['name'], x['type'], sorted(x['det'])) for x in done])
    c('[data-a=lfQEnd]'); pg.wait_for_timeout(500)
    ok('2 of 3 sorted' in pg.locator('main').inner_text(), 'Stock shows 2 of 3 sorted')
    c('[data-a=lfQF][data-v=no]'); ok(pg.locator('[data-a=lfKOpen]').count() == 1, '“No style yet” shows the one left')
    c('[data-a=lfQStart]'); answer_all(); pg.wait_for_timeout(1500)
    ok('All sorted ✓' in pg.locator('main').inner_text() and pg.locator('[data-a=lfQStart]').count() == 0, 'all sorted')
    ok(seen['tj'], 'an older piece that looks like trousers is asked “Trousers or jeans?”')
    c('[data-a=lfQEnd]'); ok('All sorted ✓' in pg.locator('main').inner_text() and '3 of 3 sorted' in pg.locator('main').inner_text(), 'Stock shows “All sorted ✓”')
    ok(not errs, 'no page errors: %s' % errs[:3])
    b.close()
print('\n%d passed, %d failed' % (P, F))
