# Read-only check of the LIVE site (no sign-in, no data written). Run from the repo root after a push has deployed.
# Compares the live app page with public/index.html, checks key pages, and the signed-out screens at 360/375/390 px.
from playwright.sync_api import sync_playwright
import urllib.request,os
UA={'User-Agent':'Mozilla/5.0 (Linux; Android 14) Chrome/131 Mobile'}
get=lambda u:urllib.request.urlopen(urllib.request.Request(u,headers=UA))
L='https://kabati.co.ke'
res=[]
def ok(c,m): res.append(bool(c)); print(('PASS ' if c else 'FAIL ')+m)
local=open('public/index.html',encoding='utf-8').read()
live=get(L+'/').read().decode('utf-8')
strip=lambda s:__import__('re').sub(r'<script[^>]*cloudflareinsights[^<]*</script>\s*','',__import__('re').sub(r"Built [0-9]{2} [A-Za-z]{3} [0-9:]{5}","",s))  # Cloudflare Web Analytics adds its beacon
ok(strip(live)==strip(local), 'live app page is the latest build (%d vs %d bytes)'%(len(live),len(local)))
more=get(L+'/app-more.js').read().decode('utf-8')  # seller/admin screens load a moment later (since 7c)
for k in ['Kabati: your Instagram shop, organised','Shop by size on Kabati: https://','Your shop this week','I already sell on Instagram. Why Kabati?','📌 Put your Kabati link in your Instagram bio','Sellers’ weekly round-up','Shops are adding their first pieces.','Just browsing? No sign-up needed.','That code isn’t right. ']:
    ok(k in live+more, 'live has: '+k)
for path,want in [('/privacy.html','Privacy'),('/sw.js','fetch'),('/manifest.webmanifest','Kabati'),('/r/AAAAAAAAAAAAAAAA','')]:
    try:
        r=get(L+path);b=r.read().decode('utf-8','ignore');ok(r.status==200 and want in b, path+' loads')
    except Exception as e: ok(False, path+' '+str(e))
with sync_playwright() as p:
    b=p.chromium.launch(executable_path='/usr/bin/google-chrome',args=['--no-sandbox'],proxy={'server':os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy')})
    for w in (360,375,390):
        pg=b.new_page(viewport={'width':w,'height':800});errs=[]
        pg.on('pageerror',lambda e:errs.append(str(e)))
        pg.on('console',lambda m:errs.append(m.text) if m.type=='error' else None)
        pg.goto(L);pg.wait_for_timeout(3000)
        me=pg.evaluate("fetch('/api/me').then(r=>r.json())")
        ok('user' in me and not me['user'], '%dpx: /api/me answers (signed out)'%w)
        ok(pg.evaluate("document.documentElement.scrollWidth")<=w, '%dpx: Picks fits, no sideways scroll'%w)
        pg.locator('[data-a=openMode]').first.click();pg.wait_for_timeout(400)
        sel=pg.locator('[data-a=setMode][data-v=seller]')
        if sel.count(): sel.first.click()
        else: pg.evaluate("()=>{document.querySelector('[data-a=closeSheet]')&&document.querySelector('[data-a=closeSheet]').click()}")
        pg.wait_for_timeout(800)
        t=pg.locator('main').first.inner_text() if pg.locator('main').count() else ''
        if w==375: pg.screenshot(path='/tmp/live_sell.png')
        ok('Your stock and orders in one place' in t, '%dpx: Sell page shows the 3 points'%w)
        ok(pg.evaluate("document.documentElement.scrollWidth")<=w, '%dpx: Sell page fits'%w)
        pg2=b.new_page(viewport={'width':w,'height':800});pg2.on('pageerror',lambda e:errs.append(str(e)))
        pg2.goto(L+'/?pilot=zzzzzzzz');pg2.wait_for_timeout(2500)
        ok(pg2.locator('.sheet').count()>0 and 'invite' in pg2.locator('.sheet').inner_text().lower(), '%dpx: unknown invite link gives a plain message'%w)
        ok(not [e for e in errs if 'invite' not in e.lower() and '404' not in e and 'TUNNEL_CONNECTION' not in e], '%dpx: no page errors %s'%(w,errs[:3]))
    b.close()
print('\n%d/%d passed'%(sum(res),len(res)))
