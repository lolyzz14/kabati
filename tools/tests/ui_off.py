from playwright.sync_api import sync_playwright
errs=[]
BASE='http://localhost:8787'
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':390,'height':844}); ctx.grant_permissions(['notifications'],origin=BASE)
    ctx.add_init_script('''(()=>{let cur=null;const mk=()=>({endpoint:'https://push.example.test/abc',toJSON(){return {endpoint:this.endpoint,keys:{p256dh:'BDummyKeyDummyKeyDummyKeyDummyKeyDummyKeyDummyKeyDummyKeyDummyKeyDummyKeyDummyKeyDummyKeyDummy',auth:'authauthauthauth'}}},unsubscribe(){cur=null;return Promise.resolve(true);}});if(window.PushManager){PushManager.prototype.subscribe=function(){cur=mk();return Promise.resolve(cur);};PushManager.prototype.getSubscription=function(){return Promise.resolve(cur);};}})();''')
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_timeout(1200)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail','off@x.com'); c('[data-a=siSend]'); pg.wait_for_timeout(500)
    code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(1500)
    c('[data-a=welcomeGo][data-v=buyer]'); pg.locator('[data-a=nav][data-v=alerts]').click(); pg.wait_for_timeout(600)
    print('turn on shown:', pg.locator('[data-a=pushEnable]').count())
    c('[data-a=pushEnable]'); pg.wait_for_timeout(2500)
    print('on card + turn off:', pg.locator('text=/Alerts are on for this phone/').count(), pg.locator('[data-a=pushDisable]').count())
    c('[data-a=pushDisable]'); pg.wait_for_timeout(1200)
    print('after off:', pg.locator('text=/Alerts are off for this phone/').count(), pg.locator('[data-a=pushEnable]').count())
    print('subs left:', pg.evaluate("fetch('/api/push/key').then(r=>r.status)"))
    print('ERR',errs)
