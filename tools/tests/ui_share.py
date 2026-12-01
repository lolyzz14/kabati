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
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('[data-a=sNav][data-v=sales]'); pg.wait_for_timeout(800)
    pg.locator('#sharecard').scroll_into_view_if_needed()
    print('rail items:', pg.locator('.tplrail [data-a=sdTpl]').count())
    pg.screenshot(path='/tmp/sh1.png')
    # swipe: scroll the rail
    pg.evaluate("document.querySelector('.tplrail').scrollBy({left:300})"); pg.wait_for_timeout(900)
    print('after swipe:', pg.locator('#sharecard .small[style*=\"font-weight:700\"]').first.inner_text())
    c('[data-a=sdNav][data-v="1"]'); pg.wait_for_timeout(600); print('after next:', pg.locator('#sharecard span.small').first.inner_text())
    c('[data-a=sdSale]', 1); print('pieces:', pg.locator('[data-a=sdPick]').count(), pg.locator('[data-a=sdKind]').all_inner_texts())
    for k in range(5): c('[data-a=sdPick]', k)
    print('limit toast:', toast())
    c('[data-a=sdPal][data-v=green]'); c('[data-a=sdHead][data-v=own]'); pg.locator('#sdh').type('Payday deals', delay=20)
    c('[data-a=sdFont][data-v=sans]'); c('[data-a=sdShow][data-v=showOld]')
    pg.locator('#sharecard').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/sh2.png', full_page=True)
    c('[data-a=sdFmt][data-v=post]'); c('[data-a=sdNext]')
    print('cap:', pg.locator('#sdcap').input_value()[:80].replace('\n',' '))
    c('[data-a=sdAdd][data-v=tags]'); print('cap len:', len(pg.locator('#sdcap').input_value()))
    pg.screenshot(path='/tmp/sh3.png', full_page=True)
    c('[data-a=sdManual]'); print('manual:', toast())
    c('[data-a=sdAuto]'); print('auto:', toast())
    print('scrollWidth:', pg.evaluate('document.documentElement.scrollWidth'))
    print('ERRORS:', errs)
