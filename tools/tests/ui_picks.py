from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(350)
    print('see all:', pg.locator('[data-a=allPicks]').inner_text())
    c('[data-a=allPicks]')
    rows=pg.locator('[data-a=pickJump]').all_inner_texts()
    shops=[r.split('@')[1].split(' ')[0] for r in rows]
    print(len(rows)); print(shops)
    run=max(sum(1 for _ in g) for k,g in __import__('itertools').groupby(shops)); print('longest same-shop run:', run)
    pg.screenshot(path='/tmp/p1.png')
    c('[data-a=pickJump]', 4); print('idx now:', pg.locator('text=piece 5 of').count())
    print('ERR', errs)
