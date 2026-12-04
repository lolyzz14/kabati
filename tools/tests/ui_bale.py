from playwright.sync_api import sync_playwright
import json
errs=[]
BASE='http://localhost:8787'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width':390,'height':844}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_timeout(1200)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    def api(path, method='GET', body=None): return pg.evaluate("([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(r=>r.json())",[path,method,body])
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail','bale@x.com'); c('[data-a=siSend]'); pg.wait_for_timeout(500)
    code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(1500)
    c('[data-a=welcomeGo][data-v=seller]'); c('[data-a=shopKind][data-v=online]'); pg.fill('#shn','Bale Shop'); pg.click('#shc'); pg.keyboard.type('juja',delay=30); pg.wait_for_timeout(250); c('[data-a=placePick]'); c('[data-a=shopOpen]'); pg.wait_for_timeout(1300)
    print('home empty card:', pg.locator('text=/Track your bales/').count())
    c('[data-a=baleNew]'); pg.fill('#bc','3000'); pg.fill('#bx','500'); pg.fill('#bt','Ladies tops'); c('[data-a=baleGrade][data-v="Grade A"]'); pg.fill('#bs','Mama Njeri'); pg.fill('#bp','20')
    c('[data-a=baleSave]'); pg.wait_for_timeout(900); print('after open:', pg.locator('text=/Bale opened/').count())
    # pieces from this bale
    ids=[]
    for i,(nm,pr,cat,sz) in enumerate([('Silk blouse',600,'top','M'),('Crop top',400,'top','S'),('Linen shirt',500,'top','M'),('Knit vest',450,'knit','L'),('Tank',300,'top','M')]):
        d=api('/api/items','POST',{'name':nm,'price':pr,'cat':cat,'size':sz,'cond':'Like new'}); ids.append(d['item']['id']); print(' item bale:', d['item']['bale'], end=';')
    print()
    api('/api/items/%d'%ids[0],'PATCH',{'status':'sold'}); api('/api/items/%d'%ids[1],'PATCH',{'price':300}); api('/api/items/%d'%ids[1],'PATCH',{'status':'sold'}); api('/api/items/%d'%ids[2],'PATCH',{'status':'sold','off':True})
    d=api('/api/bales'); st=d['bales'][0]['stats']; print('stats:', json.dumps(st))
    # second bale for comparison (Grade B), make bale 1 current again
    api('/api/bales','POST',{'cost':2000,'grade':'Grade B','supplier':'Otieno','type':'Ladies tops'})
    d=api('/api/items','POST',{'name':'Polo','price':2500,'cat':'top','size':'M','cond':'Good'}); api('/api/items/%d'%d['item']['id'],'PATCH',{'status':'sold'})
    pg.reload(); pg.wait_for_timeout(1800); c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); pg.wait_for_timeout(800)
    print('home card:', pg.locator('button:has-text("Current bale")').inner_text().replace('\n',' | ')[:200])
    c('[data-a=balesOpen]'); pg.wait_for_timeout(800); pg.screenshot(path='/tmp/bl1.png', full_page=True)
    c('[data-a=baleView]', 1); pg.wait_for_timeout(400); pg.screenshot(path='/tmp/bl2.png', full_page=True)
    print('compare:', pg.locator('text="Bale vs bale"').count(), pg.locator('text=/By supplier/').count())
    print('ERR',errs)
