from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0):
        pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    def toast():
        return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    c('[data-a=nav][data-v=purchases]')
    print('buyer confirm box:', pg.locator('[data-a=bSorted]').count())
    pg.locator('[data-a=bSorted]').first.scroll_into_view_if_needed(); pg.screenshot(path='/tmp/kabati-buyer-confirm.png')
    c('[data-a=bSorted]', 0); print('buyer yes:', toast())
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('.tabbar [data-a=sNav][data-v=issues]')
    c('[data-a=sContact]', 0); print('wa:', toast())
    c('[data-a=sSortOpen]', 0); c('[data-a=sSortSend]'); print('need how:', toast())
    c('[data-a=sSortHow]', 1); pg.screenshot(path='/tmp/kabati-seller-sorted.png')
    c('[data-a=sSortSend]'); print('sent:', toast())
    c('[data-a=demoBuyer][data-v$="|auto"]'); print('auto:', toast())
    print('tab count:', pg.locator('.tabbar [data-a=sNav][data-v=issues]').inner_text().replace('\n',' '))
    print('ERRORS', errs)
