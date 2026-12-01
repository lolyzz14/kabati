from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0):
        pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    c('[data-a=openMode]')
    print('default:', pg.locator('[data-a=tier][aria-pressed=true]').all_inner_texts())
    pg.screenshot(path='/tmp/kabati-test-accounts.png')
    c('[data-a=tier][data-v="b|free"]'); c('[data-a=tier][data-v="s|free"]'); print('free:', pg.locator('[data-a=tier][aria-pressed=true]').all_inner_texts())
    c('[data-a=tier][data-v="b|plus"]'); c('[data-a=tier][data-v="s|pro"]'); print('back:', pg.locator('[data-a=tier][aria-pressed=true]').all_inner_texts())
    print('ERRORS', errs)
