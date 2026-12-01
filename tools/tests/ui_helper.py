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
    # alerts opt-out
    c('[data-a=nav][data-v=alerts]'); print('notes:', pg.locator('[data-a=optOut]').count())
    c('[data-a=optOut]', 0); print('sheet:', pg.locator('.sheet').inner_text()[:120].replace('\n',' | '))
    c('[data-a=muteDo]', 0); print('muted:', toast(), '| notes now:', pg.locator('[data-a=optOut]').count())
    c('[data-a=optOut]', 5); print('order sheet:', pg.locator('.sheet').inner_text()[:150].replace('\n',' | ')); c('.sheetx')
    pg.screenshot(path='/tmp/kabati-alerts-optout.png', full_page=True)
    # seller helper + holds
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]')
    print('helpers card:', pg.locator('text=Helpers').count())
    c('[data-a=asHelper]'); print('helper view:', pg.locator('text=Helper view').count(), '| money shown:', pg.locator('text=KSh').count(), '| pay req btn:', pg.locator('[data-a=rqNew]').count())
    pg.screenshot(path='/tmp/kabati-helper-view.png')
    c('[data-a=exitHelper]')
    c('.tabbar [data-a=sNav][data-v=orders]'); c('[data-a=rqNew]')
    print('hold chips:', pg.locator('[data-a=rqHold]').all_inner_texts())
    c('[data-a=rqHold][data-v="0.25"]'); c('[data-a=holdCustomOpen]'); pg.locator('input[data-in="hcRq.n"]').fill('2'); c('[data-a=holdUnit][data-v="hcRq|days"]'); c('[data-a=holdCustomSet]'); print('custom:', toast())
    pg.fill('#rqb','kim'); c('[data-a=rqPick]', 0); c('[data-a=rqCreate]'); print('created:', toast())
    print('waiting left:', pg.locator('text=left').first.inner_text()[:60])
    # free seller: helpers locked
    c('[data-a=openMode]'); c('[data-a=tier][data-v="s|free"]'); c('.sheetx'); c('.tabbar [data-a=sNav][data-v=home]')
    print('locked:', pg.locator('text=Get Pro for helpers').count())
    print('ERRORS', errs)
