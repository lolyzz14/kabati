from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(350)
    def toast(): return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    def seller(): c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('[data-a=sNav][data-v=orders]')
    seller()
    c('[data-a=rqNew]'); pg.fill('#rqb', 'njoki.s'); c('[data-a=rqPick]', 0)
    c('[data-a=rqOpt][data-v=home]'); pg.locator('#rqd').type('300', delay=30); c('[data-a=rqCreate]'); print('made:', toast())
    print('fake btn:', pg.locator('[data-a=rqFake]').count())
    c('[data-a=rqOpen]', 0)
    pg.fill('#shname', 'Njoki S.'); pg.fill('#shphone', '0700 111 222'); pg.fill('#sharea', 'Ruaka'); pg.fill('#shspot', 'Joyland')
    pg.fill('#mpc', 'TLM8Q2ZK7P'); c('[data-a=rqSend]'); print('paid:', toast(), '| code:', pg.locator('text=Your delivery code').count())
    seller(); c('[data-a=rqPaid]', 0); print('confirm:', toast())
    c('[data-a=rqNew]'); pg.fill('#rqb', 'achieng.o'); c('[data-a=rqPick]', 0); c('[data-a=rqCreate]')
    c('[data-a=rqOpen]', 0); seller(); c('[data-a=rqCancel]', 0); print('cancel one tap:', toast())
    print('ERR', errs)
