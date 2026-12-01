from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(350)
    def toast(): return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    def seller():
        c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('[data-a=sNav][data-v=orders]')
    def buyer():
        c('[data-a=openMode]'); c('[data-a=setMode][data-v=buyer]'); c('[data-a=nav][data-v=purchases]')
    seller()
    c('[data-a=paySet]'); c('[data-a=payRule][data-v=pod]'); c('[data-a=paySave]')
    c('[data-a=rqNew]'); pg.fill('#rqb', 'njoki.s'); c('[data-a=rqPick]', 0)
    c('[data-a=rqOpt][data-v=home]'); pg.locator('#rqd').type('300', delay=30)
    c('[data-a=rqPodAll]'); print('pod line:', pg.locator('text=Buyer pays on delivery').count())
    c('[data-a=rqCreate]'); c('[data-a=rqOpen]', 0)
    pg.fill('#shname', 'Njoki S.'); pg.fill('#shphone', '0700 111 222'); pg.fill('#sharea', 'Ruaka'); pg.fill('#shspot', 'Joyland')
    pg.screenshot(path='/tmp/pod1.png', full_page=True)
    c('[data-a=rqSend]'); print('sent:', toast())
    print('buyer pod box:', pg.locator('text=Pay on delivery · KSh').count(), '| code hidden:', pg.locator('text=Delivery code').count())
    seller(); c('[data-a=rqPaid]', 0); print('accept:', toast())
    oid=pg.evaluate("Object.values(localStorage).map(JSON.parse)[0].sOrders[0].oid"); print(oid)
    c(f'[data-a=sStep][data-v="{oid}|packing"]'); c(f'[data-a=sForm][data-v="{oid}|delivery"]')
    pg.screenshot(path='/tmp/pod2.png', full_page=True)
    for sel in ['#sfname','input[data-in="sForm.name"]']:
        if pg.locator(sel).count(): pg.locator(sel).first.fill('Brian'); break
    if pg.locator('input[data-in="sForm.plate"]').count(): pg.locator('input[data-in="sForm.plate"]').fill('KMDB 123B')
    if pg.locator('input[data-in="sForm.eta"]').count(): pg.locator('input[data-in="sForm.eta"]').fill('about 4pm today')
    c(f'[data-a=sSend][data-v={oid}]'); print('sendt:', toast())
    print('seller pod wait:', pg.locator('text=Waiting for @njoki.s to pay').count())
    buyer(); print('buyer onway pod:', pg.locator('text=When the rider is with you').count()); pg.screenshot(path='/tmp/pod25.png', full_page=True)
    pg.locator('textarea[data-in^="podIn_"]').first.fill('TQZ1234567 Confirmed. Ksh1,000.00 paid to MTUMBA QUEEN'); c(f'[data-a=podSend]'); print('buyer paid:', toast())
    seller(); c(f'[data-a=podOk][data-v={oid}]'); print('ok:', toast())
    print('seller code input:', pg.locator(f'#dc{oid}').count(), '| test code line:', pg.locator('text=Test version only').count())
    buyer(); print('buyer code now:', pg.locator('[data-a=shareCode]').count())
    pg.locator('text=Delivery code').first.scroll_into_view_if_needed(); pg.screenshot(path='/tmp/pod3.png')
    print('ERR', errs)
