from playwright.sync_api import sync_playwright
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append('CONSOLE ' + m.text))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)

    def c(sel, n=0):
        pg.locator(sel).nth(n).click(); pg.wait_for_timeout(300)

    def toast():
        return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('[data-a=stockAdd]')
    pg.set_input_files('#svp', '/tmp/vlong.mp4'); pg.wait_for_timeout(1500)
    print('too long:', toast())
    pg.set_input_files('#svp', '/tmp/vpiece.mp4'); pg.wait_for_timeout(2500)
    print('piece photos:', pg.locator('[data-a=addRmPhoto]').count(), '| prompt:', pg.locator('text=Add at least one photo.').count())
    c('[data-a=addStep][data-v=details]'); print('blocked:', pg.locator('.toast').inner_text())
    c('[data-a=stillOpen][data-v="0"]'); pg.wait_for_timeout(800)
    pg.evaluate("var r=document.getElementById('svr');r.value=9;r.dispatchEvent(new Event('input',{bubbles:true}))"); pg.wait_for_timeout(700)
    pg.screenshot(path='/tmp/s1.png', full_page=True); c('[data-a=stillUse][data-v="0"]'); print('still toast:', pg.locator('.toast').inner_text(), '| photos now:', pg.locator('[data-a=addRmPhoto]').count())
    pg.set_input_files('#spm0', ['/tmp/p1.jpg']); pg.wait_for_timeout(800); print('with extra photo:', pg.locator('[data-a=addRmPhoto]').count())
    print('ig note:', pg.locator('text=for 1 month').count())

    pg.set_input_files('#svh', '/tmp/vhaul.mp4'); pg.wait_for_timeout(1500)
    print('haul screen:', pg.locator('#hv').count())
    pg.evaluate("document.getElementById('hv').currentTime=12"); pg.wait_for_timeout(600)
    c('[data-a=haulMark]'); print('mark1:', toast())
    pg.evaluate("document.getElementById('hv').currentTime=47"); pg.wait_for_timeout(600)
    c('[data-a=haulMark]'); print('mark2:', toast())
    pg.screenshot(path='/tmp/v1.png', full_page=True)
    c('[data-a=haulDone]')
    print('pieces:', pg.locator('text=Remove piece').count())
    c('[data-a=addStep][data-v=details]')
    for i in range(3):
        if i == 0:
            c('[data-a=addCat][data-v=dress]'); c('[data-a=addSize][data-v="10"]'); c('[data-a=addPrice][data-v="800"]')
        else:
            c('[data-a=addSame]')
        if i == 0: c('[data-a=addCond]', 3)
        c('[data-a=addNext]')
    c('[data-a=addShow][data-v=now]'); c('[data-a=addSave]'); print('save:', toast())
    pg.screenshot(path='/tmp/v2.png', full_page=True)
    c('[data-a=postOpen][data-v$=postNow]'); print('auto list:', pg.locator('.sheet ul').inner_text().replace('\n', ' | ')); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    c('[data-a=postOpen][data-v$=postMusic]'); print('manual list:', pg.locator('.sheet ul').inner_text().replace('\n', ' | ')); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=buyer]'); pg.wait_for_timeout(400)
    for _ in range(10):
        if pg.locator('[data-a=playVid]').count():
            break
        c('[data-a=next]'); pg.wait_for_timeout(300)
    print('card:', pg.locator('#card').get_attribute('aria-label'), '| play btn:', pg.locator('[data-a=playVid]').inner_text() if pg.locator('[data-a=playVid]').count() else None)
    c('[data-a=playVid]'); pg.wait_for_timeout(1500)
    print('playing:', pg.locator('#pv').count(), '| t:', pg.evaluate("document.getElementById('pv')&&document.getElementById('pv').currentTime"))
    print('data line:', pg.locator('[data-a=dataSaver]').inner_text())
    pg.screenshot(path='/tmp/v3.png')
    c('[data-a=dataSaver]'); pg.wait_for_timeout(500)
    print('still playing after toggle:', pg.locator('#pv').count(), pg.evaluate("document.getElementById('pv')&&!document.getElementById('pv').paused"))
    c('[data-a=next]'); pg.wait_for_timeout(500); print('stopped on next:', pg.locator('#pv').count())
    print('scrollWidth:', pg.evaluate('document.documentElement.scrollWidth'))
    b.close()
print('ERRORS:', errs)
