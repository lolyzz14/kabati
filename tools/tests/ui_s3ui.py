from playwright.sync_api import sync_playwright
import json
errs=[]
BASE='http://localhost:8787'
def signin(b, email):
    pg = b.new_page(viewport={'width':390,'height':844}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_timeout(1200)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail',email); c('[data-a=siSend]'); pg.wait_for_timeout(500)
    code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(1500)
    api=lambda path,method='GET',body=None: pg.evaluate("([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json())}))",[path,method,body])
    return pg,c,api
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    sp,sc,sapi=signin(b,'s4@x.com'); sc('[data-a=welcomeGo][data-v=seller]'); sc('[data-a=shopKind][data-v=online]'); sp.fill('#shn','UI Shop'); sp.click('#shc'); sp.keyboard.type('juja',delay=30); sp.wait_for_timeout(250); sc('[data-a=placePick]'); sc('[data-a=shopOpen]'); sp.wait_for_timeout(1200)
    for n in ['Linen dress','Cotton top']: sapi('/api/items','POST',{'name':n,'price':1000,'cat':'dress' if 'dress' in n else 'top','size':10,'cond':'Like new'})
    bp,bc,bapi=signin(b,'b4@x.com'); bc('[data-a=welcomeGo][data-v=buyer]'); bp.wait_for_timeout(1500)
    print('react buttons:', bp.locator('[data-a=react]').count())
    bp.locator('[data-a=react][data-v=want]').first.click(); bp.wait_for_timeout(1500)
    print('server reactions:', bapi('/api/buyer')['reactions'])
    w=bp.locator('[data-a=watchOn]')
    if not w.count():
        bp.locator('[data-a=details], [data-a=openDetails], [data-a=more]').first.click(); bp.wait_for_timeout(500)
    print('watch buttons:', bp.locator('[data-a=watchOn]').count())
    if bp.locator('[data-a=watchOn]').count(): bp.locator('[data-a=watchOn]').first.click(); bp.wait_for_timeout(1500); print('server watch:', bapi('/api/buyer')['watch'])
    # other phone: same account sees the save
    bp2,bc2,bapi2=signin(b,'b4@x.com'); bp2.wait_for_timeout(1500)
    print('2nd phone saved tab:', bp2.locator('[data-a=nav][data-v=saved]').inner_text().replace('\n',' '))
    bp2.locator('[data-a=nav][data-v=alerts]').click(); bp2.wait_for_timeout(800)
    print('plus promo:', bp2.locator('text=/Try Plus free/').count(), '| coming soon:', bp2.locator('text="Coming soon"').count())
    print('ERR',errs)
