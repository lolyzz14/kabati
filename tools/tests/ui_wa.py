from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def go(email, cc, num):
        pg = b.new_page(viewport={'width':390,'height':844}); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://localhost:8787/'); pg.wait_for_timeout(1200)
        def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
        c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail',email); c('[data-a=siSend]'); pg.wait_for_timeout(500)
        code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(1500)
        c('[data-a=welcomeGo][data-v=seller]'); c('[data-a=shopKind][data-v=online]'); pg.fill('#shn','WA '+email[:3])
        pg.click('#shc'); pg.keyboard.type('juja',delay=30); pg.wait_for_timeout(250); c('[data-a=placePick]')
        if cc: pg.select_option('select[data-in="shopD.waC"]', cc); pg.wait_for_timeout(300)
        print(email, 'box shows:', pg.locator('select[data-in="shopD.waC"]').locator('xpath=..').inner_text()[:12].strip(), '| placeholder:', pg.get_attribute('#shw','placeholder'))
        if email=='w1@x.com': pg.screenshot(path='/tmp/wa1.png')
        pg.fill('#shw', num); c('[data-a=shopOpen]'); pg.wait_for_timeout(900)
        sh=pg.evaluate("fetch('/api/myshop').then(r=>r.json())").get('shop')
        print('  ', repr(num), '->', (sh['wa'], sh['waCountry']) if sh else ('NOT OPENED: '+pg.locator('.toast').inner_text()))
    go('w1@x.com', None, '0712 345 678')
    go('w2@x.com', None, '071234567')
    go('w3@x.com', 'UG', '0772 123456')
    go('w4@x.com', None, '')
    go('w5@x.com', None, '+256 772 123456')
    print('ERR',errs)
