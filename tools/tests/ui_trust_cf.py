# Stage 5 screens against the data left by api_trust.py (run that first, same wrangler state).
from playwright.sync_api import sync_playwright
BASE='http://localhost:8787'; errs=[]
def signin(b, email):
    pg = b.new_context(viewport={'width':390,'height':844},device_scale_factor=2).new_page(); pg.on('pageerror', lambda e: errs.append(email+' '+str(e)))
    pg.goto(BASE); pg.wait_for_timeout(900)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail', email); c('[data-a=siSend]'); pg.wait_for_timeout(400)
    code = pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode', code); pg.wait_for_timeout(300); pg.wait_for_timeout(1800)
    pg.evaluate("fetch('/api/me/welcomed',{method:'POST'})"); pg.reload(); pg.wait_for_timeout(1800)
    if pg.locator('.sheetx').count(): pg.locator('.sheetx').first.click(); pg.wait_for_timeout(400)
    return pg, c
def toast(pg): return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    # seller 2: home shows the sold report card and "Listings up to date"
    pg,c=signin(b,'s2@x.com'); c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); pg.wait_for_timeout(1500)
    print('listings card:', pg.locator('text=Listings up to date').count(), '| complaints chip:', pg.locator('[data-a=sNav][data-v=issues]').count())
    pg.screenshot(path='/tmp/t_s2home.png', full_page=True)
    c('[data-a=sNav][data-v=issues]'); pg.wait_for_timeout(800); print('s2 complaints page:', pg.locator('text=Complaint from').count(), '| demo links visible:', pg.locator('[data-a=demoBuyer]:visible').count())
    pg.screenshot(path='/tmp/t_s2issues.png', full_page=True)
    # buyer 2: orders show the upheld case and the Kabati-review case
    pg,c=signin(b,'b2@x.com'); pg.goto(BASE+'/?orders=1'); pg.wait_for_timeout(2000)
    print('buyer complaint boxes:', pg.locator('text=/Complaint:/').count()); pg.screenshot(path='/tmp/t_b2orders.png', full_page=True)
    # buyer 2 opens a complaint via the sheet on a new order? (covered by API) -> open the "Already sold?" sheet from Picks
    pg.goto(BASE); pg.wait_for_timeout(1500)
    if pg.locator('[data-a=reportSold]').count():
        c('[data-a=reportSold]'); print('sold sheet:', pg.locator('text=Is this piece already sold?').count())
        c('[data-a=srWhy]'); c('[data-a=srSend]'); print('sold toast:', toast(pg))
    # admin
    pg,c=signin(b,'19kabati88@gmail.com'); c('[data-a=openMode]'); c('[data-a=setMode][data-v=admin]'); pg.wait_for_timeout(800)
    c('[data-a=aView][data-v=cases]'); pg.wait_for_timeout(1500); print('admin cases:', pg.locator('text=Needs your decision').count(), pg.locator('[data-a=aDecide]').count(), 'buttons')
    pg.screenshot(path='/tmp/t_acases.png', full_page=True)
    c('[data-a=aView][data-v=ring]'); pg.wait_for_timeout(1500); print('admin ring:', pg.locator('text=ring_a').count()>0)
    pg.screenshot(path='/tmp/t_aring.png', full_page=True)
    c('[data-a=aView][data-v=later]'); pg.wait_for_timeout(1200)
    if pg.locator('[data-in=laterDraft]').count():
        pg.fill('[data-in=laterDraft]','Test idea'); pg.wait_for_timeout(200); c('[data-a=laterAdd]'); pg.wait_for_timeout(800); print('later toast:', toast(pg))
        pg.reload(); pg.wait_for_timeout(1500); c('[data-a=openMode]'); c('[data-a=setMode][data-v=admin]'); c('[data-a=aView][data-v=later]'); pg.wait_for_timeout(1500); print('later kept after reload:', pg.locator('text=Test idea').count())
    print('ERRORS', errs)
