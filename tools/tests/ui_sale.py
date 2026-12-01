from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0):
        pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]')
    print('home:', pg.locator('text=Put pieces on sale').locator('..').inner_text().replace('\n',' | '))
    c('[data-a=sNav][data-v=sales]')
    print('intro:', pg.locator('main p').first.inner_text())
    tp = pg.locator('[data-a=openTpl], [data-a=tpl]')
    if tp.count(): c('[data-a=openTpl], [data-a=tpl]'); pg.wait_for_timeout(500); pg.screenshot(path='/tmp/s_tpl.png')
    print('kabati only left:', pg.locator('text=/only on Kabati/i').count())
    print('ERRORS:', errs)
