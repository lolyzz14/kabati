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
    c('[data-a=openPeople]'); c('[data-a=openPlus]')
    c('[data-a=plusTrial]'); print('trial:', toast())
    print('sheet:', pg.locator('.sheet').inner_text()[-260:].replace('\n',' | '))
    c('[data-a=plusGet]'); print('keep:', toast()); c('.sheetx')
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('.tabbar [data-a=sNav][data-v=plan]')
    c('[data-a=proFreeDemo]'); print('free:', toast())
    pg.wait_for_timeout(3000); pg.screenshot(path='/tmp/kabati-pro-trial.png')
    c('[data-a=proTrial]'); print('pro trial:', toast())
    print('board:', pg.locator('.board').first.inner_text().replace('\n',' | '))
    c('[data-a=choose][data-v=year]'); print('confirm text:', pg.locator('text=You pay KSh').first.inner_text()[:160])
    print('ERRORS', errs)
