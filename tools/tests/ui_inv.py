from playwright.sync_api import sync_playwright
errs=[]
BASE='http://localhost:8787'
def signin(b, email):
    ctx=b.new_context(viewport={'width':390,'height':844},accept_downloads=True)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_timeout(1200)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail',email); c('[data-a=siSend]'); pg.wait_for_timeout(500)
    code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(1500)
    return pg, c
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    for i,em in enumerate(['b1@x.com','b2@x.com']):
        pg,c=signin(b,em); c('[data-a=welcomeGo][data-v=buyer]'); c('[data-a=openMode]'); c('[data-a=inviteOpen]')
        pg.click('#invig'); pg.keyboard.type('https://instagram.com/Mama.Closet/', delay=10); pg.wait_for_timeout(300)
        with pg.expect_download() as dl: c('[data-a=inviteSend]')
        d=dl.value; d.save_as('/tmp/invite.png'); pg.wait_for_timeout(800)
        print(em, 'result:', pg.locator('.sheet, [role=dialog]').first.inner_text()[:0] if False else pg.locator('text=/first buyer|one of/').first.inner_text())
        if i==0: pg.screenshot(path='/tmp/iv1.png')
    pg,c=signin(b,'shop@x.com'); 
    pg.goto(BASE+'/?invite=mama.closet'); pg.wait_for_timeout(1500); print('invited sheet:', pg.locator('text=/your customers want you on Kabati/').count())
    c('[data-a=invitedGo]'); pg.wait_for_timeout(600); print('to seller question:', pg.locator('[data-a=shopKind]').count())
    c('[data-a=shopKind][data-v=online]'); pg.fill('#shn','Mama Closet'); pg.click('#shc'); pg.keyboard.type('juja',delay=30); pg.wait_for_timeout(250); c('[data-a=placePick]'); pg.fill('#shi','@mama.closet'); c('[data-a=shopOpen]'); pg.wait_for_timeout(1300)
    print('asked card:', pg.locator('text=/customers asked for your shop/').inner_text() if pg.locator('text=/customers asked for your shop/').count() else 0)
    c('[data-a=tplOpen]'); pg.fill('#tpb','Wanjiru'); pg.fill('#tpx','Floral midi dress'); pg.fill('#tpxp','1200'); pg.fill('#tpf','200'); pg.fill('#tpp','M-Pesa Till 123456'); pg.wait_for_timeout(300)
    print('PREVIEW:\n'+pg.locator('p:has-text("Invoice ")').last.inner_text())
    pg.screenshot(path='/tmp/tp1.png', full_page=True)
    with pg.expect_download() as dl: c('[data-a=tplPic]')
    dl.value.save_as('/tmp/invoice.png')
    c('[data-a=tplTab][data-v=thanks]'); pg.fill('#tpn','Enjoy your new dress!'); pg.wait_for_timeout(200)
    with pg.expect_download() as dl: c('[data-a=tplPic]')
    dl.value.save_as('/tmp/thanks.png')
    c('[data-a=tplTab][data-v=onway]'); pg.fill('#tpr','John, 0712 345 678'); pg.fill('#tpw','By 4pm today'); pg.wait_for_timeout(200)
    print('ONWAY:\n'+pg.locator('p:has-text("on its way")').last.inner_text())
    ad,ac=signin(b,'19kabati88@gmail.com'); ac('[data-a=welcomeGo][data-v=buyer]'); ac('[data-a=openMode]'); ac('[data-a=setMode][data-v=admin]'); ad.wait_for_timeout(1200)
    print('admin asked list:', ad.locator('text=/@mama.closet/').count(), ad.locator('text=/2 buyers/').count())
    print('ERR',errs)
