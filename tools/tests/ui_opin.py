from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(350)
    def toast(): return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('[data-a=sNav][data-v=orders]')
    c('[data-a=rqNew]'); pg.fill('#rqb', 'njoki.s'); c('[data-a=rqPick]', 0); c('[data-a=rqPick]', 1)
    c('[data-a=rqOpt][data-v=town]'); print('town default on:', pg.locator('[data-a=rqCode][data-v=on].on, [data-a=rqCode][data-v=on][aria-pressed=true]').count())
    c('[data-a=rqOpt][data-v=home]'); pg.locator('#rqd').type('300', delay=30); print('home chips:', pg.locator('[data-a=rqCode]').count()); pg.locator('text=Delivery code').first.scroll_into_view_if_needed(); pg.screenshot(path='/tmp/o1.png'); c('[data-a=rqCreate]')
    c('[data-a=rqOpen]', 0)
    pg.fill('#shname', 'Njoki S.'); pg.fill('#shphone', '0700 111 222'); pg.fill('#sharea', 'Ruaka'); pg.fill('#shspot', 'Joyland Apts')
    pg.fill('#mpc', 'TLM8Q2ZK7P'); c('[data-a=rqSend]'); print('sent:', toast())
    print('code box:', pg.locator('text=Your delivery code').count())
    c('[data-a=smsT]'); pg.fill('#ppin','1111'); c('[data-a=pagePinSave]'); print(toast()); c('[data-a=pinShowT]')
    pg.locator('text=Your delivery code').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/o2.png')
    c('[data-a=reqOther]'); pg.fill('input[data-in=pinIn]','2222'); c('[data-a=pinTry]'); print('wrong:', toast())
    pg.screenshot(path='/tmp/o3.png')
    pg.fill('input[data-in=pinIn]','1111'); c('[data-a=pinTry]'); print('opened:', pg.locator('text=Locked').count()==0)
    # seller confirms and sends
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('[data-a=sNav][data-v=orders]')
    c('[data-a=rqPaid]', 0); print('paid:', toast())
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=buyer]'); c('[data-a=nav][data-v=purchases]')
    print('orders code:', pg.locator('text=Saved in the app').count())
    pg.locator('text=Saved in the app').first.scroll_into_view_if_needed(); pg.screenshot(path='/tmp/o4.png')
    print('ERR', errs)
