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
    c('[data-a=nav][data-v=purchases]')
    print('open complaint shown:', pg.locator('text=Working it out with the shop').count())
    pg.locator('text=Complaint: Wrong item or size').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/kabati-buyer-open-complaint.png')
    # new order complaint with note + review
    n = pg.locator('[data-a=issue]').count(); c('[data-a=issue]', n-1); c('[data-a=cType][data-v=notlike]'); c('[data-a=cDiff]', 0)
    pg.set_input_files('input[data-file=case]', ['/tmp/p1.jpg']); pg.wait_for_timeout(300)
    c('[data-a=cContact][data-v=ig]'); pg.locator('#cnote').type('The colour is brown, not green as in the photos.', delay=5); pg.wait_for_timeout(600)
    c('[data-a=cReview]'); print('review:', pg.locator('.sheet').inner_text()[:200].replace('\n',' | '))
    c('[data-a=cEdit]'); print('note kept:', pg.locator('#cnote').input_value()[:20]); c('[data-a=cReview]'); c('[data-a=cSend]'); print('sent:', toast())
    # report a shop
    c('[data-a=nav][data-v=feed]'); c('[data-a=goShop]'); c('[data-a=reportShop]')
    print('reasons:', len(pg.locator('[data-a=repReason]').all()), '| bought note:', pg.locator('text=Problem with something you bought').count())
    c('[data-a=repReview]'); print('need reason:', toast())
    c('[data-a=repReason]', 7); c('[data-a=repReview]'); print('need text:', toast())
    pg.locator('#rpt').type('They blocked me after I asked about delivery.', delay=5); pg.wait_for_timeout(600)
    c('[data-a=repReview]'); pg.screenshot(path='/tmp/kabati-report-confirm.png')
    c('[data-a=repSend]'); print('report:', toast())
    # payment request channel
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('.tabbar [data-a=sNav][data-v=orders]'); c('[data-a=rqNew]')
    pg.fill('#rqb', '0712 345 678'); c('[data-a=rqPick]', 0)
    print('chan gone:', pg.locator('[data-a=rqChan]').count())
    pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=buyer]')
    c('[data-a=safety]'); print('safety:', pg.locator('.sheet').inner_text()[:50].replace('\n',' '), '| done btn:', pg.locator('.sheet >> text=Done').count()); pg.screenshot(path='/tmp/kabati-shop-safely.png'); c('.sheet >> text=Done'); print('closed:', pg.locator('.sheet').count())
    c('[data-a=reportGeneric]'); print('report info x:', pg.locator('.sheetx').count()); c('.sheetx')
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('.tabbar [data-a=sNav][data-v=issues]')
    print('contact btns:', pg.locator('[data-a=sContact]').all_inner_texts())
    print('ERRORS', errs)
