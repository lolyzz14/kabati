from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844})
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8787/'); pg.wait_for_timeout(1200)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(450)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail','x@example.com'); c('[data-a=siSend]'); pg.wait_for_timeout(500)
    code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(1500)
    print('shown:', pg.locator('[data-a=welcomeGo]').count())
    c('[data-a=closeSheet]') if pg.locator('[data-a=closeSheet]').count() else pg.keyboard.press('Escape')
    pg.wait_for_timeout(400); print('closed:', pg.locator('[data-a=welcomeGo]').count())
    pg.reload(); pg.wait_for_timeout(1500); print('after reload (no choice yet):', pg.locator('[data-a=welcomeGo]').count())
    c('[data-a=welcomeGo][data-v=buyer]'); pg.wait_for_timeout(500)
    pg.reload(); pg.wait_for_timeout(1500); print('after choosing + reload:', pg.locator('[data-a=welcomeGo]').count())
    print('ERR',errs)
