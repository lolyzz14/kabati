from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append('CONSOLE ' + m.text))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0):
        pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    def toast():
        return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    # thrift_avenue (6.3%) should be lower: check order of shops in feed via search? count positions
    order = pg.evaluate("1")
    # buyer: open a complaint then fix in progress
    c('[data-a=nav][data-v=purchases]')
    n = pg.locator('[data-a=issue]').count(); c('[data-a=issue]', n-1); c('[data-a=cType][data-v=notlike]'); c('[data-a=cDiff]', 0)
    pg.set_input_files('input[data-file=case]', ['/tmp/p1.jpg']); pg.wait_for_timeout(300); c('[data-a=cContact]', 0); c('[data-a=cReview]'); c('[data-a=cSend]')
    print('time opts:', pg.locator('[data-a=bTime]').all_inner_texts())
    c('[data-a=bTime]', 1); print('time:', toast())
    pg.locator('text=You gave').first.scroll_into_view_if_needed(); pg.screenshot(path='/tmp/kabati-fix-in-progress.png')
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('.tabbar [data-a=sNav][data-v=issues]')
    print('health:', pg.locator('text=Shop health').count())
    c('[data-a=sContact]', 0); print('contact1:', toast())
    c('[data-a=sTimeAsk]', 0); print('timeask:', toast())
    c('[data-a=demoBuyer][data-v$="|time"]'); print('agree:', toast())
    c('[data-a=sSortOpen]', 0); c('[data-a=sSortHow]', 0)
    pg.locator('[data-a=sSortSend]').first.scroll_into_view_if_needed(); pg.screenshot(path='/tmp/kabati-send-confirm.png')
    c('[data-a=sSortSend]'); print('send:', toast())
    c('[data-a=healthDemo][data-v=lower]'); pg.locator('text=Shop health').first.scroll_into_view_if_needed(); pg.screenshot(path='/tmp/kabati-shop-health.png')
    c('.tabbar [data-a=sNav][data-v=home]'); print('home card:', pg.locator('text=Shop health').count())
    c('[data-a=healthDemo][data-v=good]'); print('home card after good:', pg.locator('text=Shop health').count())
    print('ERRORS', errs)
