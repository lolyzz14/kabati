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
    # a video piece
    c('[data-a=stockAdd]'); pg.set_input_files('#svp', '/tmp/vpiece.mp4'); pg.wait_for_timeout(1500)
    print('add note:', pg.locator('text=keep your original').count(), '| question:', pg.locator('text=How will you post this to Instagram?').count())
    c('[data-a=igPlan][data-v="0|manual"]'); print('manual text:', pg.locator('text=on this phone until you post it').count())
    pg.screenshot(path='/tmp/q1.png', full_page=True)
    pg.set_input_files('#spm0', ['/tmp/p1.jpg']); pg.wait_for_timeout(700)
    c('[data-a=addStep][data-v=details]'); c('[data-a=addCat][data-v=dress]'); c('[data-a=addSize][data-v="10"]'); c('[data-a=addPrice][data-v="800"]'); c('[data-a=addCond]', 3); c('[data-a=addNext]')
    c('[data-a=addShow][data-v=wait]'); c('[data-a=addSave]')
    print('stock line:', pg.locator('text=Instagram copy kept on this phone').count())
    c('[data-a=postOpen][data-v$=postMusic]'); print('manual sheet:', pg.locator('.sheet ul').inner_text().replace('\n',' | ')); pg.keyboard.press('Escape'); pg.wait_for_timeout(300)
    c('[data-a=postOpen][data-v$=postNow]'); print('auto sheet:', pg.locator('.sheet ul').inner_text().replace('\n',' | ')); print('auto notice:', pg.locator('.sheet >> text=Kabati deletes its full-size').count())
    c('[data-a=postDo][data-v=now]'); print('post toast:', toast())
    print('post again:', pg.locator('text=Post again from Kabati').count())
    # manual drop scheduled
    c('[data-a=dropWhen][data-v="7pm"]'); c('[data-a=dropMode][data-v=manual]')
    print('mode note:', pg.locator('text=keeps them ready on this phone').count())
    c('[data-a=peekToggle]')
    pg.screenshot(path='/tmp/m1.png', full_page=True)
    c('[data-a=dropStart]'); print('sched toast:', toast())
    print('board:', pg.locator('.board').first.inner_text()[:200].replace('\n', ' | '))
    c('[data-a=dropGo]'); print('go toast:', toast()); pg.wait_for_timeout(300)
    print('sheet:', pg.locator('.sheet').inner_text()[:120].replace('\n', ' | '))
    pg.screenshot(path='/tmp/m2.png')
    c('[data-a=mdOpen]'); c('[data-a=mdPosted]'); print('next toast:', toast())
    c('[data-a=mdLater]'); print('later toast:', toast())
    print('pending rows:', pg.locator('text=not on Instagram yet').count(), '| post now links:', pg.locator('text=Post it manually now').count())
    c('[data-a=postOpen][data-v$=postMusic]'); c('[data-a=musicOpen]'); c('[data-a=postDo][data-v=music]'); print('manual post toast:', toast())
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=buyer]'); pg.wait_for_timeout(300)
    print('first-on-kabati tag on card:', pg.locator('text=First on Kabati').count())
    print('scrollWidth:', pg.evaluate('document.documentElement.scrollWidth'))
    b.close()
print('ERRORS:', errs)
