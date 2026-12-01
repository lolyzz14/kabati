from playwright.sync_api import sync_playwright
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append('CONSOLE ' + m.text))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0):
        pg.locator(sel).nth(n).click(); pg.wait_for_timeout(350)
    def toast():
        return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    dots = lambda: pg.evaluate("Array.from(document.querySelectorAll('#card [data-a=photo] span')).map(s=>s.style.width).join(',')")
    d0 = dots(); pg.locator('#card .serif').first.tap(); pg.wait_for_timeout(300); d1 = dots()
    pg.locator('#card .photo').first.tap(); pg.wait_for_timeout(300); d2 = dots()
    print('name tap changes photo:', d0 != d1, '| photo tap changes photo:', d1 != d2)
    c('[data-a=goShop]'); c('[data-a=levelInfo]'); print('info sheet:', pg.locator('.sheet').inner_text()[:60].replace('\n',' '))
    pg.wait_for_timeout(4000); print('still open after 4s:', pg.locator('.sheet').count()); c('.sheetx'); print('closed:', pg.locator('.sheet').count())
    print('shop rows:', pg.locator('text=Complaints the shop sorted out itself').count())
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]')
    print('home banner:', pg.locator('text=complaint').first.inner_text()[:40])
    tab = pg.locator('.tabbar [data-a=sNav][data-v=issues]'); print('tab:', tab.inner_text().replace('\n',' '), tab.get_attribute('style'))
    pg.screenshot(path='/tmp/f1.png')
    c('.tabbar [data-a=sNav][data-v=issues]'); print('issues page:', pg.locator('main').inner_text()[:200].replace('\n',' | '))
    c('[data-a=sCase]'); print('settled:', toast()); print('tab after:', pg.locator('.tabbar [data-a=sNav][data-v=issues]').get_attribute('style'))
    c('[data-a=sNav][data-v=sales]'); c('[data-a=sdSale]', 0)
    print('pick label:', pg.locator('#sharecard .lbl').first.inner_text(), '| pieces:', pg.locator('[data-a=sdPick]').count())
    for k in [1, 3, 6]: c('[data-a=sdPick]', k)
    pg.locator('#sharecard').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/f2.png', full_page=True)
    c('[data-a=sNav][data-v=stock]'); c('[data-a=stockAdd]'); pg.set_input_files('input[data-file=stockNew]', ['/tmp/p1.jpg']); pg.wait_for_timeout(800)
    c('[data-a=addStep][data-v=details]'); print('cond chips:', pg.locator('[data-a=addCond]').all_inner_texts()); print('cond selected:', pg.locator('[data-a=addCond][aria-pressed=true]').count())
    pg.screenshot(path='/tmp/f3.png', full_page=True)
    print('ERRORS:', errs)
