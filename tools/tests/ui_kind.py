from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def signup(email, kind):
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
        pg.goto('http://localhost:8787/'); pg.wait_for_timeout(1200)
        def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(450)
        def toast(): return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
        c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail',email); c('[data-a=siSend]'); pg.wait_for_timeout(500)
        code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(900)
        c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); pg.wait_for_timeout(600)
        print(kind,'question:', pg.locator('[data-a=shopKind]').count())
        if kind=='stall': pg.screenshot(path='/tmp/k1.png')
        c(f'[data-a=shopKind][data-v={kind}]')
        pg.fill('#shh','@'+email.split('@')[0])
        if kind=='stall':
            print('stall fields:', pg.locator('#shl').count(), pg.locator('#sho').count())
            c('[data-a=shopOpen]'); print('no spot:', toast())
            pg.fill('#sha','Gikomba'); pg.fill('#shl','Stall 214, Lane 3'); pg.fill('#sho','Mon–Sat 7am–5pm'); pg.fill('#shk','Behind the shoe section')
            pg.screenshot(path='/tmp/k2.png', full_page=True)
        else:
            print('no stall fields:', pg.locator('#shl').count()==0)
        c('[data-a=shopOpen]'); pg.wait_for_timeout(900); print(kind,'opened:', toast())
        pg.goto('http://localhost:8787/?shop='+email.split('@')[0]); pg.wait_for_timeout(1500)
        print(kind,'find us card:', pg.locator('h2:has-text("Find us"), p.h2:has-text("Find us")').count(), '|', pg.locator('.polaroid').first.inner_text()[:120].replace('\n',' | '))
        if kind=='stall': pg.screenshot(path='/tmp/k3.png')
    signup('online1@example.com','online')
    signup('stall1@example.com','stall')
    print('ERR', errs)
