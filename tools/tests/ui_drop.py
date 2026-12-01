from playwright.sync_api import sync_playwright
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True).new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append('CONSOLE ' + m.text))
    pg.goto('file:///home/claude/app/index.html'); pg.evaluate('localStorage.clear()'); pg.reload(); pg.wait_for_timeout(700)

    def c(sel, n=0):
        pg.locator(sel).nth(n).click(); pg.wait_for_timeout(300)

    def toast():
        return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('[data-a=sNav][data-v=stock]')
    c('[data-a=dropWhen][data-v="7pm"]')
    print('button:', pg.locator('[data-a=dropStart]').inner_text())
    pg.screenshot(path='/tmp/d1.png', full_page=True)
    # automatic sneak peek
    c('[data-a=dropStart]'); print('auto toast:', toast())
    print('board:', pg.locator('.board').first.inner_text()[:220].replace('\n', ' | '))
    print('locked label:', pg.locator('text=In your sneak peek').count(), '| remove links:', pg.locator('[data-a=stockDel]').count())
    pg.screenshot(path='/tmp/d2.png', full_page=True)
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=buyer]'); pg.wait_for_timeout(300)
    print('buyer peek:', pg.locator('text=SNEAK PEEK').count())
    pg.screenshot(path='/tmp/d3.png')
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('[data-a=sNav][data-v=stock]')
    c('[data-a=dropCancel]'); print('cancel toast:', toast())
    # manual sneak peek
    c('[data-a=dropWhen][data-v=sat]'); c('[data-a=peekHow][data-v=manual]')
    print('button2:', pg.locator('[data-a=dropStart]').inner_text())
    c('[data-a=dropStart]'); print('manual toast:', toast(), '| sheet:', pg.locator('.sheet').count())
    pg.screenshot(path='/tmp/d4.png')
    c('[data-a=peekDone][data-v=manual]'); print('done toast:', toast())
    c('[data-a=dropGo]'); print('go toast:', toast())
    # post sheets lists
    c('[data-a=stockAdd]'); c('[data-a=addSamples]'); c('[data-a=addStep][data-v=details]')
    c('[data-a=addCat][data-v=dress]'); c('[data-a=addSize][data-v="10"]'); c('[data-a=addPrice][data-v="800"]'); c('[data-a=addCond]', 3); c('[data-a=addNext]')
    c('[data-a=addSame]'); c('[data-a=addNext]'); c('[data-a=addSame]'); c('[data-a=addNext]'); c('[data-a=addSave]')
    c('[data-a=postOpen][data-v$=postNow]'); print('auto sheet:', pg.locator('.sheet ul').inner_text().replace('\n', ' | '))
    c('[data-a=closeSheet]', 0) if False else pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    c('[data-a=postOpen][data-v$=postMusic]'); print('manual sheet:', pg.locator('.sheet ul').inner_text().replace('\n', ' | '))
    pg.screenshot(path='/tmp/d5.png')
    print('scrollWidth:', pg.evaluate('document.documentElement.scrollWidth'))
    b.close()
print('ERRORS:', errs)
