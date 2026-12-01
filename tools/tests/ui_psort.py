from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(350)
    c('[data-a=allPicks]')
    for v in ['fave','newshops','low','foryou']:
        c(f'[data-a=pickSort][data-v={v}]')
        rows=pg.locator('[data-a=pickJump]').all_inner_texts()
        print(v, len(rows), [('Y' if 'your shop' in r else '-') for r in rows][:18], rows[0].split('\n')[-1])
    c('[data-a=pickSort][data-v=fave]'); pg.screenshot(path='/tmp/ps.png')
    c('[data-a=pickJump]', 0); print('feed ok:', pg.locator('text=piece 1 of').count())
    print('ERR', errs)
