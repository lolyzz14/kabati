from playwright.sync_api import sync_playwright
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0):
        pg.locator(sel).nth(n).click(); pg.wait_for_timeout(300)
    def toast():
        return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('[data-a=sNav][data-v=orders]')
    c('[data-a=rqNew]'); pg.fill('#rqb', 'njoki.s'); c('[data-a=rqPick]', 0); c('[data-a=rqCreate]')
    c('[data-a=rqOpen]', 0)
    pg.fill('#shname', 'Njoki S.'); pg.fill('#shphone', '0700 111 222')
    if pg.locator('[data-a=shipPoint]').count(): c('[data-a=shipPoint]', 0)
    pg.locator('#mpc').type('TLM8Q2ZK7P Confirmed. Ksh800.00 paid to JOHN SHOP. on 23/11/26 at 2:14 PM. New M-PESA balance is Ksh1,200.00', delay=2)
    pg.wait_for_timeout(300)
    print('val:', pg.locator('#mpc').input_value()[:60]); print('kr:', pg.locator('text=/Kabati read/').count()); pg.screenshot(path='/tmp/t_mp.png', full_page=True)
    print('read:', pg.locator('text=Kabati read').inner_text().replace('\n', ' | '))
    c('[data-a=rqSend]'); print('sent:', toast())
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('[data-a=sNav][data-v=orders]')
    print('seller sees:', pg.locator('text=their message says').first.inner_text()[:220].replace('\n',' '))
    # condition in add flow
    c('[data-a=sNav][data-v=stock]'); c('[data-a=stockAdd]'); pg.set_input_files('input[data-file=stockNew]', ['/tmp/p1.jpg']); pg.wait_for_timeout(800)
    c('[data-a=addStep][data-v=details]')
    print('cond chips:', pg.locator('[data-a=addCond]').all_inner_texts())
    c('[data-a=addCond]', 2); print('grades:', pg.locator('[data-a=addGrade]').all_inner_texts()); c('[data-a=addGrade]', 0)
    pg.screenshot(path='/tmp/t_cond.png', full_page=True)
    print('ERRORS:', errs)
