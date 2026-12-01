from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width':390,'height':844}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8787/?welcome=1'); pg.wait_for_timeout(1500)
    print('signed out preview:', pg.locator('[data-a=welcomeGo]').count(), pg.url)
    pg.locator('[data-a=welcomeGo][data-v=buyer]').click(); pg.wait_for_timeout(400)
    pg.goto('http://localhost:8787/?welcome=1'); pg.wait_for_timeout(1500); print('again:', pg.locator('[data-a=welcomeGo]').count())
    pg.goto('http://localhost:8787/'); pg.wait_for_timeout(1500); print('normal:', pg.locator('[data-a=welcomeGo]').count())
    print('ERR',errs)
