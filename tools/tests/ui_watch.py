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
    def act(a,v=''):
        pg.evaluate("([a,v])=>{var b=document.createElement('button');b.dataset.a=a;b.dataset.v=v;document.body.appendChild(b);b.click();}",[a,v]); pg.wait_for_timeout(400)
    # Free tier
    c('[data-a=openMode]'); c('[data-a=tier][data-v="b|free"]'); c('.sheetx')
    for k in range(4):
        print(k, pg.locator('[data-a=watchOn]').count(), end=' ')
        if pg.locator('[data-a=watchOn]').count(): c('[data-a=watchOn]'); print(toast())
        if pg.locator('.sheetx').count(): pg.screenshot(path='/tmp/kb-free-limit.png'); c('.sheetx'); break
        if k==0: pg.screenshot(path='/tmp/kb-feed-watch.png')
        c('[data-a=skip]') if pg.locator('[data-a=skip]').count() else c('[data-a=next]')
    if pg.locator('.sheetx').count(): print('sheet after 4th:', pg.locator('.sheet').inner_text()[:80].replace('\n',' ')); c('.sheetx')
    c('[data-a=nav][data-v=alerts]'); pg.screenshot(path='/tmp/kb-alerts.png', full_page=True)
    print('alerts:', pg.locator('text=Price alerts').count())
    # Plus
    c('[data-a=openMode]'); c('[data-a=tier][data-v="b|plus"]'); c('.sheetx')
    c('[data-a=nav][data-v=feed]'); c('[data-a=watchOn]'); c('[data-a=watchAt]',2); c('[data-a=watchSet]'); print('plus:', toast())
    pg.screenshot(path='/tmp/kb-plus-watch.png', full_page=True)
    # share list
    act('who','hub') ; act('nav','saved')
    print('share btn:', pg.locator('[data-a=shareOpen]').count())
    if pg.locator('[data-a=shareOpen]').count():
        c('[data-a=shareOpen]'); c('[data-a=shareMake]'); pin=pg.evaluate("JSON.parse(localStorage.getItem(Object.keys(localStorage)[0])).share")
        pg.screenshot(path='/tmp/kb-share.png'); c('[data-a=shareView]')
        pg.screenshot(path='/tmp/kb-shareview-pin.png')
        txt=pg.locator('text=Demo PIN').inner_text(); pg.fill('input[data-in=sharePin]', txt.split(': ')[1]); c('[data-a=sharePinGo]')
        print('pieces:', pg.locator('[data-a=sharePick]').count())
        if pg.locator('[data-a=sharePick]').count(): c('[data-a=sharePick]',0)
        pg.screenshot(path='/tmp/kb-shareview.png', full_page=True)
        c('[data-a=shareSend]'); print('send:', toast())
        pg.screenshot(path='/tmp/kb-saved-picks.png')
    # seller perks
    act('who','me'); c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]')
    print('perk card:', pg.locator('text=Plus perks').count())
    for t in ['sameday']:
        if pg.locator(f'[data-a=perkType][data-v={t}]').count(): c(f'[data-a=perkType][data-v={t}]'); print(toast())
    pg.locator('text=Plus perks').first.scroll_into_view_if_needed(); pg.screenshot(path='/tmp/kb-perks.png')
    print('ERRS', errs)
