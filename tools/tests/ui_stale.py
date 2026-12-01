from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(350)
    def toast(): return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]')
    print('stale card:', pg.locator('text=Listings up to date').count(), pg.locator('text=/were out of date/').count())
    c('[data-a=sr24]'); print(toast()); print('hidden note:', pg.locator('text=Hidden from Picks until you answer').count())
    c('[data-a=srAnswer][data-v$="|sold"]'); print(toast())
    print('count now:', pg.locator('text=/pieces were out of date/').inner_text()[:40])
    pg.locator('text=Listings up to date').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/st1.png')
    c('[data-a=wkOpen]'); pg.screenshot(path='/tmp/st2.png'); print('old pieces:', pg.locator('[data-a=stillT]').count()//2, pg.locator('.sheet').count())
    c('[data-a=stillT]', 1); pg.screenshot(path='/tmp/st2.png'); c('[data-a=stillSave]'); print(toast())
    print('weekly gone:', pg.locator('[data-a=wkOpen]').count()==0)
    print('ERR', errs)
