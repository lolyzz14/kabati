# Fix (7 Dec 2026): saving a size, search, alert setting or Quiet at night used to wipe the people
# a buyer shops for. Checks the fix, and that people lost before it come back from their posts.
# Run against: npx wrangler dev --local --test-scheduled --var DEV_SHOW_CODES:1 --port 8787 (fresh state).
import subprocess, json
from playwright.sync_api import sync_playwright
BASE = 'http://localhost:8787'
def sql(q):
    r = subprocess.run(['npx', 'wrangler', 'd1', 'execute', 'DB', '--local', '--json', '--command', q], capture_output=True, text=True, cwd='.')
    try: return json.loads(r.stdout)[0]['results']
    except Exception: print('SQL ERR', r.stdout[-300:], r.stderr[-300:]); return []
P = F = 0
def ok(c, msg):
    global P, F
    if c: P += 1
    else: F += 1
    print(('PASS ' if c else 'FAIL ') + msg)
def signin(b, email):
    pg = b.new_page(); pg.goto(BASE); pg.wait_for_timeout(900)
    def c(sel, n=0): pg.locator(sel).nth(n).click(); pg.wait_for_timeout(300)
    c('[data-a=openMode]'); c('[data-a=signInOpen]'); pg.fill('#siemail', email); c('[data-a=siSend]'); pg.wait_for_timeout(400)
    code = pg.locator('text=/Test code/').inner_text().split('Test code: ')[1][:6]; pg.fill('#sicode', code); pg.wait_for_timeout(1200)
    f = lambda path, method='GET', body=None: pg.evaluate("([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json())}))", [path, method, body])
    return f, pg

with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    subprocess.run(['curl', '-s', BASE + '/api/me'], capture_output=True)
    sql("INSERT OR REPLACE INTO config (key, value) VALUES ('pilot', '{\"gate\":false}')")
    B, pg = signin(b, 'keep@x.com')
    r = B('/api/wants/people', 'PUT', {'people': [{'name': 'Mum', 'g': 'w', 'sizes': [14]}, {'name': 'Otieno', 'g': 'm', 'sizes': ['L']}]})
    ok(r['status'] == 200 and len(r['people']) == 2, 'two people added')
    r = B('/api/wants', 'POST', {'who': 'Mum', 'g': 'w', 'type': 'jeans', 'det': {}, 'sizes': [14], 'max': 1500})
    ok(r['status'] == 200, 'a post for Mum')
    r = B('/api/buyer/prefs', 'PUT', {'size': [12], 'searches': [], 'mute': {'all|fast': 1}, 'quiet': True})
    ok(r['status'] == 200, 'buyer saves size, mute and quiet nights')
    d = B('/api/wants')
    ok([x['name'] for x in d['people']] == ['Mum', 'Otieno'], 'people are still there after saving prefs: %s' % d['people'])
    pr = B('/api/buyer')['prefs']
    ok(pr.get('size') == [12] and pr.get('quiet') is True and pr.get('mute') == {'all|fast': 1}, 'and the prefs themselves saved')
    # In the app: change size the normal way (syncBuyer) and check people survive.
    pg.evaluate("()=>window.__kb.ev(\"S.size=[10];syncBuyerNow()\")"); pg.wait_for_timeout(1200)
    d = B('/api/wants')
    ok(len(d['people']) == 2 and B('/api/buyer')['prefs'].get('size') == [10], 'changing size in the app keeps the people')

    # People lost before the fix come back from their posts (Otieno had no posts, so he stays gone).
    sql("UPDATE buyer_prefs SET data = json_remove(data, '$.people') WHERE user_id = (SELECT id FROM users WHERE email = 'keep@x.com')")
    ok(B('/api/buyer')['prefs'].get('people') is None, '(people wiped, as the old bug did)')
    d = B('/api/wants')
    ok([x['name'] for x in d['people']] == ['Mum'] and d['people'][0]['g'] == 'w' and d['people'][0]['sizes'] == [14], 'Mum comes back from her post, with Women’s and size 14: %s' % d['people'])
    ok([x['name'] for x in B('/api/wants')['people']] == ['Mum'], 'and is saved (second load the same)')
    r = B('/api/wants', 'POST', {'who': 'Mum', 'g': 'w', 'type': 'dress', 'det': {}, 'sizes': [14], 'max': 0})
    ok(r['status'] == 200, 'a new post for Mum works again')
    b.close()
print('\n%d passed, %d failed' % (P, F))
