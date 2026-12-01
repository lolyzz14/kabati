from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(350)
    def toast(): return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    c('[data-a=nav][data-v=alerts]'); print('fast:', pg.locator('text=Going fast').count(), 'free:', pg.locator('text=Free again').count())
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('.tabbar [data-a=sNav][data-v=orders]')
    print('pro rider link:', pg.locator('[data-a=riderLink]').count())
    c('[data-a=openMode]'); c('[data-a=tier][data-v="s|free"]'); 
    if pg.locator('.sheetx').count(): c('.sheetx')
    print('free rider link:', pg.locator('[data-a=riderLink]').count(), 'lock:', pg.locator('[data-a=riderPro]').count())
    c('[data-a=riderPro]'); print(toast())
    print('ERR', errs)
