from playwright.sync_api import sync_playwright
import json, re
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
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    sp,sc,sapi,stoast=signin(b,'shop4@x.com'); sc('[data-a=welcomeGo][data-v=seller]'); sc('[data-a=shopKind][data-v=online]'); sp.fill('#shn','Order Shop'); sp.click('#shc'); sp.keyboard.type('juja',delay=30); sp.wait_for_timeout(250); sc('[data-a=placePick]'); sc('[data-a=shopOpen]'); sp.wait_for_timeout(1200)
    A=sapi('/api/items','POST',{'name':'Silk blouse','price':1000,'cat':'top','size':10,'cond':'Like new'})['item']; B=sapi('/api/items','POST',{'name':'Denim skirt','price':900,'cat':'skirt','size':12,'cond':'Good'})['item']
    sp.reload(); sp.wait_for_timeout(1800); sc('[data-a=openMode]'); sc('[data-a=setMode][data-v=seller]')
    sp.locator('[data-v=orders]').first.click(); sp.wait_for_timeout(800)
    sc('[data-a=rqNew]'); sp.wait_for_timeout(500); print('pay settings first:', stoast())
    sp.fill('input[data-in="pay.num"]','512384'); sp.fill('input[data-in="pay.name"]','Order Shop'); sc('[data-a=paySave]'); sp.wait_for_timeout(800); print('pay saved:', stoast())
    ap=signin(b,'19kabati88@gmail.com')[2]; k=[x for x in ap('/api/admin/paychecks')['list'] if x['shop']=='Order Shop'][0]['key']; print('admin ok:', ap('/api/admin/paychecks','POST',{'key':k,'ok':True}).get('ok')); sp.bring_to_front(); sp.reload(); sp.wait_for_timeout(1800); sc('[data-a=openMode]'); sc('[data-a=setMode][data-v=seller]'); sp.wait_for_timeout(700); sp.locator('[data-v=orders]').first.click(); sp.wait_for_timeout(800)
    sc('[data-a=rqNew]'); sp.wait_for_timeout(500)
    sp.fill('#rqb','kui.wambui'); sp.locator('[data-a=rqPick]').first.click(); sp.wait_for_timeout(300)
    opts=[x.get_attribute('data-v') for x in sp.locator('[data-a=rqOpt]').all()]; print('delivery opts:', opts)
    sc('[data-a=rqOpt][data-v=home]'); 
    if sp.locator('#rqd').count(): sp.fill('#rqd','250')
    sp.screenshot(path='/tmp/or1.png', full_page=True)
    sc('[data-a=rqCreate]'); sp.wait_for_timeout(1200); print('create:', stoast())
    reqs=sapi('/api/reqs'); r=reqs['reqs'][0]; print('req:', r['code'], r['status'], r['total'], r['codeMode'], 'items', [x['name'] for x in r['items']])
    print('item on hold in feed:', [x['status'] for x in sapi('/api/feed')['items'] if x['id']==A['id']])
    # buyer opens link
    bp,bc,bapi,btoast=signin(b,'kui@x.com'); bc('[data-a=welcomeGo][data-v=buyer]')
    bp.goto(BASE+'/?p='+r['code']); bp.wait_for_timeout(2500)
    print('buyer sees request:', bp.locator('text=/your order/').count(), '| shop name:', bp.locator('h1').first.inner_text()[:60])
    bp.screenshot(path='/tmp/or2.png', full_page=True)
    for k,v in [('#shname','Kui W'),('#shphone','0712345678'),('#sharea','Lavington'),('#shspot','Muthangari Dr, Hse 4')]:
        if bp.locator(k).count(): bp.fill(k,v)
    bp.locator('[data-in=mpesaIn]').fill('TKR4X9AB2C Confirmed. Ksh1,250.00 paid to ORDER SHOP. on 1/12/26 at 1:05 PM.')
    bc('[data-a=rqSend]'); bp.wait_for_timeout(1500); print('buyer sent:', btoast())
    print('buyer orders:', [(o['status'],o.get('dc')) for o in bapi('/api/orders')['orders']], 'waiting:', len(bapi('/api/orders')['waiting']))
    # seller confirms
    sp.reload(); sp.wait_for_timeout(2000); sc('[data-a=openMode]'); sc('[data-a=setMode][data-v=seller]'); sp.locator('[data-v=orders]').first.click(); sp.wait_for_timeout(1500)
    print('seller notes:', [n['t'] for n in sapi('/api/notes')['list']][:2])
    sc('[data-a=rqPaid]'); sp.wait_for_timeout(1500); print('paid:', stoast())
    so=sapi('/api/reqs')['orders'][0]; print('seller order:', so['status'], 'dc hidden:', 'dc' not in so)
    sc('[data-a=sStep]'); sp.wait_for_timeout(1200); print('step:', stoast(), sapi('/api/reqs')['orders'][0]['status'])
    sp.screenshot(path='/tmp/or3.png', full_page=True)
    # on the way with rider
    sc('[data-a=sForm]'); sp.wait_for_timeout(500)
    ins=sp.locator('input[data-in^="sForm."]'); print('sForm inputs:', [x.get_attribute('data-in') for x in ins.all()])
    for x in ins.all():
        k=x.get_attribute('data-in')
        if k=='sForm.name': x.fill('Brian')
        if k=='sForm.eta': x.fill('by 4pm')
        if k=='sForm.phone': x.fill('0700111222')
    sc('[data-a=sSend]'); sp.wait_for_timeout(1500); print('onway:', stoast())
    bo=bapi('/api/orders')['orders'][0]; print('buyer order:', bo['status'], 'code:', bo.get('dc'))
    bp.goto(BASE+'/?orders=1'); bp.wait_for_timeout(2500); print('buyer sees code on page:', bp.locator('text=/'+str(bo.get('dc'))+'/').count())
    bp.screenshot(path='/tmp/or4.png', full_page=True)
    # seller types wrong then right code
    sp.reload(); sp.wait_for_timeout(2000); sc('[data-a=openMode]'); sc('[data-a=setMode][data-v=seller]'); sp.locator('[data-v=orders]').first.click(); sp.wait_for_timeout(1500)
    dci=sp.locator('input[data-in^="dc_"]'); print('code box:', dci.count())
    dci.first.fill('0000'); sc('[data-a=sCode]'); sp.wait_for_timeout(1200); print('wrong:', stoast())
    sp.locator('input[data-in^="dc_"]').first.fill(bo['dc']); sc('[data-a=sCode]'); sp.wait_for_timeout(1200); print('right:', stoast())
    print('final:', sapi('/api/reqs')['orders'][0]['status'], '| buyer notes:', [n['t'] for n in bapi('/api/notes')['list']][:5])
    print('ERR',errs)
