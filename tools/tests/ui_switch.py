import json
from playwright.sync_api import sync_playwright
errs=[]
BASE='http://localhost:8787'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width':390,'height':844}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_timeout(1200)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    def toast(): return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail','sw@x.com'); c('[data-a=siSend]'); pg.wait_for_timeout(500)
    code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(1500)
    c('[data-a=welcomeGo][data-v=seller]'); c('[data-a=shopKind][data-v=stall]'); pg.fill('#shn','Gikomba Gems')
    pg.click('#shc'); pg.keyboard.type('pumwani',delay=30); pg.wait_for_timeout(250); c('[data-a=placePick]')
    pg.fill('#sha','Gikomba Market'); pg.fill('#shl','Stall 214, Lane 3'); pg.fill('#sho','Mon–Sat 7am–5pm'); c('[data-a=shopOpen]'); pg.wait_for_timeout(1300)
    key=pg.evaluate("fetch('/api/myshop').then(r=>r.json())")['shop']['key']
    c('[data-a=spOpen]'); pg.wait_for_timeout(400)
    print('edit sheet kind chips:', pg.locator('[data-a=spKind]').count(), '| spot prefilled:', pg.input_value('#spsl'))
    c('[data-a=spKind][data-v=online]'); print('note:', pg.locator('text=/moved online, with your old address/').count())
    pg.screenshot(path='/tmp/sw1.png', full_page=True)
    c('[data-a=spSave]'); pg.wait_for_timeout(1300); print('saved:', toast())
    sh=pg.evaluate("fetch('/api/feed?keys='+" + json.dumps(key) + ").then(r=>r.json())")['shops']; sh=[x for x in sh if x['key']==key][0]
    print('public:', sh['stall'], sh['location'], sh['switched'])
    pg.goto(BASE+'/?shop='+key); pg.wait_for_timeout(1500)
    print('buyer note:', pg.locator('text=/Moved online on/').count(), '|', pg.locator('text=/They used to be at/').inner_text() if pg.locator('text=/They used to be at/').count() else '-', '| visit card:', pg.locator('text=/Visit the shop/').count())
    pg.screenshot(path='/tmp/sw2.png')
    pg.goto(BASE); pg.wait_for_timeout(1500); c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]')
    c('[data-a=spOpen]'); c('[data-a=spKind][data-v=stall]'); c('[data-a=spSave]'); print('no spot:', toast())
    pg.fill('#spsl','Shop 12, Ground floor'); pg.fill('#spsa','Sarit Centre'); c('[data-a=spSave]'); pg.wait_for_timeout(1300)
    pg.goto(BASE+'/?shop='+key); pg.wait_for_timeout(1500); print('back to stall note:', pg.locator('text=/you can now visit this shop/').count(), '| visit card:', pg.locator('text=/Visit the shop/').count())
    sh=pg.evaluate("fetch('/api/feed?keys='+" + json.dumps(key) + ").then(r=>r.json())")['shops']; sh=[x for x in sh if x['key']==key][0]; print('after back:', sh['stall'], sh['location'], sh['area'], sh['showArea'])
    print('ERR',errs)
