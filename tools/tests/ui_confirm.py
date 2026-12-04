from playwright.sync_api import sync_playwright
import json, hmac, hashlib, urllib.request
errs=[]
BASE='http://localhost:8787'
def signin(b, email):
    pg = b.new_page(viewport={'width':390,'height':844}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_timeout(1200)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail',email); c('[data-a=siSend]'); pg.wait_for_timeout(500)
    code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(1500)
    return pg, c
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg,c = signin(b,'seller@x.com')
    c('[data-a=welcomeGo][data-v=seller]'); c('[data-a=shopKind][data-v=online]'); pg.fill('#shn','Mama Closet')
    pg.click('#shc'); pg.keyboard.type('kawangwari',delay=30); pg.wait_for_timeout(300)
    print('fuzzy for kawangwari:', [x.inner_text().split('\n')[0] for x in pg.locator('[data-a=placePick]').all()][:3], '| did you mean:', pg.locator('text="Did you mean:"').count())
    c('[data-a=placePick]')
    pg.fill('#shw','0712 345 678'); pg.fill('#shi','@mama.closet'); c('[data-a=shopOpen]'); pg.wait_for_timeout(1200)
    print('IG card:', pg.locator('text=/Link your Instagram/').count(), '| WA card:', pg.locator('text=/Confirm your WhatsApp/').count())
    pg.screenshot(path='/tmp/cf1.png', full_page=True)
    me=pg.evaluate("fetch('/api/myshop').then(r=>r.json())")['shop']; print('owner sees:', me['igIn'], me['igCode'], me['igState'], me['waCode'], me['key'])
    feed=pg.evaluate("fetch('/api/feed').then(r=>r.json())"); sh=[x for x in feed['shops'] if x['key']==me['key']][0]
    print('public sees: ig=',repr(sh['ig']), 'igCode' in sh, 'waCode' in sh, 'waOk=',sh['waOk'])
    print('invite card:', pg.locator('text=/Tell your Instagram followers/').count())
    pg.goto(BASE+'/?shop='+me['key']); pg.wait_for_timeout(1500); print('guide before confirm:', pg.locator('text=/Know this shop from Instagram/').count()); pg.screenshot(path='/tmp/g1.png', full_page=True)
    pg.goto(BASE); pg.wait_for_timeout(1500); c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]')
    c('[data-a=igReady]'); pg.wait_for_timeout(600); print('after ready:', pg.locator('text=/We’re checking your bio/').count())
    href=pg.get_attribute('a:has-text("Confirm on WhatsApp")','href'); print('wa link:', href)
    # admin
    ad,ac = signin(b,'19kabati88@gmail.com')
    ac('[data-a=welcomeGo][data-v=buyer]'); ac('[data-a=openMode]'); ac('[data-a=setMode][data-v=admin]'); ad.wait_for_timeout(1200)
    print('admin checks:', ad.locator('text=/Look for/').count(), '| learned:', ad.locator('text=/kawangwari/').count())
    ad.screenshot(path='/tmp/cf2.png', full_page=True)
    ac('[data-a=admIg] >> text="Found it ✓"'); ad.wait_for_timeout(800)
    # WhatsApp webhook from Meta (signed)
    body=json.dumps({'entry':[{'changes':[{'value':{'messages':[{'from':'254712345678','text':{'body':'Confirm my Kabati shop: '+me['waCode']}}]}}]}]}).encode()
    sig='sha256='+hmac.new(b'testsecret',body,hashlib.sha256).hexdigest()
    for s_ in [sig,'sha256=bad']:
        req=urllib.request.Request(BASE+'/api/wa/webhook',data=body,headers={'x-hub-signature-256':s_,'content-type':'application/json'})
        try: print('webhook', s_[:12], urllib.request.urlopen(req).status)
        except Exception as e: print('webhook', s_[:12], e)
    print('verify:', urllib.request.urlopen(BASE+'/api/wa/webhook?hub.mode=subscribe&hub.verify_token=tok&hub.challenge=123').read())
    pg.reload(); pg.wait_for_timeout(1800); c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]')
    print('seller after:', pg.locator('text=/is linked/').count(), '| WA card gone:', pg.locator('text=/Confirm your WhatsApp/').count()==0)
    pg.goto(BASE+'/?shop='+me['key']); pg.wait_for_timeout(1500)
    print('guide after:', pg.locator('text=/This is the real @mama.closet/').count()); print('shop page IG:', pg.locator('text=/on Instagram/').count(), '| WA:', pg.locator('text=/Confirmed by Kabati/').count())
    pg.screenshot(path='/tmp/cf3.png', full_page=True)
    # learned spelling used by next seller
    p2,c2=signin(b,'second@x.com'); c2('[data-a=welcomeGo][data-v=seller]'); c2('[data-a=shopKind][data-v=online]')
    p2.click('#shc'); p2.keyboard.type('kawangwari',delay=30); p2.wait_for_timeout(300)
    print('2nd seller kawangwari:', [x.inner_text().replace('\n',' / ') for x in p2.locator('[data-a=placePick]').all()][:2], '| did you mean:', p2.locator('text="Did you mean:"').count())
    print('ERR',errs)
