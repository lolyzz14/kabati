from playwright.sync_api import sync_playwright
BASE='http://localhost:8787'
def signin(b, email):
    pg = b.new_page(); pg.goto(BASE); pg.wait_for_timeout(1000)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(350)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail',email); c('[data-a=siSend]'); pg.wait_for_timeout(500)
    code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(1200)
    return lambda path,method='GET',body=None: pg.evaluate("([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json())}))",[path,method,body]), pg
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    s,sp=signin(b,'s9@x.com'); print('shop:', s('/api/myshop','POST',{'name':'Nine Shop','county':'Kiambu','place':'Kiambu','placeKind':'c','cons':''}).get('error','ok'))
    A=s('/api/items','POST',{'name':'Coat','price':2000,'cat':'outer','size':12,'cond':'Good'})['item']; B=s('/api/items','POST',{'name':'Bag','price':800,'cat':'bag','cond':'Good'})['item']
    print('req before pay settings:', s('/api/reqs','POST',{'buyer':'@x','items':[{'id':A['id'],'price':2000}]})['error'])
    s('/api/myshop/pay','PUT',{'pay':{'kind':'till','num':'123456','name':'Nine','rule':'pod','hold':1,'opts':[{'id':'home','how':'home','label':'Home delivery','mode':'dm','on':True}]}})
    print('req before check:', s('/api/reqs','POST',{'buyer':'@x','items':[{'id':A['id'],'price':2000}]}).get('error'))
    ad,_=signin(b,'19kabati88@gmail.com'); k=[x for x in ad('/api/admin/paychecks')['list'] if x['shop']=='Nine Shop'][0]['key']; print('admin ok:', ad('/api/admin/paychecks','POST',{'key':k,'ok':True}).get('ok'))
    r1=s('/api/reqs','POST',{'buyer':'@amy','items':[{'id':A['id'],'price':1800}],'opt':'home','deliv':200})['req']
    print('double hold:', s('/api/reqs','POST',{'buyer':'@bob','items':[{'id':A['id'],'price':1800}],'opt':'home','deliv':200}).get('error'))
    print('cancel:', s('/api/reqs/%d/cancel'%r1['sid'],'POST')['status'], '| item back to:', [x['status'] for x in s('/api/feed')['items'] if x['id']==A['id']])
    r2=s('/api/reqs','POST',{'buyer':'@amy','items':[{'id':B['id'],'price':800}],'opt':'home','deliv':200,'podAll':True,'codeMode':'on'})['req']
    bu,bp=signin(b,'amy@x.com')
    print('public view:', bu('/api/req/'+r2['code'])['req']['total'])
    print('pod pay (no code needed):', bu('/api/req/%s/pay'%r2['code'],'POST',{'mpesa':'','ship':{'name':'Amy','phone':'0711','how':'home','area':'Kilimani'}}).get('ok'))
    s('/api/reqs/%d/paid'%r2['sid'],'POST'); oid=s('/api/reqs')['orders'][0]['id']
    s('/api/orders/%d/step'%oid,'POST',{'status':'onway','details':{'type':'rider','name':'Joe','eta':'5pm'}})
    print('buyer code before pod paid:', bu('/api/orders')['orders'][0].get('dc'))
    print('podpay:', bu('/api/orders/%d/podpay'%oid,'POST',{'mpesa':'QWE1234RTY'}).get('ok'), '| podok:', s('/api/orders/%d/podok'%oid,'POST').get('ok'))
    print('buyer code after:', bu('/api/orders')['orders'][0].get('dc'))
    print('seller cannot see code:', 'dc' not in s('/api/reqs')['orders'][0])
    print('buyer cannot confirm paid:', bu('/api/reqs/%d/paid'%r2['sid'],'POST').get('error'))
    r3=s('/api/reqs','POST',{'buyer':'@amy','items':[{'id':A['id'],'price':1800}],'opt':'home','deliv':200})['req']
    bu('/api/req/%s/pay'%r3['code'],'POST',{'mpesa':'TKR4X9AB2C','ship':{'name':'Amy','phone':'0711'}})
    r4=s('/api/reqs','POST',{'buyer':'@cat','items':[{'id':B['id'],'price':800}],'opt':'home','deliv':0}).get('error'); print('sold piece request:', r4)
    print('privacy page:', bp.goto(BASE+'/privacy.html').status)
