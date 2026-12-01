from playwright.sync_api import sync_playwright
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(350)
    def toast(): return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    st=lambda: pg.evaluate("Object.values(localStorage).map(JSON.parse)[0]")
    rep_id=list(st()['soldReps'].keys())[0]; print('seeded on', rep_id)
    total=pg.locator('text=/piece 1 of/').inner_text(); print(total)
    # report the seeded piece as buyer: jump to it via all picks
    c('[data-a=allPicks]'); rows=pg.locator('[data-a=pickJump]').all_inner_texts()
    pg.evaluate("1"); c('.sheetx')
    # find index of seeded item in feed
    for k in range(25):
        c('[data-a=toggleDetails]') if pg.locator('[data-a=reportSold]').count()==0 else None
        cid=pg.evaluate("document.querySelector('[data-a=watchOn]')?document.querySelector('[data-a=watchOn]').dataset.v:(document.querySelector('[data-a=watchOff]')||{dataset:{}}).dataset.v")
        if str(cid)==str(rep_id): break
        c('[data-a=next]')
    print('on seeded piece:', str(cid)==str(rep_id))
    c('[data-a=reportSold]'); print('sheet:', pg.locator('text=Is this piece already sold?').count())
    c('[data-a=srSend]'); print('no reason:', toast())
    c('[data-a=srWhy]', 2); pg.screenshot(path='/tmp/sr1.png'); c('[data-a=srSend]'); print('sent:', toast())
    print('after 2 reports:', pg.locator('text=/piece 1 of/').inner_text() if pg.locator('text=/piece 1 of/').count() else pg.locator('text=/ of /').first.inner_text())
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]')
    print('urgent card:', pg.locator('text=Is this still available?').count(), '| hidden note:', pg.locator('text=Hidden from Picks until you answer').count())
    pg.screenshot(path='/tmp/sr2.png')
    c('[data-a=srAnswer]'); print(toast())
    print('ERR', errs)
