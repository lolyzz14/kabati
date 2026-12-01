from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0):
        pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    def toast():
        return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    c('[data-a=openMode]'); c('[data-a=tier][data-v="b|free"]'); c('.sheetx')  # TIERFREE
    c('[data-a=openPeople]'); c('[data-a=openPlus]'); c('[data-a=plusTrial]'); c('.sheetx')
    c('[data-a=openPeople]'); c('[data-a=pickPerson][data-v=mum]')
    print('banner:', pg.locator('text=Shopping for Momz').count())
    c('[data-a=react][data-v=want]'); print('toast:', toast()); print('note:', pg.locator('[data-a=moveToMe]').count())
    pg.screenshot(path='/tmp/kabati-shopping-for-momz.png')
    c('[data-a=moveToMe]'); print('moved:', toast())
    c('[data-a=nav][data-v=saved]'); print('banner on saved:', pg.locator('text=Shopping for Momz').count())
    pg.reload(); pg.wait_for_timeout(800); print('after reopen banner:', pg.locator('text=Shopping for Momz').count(), '| pill:', pg.locator('[data-a=openPeople]').inner_text())
    c('[data-a=openPeople]'); c('[data-a=pickPerson][data-v=hub]'); c('[data-a=pickPerson][data-v=me]') if pg.locator('[data-a=pickPerson][data-v=me]').count() else None
    print('back to me banner:', pg.locator('text=Shopping for').count())
    c('[data-a=safety]'); print(pg.locator('.sheet').inner_text()[:160].replace('\n',' '))
    print('ERRORS', errs)
