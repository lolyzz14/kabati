# Stage 7b UI test (phone size): Join the pilot from an invite link, sign-in note, open-shop gate,
# Send feedback, pilot notice, Admin → Pilot. Run after api_pilot.py or on a fresh state.
# Run against: npx wrangler dev --local --test-scheduled --var DEV_SHOW_CODES:1 --port 8787
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
res = []
def ok(c, msg): res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + msg)
FETCH = "([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json().catch(()=>({})))}))"
PHONE = dict(viewport={'width': 360, 'height': 740}, device_scale_factor=2, is_mobile=True, has_touch=True)
errors = []

def page(b):
    ctx = b.new_context(**PHONE); pg = ctx.new_page()
    pg.on('pageerror', lambda e: errors.append(str(e)))
    return pg
def signin(pg, email):
    r = pg.evaluate(FETCH, ['/api/auth/email/start', 'POST', {'email': email}])
    pg.evaluate(FETCH, ['/api/auth/email/verify', 'POST', {'email': email, 'code': r['devCode']}])
    pg.evaluate(FETCH, ['/api/me/welcomed', 'POST', None])
def wide(pg): return pg.evaluate('document.documentElement.scrollWidth') > 362
def c(pg, sel): pg.locator(sel).first.click(); pg.wait_for_timeout(400)
def txt(pg): return pg.locator('body').inner_text()

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ad = page(b); ad.goto(BASE); ad.wait_for_timeout(700); signin(ad, '19kabati88@gmail.com')
    ad.evaluate(FETCH, ['/api/admin/pilot', 'POST', {'do': 'settings', 'settings': {'gate': True, 'listMode': True, 'notice': True, 'waGroup': 'https://chat.whatsapp.com/AbCdEfGhIj1234'}}])
    inv = ad.evaluate(FETCH, ['/api/admin/pilot', 'POST', {'do': 'invite', 'name': 'Njeri Wambui'}])
    inv2 = ad.evaluate(FETCH, ['/api/admin/pilot', 'POST', {'do': 'invite', 'name': 'Typed Code'}])

    # ---------- 1. invite link, signed out → Join sheet
    s = page(b); s.goto(BASE + '/?pilot=' + inv['code']); s.wait_for_timeout(1500)
    t = txt(s)
    ok('Hi Njeri! Join the Kabati pilot' in t, 'invite link opens Join, greeting the seller')
    ok('pilot=' not in s.url, 'code removed from the address bar')
    ok(s.locator('[data-pl=jname]').input_value() == 'Njeri Wambui', 'name filled in from the invite')
    ok(not wide(s), 'Join sheet fits 360px')
    s.fill('[data-pl=jemail]', 'njeri.w@gmail.com'); c(s, '[data-a=pjSend]'); s.wait_for_timeout(600)
    t = txt(s)
    ok('You’re on the list' in t and 'Kabati will add' in t and 'njeri.w@gmail.com' in t, 'joined: told Kabati will add their Gmail')
    c(s, '[data-a=closeSheet]')
    ok('Kabati pilot – things may change' in txt(s), 'pilot notice on Picks')

    # ---------- 2. after being added, they sign in on the same phone: the invite is claimed by itself
    signin(s, 'njeri.w@gmail.com'); s.goto(BASE); s.wait_for_timeout(2000)
    ok(s.evaluate(FETCH, ['/api/me', 'GET', None])['pilot']['canOpen'], 'signed in later: invite claimed, can open a shop')
    s.evaluate("()=>{window.__kb.S().mode='seller';window.__kb.render();}"); s.wait_for_timeout(500)
    ok('Open your shop' in txt(s) and 'small pilot' not in txt(s), 'Sell shows the open-shop steps')

    # ---------- 3. sign-in note + buyer join
    g = page(b); g.goto(BASE); g.wait_for_timeout(1000)
    g.evaluate("()=>{window.__kb.S().sheet='signin';window.__kb.render();}"); g.wait_for_timeout(300)
    ok('Access blocked' in txt(g), 'sign-in sheet explains “Access blocked” while the Google list is needed')
    c(g, '[data-a=pjOpen]')
    ok('Leave your Gmail' in txt(g), 'buyer Join sheet opens from the sign-in sheet')
    g.fill('[data-pl=jemail]', 'buyer.ui@gmail.com'); c(g, '[data-a=pjSend]'); g.wait_for_timeout(500)
    ok('Thanks! You’re on the list' in txt(g), 'buyer joined')

    # ---------- 4. open-shop gate for someone without an invite, then typing the code
    u = page(b); u.goto(BASE); u.wait_for_timeout(700); signin(u, 'nocode@gmail.com'); u.goto(BASE); u.wait_for_timeout(1500)
    u.evaluate("()=>{window.__kb.S().mode='seller';window.__kb.render();}"); u.wait_for_timeout(600)
    t = txt(u)
    ok('Kabati is in a small pilot' in t and 'Have an invite?' in t, 'no invite: Sell shows the pilot note instead of the shop form')
    ok(not wide(u), 'gate screen fits 360px')
    u.fill('[data-pl=gcode]', BASE + '/?pilot=' + inv2['code']); c(u, '[data-a=pgClaim]'); u.wait_for_timeout(800)
    ok('Open your shop' in txt(u), 'pasting the invite link unlocks the open-shop steps')

    # ---------- 5. Send feedback (⋯ menu) with the WhatsApp group
    u.evaluate("()=>{window.__kb.S().mode='buyer';window.__kb.render();}")
    c(u, '[data-a=openMode]')
    ok(u.locator('[data-a=fbOpen]').count() >= 1, '⋯ menu has Send feedback')
    c(u, '.sheet [data-a=fbOpen]')
    u.fill('[data-pl=fb]', 'Photos load fast on my phone'); c(u, '[data-a=fbSend]'); u.wait_for_timeout(600)
    t = txt(u)
    ok('Thank you' in t and 'Join the pilot WhatsApp group' in t, 'feedback sent; group link shown')

    # ---------- 6. Admin → Pilot (opened from the 7pm notification link)
    ad.goto(BASE + '/?admin=pilot'); ad.wait_for_timeout(2000)
    t = txt(ad)
    ok('Pilot' in t and 'Shops ·' in t and 'Invites' in t, 'the summary link opens Admin → Pilot')
    ok(not wide(ad), 'Admin → Pilot fits 360px')
    c(ad, '[data-a=plaTab][data-v=invites]')
    ok('Not opened yet' in txt(ad) or 'Joined as' in txt(ad) or 'Shop open' in txt(ad), 'invites list with status')
    ad.fill('[data-pl=iname]', 'Halima Yusuf'); c(ad, '[data-a=plaInvite]'); ad.wait_for_timeout(600)
    t = txt(ad)
    ok('Invite for Halima Yusuf' in t and 'Hi Halima!' in t and '/?pilot=' in t and 'Use the Gmail' in t, 'new invite shows the message to send')
    ok(ad.locator('a:has-text("Send on WhatsApp")').get_attribute('href').startswith('https://wa.me/?text='), 'Send on WhatsApp opens WhatsApp with the message')
    c(ad, '[data-a=plaTab][data-v=gmails]')
    t = txt(ad)
    ok('buyer.ui@gmail.com' in t and 'Copy all' in t and 'of 100' in t, 'Gmails tab lists people to add, with Copy all and the 100 count')
    c(ad, '[data-a=plaAddedAll]')
    ok('No new Gmails waiting' in txt(ad), 'Mark all as added empties the list')
    c(ad, '[data-a=plaTab][data-v=fb]')
    ok('Photos load fast' in txt(ad), 'feedback tab shows the message')
    c(ad, '[data-a=plaTab][data-v=set]')
    ad.locator('[data-pl=sNotice]').uncheck(); c(ad, '[data-a=plaSave]')
    ok(ad.evaluate(FETCH, ['/api/me', 'GET', None])['pilot']['notice'] is False, 'settings: notice turned off')
    c(ad, '[data-a=plaSummary]')
    ok('7pm summary' in txt(ad), 'Make summary now shows it at the top')
    c(ad, '[data-a=plaTab][data-v=shops]')
    ok('Add payment details' in txt(ad) or 'Selling' in txt(ad) or 'No shops yet' in txt(ad), 'shops tab renders')
    ad.evaluate(FETCH, ['/api/admin/pilot', 'POST', {'do': 'settings', 'settings': {'notice': True}}])
    ok(not errors, 'no page errors' + (': ' + '; '.join(errors[:3]) if errors else ''))
    b.close()

print(f'\n{sum(res)}/{len(res)} passed')
