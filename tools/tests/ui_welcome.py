from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def run(email, pick):
        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://localhost:8787/'); pg.wait_for_timeout(1200)
        def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(450)
        c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail',email); c('[data-a=siSend]'); pg.wait_for_timeout(500)
        code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(1500)
        print(email,'welcome shown:', pg.locator('[data-a=welcomeGo]').count())
        if pick=='seller': pg.screenshot(path='/tmp/w1.png')
        c(f'[data-a=welcomeGo][data-v={pick}]')
        print('  after pick seller page:', pg.locator('text=for sellers').count()>0, '| question:', pg.locator('[data-a=shopKind]').count())
        pg.reload(); pg.wait_for_timeout(1500); print('  after reload welcome:', pg.locator('[data-a=welcomeGo]').count())
    run('new1@example.com','seller'); run('new2@example.com','buyer')
    print('ERR',errs)
