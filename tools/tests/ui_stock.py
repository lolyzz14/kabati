from playwright.sync_api import sync_playwright
import subprocess
subprocess.run(['python3', '-c', "from PIL import Image; Image.new('RGB',(900,1100),(200,170,120)).save('/tmp/p1.jpg'); Image.new('RGB',(900,1100),(30,25,20)).save('/tmp/p2.jpg')"])
errs = []
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx = b.new_context(viewport={'width': 390, 'height': 844}, device_scale_factor=2, has_touch=True, is_mobile=True)
    pg = ctx.new_page()
    pg.on('pageerror', lambda e: errs.append('PAGE ' + str(e)))
    pg.on('console', lambda m: m.type == 'error' and errs.append('CONSOLE ' + m.text))
    pg.goto('file:///home/claude/app/index.html'); pg.wait_for_timeout(800)
    pg.evaluate("localStorage.clear()"); pg.reload(); pg.wait_for_timeout(800)

    def c(sel, n=0):
        pg.locator(sel).nth(n).click(); pg.wait_for_timeout(300)
    def toast():
        return pg.locator('.toast').inner_text() if pg.locator('.toast').count() else None
    print('feed first-on-kabati tags:', pg.locator('text=First on Kabati').count())
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]')
    pg.screenshot(path='/tmp/k1.png')
    print('tabs:', pg.locator('.tabbar button').all_inner_texts())
    c('[data-a=sNav][data-v=stock]'); pg.screenshot(path='/tmp/k2.png', full_page=True)
    c('[data-a=stockAdd]')
    pg.set_input_files('#spa', ['/tmp/p1.jpg', '/tmp/p2.jpg']); pg.wait_for_timeout(800)
    c('[data-a=addSamples]')
    print('photos:', pg.locator('[data-a=addRemove]').count(), 'dark tags:', pg.locator('text=Dark').count())
    pg.screenshot(path='/tmp/k3.png', full_page=True)
    c('[data-a=addStep][data-v=details]')
    c('[data-a=addCat][data-v=dress]'); c('[data-a=addSub][data-v=midi]'); c('[data-a=addSize][data-v="10"]'); c('[data-a=addPrice][data-v="800"]')
    pg.fill('#adn', 'Floral midi dress')
    pg.screenshot(path='/tmp/k4.png', full_page=True)
    c('[data-a=addCond]', 3); c('[data-a=addNext]')
    print('dark warning on piece 2:', pg.locator('text=This photo looks dark').count())
    c('[data-a=addSame]'); c('[data-a=addNext]')
    c('[data-a=addCond]', 3); c('[data-a=addNext]'); print('validation toast:', toast())
    c('[data-a=addCat][data-v=top]'); c('[data-a=addSize][data-v=M]'); pg.fill('#adp', '750'); c('[data-a=addCond]', 3); c('[data-a=addNext]')
    c('[data-a=addCat][data-v=home]'); c('[data-a=addPrice][data-v="1200"]'); c('[data-a=addCond]', 3); c('[data-a=addNext]')
    c('[data-a=addCat][data-v=bottom]'); c('[data-a=addSub][data-v=jeans]'); c('[data-a=addSize][data-v="12"]'); c('[data-a=addPrice][data-v="1000"]'); c('[data-a=addCond]', 3); c('[data-a=addNext]')
    pg.screenshot(path='/tmp/k5.png', full_page=True)
    c('[data-a=addShow][data-v=wait]'); c('[data-a=addSave]')
    print('saved toast:', toast())
    print('ready count:', pg.locator('[data-a=postOpen][data-v$=postNow]').count())
    pg.screenshot(path='/tmp/k6.png', full_page=True)
    # post now
    c('[data-a=postOpen][data-v$=postNow]'); pg.screenshot(path='/tmp/k7.png')
    print('caption:', pg.locator('.sheet p[style*=pre-line]').inner_text()[:160].replace('\n', ' / '))
    c('[data-a=postDo]'); print('post toast:', toast())
    # music
    c('[data-a=postOpen][data-v$=postMusic]'); c('[data-a=musicOpen]'); print('music toast:', toast()); pg.screenshot(path='/tmp/k8.png')
    c('[data-a=postDo][data-v=music]')
    # drop scheduled
    c('[data-a=dropWhen][data-v="7pm"]'); c('[data-a=dropHow][data-v=carousel]')
    pg.screenshot(path='/tmp/k9.png', full_page=True)
    c('[data-a=dropStart]'); print('drop toast:', toast())
    # buyer sees banner
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=buyer]'); pg.wait_for_timeout(300)
    print('banner:', pg.locator('[data-a=dropRemind]').count()); c('[data-a=dropRemind]'); print('remind:', toast())
    pg.screenshot(path='/tmp/k10.png')
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=seller]'); c('[data-a=sNav][data-v=stock]')
    c('[data-a=dropGo]'); print('dropgo toast:', toast())
    pg.screenshot(path='/tmp/k11.png', full_page=True)
    c('[data-a=openMode]'); c('[data-a=setMode][data-v=buyer]'); pg.wait_for_timeout(300)
    names = pg.evaluate("feedList().map(function(i){return i.name+'|'+i.hours+'|'+(i.img?'img':'')+(i.first?'|first':'')}).slice(0,12)") if False else None
    print('feed card:', pg.locator('#card').get_attribute('aria-label'), '| has img:', pg.locator('#card .photo img').count())
    print('scrollWidth:', pg.evaluate('document.documentElement.scrollWidth'))
    # reload persists
    pg.reload(); pg.wait_for_timeout(800)
    print('after reload stock:', pg.evaluate("JSON.parse(localStorage.getItem('kabati-demo-v1')).stock.length"))
    b.close()
print('ERRORS:', errs)
