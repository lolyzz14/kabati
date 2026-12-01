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
    c('[data-a=openMode]'); c('[data-a=tier][data-v="b|free"]'); c('.sheetx')  # TIERFREE
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('.tabbar [data-a=sNav][data-v=orders]')
    print('add buttons:', pg.locator('[data-a=rqAddTo]').count())
    c('[data-a=rqAddTo][data-v=s7]')
    print('sheet:', pg.locator('.sheet').inner_text()[:220].replace('\n',' | '))
    c('[data-a=rqPick]', 3); c('[data-a=rqCreate]'); print('created:', toast())
    pg.locator('text=Add-on to order').first.scroll_into_view_if_needed(); pg.screenshot(path='/tmp/kabati-addon-seller.png')
    c('[data-a=rqOpen]', 0); pg.wait_for_timeout(400)
    print('buyer page:', pg.locator('.polaroid').first.inner_text()[:300].replace('\n',' | '))
    pg.screenshot(path='/tmp/kabati-addon-buyer.png', full_page=True)
    pg.fill('#mpc', 'TKZ1A2B3C4 Confirmed. Ksh250.00 paid to MTUMBA QUEEN. on 26/11/26 at 11:40 PM.'); pg.wait_for_timeout(300)
    c('[data-a=rqSend]'); print('sent:', toast()); print('pending box:', pg.locator('text=Waiting for @mtumba_queen to confirm your KSh').count())
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('.tabbar [data-a=sNav][data-v=orders]')
    c('[data-a=rqPaid]', 0); print('paid:', toast())
    print('seller order items:', pg.locator('text=added and paid').count())
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=buyer]'); c('[data-a=nav][data-v=purchases]')
    print('buyer added note:', pg.locator('text=same parcel').count(), '| 4 pieces:', pg.locator('text=4 pieces').count())
    # move feature
    c('[data-a=openPeople]'); c('[data-a=openPlus]'); c('[data-a=plusTrial]'); c('.sheetx'); c('[data-a=nav][data-v=purchases]')
    c('[data-a=selMode]'); c('[data-a=selItem]', 0); c('[data-a=selItem]', 5)
    pg.wait_for_timeout(3500); pg.screenshot(path='/tmp/kabati-move.png')
    c('[data-a=moveSel][data-v=hub]'); print('moved:', toast())
    c('[data-a=openPeople]'); c('[data-a=pickPerson][data-v=hub]'); c('[data-a=nav][data-v=purchases]')
    print('sitati orders:', pg.locator('#ongoing').count(), pg.locator('article').count())
    print('ERRORS', errs)
