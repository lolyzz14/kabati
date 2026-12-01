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
    c('[data-a=openPeople]'); c('[data-a=openPlus]'); c('[data-a=plusTrial]')
    c('[data-a=plusDemo][data-v=soon]'); print('soon:', toast()); c('.sheetx')
    print('banner soon:', pg.locator('text=ends in 6 days').count())
    pg.wait_for_timeout(3000); pg.screenshot(path='/tmp/kabati-plus-soon.png')
    c('[data-a=openPlus]'); c('[data-a=plusDemo][data-v=grace]'); c('.sheetx'); print('banner grace:', pg.locator('text=Everything still works for').count())
    pg.wait_for_timeout(3000); pg.screenshot(path='/tmp/kabati-plus-grace.png')
    # put an order under Momz first, then end
    c('[data-a=openPlus]'); c('.sheetx')
    c('[data-a=nav][data-v=purchases]'); c('[data-a=selMode]'); c('[data-a=selItem]', 0); c('[data-a=moveSel][data-v=mum]'); print('moved:', toast())
    c('[data-a=openPlus]') if pg.locator('[data-a=openPlus]').count() else (c('[data-a=openPeople]'), c('[data-a=openPlus]'))
    c('[data-a=plusDemo][data-v=ended]'); print('ended:', toast()); c('.sheetx')
    c('[data-a=nav][data-v=purchases]'); print('for momz section:', pg.locator('text=For Momz').count())
    c('[data-a=nav][data-v=alerts]'); print('alerts note:', pg.locator('text=Plus ended').count())
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('.tabbar [data-a=sNav][data-v=plan]')
    c('[data-a=proDemo][data-v=soon]'); print('pro soon:', pg.locator('text=Pro ends in 6 days').count())
    c('[data-a=proDemo][data-v=grace]'); print('pro grace:', pg.locator('text=Pro ended on').count(), pg.locator('text=still working for').count())
    c('[data-a=proDemo][data-v=ended]'); print('pro ended card:', pg.locator('text=Your Pro ended on').count())
    pg.wait_for_timeout(3000); pg.screenshot(path='/tmp/kabati-pro-ended.png')
    c('[data-a=choose][data-v=month]'); c('[data-a=confirmPlan]'); print('renewed:', toast())
    c('.tabbar [data-a=sNav][data-v=home]'); print('home banner gone:', pg.locator('text=Pro ended').count())
    print('ERRORS', errs)
