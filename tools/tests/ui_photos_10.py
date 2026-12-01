from playwright.sync_api import sync_playwright
import subprocess
subprocess.run(['python3', '-c', """
from PIL import Image
cols=[(200,170,120),(30,25,20),(150,180,210),(220,200,190),(120,160,120),(240,220,160),(90,90,140),(10,10,10),(200,100,100),(100,200,100),(100,100,200),(50,150,150)]
for i,c in enumerate(cols): Image.new('RGB',(900,1100),c).save('/tmp/q%d.jpg'%i)
"""])
Q = ['/tmp/q%d.jpg' % i for i in range(12)]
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
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('[data-a=stockAdd]')
    pg.set_input_files('#sph', Q[:12]); pg.wait_for_timeout(900)
    print('new piece from 7 photos -> photos kept:', pg.locator('[data-a=addRmPhoto]').count(), '| toast:', toast())
    pg.set_input_files('#spa', Q[:2]); pg.wait_for_timeout(900)
    print('pieces now:', pg.locator('text=Remove piece').count())
    pg.set_input_files('#spm1', Q[2:4]); pg.wait_for_timeout(900)
    print('piece 2 photos:', pg.locator('text=3 of 10 photos').count())
    c('[data-a=addCover][data-v="0|1"]'); print('cover toast:', toast())
    c('[data-a=addRmPhoto][data-v="0|9"]')
    pg.screenshot(path='/tmp/m1.png', full_page=True)
    c('[data-a=addStep][data-v=details]')
    print('dark warning:', pg.locator('p.tiny strong').first.inner_text() if pg.locator('p.tiny strong').count() else None)
    pg.screenshot(path='/tmp/m2.png')
    c('[data-a=addCat][data-v=dress]'); c('[data-a=addSize][data-v="10"]'); c('[data-a=addPrice][data-v="800"]'); c('[data-a=addCond]', 3); c('[data-a=addNext]')
    c('[data-a=addSame]'); c('[data-a=addNext]'); c('[data-a=addSame]'); c('[data-a=addNext]')
    c('[data-a=addShow][data-v=now]'); c('[data-a=addSave]'); print('save:', toast())
    c('[data-a=postOpen][data-v$=postNow]'); print('auto note:', pg.locator('.sheet p.tiny').first.inner_text())
    pg.screenshot(path='/tmp/m3.png')
    c('[data-a=postDo]')
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=buyer]'); pg.wait_for_timeout(400)
    for _ in range(12):
        lab = pg.locator('#card').get_attribute('aria-label') or ''
        if pg.locator('#card .photo img').count():
            break
        c('[data-a=next]'); pg.wait_for_timeout(300)
    print('card:', pg.locator('#card').get_attribute('aria-label'), '| dots:', pg.locator('#card [data-a=photo]').count())
    s1 = pg.locator('#card .photo img').get_attribute('src')
    c('#card [data-a=photo][data-v="2"]')
    s2 = pg.locator('#card .photo img').get_attribute('src')
    print('photo changes on dot tap:', s1 != s2)
    pg.screenshot(path='/tmp/m4.png')
    print('scrollWidth:', pg.evaluate('document.documentElement.scrollWidth'))
    b.close()
print('ERRORS:', errs)
