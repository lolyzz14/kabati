from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(350)
    def toast(): return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    def act(a,v=''):
        pg.evaluate("([a,v])=>{var b=document.createElement('button');b.dataset.a=a;b.dataset.v=v;document.body.appendChild(b);b.click();}",[a,v]); pg.wait_for_timeout(350)
    # alerts quiet
    act('nav','alerts'); c('[data-a=quietT]'); print('quiet:', toast())
    # seller
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]')
    print('watchers:', pg.locator('text=Waiting for a lower price').count())
    pg.locator('text=Waiting for a lower price').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/kb-watchers.png')
    act('backPriceT','41'); print('drop blocked:', toast())
    c('.tabbar [data-a=sNav][data-v=orders]')
    print('tell rows:', pg.locator('[data-a=tellBuyer]').count())
    c('[data-a=tellBuyer]'); print('tell:', toast())
    for k in range(5):
        pg.fill('#dcs2', '1111'); c('[data-a=sCode][data-v=s2]')
    print('5th:', toast(), '| locked:', pg.locator('text=Code locked after 5 wrong tries').count())
    pg.locator('text=Code locked').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/kb-locked-seller.png')
    # buyer
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=buyer]'); act('nav','purchases')
    print('buyer lock:', pg.locator('text=typed wrong 5 times').count())
    pg.locator('text=typed wrong 5 times').scroll_into_view_if_needed(); pg.screenshot(path='/tmp/kb-locked-buyer.png')
    c('[data-a=codeNew]'); t=toast(); print('new:', t); code=t.split('New code: ')[1][:4]
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('.tabbar [data-a=sNav][data-v=orders]')
    pg.fill('#dcs2', code); c('[data-a=sCode][data-v=s2]'); print('right:', toast())
    print('ERR', errs)
