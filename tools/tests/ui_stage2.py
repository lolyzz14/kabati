from playwright.sync_api import sync_playwright
import os
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.on('console', lambda m: m.type=='error' and errs.append('CONSOLE '+m.text))
    pg.goto('http://localhost:8787/'); pg.wait_for_timeout(1500)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(500)
    def toast(): return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    pg.screenshot(path='/tmp/s2_empty.png')
    # sign in
    c('[data-a=openMode]'); c('[data-a=signInOpen]')
    pg.fill('#siemail','seller1@example.com'); c('[data-a=siSend]'); pg.wait_for_timeout(600)
    code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]
    pg.fill('#sicode', code); pg.wait_for_timeout(300); pg.wait_for_timeout(1000)
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); pg.wait_for_timeout(600)
    pg.screenshot(path='/tmp/s2_open.png', full_page=True)
    print('open shop form:', pg.locator('[data-a=shopOpen]').count())
    pg.fill('#shh','@mama_mtumba'); pg.fill('#shn','Mama Mtumba'); c('[data-a=shopCity][data-v=Mombasa]'); pg.fill('#sha','Marikiti')
    c('[data-a=shopOpen]'); pg.wait_for_timeout(1200); print('opened:', toast())
    pg.screenshot(path='/tmp/s2_home.png', full_page=True)
    print('ERR', errs)
    ctx.storage_state(path='/tmp/s2_state.json')
