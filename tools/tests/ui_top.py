from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    print('top:', pg.locator('[data-a=trackOrder]').inner_text().replace('\n',' '))
    pg.screenshot(path='/tmp/t1.png')
    pg.locator('[data-a=trackOrder]').click(); pg.wait_for_timeout(500)
    pg.screenshot(path='/tmp/t2.png')
    print('ERRORS:', errs)
