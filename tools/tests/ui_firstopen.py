# First open (4 Dec 2026): the welcome card over Picks for people who aren't signed in, the space under the pilot line,
# the empty feed before any pieces are live, and the sign-in card (wording per way in, email check and typo hint,
# the code step with tries left, checking itself at 6 digits, keeping a wrong code, Send again, the lock after 5 tries).
# Run against: npx wrangler dev --local --test-scheduled --var DEV_SHOW_CODES:1 --port 8787 (fresh state, pilot gate on).
# Automated browsers skip the welcome card unless localStorage kb_fo_test is '1' (set below).
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
P = F = 0
def ok(c, msg):
    global P, F
    if c: P += 1
    else: F += 1
    print(('PASS ' if c else 'FAIL ') + msg)

def fresh(b, w=390):
    ctx = b.new_context(viewport={'width': w, 'height': 844})
    ctx.add_init_script("try{localStorage.setItem('kb_fo_test','1')}catch(e){}")
    pg = ctx.new_page(); errs = []; pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_timeout(1500)
    return pg, errs
def c(pg, sel, n=0, wait=350): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(wait)
def sheet(pg): return pg.locator('.sheet').inner_text() if pg.locator('.sheet').count() else ''
def ev(pg, code): return pg.evaluate("c=>window.__kb.ev(c)", code)
def devcode(pg): return pg.locator('.sheet').inner_text().split('Test code: ')[1][:6]
def typecode(pg, code): pg.fill('#sicode', ''); pg.type('#sicode', code, delay=20); pg.wait_for_timeout(900)

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    # 1. The welcome card
    pg, errs = fresh(b)
    t = sheet(pg)
    ok('Welcome to Kabat' in t and 'Start browsing' in t and 'Open your shop' in t, 'first open: the welcome card shows over Picks')
    ok('Just browsing? No sign-up needed.' in t and 'Create an account' in t, 'Shop box: browsing needs no account, Create an account link')
    ok('Upload once. Always know what’s sold and what’s left.' in t and 'Orders and payments in one list' in t and 'Shops join with an invite during the pilot.' in t, 'Sell box: the three points and the pilot invite line')
    ok(pg.locator('.ki').count() >= 2, 'the colour dot is on the header and the Welcome heading')
    d = pg.evaluate("[...document.querySelectorAll('.ki')].map(e=>getComputedStyle(e).animationDelay)")
    ok(len(set(d)) <= 2 and all(x.startswith('-') for x in d), 'the dots share one clock (negative delays): %s' % d)
    ok(not pg.evaluate("document.documentElement.scrollWidth>window.innerWidth+1"), 'no sideways scrolling at 390px')
    pg.screenshot(path='/tmp/fo_welcome.png')
    c(pg, '[data-a=foBrowse]')
    ok(pg.locator('.sheet').count() == 0, 'Start browsing closes the card')
    body = pg.inner_text('body')
    ok('Shops are adding their first pieces.' in body and 'Clear filters' not in body, 'empty feed: "Shops are adding their first pieces", no Clear filters')
    gap = pg.evaluate("""(()=>{const p=[...document.querySelectorAll('p')].find(x=>x.innerText.indexOf('Kabati pilot')>=0&&x.innerText.length<80);if(!p)return -1;const w=p.closest('.wrap');const r=w.getBoundingClientRect();let n=w.nextElementSibling;while(n&&!n.getBoundingClientRect().height)n=n.nextElementSibling;return n?Math.round(n.getBoundingClientRect().top-r.bottom):-2;})()""")
    ok(gap >= 12, 'space under the pilot line: %spx' % gap)
    pg.screenshot(path='/tmp/fo_feed.png')
    pg.reload(); pg.wait_for_timeout(1500)
    ok(pg.locator('.sheet').count() == 0, 'the card shows only once per phone')
    ok(not errs, 'no page errors: %s' % errs[:2])

    # 2. Create an account: email check, typo hint, the code step
    pg, errs = fresh(b)
    c(pg, '[data-a=foSign][data-v=buyer]')
    t = sheet(pg)
    ok('Create your Kabat' in t and 'Use Google or your email. No password needed.' in t and pg.locator('.sheet .ki').count() == 1, 'Create account: heading with the dot, plain line')
    ok(pg.locator('#sisend').get_attribute('aria-disabled') == 'true' and 'Send code' in pg.locator('#sisend').inner_text(), 'Send code looks off until the email looks right')
    pg.locator('#sisend').click(force=True); pg.wait_for_timeout(350)
    ok('Type your full email, like name@gmail.com.' in sheet(pg), 'tapping it early explains what to type')
    pg.type('#siemail', 'liz@gmial.com', delay=15); pg.wait_for_timeout(200)
    ok(pg.locator('#sityp').is_visible() and 'liz@gmail.com' in pg.locator('#sityp').inner_text(), 'typo hint: Did you mean liz@gmail.com?')
    ok(not pg.locator('#siemsg').is_visible(), 'the error goes away while typing')
    c(pg, '[data-a=siFix]')
    ok(pg.input_value('#siemail') == 'liz@gmail.com' and pg.locator('#sisend').get_attribute('aria-disabled') == 'false', 'one tap fixes it, and Send code is ready')
    ok(pg.locator('[data-a=foBack]').count() == 1, '‹ Back is there when coming from the welcome card')
    c(pg, '#sisend', wait=900)
    t = sheet(pg)
    ok('Enter your code' in t and 'We sent a 6-digit code to liz@gmail.com. Check your spam folder' in t and 'Create account' in t, 'code step: heading, spam hint, Create account button')
    right = devcode(pg)
    wrong = '111111' if right != '111111' else '222222'
    pg.fill('#sicode', '12'); c(pg, '[data-a=siVerify]')
    ok('Type the 6-digit code from the email.' in sheet(pg), 'fewer than 6 digits: asks for the 6-digit code')
    typecode(pg, wrong)
    ok('That code isn’t right. 4 tries left.' in sheet(pg), 'wrong code checks itself at 6 digits: 4 tries left')
    ok(pg.input_value('#sicode') == wrong and 'rgb(200, 16, 46)' in pg.evaluate("getComputedStyle(document.getElementById('sicode')).borderColor"), 'the wrong code stays, with a red border')
    c(pg, '[data-a=siVerify]', wait=800)
    ok('4 tries left' in sheet(pg), 'tapping again on the same wrong code uses no try')
    pg.locator('#sicode').press('End'); pg.locator('#sicode').press('Backspace'); pg.wait_for_timeout(150)
    ok(not pg.locator('#sicodemsg').is_visible(), 'editing clears the message')
    pg.locator('#sicode').type('9' if wrong[-1] != '9' else '8'); pg.wait_for_timeout(900)
    ok('3 tries left' in sheet(pg), 'a changed code is checked again: 3 tries left')
    c(pg, '[data-a=siResend]', wait=900)
    t = sheet(pg)
    ok('New code sent to liz@gmail.com. It can take a minute to arrive.' in t and pg.input_value('#sicode') == '', 'Send again: green note on the card, empty box')
    right = devcode(pg)
    typecode(pg, right); pg.wait_for_timeout(1500)
    ok(pg.locator('.sheet').count() == 0 and ev(pg, "!!ME.user&&ME.user.email==='liz@gmail.com'&&S.mode==='buyer'"), 'right code signs in by itself, back on Picks as a buyer')
    pg.wait_for_timeout(1500)
    ok(pg.locator('.sheet').count() == 0 and ev(pg, "ME.user.welcome===false"), 'no second welcome after signing in (choice made on the card)')
    ok(not errs, 'no page errors: %s' % errs[:2])

    # 3. Open your shop: sign in, then the pilot invite step
    pg, errs = fresh(b)
    c(pg, '[data-a=foSign][data-v=seller]')
    t = sheet(pg)
    ok('Sign in to open your shop' in t and 'New to Kabati? This makes your account too.' in t and pg.locator('.sheet .ki').count() == 0, 'Open your shop: its own heading (no Kabati, no dot)')
    pg.fill('#siemail', 'njeri@example.com'); c(pg, '#sisend', wait=900)
    ok('Sign in' in pg.locator('[data-a=siVerify]').inner_text(), 'code button says Sign in')
    typecode(pg, devcode(pg)); pg.wait_for_timeout(2500)
    ok(ev(pg, "S.mode==='seller'") and 'small pilot' in pg.inner_text('body'), 'after sign-in: the seller side with the pilot invite step')
    ok(not errs, 'no page errors: %s' % errs[:2])

    # 4. Five wrong codes: locked, Send a new code
    pg, errs = fresh(b)
    c(pg, '[data-a=foSign][data-v=""]')
    ok('Sign in to Kabat' in sheet(pg) and 'No password needed.' in sheet(pg), 'Sign in link: Sign in to Kabati')
    pg.fill('#siemail', 'lock@example.com'); c(pg, '#sisend', wait=900)
    right = devcode(pg)
    for k in range(5):
        w = ('%d' % (k + 1)) * 6
        if w == right: w = '000000'
        typecode(pg, w)
    t = sheet(pg)
    ok('Too many wrong tries.' in t and pg.locator('[data-a=siResend]').count() and 'Send a new code' in pg.locator('[data-a=siResend]').inner_text(), 'after 5 wrong codes: Too many wrong tries, Send a new code')
    ok(pg.locator('#sicode').is_disabled(), 'the code box is off')
    c(pg, '[data-a=siResend]', wait=900)
    ok(not pg.locator('#sicode').is_disabled() and 'New code sent' in sheet(pg), 'a new code opens the box again')
    typecode(pg, devcode(pg)); pg.wait_for_timeout(2000)
    ok(ev(pg, "!!ME.user"), 'and signs in')
    pg.wait_for_timeout(800)
    ok('Welcome to Kabat' in sheet(pg) and 'What would you like to do first?' in sheet(pg), 'a new account via plain Sign in still gets the signed-in welcome')
    ok(not errs, 'no page errors: %s' % errs[:2])

    # 5. Links skip the card; older tests (no kb_fo_test) skip it too
    ctx = b.new_context(viewport={'width': 390, 'height': 844}); pg = ctx.new_page(); pg.goto(BASE); pg.wait_for_timeout(1300)
    ok(pg.locator('.sheet').count() == 0, 'automated browsers without kb_fo_test skip the card')
    ctx = b.new_context(viewport={'width': 390, 'height': 844}); ctx.add_init_script("try{localStorage.setItem('kb_fo_test','1')}catch(e){}")
    pg = ctx.new_page(); pg.goto(BASE + '/?pilot=abcdefgh'); pg.wait_for_timeout(1500)
    ok('Welcome to Kabat' not in sheet(pg) or 'Start browsing' not in sheet(pg), 'an invite link opens without the welcome card')
    for w in (360, 375):
        pg, errs = fresh(b, w)
        ok(pg.locator('.sheet').count() and not pg.evaluate("document.documentElement.scrollWidth>window.innerWidth+1") and pg.evaluate("(()=>{const s=document.querySelector('.sheet');return s.scrollHeight<=s.clientHeight+2})()"), '%dpx: the card fits without scrolling sideways or inside' % w)
    print('%d/%d passed' % (P, P + F))
