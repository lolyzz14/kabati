# Product videos test (4 Dec 2026): uploads, the 15-second rule, pieces with a video, clean-up, the seller's trimmer,
# the buyer's player and the Admin count.
# Run against: npx wrangler dev --local --test-scheduled --var DEV_SHOW_CODES:1 --port 8787 (fresh state).
# Run from the repo root (it uses `npx wrangler d1 execute`). Needs ffmpeg (it makes its own test videos in /tmp/vt).
import subprocess, json, base64, os
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
VT = '/tmp/vt'
res = []
def ok(c, msg): res.append(bool(c)); print(('PASS ' if c else 'FAIL ') + msg)
def sql(q):
    r = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', q], capture_output=True, text=True, cwd='.')
    return json.loads(r.stdout)[0]['results'] if r.stdout.strip().startswith('[') else r.stderr
def cron(c): subprocess.run(['curl', '-s', BASE + '/__scheduled?cron=' + c], capture_output=True)
FETCH = "([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json().catch(()=>({})))}))"
UP = "([p,type,b64])=>fetch(p,{method:'POST',headers:{'content-type':type},body:Uint8Array.from(atob(b64),c=>c.charCodeAt(0))}).then(async r=>({status:r.status,...(await r.json().catch(()=>({})))}))"
HEAD = "([p,range])=>fetch(p,{cache:'no-store',headers:range?{range}:{}}).then(async r=>({status:r.status,cr:r.headers.get('content-range'),type:r.headers.get('content-type'),len:(await r.arrayBuffer()).byteLength}))"
EV = "c=>window.__kb.ev(c)"

def make_videos():
    os.makedirs(VT, exist_ok=True)
    def ff(args, out):
        if not os.path.exists(f'{VT}/{out}'): subprocess.run(['ffmpeg', '-loglevel', 'error', '-y'] + args + [f'{VT}/{out}'], check=True)
    src = lambda size: ['-f', 'lavfi', '-i', f'testsrc2=size={size}:rate=30']
    ff(src('720x1280') + ['-f', 'lavfi', '-i', 'sine=frequency=440', '-t', '26', '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', '5M', '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-movflags', '+faststart'], 'long.mp4')
    ff(src('360x640') + ['-t', '9', '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', '500k', '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart'], 'short.mp4')
    ff(src('360x640') + ['-t', '20', '-c:v', 'libx264', '-preset', 'veryfast', '-b:v', '300k', '-pix_fmt', 'yuv420p', '-an', '-movflags', '+faststart'], 'toolong.mp4')
    from PIL import Image
    Image.new('RGB', (600, 750), (180, 90, 60)).save('/tmp/px.jpg')
def b64(name): return base64.b64encode(open(f'{VT}/{name}' if '/' not in name else name, 'rb').read()).decode()

def signin(b, email, w=390, init=None):
    ctx = b.new_context(viewport={'width': w, 'height': 800})
    if init: ctx.add_init_script(init)
    pg = ctx.new_page(); pg.goto(BASE); pg.wait_for_timeout(900)
    r = pg.evaluate(FETCH, ['/api/auth/email/start', 'POST', {'email': email}])
    pg.evaluate(FETCH, ['/api/auth/email/verify', 'POST', {'email': email, 'code': r['devCode']}])
    pg.reload(); pg.wait_for_timeout(1500); pg.evaluate(EV, "S.sheet=null;render()")
    return (lambda path, method='GET', body=None: pg.evaluate(FETCH, [path, method, body])), pg
def shop(s, name):
    s('/api/myshop', 'POST', {'name': name, 'county': 'Nairobi', 'place': 'Nairobi', 'placeKind': 'c', 'cons': ''})
def upload3(pg, with_ig=True):
    a = pg.evaluate(UP, ['/api/videos?k=l', 'video/mp4', b64('short.mp4')])
    pg.evaluate(UP, ['/api/videos?k=s&of=' + a['b'], 'video/mp4', b64('short.mp4')])
    if with_ig: pg.evaluate(UP, ['/api/videos?k=i&of=' + a['b'], 'video/mp4', b64('short.mp4')])
    return a['b']
