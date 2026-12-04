from playwright.sync_api import sync_playwright
errs=[]
BASE='http://localhost:8787'
def signin(b, email):
    pg = b.new_page(viewport={'width':390,'height':844}); pg.on('pageerror', lambda e: errs.append(email+': '+str(e)))
    pg.goto(BASE); pg.wait_for_timeout(1200)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail',email); c('[data-a=siSend]'); pg.wait_for_timeout(500)
    code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(1500)
    api=lambda path,method='GET',body=None: pg.evaluate("([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json())}))",[path,method,body])
    def toast(): return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    return pg,c,api,toast
def seller_home(pg,c):
    pg.reload(); pg.wait_for_timeout(1800); c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); pg.wait_for_timeout(700)
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    sp,sc,sapi,st=signin(b,'mq@x.com'); sc('[data-a=welcomeGo][data-v=seller]'); sc('[data-a=shopKind][data-v=online]'); sp.fill('#shn','Mtumba Queen'); sp.click('#shc'); sp.keyboard.type('juja',delay=30); sp.wait_for_timeout(250); sc('[data-a=placePick]'); sc('[data-a=shopOpen]'); sp.wait_for_timeout(1200)
    sc('[data-a=stepPay]'); print('label:', sp.locator('label[for=pnm]').inner_text()); print('note:', sp.locator('text=/Kabati checks it within 24 hours/').inner_text())
    sp.fill('input[data-in="pay.num"]','0712345678'); sp.fill('input[data-in="pay.name"]','Muthoni Kamau'); sc('[data-a=paySave]'); sp.wait_for_timeout(900)
    print('toast:', st()); print('seller pending card:', sp.locator('text=/Checking your payment name/').count(), '| step line:', sp.locator('text=/Kabati is checking your name, within 24 hours/').count())
    it0=sapi('/api/items','POST',{'name':'Skirt','price':700,'cat':'skirt','size':10,'cond':'Good'})['item']
    r0=sapi('/api/reqs','POST',{'buyer':'@amy','items':[{'id':it0['id'],'price':700}],'opt':'home','deliv':100}); print('req before check:', r0['status'], r0.get('error'))
    ad,ac,aapi,at=signin(b,'19kabati88@gmail.com'); ac('[data-a=welcomeGo][data-v=buyer]'); ac('[data-a=openMode]'); ac('[data-a=setMode][data-v=admin]'); ad.wait_for_timeout(1500)
    print('admin sees:', ad.locator('text=/Seller says M-Pesa shows/').inner_text())
    ad.screenshot(path='/tmp/pc1.png', full_page=True)
    ad.fill('[id^=apn_]','MUTHONI W. KAMAU'); ac('[data-a=admPay][data-v$="|name"]'); ad.wait_for_timeout(900); print('admin sent:', at())
    seller_home(sp,sc); print('seller fix card:', sp.locator('text=/Is MUTHONI W. KAMAU right/').count() or sp.locator('text=/M-Pesa shows MUTHONI W. KAMAU/').count())
    sp.screenshot(path='/tmp/pc2.png')
    sc('[data-a=payCheckOk]'); sp.wait_for_timeout(900); print('seller ok:', st())
    it=sapi('/api/items','POST',{'name':'Dress','price':900,'cat':'dress','size':10,'cond':'Good'})['item']
    rq=sapi('/api/reqs','POST',{'buyer':'@amy','items':[{'id':it['id'],'price':900}],'opt':'home','deliv':100})['req']
    bp,bc,bapi,bt=signin(b,'amy2@x.com'); bc('[data-a=welcomeGo][data-v=buyer]'); bp.goto(BASE+'/?p='+rq['code']); bp.wait_for_timeout(2500)
    print('buyer line:', bp.locator('text=/Before you enter your PIN/').inner_text())
    bp.screenshot(path='/tmp/pc3.png', full_page=True)
    # buyer pays and message shows a different name
    print('pay:', bapi('/api/req/%s/pay'%rq['code'],'POST',{'mpesa':'TKR4X9AB2C','mpesaMsg':{'to':'JOHN OTIENO','amt':1000},'ship':{'name':'Amy','phone':'07'}}).get('ok'))
    ad.reload(); ad.wait_for_timeout(1500); ac('[data-a=openMode]'); ac('[data-a=setMode][data-v=admin]'); ad.wait_for_timeout(1500)
    print('admin flag:', ad.locator('text=/showed a different name/').inner_text() if ad.locator('text=/showed a different name/').count() else 0)
    # seller changes number -> pending again, alert, buyers see change
    r=sapi('/api/myshop/pay','PUT',{'pay':{'kind':'till','num':'999999','name':'MUTHONI W. KAMAU','opts':[{'id':'home','how':'home','label':'Home','mode':'dm','on':True}]}}); print('after change:', r['payCheck']['state'])
    print('seller alert:', [n['t'] for n in sapi('/api/notes')['list']][:1])
    it2=sapi('/api/items','POST',{'name':'Top','price':500,'cat':'top','size':10,'cond':'Good'})['item']
    r2=sapi('/api/reqs','POST',{'buyer':'@amy','items':[{'id':it2['id'],'price':500}],'opt':'home','deliv':100}); print('req after change:', r2['status'], r2.get('error'))
    v=bapi('/api/req/'+rq['code'])['req']; print('old link after change: payOk', v['payOk'], 'changed', bool(v['payChanged']))
    print('ERR',errs)
