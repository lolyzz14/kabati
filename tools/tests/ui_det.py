from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    pg.locator('[data-a=toggleDetails]').click(); pg.wait_for_timeout(300)
    print('delivery line:', pg.locator('text=Delivery:').count(), '| measurements:', pg.locator('text=didn’t list measurements').count())
    pg.locator('.board').filter(has_text='Find us').first.scroll_into_view_if_needed(); pg.screenshot(path='/tmp/det.png')
    print('ERR', errs)
