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
    print('cond line:', pg.locator('text=Condition').first.locator('..').inner_text())
    c('[data-a=goShop]')
    print('shop:', pg.locator('.polaroid').first.inner_text()[:400].replace('\n', ' | '))
    pg.get_by_role('heading', name='Ratings').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/t_shop.png')
    c('[data-a=levelInfo]'); print('info:', pg.locator('.sheet').inner_text()[:60]); c('.sheetx')
    # buyer complaint on the town-collection order (ready)
    c('[data-a=nav][data-v=purchases]')
    n = pg.locator('[data-a=issue]').count(); print('issue buttons:', n)
    c('[data-a=issue]', n - 1)
    c('[data-a=cType][data-v=notlike]'); c('[data-a=cReview]'); print('need diff:', toast())
    c('[data-a=cDiff]', 0); c('[data-a=cReview]'); print('need photo:', toast())
    pg.set_input_files('input[data-file=case]', ['/tmp/p1.jpg']); pg.wait_for_timeout(300)
    c('[data-a=cContact]', 0); c('[data-a=cReview]'); c('[data-a=cSend]'); print('opened:', toast())
    c('[data-a=cSkip]'); print('skip:', toast())
    # allGood -> rating
    c('[data-a=allGood]', 0); print('rate sheet:', pg.locator('[data-a=rateQ]').count())
    c('[data-a=rateSend]'); print('need answers:', toast())
    for q in ['desc', 'time', 'again']: c('[data-a=rateQ][data-v="%s|1"]' % q)
    c('[data-a=rateTag]', 1); c('[data-a=rateSend]'); print('rated:', toast())
    # seller: case response + condition in add flow
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]')
    print('badge card:', pg.locator('text=Verified seller badge').count())
    c('.tabbar [data-a=sNav][data-v=issues]'); print('seller case:', pg.locator('text=Complaint from @brian.m').count())
    c('[data-a=sCase]'); print('settle:', toast())
    # payment request with pasted message
    c('.tabbar [data-a=sNav][data-v=orders]'); c('[data-a=rqOpen]', 0)
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=admin]'); c('[data-a=aView][data-v=cases]')
    print('admin cases:', pg.locator('[data-a=aDecide]').count()); pg.screenshot(path='/tmp/t_admin.png', full_page=True)
    c('[data-a=aDecide]', 0); print('decide:', toast())
    print('scrollWidth:', pg.evaluate('document.documentElement.scrollWidth'))
    print('ERRORS:', errs)
