from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    def go(email, kind, typed, pick, shot=None):
        pg = b.new_page(viewport={'width':390,'height':844}); pg.on('pageerror', lambda e: errs.append(str(e)))
        pg.goto('http://localhost:8787/'); pg.wait_for_timeout(1200)
        def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
        c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail',email); c('[data-a=siSend]'); pg.wait_for_timeout(500)
        code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(1500)
        c('[data-a=welcomeGo][data-v=seller]'); c(f'[data-a=shopKind][data-v={kind}]')
        pg.fill('#shn','Shop '+email[:3])
        pg.click('#shc'); pg.keyboard.type(typed, delay=40); pg.wait_for_timeout(300)
        opts=[x.inner_text().replace('\n',' / ') for x in pg.locator('[data-a=placePick]').all()]
        print(kind, repr(typed), '->', opts[:8])
        if shot: pg.screenshot(path=shot, full_page=True)
        if pick is not None:
            pg.locator('[data-a=placePick]').nth(pick).click(); pg.wait_for_timeout(300)
            print('  picked:', pg.locator('text=/^✓ /').first.inner_text())
        if kind=='stall': pg.fill('#shl','Shop 3'); print('  area box:', pg.input_value('#sha'))
        c('[data-a=shopOpen]'); pg.wait_for_timeout(800)
        me=pg.evaluate("fetch('/api/myshop').then(r=>r.json())")
        if not me.get('shop'): print('  not opened:', pg.locator('.toast').inner_text()); return pg
        sh=me['shop']; print('  saved county:', sh['city'], '| place:', sh['place'], '| cons:', sh['cons'], '| area:', sh['area'])
        pg.goto('http://localhost:8787/?shop='+sh['key']); pg.wait_for_timeout(1400)
        print('  page:', pg.locator('body').inner_text()[60:260].replace('\n',' | '))
        return pg
    go('a1@x.com','online','kibera',0)
    go('a2@x.com','stall','kilimani',0)
    go('a3@x.com','online','eldoret',0)
    go('a4@x.com','online','nyal',None)
    go('a5@x.com','online','xyzq',None,'/tmp/wd2.png')
    go('a6@x.com','online','nairobi',0)
    print('ERR',errs)
