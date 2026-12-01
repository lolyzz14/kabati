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
    c('[data-a=nav][data-v=purchases]'); print('my number:', pg.locator('text=KB-4821-73').count())
    seller()
    def mk(acct):
        c('[data-a=rqNew]'); pg.fill('#rqb', 'njoki.s'); pg.fill('#rqa', acct); c('[data-a=rqPick]', 0)
        c('[data-a=rqOpt][data-v=home]'); pg.locator('#rqd').type('300', delay=30); c('[data-a=rqCreate]'); print('create', acct, toast())
    mk('kb 4821 73')
    print('tag:', pg.locator('text=Only KB-4821-73 can pay').count())
    c('[data-a=rqFake]', 0); print('fake:', toast())
    c('[data-a=rqOpen]', 0); print('can pay:', pg.locator('[data-a=rqSend]').count())
    pg.fill('#shname', 'Njoki S.'); pg.fill('#shphone', '0700 111 222'); pg.fill('#sharea', 'Ruaka'); pg.fill('#shspot', 'Joyland')
    pg.fill('#mpc', 'TLM8Q2ZK7P'); c('[data-a=rqSend]'); print('sent:', toast(), '| invite:', pg.locator('text=Protect your next order').count())
    c('[data-a=reqOther]'); print('other sees lock:', pg.locator('text=isn’t for your account').count())
    pg.screenshot(path='/tmp/a1.png')
    seller(); mk('KB-1111-22'); c('[data-a=rqOpen]', 0); print('wrong acct lock:', pg.locator('text=isn’t for your account').count())
    seller(); mk(''); c('[data-a=rqOpen]', 0); print('guest pay:', pg.locator('[data-a=rqSend]').count())
    print('ERR', errs)
