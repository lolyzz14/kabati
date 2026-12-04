from playwright.sync_api import sync_playwright
import time
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844})
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8787/'); pg.wait_for_timeout(1200)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(450)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail','y@example.com'); c('[data-a=siSend]'); pg.wait_for_timeout(500)
    code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(1500)
    print('after sign in:', pg.locator('[data-a=welcomeGo]').count(), 'toast:', pg.locator('.toast').count())
    # slow down /api/me by 1.5s to mimic a phone network
    def slow(route): time.sleep(1.5); route.continue_()
    pg.route('**/api/me', slow)
    pg.goto('http://localhost:8787/', wait_until='domcontentloaded'); pg.wait_for_timeout(100)
    print('first paint (api still loading):', pg.locator('[data-a=welcomeGo]').count())
    pg.wait_for_timeout(2500); print('after api:', pg.locator('[data-a=welcomeGo]').count())
    c('[data-a=welcomeGo][data-v=seller]')
    pg.goto('http://localhost:8787/', wait_until='domcontentloaded'); pg.wait_for_timeout(100)
    print('after choosing, first paint:', pg.locator('[data-a=welcomeGo]').count())
    pg.wait_for_timeout(2500); print('after api:', pg.locator('[data-a=welcomeGo]').count())
    print('ERR',errs)
