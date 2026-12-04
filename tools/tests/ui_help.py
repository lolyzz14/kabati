from playwright.sync_api import sync_playwright
errs=[]
BASE='http://localhost:8787'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width':390,'height':844}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_timeout(1200)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    c('[data-a=openMode]'); c('[data-a=helpOpen]'); print('questions:', pg.locator('[data-a=helpToggle]').count())
    pg.click('#helpq'); pg.keyboard.type('physical', delay=30); pg.wait_for_timeout(300)
    print('search physical:', [x.inner_text() for x in pg.locator('[data-a=helpToggle]').all()])
    pg.screenshot(path='/tmp/hp1.png')
    c('[data-a=helpGo][data-v=spOpen]'); print('signed out -> sign in sheet:', pg.locator('#siemail').count())
    pg.fill('#siemail','hq@x.com'); c('[data-a=siSend]'); pg.wait_for_timeout(500)
    code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(1500)
    c('[data-a=welcomeGo][data-v=seller]'); c('[data-a=shopKind][data-v=online]'); pg.fill('#shn','Help Shop'); pg.click('#shc'); pg.keyboard.type('juja',delay=30); pg.wait_for_timeout(250); c('[data-a=placePick]'); c('[data-a=shopOpen]'); pg.wait_for_timeout(1300)
    c('[data-a=helpOpen]'); c('[data-a=helpToggle]', 4); c('[data-a=helpGo][data-v=spOpen]'); pg.wait_for_timeout(500)
    print('take me there -> edit sheet:', pg.locator('[data-a=spKind]').count())
    pg.keyboard.press('Escape'); pg.goto(BASE); pg.wait_for_timeout(1500)
    c('[data-a=openMode]'); print('menu help visible:', pg.locator('[data-a=helpOpen] >> visible=true').count()); pg.locator('[data-a=helpOpen] >> visible=true').last.click(); pg.wait_for_timeout(400); pg.click('#helpq'); pg.keyboard.type('xylophone', delay=20); pg.wait_for_timeout(200)
    print('no match:', pg.locator('text=/No answers match/').count())
    pg.fill('#helpask','How do I add a second photo to a piece?'); c('[data-a=helpAsk]'); pg.wait_for_timeout(600); print('sent:', pg.locator('text=/we got your question/').count())
    print('ERR',errs)
