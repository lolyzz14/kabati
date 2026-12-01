from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append('CONSOLE ' + m.text))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0):
        pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    def toast():
        return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    # lapsed plus: view-only others
    c('[data-a=openPeople]'); c('[data-a=openPlus]'); c('[data-a=plusDemo][data-v=ended]'); c('.sheetx')
    c('[data-a=openPeople]'); print('view orders label:', pg.locator('text=View orders ›').count())
    c('[data-a=pickPerson][data-v=mum]'); print('view:', toast(), '| banner:', pg.locator('text=Viewing Momz’s orders').count())
    c('[data-a=nav][data-v=feed]'); print('feed blocked:', toast())
    c('text=Back to me'); c('[data-a=openPeople]'); c('[data-a=openProfiles]'); print('edit blocked:', toast())
    c('.sheetx') if pg.locator('.sheetx').count() else None
    # contact shop
    c('[data-a=nav][data-v=purchases]')
    pg.locator('summary:has-text("Contact the shop")').first.click(); pg.wait_for_timeout(300)
    c('[data-a=shopCall]'); print('call:', toast()); c('[data-a=shopWa]'); print('wa:', toast())
    pg.locator('[data-a=shopCall]').first.scroll_into_view_if_needed(); pg.screenshot(path='/tmp/kabati-contact-shop.png')
    # seller: own rider code + map
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('.tabbar [data-a=sNav][data-v=orders]')
    print('map btn:', pg.locator('text=Open in Google Maps').count())
    c('[data-a=sStep][data-v="s7|packing"]'); c('[data-a=sForm][data-v="s7|delivery"]')
    pg.fill('#fname', 'Brian'); pg.fill('#feta', 'about 5pm today'); print('no generate btn:', pg.locator('[data-a=sMakeCode]').count(), '| form note:', pg.locator('text=never see it').count())
    c('[data-a=sSend][data-v=s7]'); print('sent:', toast())
    pg.locator('text=Test version only').first.scroll_into_view_if_needed(); pg.screenshot(path='/tmp/kabati-rider-code.png')
    # buyer: map field
    c('[data-a=rqNew]'); pg.fill('#rqb', 'njoki'); c('[data-a=rqPick]', 0); c('[data-a=rqOpt][data-v=home]'); pg.locator('#rqd').type('200'); c('[data-a=rqCreate]'); c('[data-a=rqOpen]', 0)
    pg.fill('#shname','Njoki'); pg.fill('#shphone','0700'); pg.fill('#sharea','Ruaka'); pg.locator('#shmap').type('hello', delay=10); pg.wait_for_timeout(600)
    print('bad map msg:', pg.locator('text=doesn’t look like a Google Maps link').count())
    pg.fill('#shmap',''); pg.locator('#shmap').type('https://maps.app.goo.gl/abc123', delay=5); pg.wait_for_timeout(700); print('good map:', pg.locator('text=Pin added').count())
    print('ERRORS', errs)
