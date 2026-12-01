from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=admin]')
    c('[data-a=aView][data-v=later]')
    pg.fill('#laterIn','Loyalty rewards card'); c('[data-a=laterAdd]')
    print('notes:', pg.locator('[data-a=laterDel]').count(), '| tab:', pg.locator('[data-a=aView][data-v=later]').inner_text())
    pg.screenshot(path='/tmp/kb-later.png', full_page=True)
    print('ERR', errs)
