from playwright.sync_api import sync_playwright
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append('CONSOLE ' + m.text))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0):
        pg.locator(sel).nth(n).click(); pg.wait_for_timeout(300)
    def toast():
        return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    c('[data-a=askAvail]'); print('ask:', pg.locator('text=You’ll get an alert').count()); pg.wait_for_timeout(2700); print('answer:', pg.locator('text=demo reply').count())
    c('[data-a=nav][data-v=purchases]')
    pg.locator('summary:has-text("Contact the shop")').first.click(); pg.wait_for_timeout(300)
    print('opts:', pg.locator('[data-a=bMsg]').all_inner_texts()[:4])
    c('[data-a=bMsg]', 0); print('sent:', toast()); pg.wait_for_timeout(2800); print('reply:', toast())
    pg.locator('[data-a=bMsg]').first.scroll_into_view_if_needed(); pg.screenshot(path='/tmp/m1.png')
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]')
    print('qs:', pg.locator('[data-a=sAnswer]').count()); c('[data-a=sAnswer]', 2); print('ans:', toast())
    c('[data-a=sNav][data-v=orders]'); print('sreplies:', pg.locator('[data-a=sMsg]').count()); c('[data-a=sMsg]', 1); print('sreply:', toast())
    pg.screenshot(path='/tmp/m2.png')
    print('scrollWidth:', pg.evaluate('document.documentElement.scrollWidth'))
    print('ERRORS:', errs)
