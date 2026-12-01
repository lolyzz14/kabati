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
    c('[data-a=nav][data-v=purchases]'); pg.wait_for_timeout(300)
    pg.locator('#ongoing').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/a1.png', full_page=True)
    c('[data-a=openPeople]'); c('[data-a=openAccount]')
    print('sheet:', pg.locator('.sheet').inner_text()[:300].replace('\n', ' | '))
    pg.locator('#delt').type('DELETE', delay=40); print('typed:', pg.locator('#delt').input_value())
    c('[data-a=delAccount]'); print('del:', toast())
    pg.screenshot(path='/tmp/a2.png')
    c('[data-a=delCancel]'); print('cancel:', toast()); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('[data-a=sNav][data-v=plan]'); c('[data-a=openAccount]')
    print('seller:', pg.locator('.sheet').inner_text()[:260].replace('\n', ' | '))
    c('[data-a=delAccount]'); print('blocked:', toast())
    c('[data-a=delSkip]'); pg.locator('#delt').type('delete', delay=40); c('[data-a=delAccount]'); print('seller del:', toast())
    print('ERRORS:', errs)
