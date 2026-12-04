from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8787/'); pg.wait_for_timeout(1200)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(450)
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); pg.wait_for_timeout(500)
    c('text=← Back'); print('signed-out back -> buyer:', ('buyer' if pg.locator('text=for sellers').count()==0 else 'seller'))
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail','z@example.com'); c('[data-a=siSend]'); pg.wait_for_timeout(500)
    code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(1500)
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); pg.wait_for_timeout(600)
    pg.screenshot(path='/tmp/b1.png')
    c('[data-a=shopKind][data-v=stall]'); c('text=← Back'); print('form back -> question:', pg.locator('[data-a=shopKind][data-v=online]').count())
    c('text=← Back'); print('question back -> buyer:', ('buyer' if pg.locator('text=for sellers').count()==0 else 'seller'))
    print('ERR',errs)
