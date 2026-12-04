from playwright.sync_api import sync_playwright
import json
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def signup(email, kind, name, ig, city_typed, pick):
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
        pg.goto('http://localhost:8787/'); pg.wait_for_timeout(1200)
        def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(450)
        def toast(): return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
        c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail',email); c('[data-a=siSend]'); pg.wait_for_timeout(500)
        code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(900)
        c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); pg.wait_for_timeout(600)
        if kind=='online': pg.screenshot(path='/tmp/q1.png')
        c(f'[data-a=shopKind][data-v={kind}]')
        c('[data-a=shopOpen]'); print('empty:', toast())
        pg.fill('#shn',name)
        pg.click('#shc'); pg.keyboard.type(city_typed, delay=60); pg.wait_for_timeout(400)
        sug=[x.inner_text() for x in pg.locator('[data-a=shopCity]').all()]
        print(kind,'typed',city_typed,'->',sug, 'focus:', pg.evaluate('document.activeElement.id'))
        if kind=='online': pg.screenshot(path='/tmp/q2.png', full_page=True)
        if pick: c(f'[data-a=shopCity][data-v="{pick}"]')
        if ig: pg.fill('#shi', ig)
        if kind=='stall': pg.fill('#shl','Stall 214, Lane 3'); pg.fill('#sha','Gikomba')
        if kind=='stall': pg.screenshot(path='/tmp/q3.png', full_page=True)
        c('[data-a=shopOpen]'); pg.wait_for_timeout(900); print(kind,'opened:', toast())
        me=pg.evaluate("fetch('/api/myshop').then(r=>r.json())"); print('  shop:', json.dumps(me['shop'])[:260])
        key=me['shop']['key']
        pg.goto('http://localhost:8787/?shop='+key); pg.wait_for_timeout(1500)
        print('  page:', pg.locator('body').inner_text()[:500].replace('\n',' | '))
        pg.screenshot(path=f'/tmp/q_{kind}_{key}.png', full_page=True)
    signup('a@example.com','online',"Mama's Closet",'','kis','Kisumu')
    signup('b@example.com','online',"Mama's Closet",'','Kangundo',None)
    signup('c@example.com','stall','Gikomba Gems','@gikomba.gems','eld','Eldoret')
    print('ERR', errs)
