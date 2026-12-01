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
    c('[data-a=nav][data-v=saved]')
    print('saved hold:', pg.locator('text=On hold for another buyer').count()); c('[data-a=holdWatch]'); print('watch:', toast())
    pg.screenshot(path='/tmp/p0.png')
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('[data-a=sNav][data-v=orders]')
    print('waiting cards:', pg.locator('[data-a=rqPaid]').count())
    c('[data-a=paySet]'); c('[data-a=optMode][data-v="seller|fixed"]') if pg.locator('[data-a=optMode][data-v="seller|fixed"]').count() else None
    c('[data-a=optOn][data-v=seller]'); pg.screenshot(path='/tmp/p1.png', full_page=True); c('[data-a=paySave]'); print('saved:', toast())
    c('[data-a=rqNew]'); pg.fill('#rqb', 'njoki.s')
    c('[data-a=rqPick]', 0); c('[data-a=rqPick]', 1)
    pg.locator('input[data-in^="rq.p."]').first.fill('700')
    c('[data-a=rqOpt][data-v=home]'); pg.locator('#rqd').type('300', delay=30)
    pg.screenshot(path='/tmp/p2.png', full_page=True)
    c('[data-a=rqCreate]'); print('created:', toast())
    c('[data-a=rqOpen]', 0)
    print('buyer page:', pg.locator('.polaroid').inner_text()[:260].replace('\n', ' | '))
    pg.fill('#shname', 'Njoki S.'); pg.fill('#shphone', '0700 111 222'); pg.fill('#sharea', 'Ruaka'); pg.fill('#shspot', 'Joyland Apts')
    pg.fill('#mpc', 'tkr4'); c('[data-a=rqSend]'); print('bad code:', toast())
    pg.fill('#mpc', 'TLM8Q2ZK7P'); pg.screenshot(path='/tmp/p3.png', full_page=True); c('[data-a=rqSend]'); print('sent:', toast())
    print('confirming card:', pg.locator('text=Waiting for @mtumba_queen to confirm').count())
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('[data-a=sNav][data-v=orders]')
    c('[data-a=rqPaid]', 0); print('paid:', toast())
    c('[data-a=rqExpire]', 0); print('expire:', toast())
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=buyer]'); c('[data-a=nav][data-v=purchases]')
    print('buyer order now:', pg.locator('article').first.inner_text()[:120].replace('\n', ' | '))
    print('scrollWidth:', pg.evaluate('document.documentElement.scrollWidth'))
    print('ERRORS:', errs)
