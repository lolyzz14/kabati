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
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]')
    c('[data-a=spOpen]'); pg.set_input_files('input[data-file=logo]', ['/tmp/logo.png']); pg.wait_for_timeout(800)
    print('logo img:', pg.locator('.sheet img[alt="Your logo"]').count())
    c('[data-a=spDay][data-v=sat]'); c('[data-a=spCut][data-v=none]'); c('[data-a=spArea]')
    print('preview:', pg.locator('.sheet >> text=Buyers see').inner_text())
    pg.screenshot(path='/tmp/kabati-shopprof.png'); c('[data-a=spSave]'); print('saved:', toast())
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=buyer]'); pg.wait_for_timeout(500)
    print('card line:', pg.locator('#card [data-a=goShop]').first.locator('..').inner_text().replace('\n',' '))
    pg.screenshot(path='/tmp/kabati-card-logo.png')
    c('[data-a=goShop]'); print('shop page:', pg.locator('.polaroid').first.inner_text()[:200].replace('\n',' | '))
    pg.screenshot(path='/tmp/kabati-shoppage-logo.png')
    c('[data-a=openPeople]'); c('[data-a=myCity][data-v=Mombasa]'); c('.sheetx'); c('[data-a=nav][data-v=feed]')
    print('ships from tag:', pg.locator('#card >> text=Ships from').count())
    print('ERRORS', errs)
