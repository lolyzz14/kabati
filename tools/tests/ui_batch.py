from playwright.sync_api import sync_playwright
from PIL import Image
import io
errs=[]
BASE='http://localhost:8787'
files=open('/tmp/bimg/order.txt').read().split('\n')+['/tmp/bimg/z_land.jpg']
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    ctx=b.new_context(viewport={'width':390,'height':844},accept_downloads=True)
    pg = ctx.new_page(); pg.on('pageerror', lambda e: errs.append(str(e)))
    pg.goto(BASE); pg.wait_for_timeout(1200)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(350)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail','batch@x.com'); c('[data-a=siSend]'); pg.wait_for_timeout(500)
    code=pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode',code); pg.wait_for_timeout(300); pg.wait_for_timeout(1500)
    c('[data-a=welcomeGo][data-v=seller]'); c('[data-a=shopKind][data-v=online]'); pg.fill('#shn','Batch Shop'); pg.click('#shc'); pg.keyboard.type('juja',delay=30); pg.wait_for_timeout(250); c('[data-a=placePick]'); c('[data-a=shopOpen]'); pg.wait_for_timeout(1200)
    c('[data-a=stockAdd]'); pg.set_input_files('#spb', files); pg.wait_for_timeout(5000)
    print('pieces found:', [x.inner_text().split('\n')[0] for x in pg.locator('main .card strong').all()])
    pg.screenshot(path='/tmp/bt1.png', full_page=True)
    # move landscape photo (loose) into piece 1: select it then To piece 1
    loose=pg.locator('text=/Not in a piece yet/')
    print('loose:', loose.count())
    pg.locator('[data-a=bTap]').last.click(); pg.wait_for_timeout(300); pg.screenshot(path='/tmp/bt0.png'); c('[data-a=bMove][data-v="0"]')
    print('after move:', [x.inner_text().split('\n')[0] for x in pg.locator('main .card strong').all()])
    c('[data-a=bDone]'); pg.wait_for_timeout(800)
    print('crop step:', pg.locator('text="Check the crop"').count(), '| frames:', pg.locator('[data-a=cropOpen]').count())
    # open the landscape photo (piece 1, last photo) and choose whole photo
    pg.locator('[data-a=cropOpen][data-v="0|3"]').click(); pg.wait_for_timeout(600)
    box=pg.locator('#cropbox').bounding_box(); pg.mouse.move(box['x']+150,box['y']+200); pg.mouse.down(); pg.mouse.move(box['x']+60,box['y']+200,steps=5); pg.mouse.up(); pg.wait_for_timeout(300)
    pg.screenshot(path='/tmp/bt2.png')
    c('[data-a=cropFit]'); c('[data-a=cropDone]')
    print('whole tag:', pg.locator('text="Whole"').count())
    c('[data-a=addStep][data-v=details]')
    # fill details for each piece quickly
    for i in range(3):
        c('[data-a=addCat]', 0); pg.wait_for_timeout(100)
        if pg.locator('[data-a=addSize]').count(): c('[data-a=addSize]',0)
        if pg.locator('[data-a=addCond]').count(): c('[data-a=addCond]',0)
        pr=pg.locator('input[data-in="addF.price"]')
        if pr.count(): pr.fill('500')
        nx=pg.locator('[data-a=addNext]')
        if nx.count(): nx.first.click(); pg.wait_for_timeout(400)
    pg.screenshot(path='/tmp/bt3.png', full_page=True)
    if pg.locator('[data-a=addSave]').count(): c('[data-a=addSave]'); pg.wait_for_timeout(8000)
    its=pg.evaluate("fetch('/api/myshop').then(r=>r.json())")['items']
    print('saved items:', [(x['name'],len(x['photos'])) for x in its])
    if its:
        for u in its[-1]['photos'][:1]+its[0]['photos'][-1:]:
            bts=pg.evaluate("u=>fetch(u).then(r=>r.arrayBuffer()).then(b=>Array.from(new Uint8Array(b)))",u)
            im=Image.open(io.BytesIO(bytes(bts))); print('  uploaded', u[-20:], im.size)
    # Save for Instagram
    c('[data-a=nav][data-v=stock]') if pg.locator('[data-a=nav][data-v=stock]').count() else None
    pg.wait_for_timeout(600); print('IG buttons:', pg.locator('[data-a=igPrep]').count())
    if pg.locator('[data-a=igPrep]').count():
        c('[data-a=igPrep]'); pg.wait_for_timeout(2000); print('ig sheet:', pg.locator('text=/already shaped 4:5/').count())
    print('ERR',errs)
