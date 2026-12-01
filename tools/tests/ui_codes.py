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
    # sort option
    c('[data-a=toggleFilters]') if pg.locator('[data-a=toggleFilters]').count() else None
    print('sort opts:', pg.locator('#sort option').all_inner_texts() if pg.locator('#sort').count() else 'no sort shown')
    c('[data-a=nav][data-v=purchases]')
    print('arriving:', pg.locator('.board').first.inner_text().replace('\n',' | ')[:200] if pg.locator('.board').count() else None)
    pg.screenshot(path='/tmp/c1.png', full_page=True)
    c('[data-a=shareCode]'); pg.wait_for_timeout(300); print('share toast:', toast())
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('[data-a=sNav][data-v=orders]')
    pg.fill('#dcs2', '1111'); c('[data-a=sCode][data-v=s2]'); print('wrong:', toast())
    code = pg.locator('text=Test version only').first.inner_text().split(': ')[1][:4]
    pg.screenshot(path='/tmp/c2.png', full_page=True)
    c('[data-a=riderLink]'); pg.wait_for_timeout(300); print('rider:', toast())
    pg.fill('#dcs2', code); c('[data-a=sCode][data-v=s2]'); print('right:', toast())
    print('ERRORS:', errs)