def photo(pg): return pg.evaluate(UP, ['/api/photos', 'image/jpeg', b64('/tmp/px.jpg')])['url']
PIECE = {'name': 'Video top', 'price': 650, 'cat': 'top', 'size': 10, 'cond': 'Good'}

make_videos()
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox', '--autoplay-policy=no-user-gesture-required'])
    an = b.new_page(viewport={'width': 390, 'height': 800}); an.goto(BASE + '/api/me'); an.goto(BASE); an.wait_for_timeout(900)
    sql("INSERT OR REPLACE INTO config (key, value) VALUES ('pilot', '{\"gate\":false}')")
    ad, adp = signin(b, '19kabati88@gmail.com')
    s, sp = signin(b, 'vseller@x.com')

    # ---------- 1. uploads
    ok(an.evaluate(UP, ['/api/videos?k=l', 'video/mp4', b64('short.mp4')])['status'] == 401, 'signed out: no upload')
    r = sp.evaluate(UP, ['/api/videos?k=l', 'video/mp4', b64('short.mp4')])
    ok(r['status'] == 400 and 'Open your shop' in r.get('error', ''), 'no shop yet: no upload')
    shop(s, 'Video Closet')
    r = sp.evaluate(UP, ['/api/videos?k=l', 'image/jpeg', b64('/tmp/px.jpg')]); ok(r['status'] == 400, 'a picture is refused as a video')
    r = sp.evaluate(UP, ['/api/videos?k=l', 'video/mp4', b64('/tmp/px.jpg')]); ok(r['status'] in (400, 413), 'a file that isn’t an MP4 is refused')
    r = sp.evaluate(UP, ['/api/videos?k=l', 'video/mp4', b64('toolong.mp4')]); ok(r['status'] == 400 and '15 seconds' in r.get('error', ''), 'a 20-second video is refused: "%s"' % r.get('error'))
    r = sp.evaluate(UP, ['/api/videos?k=x', 'video/mp4', b64('short.mp4')]); ok(r['status'] == 400, 'unknown copy kind refused')
    r = sp.evaluate(UP, ['/api/videos?k=s&of=someone/1-abc', 'video/mp4', b64('short.mp4')]); ok(r['status'] == 400, 'adding to a video that isn’t yours is refused')
    a = sp.evaluate(UP, ['/api/videos?k=l', 'video/mp4', b64('short.mp4')])
    ok(a['status'] == 200 and a['b'].count('/') == 1 and abs(a['dur'] - 9) < 0.3, 'light copy uploaded: 9 seconds read from the file')
    base = a['b']
    r = s('/api/items', 'POST', dict(PIECE, video=base, photos=[photo(sp)])); ok(r['status'] == 400 and 'upload fully' in r.get('error', ''), 'a piece can’t use a video with only the light copy')
    ok(sp.evaluate(UP, ['/api/videos?k=s&of=' + base, 'video/mp4', b64('short.mp4')])['status'] == 200, 'sharp copy added')
    ok(sp.evaluate(UP, ['/api/videos?k=i&of=' + base, 'video/mp4', b64('short.mp4')])['status'] == 200, 'Instagram copy added')

    # ---------- 2. a piece with a video
    r = s('/api/items', 'POST', dict(PIECE, video=base)); ok(r['status'] == 400 and 'at least one photo' in r.get('error', ''), 'photo rule: a video piece needs a photo')
    ph = photo(sp)
    o2, op2 = signin(b, 'vother@x.com'); shop(o2, 'Other Closet')
    r = o2('/api/items', 'POST', dict(PIECE, video=base, photos=[photo(op2)])); ok(r['status'] == 400, 'another seller can’t use my video')
    it = s('/api/items', 'POST', dict(PIECE, video=base, photos=[ph]))['item']
    v = it.get('vid') or {}
    ok(v.get('b') == base and abs(v.get('dur', 0) - 9) < 0.3 and v['l'] > 1000 and v['s'] > 1000 and v['i'] > 1000 and v['igUntil'] > 0, 'piece saved with its video (sizes and Instagram-copy date)')
    r = s('/api/items', 'POST', dict(PIECE, name='Again', video=base, photos=[ph])); ok(r['status'] == 400, 'one video can’t go on two pieces')
    feed = an.evaluate(FETCH, ['/api/feed', 'GET', None])
    fv = [x for x in feed['items'] if x['id'] == it['id']]
    ok(fv and fv[0]['vid'] and fv[0]['vid']['b'] == base, 'buyers’ feed carries the video')
    f = an.evaluate(HEAD, ['/videos/%s-l.mp4' % base, None]); ok(f['status'] == 200 and f['type'] == 'video/mp4' and f['len'] == v['l'], 'video file is served')
    f = an.evaluate(HEAD, ['/videos/%s-s.mp4' % base, 'bytes=0-99']); ok(f['status'] == 206 and f['len'] == 100 and f['cr'] == 'bytes 0-99/%d' % v['s'], 'part-file request works (iPhones need it): %s' % f['cr'])
    f = an.evaluate(HEAD, ['/videos/%s-s.mp4' % base, 'bytes=-50']); ok(f['status'] == 206 and f['len'] == 50, 'last-bytes request works')
    ok(an.evaluate(HEAD, ['/videos/../x', None])['status'] == 404 and an.evaluate(HEAD, ['/videos/%s-z.mp4' % base, None])['status'] == 404, 'other paths: not found')

    # ---------- 3. sold, removed, replaced
    r = s('/api/items/%d' % it['id'], 'PATCH', {'status': 'sold'})
    ok(r['item']['vid']['i'] > 0 and an.evaluate(HEAD, ['/videos/%s-i.mp4' % base, None])['status'] == 200 and an.evaluate(HEAD, ['/videos/%s-l.mp4' % base, None])['status'] == 200, 'sold: the video and its Instagram copy stay (Instagram copy kept the full 30 days)')
    s('/api/items/%d' % it['id'], 'PATCH', {'status': 'live'})
    b2 = upload3(sp)
    r = s('/api/items/%d' % it['id'], 'PATCH', {'video': b2})
    ok(r['item']['vid']['b'] == b2 and an.evaluate(HEAD, ['/videos/%s-l.mp4' % base, None])['status'] == 404, 'video replaced: the old files are deleted')
    r = s('/api/items/%d' % it['id'], 'PATCH', {'video': None})
    ok(r['item']['vid'] is None and an.evaluate(HEAD, ['/videos/%s-l.mp4' % b2, None])['status'] == 404 and not sql("SELECT b FROM videos WHERE b = '%s'" % b2), 'video taken off a piece: files and record deleted')
    b3 = upload3(sp); it3 = s('/api/items', 'POST', dict(PIECE, name='To remove', video=b3, photos=[ph]))['item']
    s('/api/items/%d' % it3['id'], 'PATCH', {'status': 'removed'})
    ok(an.evaluate(HEAD, ['/videos/%s-s.mp4' % b3, None])['status'] == 404 and not sql("SELECT b FROM videos WHERE b = '%s'" % b3), 'piece removed: its video is deleted')

    # ---------- 4. clean-up by the 7am/7pm job
    orphan = upload3(sp, False)
    fresh = upload3(sp, False)
    sql("UPDATE videos SET created_at = created_at - 90000000 WHERE b = '%s'" % orphan)
    b4 = upload3(sp); it4 = s('/api/items', 'POST', dict(PIECE, name='Old IG copy', video=b4, photos=[ph]))['item']
    sql("UPDATE videos SET created_at = created_at - 31*86400000 WHERE b = '%s'" % b4)
    b5 = upload3(sp); it5 = s('/api/items', 'POST', dict(PIECE, name='Sold long ago', video=b5, photos=[ph]))['item']
    s('/api/items/%d' % it5['id'], 'PATCH', {'status': 'sold'})
    sql("UPDATE items SET data = json_set(data, '$.soldAt', json_extract(data, '$.soldAt') - 31*86400000) WHERE name = 'Sold long ago'")
    cron('0+4+*+*+*'); an.wait_for_timeout(2500)
    ok(an.evaluate(HEAD, ['/videos/%s-l.mp4' % orphan, None])['status'] == 404 and not sql("SELECT b FROM videos WHERE b = '%s'" % orphan), 'a video never put on a piece is deleted after 24 hours')
    ok(an.evaluate(HEAD, ['/videos/%s-l.mp4' % fresh, None])['status'] == 200, 'a video uploaded just now is left alone')
    mine = {x['id']: x for x in s('/api/myshop')['items']}
    ok(an.evaluate(HEAD, ['/videos/%s-i.mp4' % b4, None])['status'] == 404 and an.evaluate(HEAD, ['/videos/%s-s.mp4' % b4, None])['status'] == 200 and mine[it4['id']]['vid']['i'] == 0, 'Instagram copy deleted after 30 days, viewing copies stay')
    ok(an.evaluate(HEAD, ['/videos/%s-l.mp4' % b5, None])['status'] == 200 and mine[it5['id']]['vid'] and mine[it5['id']]['photos'], 'sold 30+ days ago: the video stays (never deleted on sale)')

    # ---------- 5. the seller adds a longer video in the app (trimmer)
    sp.reload(); sp.wait_for_timeout(1500); sp.evaluate(EV, "S.sheet=null;A.setMode('seller')"); sp.wait_for_timeout(500)
    sp.evaluate(EV, "A.stockAdd()"); sp.wait_for_timeout(400)
    t = sp.locator('main').first.inner_text()
    ok('A piece with a video (up to 15 seconds)' in t and 'Haul' not in t, 'Add pieces: one video button, no haul video')
    sp.set_input_files('#svp', VT + '/long.mp4'); sp.wait_for_selector('#vtrim', timeout=15000); sp.wait_for_timeout(400)
    t = sp.locator('#vtrim').inner_text()
    ok('Pick the 15 seconds to keep' in t and 'Your video is 0:26' in t and 'From 0:00 to 0:15' in t, 'longer video: the "pick the 15 seconds" box')
    ok(sp.evaluate(EV, "document.getElementById('tvr').max") == '11.0', 'slider runs from 0 to 11 seconds (26 − 15)')
    sp.evaluate("()=>{const r=document.getElementById('tvr');r.value='6';r.dispatchEvent(new Event('input',{bubbles:true}));}"); sp.wait_for_timeout(300)
    ok('From 0:06 to 0:21' in sp.locator('#tvl').inner_text() and sp.evaluate(EV, "S.addF.trim.start") == 6, 'sliding changes the 15 seconds kept')
    sp.evaluate(EV, "A.addStep('crop')"); sp.wait_for_timeout(300)
    ok(sp.evaluate(EV, "S.addF.step") == 'photos', 'can’t go on while the 15 seconds aren’t picked')
    sp.click('[data-a=trimUse]'); sp.wait_for_timeout(500)
    t = sp.locator('main').first.inner_text()
    ok(sp.locator('#vtrim').count() == 0 and 'Piece 1' in t and ('Preparing the video' in t or 'Ready:' in t) and 'Video 0:15, no sound' in t, 'piece made with a 15-second video, being prepared')
    ok('Add at least one photo.' in t and 'Pick a still from the video' in t, 'photo rule shown: add a photo or pick a still')
    sp.evaluate(EV, "A.addStep('crop')"); sp.wait_for_timeout(300)
    ok(sp.evaluate(EV, "S.addF.step") == 'photos' and 'needs at least one photo' in (sp.evaluate(EV, "S.toast&&(S.toast.msg||S.toast)||''") or sp.locator('body').inner_text()), 'Next is blocked until the video piece has a photo')
    sp.wait_for_function("()=>window.__kb.ev(\"S.addF&&S.addF.list[0]&&S.addF.list[0].vid&&S.addF.list[0].vid.st\")==='ready'", timeout=120000)
    sizes = sp.evaluate(EV, "JSON.stringify(S.addF.list[0].vid)"); vj = json.loads(sizes)
    ok(vj['l'] < 2.2e6 and vj['s'] < 3.5e6 and vj['i'] < 9e6 and vj['l'] < vj['s'] < vj['i'], 'three copies made on the phone: %.2f, %.2f and %.2f MB' % (vj['l'] / 1048576, vj['s'] / 1048576, vj['i'] / 1048576))
    ok('Ready: Kabati’s copies are' in sp.locator('main').first.inner_text(), 'card says the video is ready, with the size')
    sp.click('[data-a=stillOpen]'); sp.wait_for_timeout(1200)
    ok(sp.evaluate(EV, "document.getElementById('svr').min+'-'+document.getElementById('svr').max") == '6-21.0', 'still picker only covers the 15 seconds kept')
    sp.click('[data-a=stillUse]'); sp.wait_for_timeout(1200)
    ok(sp.evaluate(EV, "S.addF.list[0].imgs.length") == 1 and sp.evaluate(EV, "!!FULL[S.addF.list[0].imgs[0]]&&FULL[S.addF.list[0].imgs[0]].size>5000"), 'a still from the video becomes the photo (full size kept for upload)')
    ok(sp.evaluate(EV, "document.documentElement.scrollWidth<=390"), 'add screen fits a 390px phone')
    sp.evaluate(EV, "A.addStep('crop')"); sp.wait_for_timeout(500)
    ok(sp.evaluate(EV, "S.addF.step") == 'crop', 'with a photo, on to the crop step')
    sp.evaluate(EV, "var k=S.addF.list[0];k.cat='top';k.size=10;k.price=900;k.cond='Good';k.name='Trimmed video top';A.addSave()")
    sp.wait_for_function("()=>window.__kb.ev(\"S.stock.filter(function(k){return k.name==='Trimmed video top'&&k.vid&&k.vid.b}).length\")===1", timeout=60000)
    mine = [x for x in s('/api/myshop')['items'] if x['name'] == 'Trimmed video top'][0]
    ok(mine['vid'] and abs(mine['vid']['dur'] - 15) < 0.3 and mine['vid']['i'] > 0 and len(mine['photos']) == 1, 'saved: 15.0-second video with an Instagram copy, and the photo')
    f = an.evaluate(HEAD, ['/videos/%s-l.mp4' % mine['vid']['b'], None]); ok(f['status'] == 200 and f['len'] == mine['vid']['l'], 'its light copy is on the server')
    probe = subprocess.run(['bash', '-c', "curl -s %s/videos/%s-s.mp4 -o /tmp/vt/out.mp4 && ffprobe -v error -show_entries stream=codec_name,codec_type,width,height -of json /tmp/vt/out.mp4" % (BASE, mine['vid']['b'])], capture_output=True, text=True)
    st = json.loads(probe.stdout or '{}').get('streams', [])
    ok(len(st) == 1 and st[0]['codec_name'] == 'h264' and st[0]['height'] == 960 and st[0]['width'] == 540, 'sharp copy: H.264, 540×960, no sound track')
    # Instagram sheet
    sp.evaluate(EV, "A.sNav('stock')"); sp.wait_for_timeout(400)
    sid = sp.evaluate(EV, "S.stock.filter(function(k){return k.name==='Trimmed video top'})[0].sid")
    sp.evaluate(EV, "A.igPrep('%s')" % sid); sp.wait_for_timeout(2500)
    t = sp.locator('.sheet').inner_text()
    ok('This piece has a 0:15 video' in t and 'Save video' in t and 'add your music in Instagram before you post' in t and 'Kabati keeps this Instagram copy until' in t, 'Post on Instagram sheet offers the video, with the music line')
    sp.evaluate(EV, "S.sheet=null;render()")

    # a short video needs no trimming; "Save data" skips the Instagram copy
    sp.evaluate(EV, "A.sNav('home');A.stockAdd()"); sp.wait_for_timeout(400)
    sp.evaluate(EV, "S.noIGCopy=true")
    sp.set_input_files('#svp', VT + '/short.mp4')
    sp.wait_for_function("()=>window.__kb.ev(\"S.addF&&S.addF.list[0]&&S.addF.list[0].vid&&S.addF.list[0].vid.st\")==='ready'", timeout=120000)
    ok(sp.locator('#vtrim').count() == 0 and sp.evaluate(EV, "S.addF.list[0].vid.dur") == 9 and not sp.evaluate(EV, "S.addF.list[0].vid.i||0"), '9-second video: no trimming, and no Instagram copy with "Save data" on')
    ok('Only Kabati’s viewing copies are uploaded' in sp.locator('main').first.inner_text(), 'card explains only the viewing copies go up')
    sp.set_input_files('#spm0', '/tmp/px.jpg'); sp.wait_for_timeout(1500)
    sp.evaluate(EV, "A.addStep('crop')"); sp.wait_for_timeout(400)
    sp.evaluate(EV, "var k=S.addF.list[0];k.cat='top';k.size=12;k.price=700;k.cond='Good';k.name='Short video top';A.addSave()")
    sp.wait_for_function("()=>window.__kb.ev(\"S.stock.filter(function(k){return k.name==='Short video top'&&k.vid&&k.vid.b}).length\")===1", timeout=60000)
    m2 = [x for x in s('/api/myshop')['items'] if x['name'] == 'Short video top'][0]
    ok(m2['vid']['i'] == 0 and abs(m2['vid']['dur'] - 9) < 0.3, 'saved without an Instagram copy')
    sp.evaluate(EV, "S.noIGCopy=false")

    # ---------- 5b. add, change or remove the video on a listed piece (21A)
    plain = s('/api/items', 'POST', dict(PIECE, name='Plain listed piece', photos=[photo(sp)]))['item']
    sp.evaluate(EV, "loadMine()"); sp.wait_for_timeout(1500); sp.evaluate(EV, "S.addF=null;A.sNav('stock')"); sp.wait_for_timeout(600)
    psid = sp.evaluate(EV, "S.stock.filter(function(k){return k.name==='Plain listed piece'})[0].sid")
    t = sp.locator('#app').inner_text()
    ok('🎥 Add a video' in t and 'On Kabati and Instagram' not in t and 'Live on Kabati ✓' in t, 'Stock: "🎥 Add a video" on a listed piece; the status says "Live on Kabati ✓" (not "On Kabati and Instagram")')
    sp.set_input_files('#sve-' + psid, VT + '/long.mp4'); sp.wait_for_selector('#vtrim', timeout=15000)
    ok('Pick the 15 seconds to keep' in sp.locator('#vtrim').inner_text(), 'a longer video opens the 15-second picker there')
    sp.click('[data-a=trimUse]')
    sp.wait_for_function("()=>window.__kb.ev(\"(S.stock.filter(function(k){return k.name==='Plain listed piece'})[0].vid||{}).b||''\")!==''", timeout=180000)
    pv = [x for x in s('/api/myshop')['items'] if x['name'] == 'Plain listed piece'][0]['vid']
    ok(pv and abs(pv['dur'] - 15) < 0.3 and pv['i'] > 0, 'video added to the listed piece (15 s, with an Instagram copy)')
    sp.wait_for_timeout(500); t = sp.locator('#app').inner_text()
    ok('0:15 video · Change · Remove' in t, 'the piece now shows "🎥 0:15 video · Change · Remove"')
    sp.set_input_files('#sve-' + psid, VT + '/short.mp4')
    sp.wait_for_function("()=>window.__kb.ev(\"(S.stock.filter(function(k){return k.name==='Plain listed piece'})[0].vid||{}).b||''\")!=='%s'" % pv['b'], timeout=180000)
    pv2 = [x for x in s('/api/myshop')['items'] if x['name'] == 'Plain listed piece'][0]['vid']
    ok(pv2 and pv2['b'] != pv['b'] and abs(pv2['dur'] - 9) < 0.3 and an.evaluate(HEAD, ['/videos/%s-l.mp4' % pv['b'], None])['status'] == 404, 'Change: the new video replaces the old one, whose files are deleted')
    sp.evaluate(EV, "A.veRemove('%s')" % psid); sp.wait_for_timeout(300)
    ok([x for x in s('/api/myshop')['items'] if x['name'] == 'Plain listed piece'][0]['vid'] is not None, 'Remove needs a second tap')
    sp.evaluate(EV, "A.veRemove('%s')" % psid); sp.wait_for_timeout(1500)
    ok([x for x in s('/api/myshop')['items'] if x['name'] == 'Plain listed piece'][0]['vid'] is None and an.evaluate(HEAD, ['/videos/%s-l.mp4' % pv2['b'], None])['status'] == 404, 'Remove deletes the video')

    # ---------- 5c. reminder 3 days before the Instagram copy goes (21B)
    rb = upload3(sp); s('/api/items', 'POST', dict(PIECE, name='Reminder dress', video=rb, photos=[photo(sp)]))
    sql("UPDATE videos SET created_at = %d WHERE b = '%s'" % (int(__import__('time').time() * 1000) - 27 * 86400000 - 3600000, rb))
    cron('0+16+*+*+*'); an.wait_for_timeout(3000)
    nt = sql("SELECT text FROM notes WHERE type = 'vid'")
    ok(len(nt) == 1 and 'Reminder dress' in nt[0]['text'] and 'deleted on' in nt[0]['text'] and 'Save video' in nt[0]['text'], 'reminder 3 days before: "%s"' % (nt[0]['text'] if nt else nt))
    cron('0+4+*+*+*'); an.wait_for_timeout(3000)
    ok(len(sql("SELECT text FROM notes WHERE type = 'vid'")) == 1, 'only one reminder per video')

    # ---------- 6. a phone that can't prepare videos
    o, opg = signin(b, 'voldphone@x.com', init="delete window.VideoEncoder;try{Object.defineProperty(window,'VideoEncoder',{value:undefined})}catch(e){}")
    shop(o, 'Old Phone Closet'); opg.reload(); opg.wait_for_timeout(1500); opg.evaluate(EV, "S.sheet=null;A.setMode('seller')"); opg.wait_for_timeout(400)
    opg.evaluate(EV, "A.stockAdd()"); opg.wait_for_timeout(300)
    opg.set_input_files('#svp', VT + '/short.mp4'); opg.wait_for_timeout(1500)
    ok('This phone can’t prepare videos' in opg.locator('body').inner_text() and opg.evaluate(EV, "S.addF.list.length") == 0, 'old phone: plain message, no video piece')
    av = ad('/api/admin/videos')
    ok(av['cant']['n'] == 1 and av['cant']['people'] == 1 and any('no video tools' in k for k in av['cant']['phones']), 'Admin count: 1 time, 1 seller, with the phone type')
    ok(av['videos'] >= 3 and av['bytes'] > 1e6, 'Admin count: videos on Kabati and how much is stored')
    ok(o('/api/admin/videos')['status'] == 403, 'the count is for admins only')
    adp.evaluate(EV, "A.setMode('admin');S.aView='errors';render()"); adp.wait_for_timeout(1500)
    t = adp.locator('main').first.inner_text()
    ok('A phone couldn’t prepare a video 1 time (1 seller)' in t and 'no video tools × 1' in t, 'Admin → Errors shows the video card')

    # ---------- 7. the buyer plays a video
    bu, bp = signin(b, 'vbuyer@x.com', w=360)
    bp.evaluate(EV, "A.setMode('buyer')"); bp.wait_for_timeout(800)
    idx = bp.evaluate(EV, "feedList().map(function(x){return x.name}).indexOf('Trimmed video top')")
    ok(idx >= 0, 'buyer sees the video piece in the feed')
    bp.evaluate(EV, "S.idx=%d;S.photo=0;render()" % idx); bp.wait_for_timeout(400)
    bt = bp.locator('[data-a=playVid]').inner_text()
    ok(bt.startswith('▶ 0:15 · ') and bt.endswith('MB') and bp.locator('#pv').count() == 0, 'tap to play, with length and size shown, nothing plays by itself: "%s"' % bt)
    ok('Videos this month' not in bp.locator('#app').inner_text(), 'no "videos this month" total')
    sharp_txt = bt
    bp.evaluate(EV, "A.openMode&&A.openMode()"); bp.wait_for_timeout(400)
    if bp.locator('.sheet').count() == 0: bp.evaluate(EV, "S.sheet='mode';render()"); bp.wait_for_timeout(300)
    t = bp.locator('.sheet').inner_text()
    ok('Video quality' in t and 'Automatic' in t and 'Data saver' in t and 'Always sharp' in t, '⋯ menu: Video quality with three choices')
    bp.click('[data-a=vidQ][data-v=light]'); bp.wait_for_timeout(300)
    ok('lighter copy' in bp.locator('.sheet').inner_text(), 'Data saver picked')
    bp.evaluate(EV, "S.sheet=null;render()"); bp.wait_for_timeout(300)
    light_txt = bp.locator('[data-a=playVid]').inner_text()
    ok(light_txt != sharp_txt and float(light_txt.split('· ')[1].split(' ')[0]) < float(sharp_txt.split('· ')[1].split(' ')[0]), 'Data saver shows the lighter copy’s size: "%s"' % light_txt)
    bp.click('[data-a=vidQ][data-v=sharp]') if bp.locator('[data-a=vidQ]').count() else bp.evaluate(EV, "A.vidQ('sharp')"); bp.wait_for_timeout(300)
    ok(bp.locator('[data-a=playVid]').inner_text() == sharp_txt, '"Always sharp" shows the sharper copy')
    reqs = []
    bp.on('request', lambda r: reqs.append(r.url) if '/videos/' in r.url else None)
    bp.click('[data-a=playVid]'); bp.wait_for_selector('#pv', timeout=20000); bp.wait_for_timeout(1500)
    pv = bp.evaluate("()=>{const v=document.getElementById('pv');return {src:v.src.slice(0,5),muted:v.muted,controls:v.controls,inline:v.playsInline,t:v.currentTime,paused:v.paused,w:v.videoWidth}}")
    ok(pv['src'] == 'blob:' and pv['muted'] and pv['controls'] and pv['inline'] and pv['w'] == 540, 'video plays inside the card: sharp copy, no sound, with the player’s controls (incl. full screen)')
    ok(pv['t'] > 0.3 and not pv['paused'], 'it is playing (%.1f s in)' % pv['t'])
    ok(len(reqs) == 1 and reqs[0].endswith('-s.mp4'), 'one download, of the sharp copy')
    t0 = bp.evaluate("()=>document.getElementById('pv').currentTime")
    bp.evaluate(EV, "render()"); bp.wait_for_timeout(300)
    ok(bp.evaluate("()=>document.getElementById('pv').currentTime") >= t0 - 0.2, 'a screen redraw doesn’t restart the video')
    ok(bp.evaluate(EV, "document.documentElement.scrollWidth<=360"), 'fits a 360px phone while playing')
    bp.evaluate("()=>{const v=document.getElementById('pv');v.currentTime=v.duration-0.4;}"); bp.wait_for_timeout(1800)
    ok(bp.locator('#pv').count() == 0 and bp.locator('[data-a=playVid]').inner_text().startswith('↻ Replay'), 'when it ends: back to the photo, with Replay')
    bp.click('[data-a=playVid]'); bp.wait_for_selector('#pv', timeout=20000); bp.wait_for_timeout(500)
    ok(len(reqs) == 1, 'replay comes from the phone’s saved copy: no new download')
    ok(bp.evaluate("()=>caches.open('kb-vid').then(c=>c.keys()).then(k=>k.length)") == 1, 'the watched video is kept on the phone')
    bp.evaluate(EV, "S.idx=S.idx+1;S.playing=null;render()"); bp.wait_for_timeout(300)
    ok(bp.locator('#pv').count() == 0, 'moving to the next piece stops the video')
    # ▶ on small pictures (shop page)
    bp.evaluate(EV, "A.goShop(feedList().concat(items()).filter(function(x){return x.name==='Trimmed video top'})[0].shop)"); bp.wait_for_timeout(1500)
    ok('▶ 0:15' in bp.locator('#app').inner_text(), 'shop page: ▶ 0:15 on the small picture')
    ok(bp.evaluate(EV, "document.documentElement.scrollWidth<=360"), 'shop page fits a 360px phone')

    # ---------- 8. delete my account removes the videos
    r = s('/api/me/delete', 'POST', {'confirm': 'DELETE'})
    if r.get('status') != 200: r = s('/api/me/delete', 'POST', {'sure': True, 'confirm': 'DELETE', 'type': 'DELETE'})
    gone = an.evaluate(HEAD, ['/videos/%s-l.mp4' % mine['vid']['b'], None])['status'] == 404 and an.evaluate(HEAD, ['/videos/%s-l.mp4' % fresh, None])['status'] == 404
    ok(r.get('status') == 200 and gone and not sql("SELECT b FROM videos WHERE user_id NOT IN (SELECT id FROM users)"), 'Delete my account: every video and its record is deleted (%s)' % r.get('error', 'ok'))
    b.close()
print('%d/%d passed' % (sum(res), len(res)))
