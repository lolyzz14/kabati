from playwright.sync_api import sync_playwright
import json
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def go(email, kind, typed, pick):
        pg = b.new_page(viewport={'width':390,'height':844}); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://localhost:8787/'); pg.wait_for_timeout(1200)
        def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
        c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail',email); c('[data-a=siSend]'); pg.wait_for_timeout(500)
        code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(1500)
        c('[data-a=welcomeGo][data-v=seller]'); c(f'[data-a=shopKind][data-v={kind}]')
        pg.fill('#shn','Shop '+email[:3])
        pg.click('#shc'); pg.keyboard.type(typed, delay=50); pg.wait_for_timeout(300)
        print(kind, repr(typed), '->', [x.inner_text() for x in pg.locator('[data-a=shopCity]').all()], '| note:', pg.locator('text=/Not on our list/').count())
        if pick: c(f'[data-a=shopCity] >> text="{pick}"')
        if kind=='stall':
            print('  area box:', pg.input_value('#sha')); pg.fill('#shl','Shop 3')
        c('[data-a=shopOpen]'); pg.wait_for_timeout(800)
        me=pg.evaluate("fetch('/api/myshop').then(r=>r.json())")
        if not me.get('shop'): print('  not opened, message:', pg.locator('.toast').inner_text()); return
        print('  saved city:', me['shop']['city'], '| area:', me['shop']['area'])
        if email.startswith('t1'): pg.goto('http://localhost:8787/?welcome=1'); 
    go('t1@x.com','stall','westl','📍 Nairobi (Westlands)')
    go('t2@x.com','online','nyal',None)
    go('t3@x.com','online','Westlands',None)
    go('t4@x.com','online','kangundo',None)
    go('t5@x.com','online','syok','📍 Athi River (Syokimau)')
    print('ERR',errs)
