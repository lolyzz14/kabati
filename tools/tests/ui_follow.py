from playwright.sync_api import sync_playwright
import json
B = 'http://localhost:3101'
errs = []
STUB = """
(() => {
  const fake = { endpoint: 'https://push.example.com/ui-test', toJSON() { return { endpoint: this.endpoint, keys: { p256dh: 'BOr1n1ZfU2xF8yU5V2l9mJxYwZQk0b3nq6m8c0v8Gm8xJ3o0r2b1Zl3m4n5o6p7q8r9s0t1u2v3w4x5y6z7A8B9C0', auth: 'abcdefghijklmnopqrstuv' } }; }, unsubscribe() { window.__subbed = false; return Promise.resolve(true); } };
  if (window.PushManager) {
    PushManager.prototype.subscribe = function () { window.__subbed = true; return Promise.resolve(fake); };
    PushManager.prototype.getSubscription = function () { return Promise.resolve(window.__subbed ? fake : null); };
  }
})();
"""


def run():
    with sync_playwright() as p:
        b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
        # seller signs in (also makes the shop active and lets us add sample shops as admin)
        sc = b.new_context(viewport={'width': 390, 'height': 844})
        sp = sc.new_page()
        sp.goto(B + '/api/auth/instagram'); sp.wait_for_timeout(2500)
        print('samples:', sp.evaluate("fetch('/api/admin/samples',{method:'POST',headers:{'Content-Type':'application/json'},body:'{\"on\":true}'}).then(r=>r.json())"))
        print('sync:', sp.evaluate("fetch('/api/seller/sync',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}).then(r=>r.json())"))

        ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
        ctx.grant_permissions(['notifications'], origin=B)
        ctx.add_init_script(STUB)
        pg = ctx.new_page()
        pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
        pg.on('console', lambda m: m.type == 'error' and errs.append('CONSOLE ' + m.text))
        pg.on('popup', lambda pp: pp.close())

        def c(sel, n=0):
            pg.locator(sel).nth(n).click(); pg.wait_for_timeout(500)
        pg.goto(B); pg.wait_for_timeout(2000)
        pg.screenshot(path='/tmp/f1.png')
        shop = pg.locator('#card [data-a=follow]').get_attribute('data-v')
        print('card shop:', shop)
        c('#card [data-a=follow]')
        print('sheet:', pg.locator('.sheet').inner_text()[:200].replace('\n', ' | '))
        pg.screenshot(path='/tmp/f2.png')
        c('[data-a=alertsOn]'); pg.wait_for_timeout(800)
        print('toast:', pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None)
        print('card follow button left:', pg.locator('#card [data-a=follow]').count())
        c('[data-a=followingView]'); pg.wait_for_timeout(800)
        pg.screenshot(path='/tmp/f3.png')
        print('following strip:', pg.locator('.chips').nth(1).inner_text() if pg.locator('.chips').count() > 1 else None)
        print('card in following:', pg.locator('#card').get_attribute('aria-label') if pg.locator('#card').count() else 'none')
        handles = pg.evaluate("fetch('/api/feed?following=1&buyer='+encodeURIComponent(JSON.parse(localStorage.kb_device)+':me')).then(r=>r.json()).then(d=>[...new Set(d.items.map(i=>i.shop.username))])")
        print('following feed shops:', handles)
        c('[data-a=openMenu]'); print('menu:', pg.locator('.sheet').inner_text().replace('\n', ' | ')[:200])
        c('[data-a=openAlerts]'); print('alerts sheet:', pg.locator('.sheet').inner_text().replace('\n', ' | ')[:160])
        pg.screenshot(path='/tmp/f4.png')
        c('[data-a=closeAlerts]')
        # shop page
        pg.goto(B + '/#shop/' + shop); pg.wait_for_timeout(1200)
        pg.screenshot(path='/tmp/f5.png', full_page=True)
        print('shop page follow:', pg.locator('main, section').first.inner_text()[:300].replace('\n', ' | '))
        # follow the real (fake-IG) shop as Mum
        c('[data-a=openPeople]'); c('[data-a=openProfiles]'); c('[data-a=peopleNew]'); pg.fill('#npn', 'Mum'); c('[data-a=newSize][data-v="14"]'); c('[data-a=personAdd]'); pg.wait_for_timeout(800)
        print('mum following chip on:', pg.locator('[data-a=followingView]').first.get_attribute('aria-pressed'))
        c('[data-a=followingView]'); pg.wait_for_timeout(700)
        print('mum empty state:', pg.locator('.polaroid').first.inner_text()[:120].replace('\n', ' | ') if pg.locator('.polaroid').count() else None)
        pg.screenshot(path='/tmp/f6.png')
        pg.goto(B + '/#shop/mtumba_queen'); pg.wait_for_timeout(1200)
        c('[data-a=follow]'); pg.wait_for_timeout(600)
        print('subs people:', pg.evaluate("fetch('/api/following?buyer='+encodeURIComponent(JSON.parse(localStorage.kb_device)+':'+JSON.parse(localStorage.kb_who))).then(r=>r.json())"))
        # price drop link from an alert
        pid = pg.evaluate("fetch('/api/feed').then(r=>r.json()).then(d=>d.items[0].id)")
        pg.goto(B + '/?who=me&piece=' + str(pid)); pg.wait_for_timeout(1500)
        print('after alert link, url:', pg.url, '| who:', pg.evaluate('localStorage.kb_who'), '| deck:', pg.locator('.mustard').first.inner_text() if pg.locator('[data-a=clearDeck]').count() else None)
        pg.screenshot(path='/tmp/f7.png')
        # turn off
        c('[data-a=openMenu]'); c('[data-a=openAlerts]'); c('[data-a=alertsOff]'); pg.wait_for_timeout(600)
        print('after off:', pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None)
        ow = pg.evaluate('document.documentElement.scrollWidth')
        print('scrollWidth', ow)

        # seller dashboard shows followers
        sp.goto(B + '/#sell'); sp.wait_for_timeout(2500)
        if sp.locator('[data-a=pfSave]').count():
            sp.locator('[data-a=pfSave]').click(); sp.wait_for_timeout(2000)
        sp.screenshot(path='/tmp/f8.png', full_page=True)
        print('seller followers:', [t for t in sp.locator('.card p').all_inner_texts() if 'follow' in t.lower()][:2])

        # iPhone in Safari (no PushManager)
        ic = b.new_context(viewport={'width': 390, 'height': 844}, is_mobile=True, has_touch=True, user_agent='Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1')
        ic.add_init_script('delete window.PushManager;')
        ip = ic.new_page(); ip.on('pageerror', lambda e: errs.append('IOS ' + str(e)))
        ip.goto(B); ip.wait_for_timeout(1800)
        ip.locator('#card [data-a=follow]').click(); ip.wait_for_timeout(500)
        print('iphone sheet:', ip.locator('.sheet').inner_text()[:160].replace('\n', ' | '))
        ip.screenshot(path='/tmp/f9.png')
        b.close()


run()
print('ERRORS:', errs)
