from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.on('console', lambda m: m.type=='error' and errs.append('CONSOLE '+m.text))
    pg.goto('http://localhost:8787/'); pg.wait_for_timeout(1200)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    def toast(): return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    print('sw:', pg.evaluate("navigator.serviceWorker.getRegistrations().then(r=>r.length)"))
    c('[data-a=openMode]'); print('admin option (signed out):', pg.locator('[data-a=setMode][data-v=admin]').count())
    pg.screenshot(path='/tmp/cf1.png')
    c('[data-a=signInOpen]'); pg.screenshot(path='/tmp/cf2.png')
    pg.fill('#siemail','19kabati88@gmail.com'); c('[data-a=siSend]'); pg.wait_for_timeout(600)
    code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]
    pg.fill('#sicode', code); pg.wait_for_timeout(300); pg.wait_for_timeout(800); print(toast())
    c('[data-a=openMode]'); print('admin option (admin):', pg.locator('[data-a=setMode][data-v=admin]').count())
    pg.screenshot(path='/tmp/cf3.png')
    c('[data-a=setMode][data-v=admin]'); print('admin view:', pg.locator('[data-a=aView]').count()>0)
    c('[data-a=openMode]'); c('[data-a=signOut]'); pg.wait_for_timeout(500); print(toast())
    print('ERR', errs)
