from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.wait_for_timeout(700)
    x=lambda: pg.evaluate("new DOMMatrix(getComputedStyle(document.querySelector('.rail')).transform).m41")
    pg.wait_for_timeout(3000); a=x()
    for k in range(4):
        btn=pg.locator('[data-a=skip], [data-a=next], [data-a=nav][data-v=saved]').first
        btn.click(); pg.wait_for_timeout(250)
    b2=x(); print('before', round(a,1), 'after taps', round(b2,1), '(should keep moving left, not jump back to 0)')
    print('ERR', errs)
