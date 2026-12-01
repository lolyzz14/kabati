from playwright.sync_api import sync_playwright
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append('CONSOLE ' + m.text))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0):
        pg.locator(sel).nth(n).click(); pg.wait_for_timeout(300)
    def toast():
        return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    def act(a):
        pg.evaluate("(a)=>{var b=document.createElement('button');b.setAttribute('data-a',a);document.body.appendChild(b);b.click();b.remove();}", a); pg.wait_for_timeout(400)
    print('banner:', pg.locator('[data-a=trackOrder]').inner_text().replace('\n', ' '))
    c('[data-a=cat][data-v=clothes]')
    print('subs:', pg.locator('[data-a=sub]').all_inner_texts())
    c('[data-a=sub][data-v=shorts]'); print('title/first:', pg.locator('h1, .h1').first.inner_text()[:60] if pg.locator('.h1').count() else '', '|', pg.locator('.polaroid .serif').first.inner_text()[:40] if pg.locator('.polaroid .serif').count() else '')
    pg.screenshot(path='/tmp/l0.png')
    c('[data-a=cat][data-v=home]'); print('home subs:', pg.locator('[data-a=sub]').all_inner_texts())
    act('goClaim')
    c('[data-a=claimNow]'); print('claim empty:', toast())
    pg.fill('#shname', 'Liz'); pg.fill('#shphone', '0712 345 678'); pg.fill('#sharea', 'Kilimani'); pg.fill('#shspot', 'Green Court, Apt B4')
    c('[data-a=shipHow][data-v=town]'); c('[data-a=shipPoint]', 1)
    print('label:', pg.locator('#claimLabel').inner_text().replace('\n', ' | '))
    pg.screenshot(path='/tmp/l1.png', full_page=True)
    c('[data-a=claimNow]'); print('claimed:', toast())
    pg.screenshot(path='/tmp/l2.png', full_page=True)
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('[data-a=sNav][data-v=orders]')
    c('[data-a=sStep][data-v="s1|packing"]'); c('[data-a=sForm][data-v="s1|pickup"]'); print('need pack:', toast())
    c('[data-a=sPack][data-v="s1|Red bag"]'); c('[data-a=sForm][data-v="s1|pickup"]')
    print('place prefilled:', pg.locator('#fplace').input_value() if pg.locator('#fplace').count() else None)
    pg.screenshot(path='/tmp/l3.png', full_page=True)
    print('scrollWidth:', pg.evaluate('document.documentElement.scrollWidth'))
    print('ERRORS:', errs)
