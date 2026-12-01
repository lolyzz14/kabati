from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0):
        pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    def toast():
        return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    c('[data-a=openMode]'); c('[data-a=tier][data-v="b|free"]'); c('.sheetx')  # TIERFREE
    c('[data-a=openPeople]'); print('locked badges:', pg.locator('.sheet >> text=PLUS').count())
    pg.screenshot(path='/tmp/kabati-people-locked.png')
    c('[data-a=pickPerson][data-v=mum]'); print('gate:', toast(), '| plus sheet:', pg.locator('[data-a=plusTrial]').count())
    c('text=Back to me'); c('[data-a=openPeople]'); c('[data-a=openPlus]')
    print('table row:', pg.locator('.sheet >> text=You + 5').count())
    c('[data-a=plusTrial]'); c('.sheetx'); c('[data-a=openPeople]'); c('[data-a=pickPerson][data-v=mum]'); print('banner after trial:', pg.locator('text=Shopping for Momz').count())
    c('[data-a=pickPerson][data-v=me]') if pg.locator('[data-a=pickPerson][data-v=me]').count() else c('text=Back to me')
    c('[data-a=nav][data-v=purchases]'); print('select btn:', pg.locator('[data-a=selMode]').count())
    print('ERRORS', errs)
