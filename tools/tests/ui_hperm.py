from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(350)
    def toast(): return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    c('[data-a=toggleDetails]'); print('I bought this:', pg.locator('[data-a=bought]').count())
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]')
    print('deadline:', pg.locator('text=/Answer by/').first.inner_text()[-140:])
    print('weekly card (2 stale):', pg.locator('[data-a=wkOpen]').count(), '| Q&A card:', pg.locator('text=/Is it still available\\? ·/').count())
    c('[data-a=asHelper]'); print('helper w/o perm sees report:', pg.locator('text=Is this still available?').count())
    c('[data-a=exitHelper]'); c('[data-a=sNav][data-v=home]')
    c('[data-a=helperStock]'); print(toast())
    pg.locator('[data-a=helperStock]').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/hp1.png')
    c('[data-a=asHelper]'); print('helper w/ perm sees report:', pg.locator('text=Is this still available?').count(), '| Q&A:', pg.locator('text=/Is it still available\\? ·/').count())
    pg.screenshot(path='/tmp/hp2.png')
    print('ERR', errs)
