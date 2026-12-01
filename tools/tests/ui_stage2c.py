from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, storage_state='/tmp/s2_state.json')
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('http://localhost:8787/'); pg.wait_for_timeout(1500)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(500)
    def toast(): return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); pg.wait_for_timeout(800)
    c('[data-a=spOpen]')
    fi=pg.locator('input[type=file]')
    print('logo input:', fi.count())
    if fi.count(): fi.first.set_input_files('/tmp/dress.jpg'); pg.wait_for_timeout(1200)
    cities=pg.locator('.sheet [data-v=Nakuru]')
    if cities.count(): cities.first.click(); pg.wait_for_timeout(300)
    c('[data-a=spSave]'); pg.wait_for_timeout(2000); print(toast())
    print('logo now img:', pg.locator('img[src^="/photos/"]').count())
    for t in ['stock','orders','issues','sold','plan']:
        if pg.locator(f'[data-a=sNav][data-v={t}]').count(): c(f'[data-a=sNav][data-v={t}]')
    for t in ['feed','saved','purchases','alerts']:
        c('[data-a=openMode]'); c('[data-a=setMode][data-v=buyer]'); 
        if pg.locator(f'[data-a=nav][data-v={t}]').count(): c(f'[data-a=nav][data-v={t}]')
    print('ERR', errs)
