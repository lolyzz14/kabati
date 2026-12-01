from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    def toast(): return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    def act(a,v=''):
        pg.evaluate("([a,v])=>{var b=document.createElement('button');b.dataset.a=a;b.dataset.v=v;document.body.appendChild(b);b.click();}",[a,v]); pg.wait_for_timeout(400)
    # buyer shop page
    act('goShop','mtumba_queen'); print('buyer box:', pg.locator('text=Rewards at this shop').count())
    if pg.locator('text=Rewards at this shop').count(): pg.locator('text=Rewards at this shop').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/kb-loy-buyer.png')
    # share PIN
    act('who','hub'); act('nav','saved'); c('[data-a=shareOpen]')
    pg.fill('#spin','4826'); c('[data-a=shareMake]'); print('made:', toast()); pg.screenshot(path='/tmp/kb-pin.png')
    c('[data-a=sharePinNew]'); pg.fill('#spin','7391'); c('[data-a=shareMake]'); print('changed:', toast()); c('.sheetx')
    act('who','me')
    # seller
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]')
    print('loy card:', pg.locator('text=Rewards for repeat buyers').count())
    pg.locator('text=Rewards for repeat buyers').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/kb-loy-seller.png', full_page=False)
    c('.tabbar [data-a=sNav][data-v=orders]'); c('[data-a=rqNew]')
    pg.fill('#rqb','kui.wambui'); pg.wait_for_timeout(300); c('[data-a=rqPick]', 0)
    print('reward note:', pg.locator('text=has earned a reward').count())
    pg.locator('text=Buyer pays you now').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/kb-loy-req.png')
    c('[data-a=rqCreate]')
    rid=pg.evaluate("Object.values(localStorage).map(JSON.parse)[0].preqs[0]")
    print('req off:', rid.get('off'), rid.get('reward'))
    act('rqPaid', rid['id']); print('count after paid:', pg.evaluate("Object.values(localStorage).map(JSON.parse)[0].loyc['@kui.wambui']"))
    print('ERR', errs)
