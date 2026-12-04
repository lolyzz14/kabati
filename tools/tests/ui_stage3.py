from playwright.sync_api import sync_playwright
import json, subprocess, time, os, urllib.request
errs=[]
BASE='http://localhost:8787'
ph=json.load(open('/tmp/pt/phone.json'))
def d1(sql):
    r=subprocess.run(['npx','wrangler','d1','execute','kabati','--local','--json','--command',sql],cwd='/home/claude/kabati-cf',capture_output=True,text=True)
    try: return json.loads(r.stdout)[0]['results']
    except Exception: print('D1 ERR', r.stdout[-300:], r.stderr[-300:]); return []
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
    sp,sc,sapi=signin(b,'seller3@x.com'); sc('[data-a=welcomeGo][data-v=seller]'); sc('[data-a=shopKind][data-v=online]'); sp.fill('#shn','Stage Three'); sp.click('#shc'); sp.keyboard.type('juja',delay=30); sp.wait_for_timeout(250); sc('[data-a=placePick]'); sc('[data-a=shopOpen]'); sp.wait_for_timeout(1200)
    A=sapi('/api/items','POST',{'name':'Silk blouse','price':1000,'cat':'top','size':10,'cond':'Like new'})['item']; B=sapi('/api/items','POST',{'name':'Denim skirt','price':900,'cat':'skirt','size':12,'cond':'Good'})['item']
    key=sapi('/api/myshop')['shop']['key']
    bp,bc,bapi=signin(b,'buyer3@x.com'); bc('[data-a=welcomeGo][data-v=buyer]'); bp.wait_for_timeout(800)
    # UI: follow the shop from its page
    bp.goto(BASE+'/?shop='+key); bp.wait_for_timeout(1800); bp.locator('[data-a=follow]').first.click(); bp.wait_for_timeout(1500)
    print('follow synced:', bapi('/api/buyer')['followed'])
    # set size 10 via the app's state, save A (want), price alert on A, too pricey on B
    bp.evaluate("()=>{}")
    r=bapi('/api/buyer/react','POST',{'id':A['id'],'kind':'want'}); r=bapi('/api/buyer/react','POST',{'id':B['id'],'kind':'price','offer':700}); r=bapi('/api/buyer/watch','POST',{'id':A['id'],'at':0})
    print('prefs put:', bapi('/api/buyer/prefs','PUT',{'size':10,'searches':[{'id':'s1','label':'Skirts · under KSh 900','on':True,'crit':{'cat':'skirt','maxPrice':900}}],'mute':{},'quiet':False})['status'])
    print('buyer state:', {k:v for k,v in bapi('/api/buyer').items() if k!='status'})
    uid=d1("SELECT id FROM users WHERE email='buyer3@x.com'")[0]['id']
    d1(f"INSERT INTO push_subs (endpoint,user_id,p256dh,auth,created_at) VALUES ('http://127.0.0.1:8799/phone1','{uid}','{ph['p256dh']}','{ph['auth']}',1)")
    # price drops
    print('drop 1:', sapi('/api/items/%d'%A['id'],'PATCH',{'price':800})['status'])
    print('drop 2 (too soon):', sapi('/api/items/%d'%A['id'],'PATCH',{'price':700}))
    print('raise ok:', sapi('/api/items/%d'%A['id'],'PATCH',{'price':850})['status'])
    print('B to 650 (under offer 700):', sapi('/api/items/%d'%B['id'],'PATCH',{'price':650})['status'])
    sapi('/api/items/%d'%A['id'],'PATCH',{'status':'hold'}); sapi('/api/items/%d'%A['id'],'PATCH',{'status':'live'})
    C=sapi('/api/items','POST',{'name':'Pleated skirt','price':800,'cat':'skirt','size':10,'cond':'Like new'})['item']
    D=sapi('/api/items','POST',{'name':'Big coat','price':800,'cat':'outer','size':16,'cond':'Like new'})['item']
    time.sleep(2)
    n=bapi('/api/notes'); print('notes:', n['unread']); [print('  -',x['type'],x['t']) for x in n['list']]
    # seller counts
    it={x['name']:x for x in sapi('/api/myshop')['items']}; print('seller sees:', {k:(v.get('wants'),v.get('pricey'),v.get('offer'),v.get('watching')) for k,v in it.items()}, 'followers', sapi('/api/myshop')['shop']['followers'])
    # 7pm round-up
    urllib.request.urlopen(BASE+'/__scheduled?cron=0+16+*+*+*').read(); time.sleep(2)
    # app alerts tab
    bp.goto(BASE); bp.wait_for_timeout(2500)
    print('tab badge:', bp.locator('[data-a=nav][data-v=alerts]').inner_text().replace('\n',' '))
    bp.locator('[data-a=nav][data-v=alerts]').click(); bp.wait_for_timeout(2500)
    print('alerts list has price drop:', bp.locator('text=/Price drop: Silk blouse/').count(), '| view buttons:', bp.locator('[data-a=viewItem]').count(), '| push card:', bp.locator('text=/Get alerts on your phone|Alerts are on/').count())
    bp.screenshot(path='/tmp/s3a.png', full_page=True)
    print('after open, unread:', bapi('/api/notes')['unread'])
    print('ERR',errs)
