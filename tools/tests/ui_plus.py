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
    c('[data-a=openPeople]'); print('plus row:', pg.locator('[data-a=openPlus]').count())
    c('[data-a=openProfiles]'); print('limit:', toast(), '| plus sheet:', pg.locator('text=KSh 50 a month').count())
    pg.wait_for_timeout(3500); pg.screenshot(path='/tmp/kabati-plus.png')
    c('[data-a=plusGet]'); print('got:', toast())
    c('.sheetx'); c('[data-a=openPeople]'); c('[data-a=openProfiles]'); c('[data-a=profNew]'); print('can add now:', pg.locator('[data-a=profAdd]').count()); c('.sheetx')
    c('[data-a=nav][data-v=alerts]'); print('alerts:', pg.locator('main, section').first.inner_text()[:160].replace('\n',' | ') if pg.locator('section').count() else '')
    c('[data-a=nav][data-v=purchases]'); c('[data-a=plusDownload]'); print('download:', toast())
    c('[data-a=openPlus]') if pg.locator('[data-a=openPlus]').count() else None
    print('ERRORS', errs)
