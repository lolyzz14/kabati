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
    print('names:', pg.locator('text=Sitati').count(), pg.locator('text=Momz').count(), pg.locator('text=Husband').count())
    # multi size
    c('[data-a=openPeople]'); c('[data-a=openProfiles]')
    c('[data-a=profSize][data-v="me|8"]'); c('[data-a=profSize][data-v="me|6"]'); c('[data-a=profSize][data-v="me|10"]')
    print('me sizes on:', [pg.locator('[data-a=profSize][data-v="me|%s"]' % z).first.get_attribute('aria-pressed') for z in (6, 8, 10)])
    pg.screenshot(path='/tmp/s1.png', full_page=True)
    pg.keyboard.press('Escape'); pg.wait_for_timeout(400)
    print('title:', pg.locator('text=size 6 & 8').count())
    pg.screenshot(path='/tmp/s2.png')
    # seller video flow
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('[data-a=sNav][data-v=stock]')
    c('[data-a=stockAdd]'); pg.set_input_files('#svp', '/tmp/vpiece.mp4'); pg.wait_for_timeout(1500)
    print('question gone:', pg.locator('text=How will you post this to Instagram?').count(), '| note:', pg.locator('text=keep your original').count())
    c('[data-a=noIGCopy]'); print('saver toast:', toast()); c('[data-a=noIGCopy]')
    pg.set_input_files('#spm0', ['/tmp/p1.jpg']); pg.wait_for_timeout(700)
    c('[data-a=addStep][data-v=details]'); c('[data-a=addCat][data-v=dress]'); c('[data-a=addSize][data-v="10"]'); c('[data-a=addPrice][data-v="800"]'); c('[data-a=addCond]', 3); c('[data-a=addNext]')
    c('[data-a=addShow][data-v=wait]'); c('[data-a=addSave]')
    c('[data-a=postOpen][data-v$=postMusic]')
    print('choices:', pg.locator('[data-a=mSrc]').all_inner_texts())
    c('[data-a=mSrc][data-v=phone]'); print('step2:', pg.locator('.sheet ol li').nth(1).inner_text())
    pg.screenshot(path='/tmp/s3.png', full_page=True)
    print('scrollWidth:', pg.evaluate('document.documentElement.scrollWidth'))
    print('ERRORS:', errs)
