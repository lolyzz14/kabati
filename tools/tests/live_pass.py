# Read-only pass over the LIVE site, signed out (no sign-in, nothing written). Run from the repo root.
# Covers what each stage shows without signing in: shop page + report, sign-in sheet and Join (buyers),
# rider link errors, offline bar, Help, phone sizes, and speed (slow/fast 3G, 4x slower processor).
import os, time
from playwright.sync_api import sync_playwright
L = 'https://kabati.19kabati88.workers.dev'
res = []
def ok(c, m): res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + m)
PROXY = {'server': os.environ.get('HTTPS_PROXY') or os.environ.get('https_proxy')}
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'], proxy=PROXY)
    errs = []
    def page(w=375):
        ctx = b.new_context(viewport={'width': w, 'height': 800}, user_agent='Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131 Mobile Safari/537.36')
        pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e))); return ctx, pg
    ctx, pg = page()
    pg.goto(L); pg.wait_for_timeout(3000)
    feed = pg.evaluate("fetch('/api/feed').then(r=>r.json())")
    ok(isinstance(feed.get('shops'), list), 'feed answers: %d shops, %d pieces live' % (len(feed['shops']), len(feed['items'])))
    t = pg.locator('body').inner_text()
    ok('Kabati pilot' in t, 'Picks: pilot notice shows')
    # Stage 1-2/5: a real shop page, and Report this shop asks to sign in
    if feed['shops']:
        key = feed['shops'][0]['key']
        pg.goto(L + '/?shop=' + key); pg.wait_for_timeout(3500)
        st = pg.locator('body').inner_text()
        ok(feed['shops'][0].get('name', key)[:6].lower() in st.lower() or key[:6] in st.lower(), 'shop page opens from its link (' + key + ')')
        ok(pg.evaluate("document.documentElement.scrollWidth") <= 375, 'shop page fits 375px')
        r = pg.locator('[data-a=reportShop]')
        ok(r.count() == 1, 'shop page: "Report this shop" is there')
        if r.count():
            r.first.scroll_into_view_if_needed(); r.first.click(); pg.wait_for_timeout(700)
            ok(pg.locator('#siemail').count() + pg.locator('text=/Continue with Google/').count() > 0, 'Report this shop (signed out) opens sign-in')
            pg.goto(L); pg.wait_for_timeout(2500)
    # Sign-in sheet: Google, pilot note, Join for buyers (not submitted)
    pg.locator('[data-a=openMode]').first.click(); pg.wait_for_timeout(400)
    pg.locator('[data-a=signInOpen]').first.click(); pg.wait_for_timeout(700)
    sh = pg.locator('.sheet').inner_text() if pg.locator('.sheet').count() else ''
    ok('Google' in sh, 'sign-in sheet shows Google sign-in')
    ok('Access blocked' in sh or pg.locator('[data-a=pjOpen]').count() == 0, 'sign-in sheet: pilot note while Google is unpublished (or none once published)')
    if pg.locator('[data-a=pjOpen]').count():
        pg.locator('[data-a=pjOpen]').first.click(); pg.wait_for_timeout(600)
        jt = pg.locator('.sheet').inner_text()
        ok('Join the Kabati pilot' in jt and jt.find('For buyers') < jt.find('For shops'), 'Join (buyer): opens, buyer block first')
        ok(pg.evaluate("document.documentElement.scrollWidth") <= 375, 'Join fits 375px')
    # Help page
    pg.goto(L); pg.wait_for_timeout(2500)
    pg.locator('[data-a=openMode]').first.click(); pg.wait_for_timeout(400)
    h = pg.locator('[data-a=helpOpen]')
    if h.count():
        h.first.click(); pg.wait_for_timeout(700)
        ht = pg.locator('body').inner_text()
        ok('Why Kabati?' in ht and 'What is Kabati?' in ht, 'Help opens with the new questions')
    else: ok(False, 'Help button in the ⋯ menu')
    # Stage 7a: offline bar
    pg.goto(L); pg.wait_for_timeout(2500)
    ctx.set_offline(True); pg.evaluate("window.dispatchEvent(new Event('offline'))"); pg.wait_for_timeout(600)
    ok(pg.locator('#kboff').count() == 1 and pg.locator('#kboff').is_visible(), 'offline: dark "no connection" bar shows')
    ctx.set_offline(False); pg.evaluate("window.dispatchEvent(new Event('online'))"); pg.wait_for_timeout(800)
    ok(pg.locator('#kboff').count() == 0 or not pg.locator('#kboff').is_visible(), 'back online: bar goes')
    ctx.close()
    # Stage 6d: rider page with a wrong link, and offline
    ctx, pg = page()
    pg.goto(L + '/r/AAAAAAAAAAAAAAAA'); pg.wait_for_timeout(2500)
    rt = pg.locator('body').inner_text()
    ok(len(rt.strip()) > 10 and 'undefined' not in rt and 'Failed to fetch' not in rt, 'rider page, wrong link: plain message: ' + rt.strip().replace('\n', ' ')[:90])
    ctx.close()
    # phone sizes for Picks and Sell
    for w in (360, 375, 390):
        ctx, pg = page(w); pg.goto(L); pg.wait_for_timeout(2500)
        a = pg.evaluate("document.documentElement.scrollWidth") <= w
        pg.locator('[data-a=openMode]').first.click(); pg.wait_for_timeout(300)
        s = pg.locator('[data-a=setMode][data-v=seller]')
        if s.count(): s.first.click(); pg.wait_for_timeout(600)
        ok(a and pg.evaluate("document.documentElement.scrollWidth") <= w, '%dpx: Picks and Sell fit' % w)
        ctx.close()
    # Stage 7a speed, same settings as the 7a measurement (note: goes through this workspace's proxy, so a bit slower)
    for name, down, lat in (('slow 3G', 50000, 400), ('fast 3G', 180000, 150)):
        ctx, pg = page(); cdp = ctx.new_cdp_session(pg)
        cdp.send('Network.enable'); cdp.send('Network.emulateNetworkConditions', {'offline': False, 'latency': lat, 'downloadThroughput': down, 'uploadThroughput': down // 2})
        cdp.send('Emulation.setCPUThrottlingRate', {'rate': 4})
        t0 = time.time(); pg.goto(L, wait_until='commit'); pg.wait_for_selector('[data-a=openMode]', state='attached', timeout=90000); first = time.time() - t0
        pg.wait_for_timeout(4000)
        t0 = time.time(); pg.reload(wait_until='commit'); pg.wait_for_selector('[data-a=openMode]', state='attached', timeout=90000); again = time.time() - t0
        ok(first < 12, '%s: first open %.1f s, reopen %.1f s (7a: %s)' % (name, first, again, '4.2 / 0.8' if name == 'slow 3G' else '1.7 / 0.5'))
        ctx.close()
    ok(not errs, 'no page errors on the live site %s' % errs[:3])
    b.close()
print('\n%d/%d passed' % (sum(res), len(res)))
