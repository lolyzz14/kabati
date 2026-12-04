from playwright.sync_api import sync_playwright
import time
errs=[]
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    pg = b.new_page(viewport={'width':390,'height':844}); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto('http://localhost:8787/'); pg.wait_for_timeout(1200)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(400)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail','s1@x.com'); c('[data-a=siSend]'); pg.wait_for_timeout(500)
    code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(1500)
    c('[data-a=welcomeGo][data-v=seller]'); c('[data-a=shopKind][data-v=online]')
    for q in ['Kibera','kiberra','Lang ata',"Lang'ata",'langata','Muranga','Mois Bridge','Rongai','Thomsons falls','Kisumo','Eldorett','Buru Buru','Nairobbi','westlands','Gikomba','olkalou','xyzq']:
        pg.fill('#shc',''); pg.click('#shc'); t=time.time(); pg.keyboard.type(q, delay=20); pg.wait_for_timeout(250)
        dm=pg.locator('text="Did you mean:"').count()
        opts=[x.inner_text().replace('📍 ','').replace('\n',' / ') for x in pg.locator('[data-a=placePick]').all()]
        print(f'{q!r:18}', '(did you mean)' if dm else '', opts[:3])
        if q=='Kibera': pg.screenshot(path='/tmp/sp1.png')
        if q=='Kisumo': pg.screenshot(path='/tmp/sp2.png')
    print('ERR',errs)
