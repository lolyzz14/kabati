# Complaint flow through the screens: buyer opens with a photo, seller sorts it, buyer confirms, buyer rates.
exec(open('tools/tests/ui_trust_cf.py').read().split('with sync_playwright() as p:')[0])
import json
def apif(pg): return lambda path, method='GET', body=None: pg.evaluate("([p,m,b])=>fetch(p,{method:m,headers:{'content-type':'application/json'},body:b?JSON.stringify(b):undefined}).then(async r=>({status:r.status,...(await r.json())}))", [path, method, body])
with sync_playwright() as p:
    b = p.chromium.launch(executable_path='/usr/bin/google-chrome', args=['--no-sandbox'])
    spg,sc=signin(b,'s1@x.com'); s=apif(spg); bpg,bc=signin(b,'b2@x.com'); bu=apif(bpg)
    it=s('/api/items','POST',{'name':'Blouse','price':900,'cat':'top','size':10,'cond':'Good'})['item']
    r=s('/api/reqs','POST',{'buyer':'@cee','items':[{'id':it['id'],'price':900}],'opt':'home','deliv':100})['req']
    bu('/api/req/%s/pay'%r['code'],'POST',{'mpesa':'ZZ12345678','ship':{'name':'B','phone':'0722000111','how':'home','area':'K'}}); s('/api/reqs/%d/paid'%r['sid'],'POST')
    oid=[o for o in s('/api/reqs')['orders'] if o['reqId']=='r%d'%r['sid']][0]['id']; s('/api/orders/%d/step'%oid,'POST',{'status':'onway','details':{'type':'rider','name':'Joe','eta':'5pm'}})
    bpg.goto(BASE+'/?orders=1'); bpg.wait_for_timeout(2000)
    bpg.locator('[data-a=issue][data-v=o%d]'%oid).last.click(); bpg.wait_for_timeout(400)
    bc('[data-a=cType][data-v=damaged]'); bc('[data-a=cDiff]')
    bpg.locator('input[data-file=case]').set_input_files('/tmp/px.png'); bpg.wait_for_timeout(2000)
    print('photo added:', bpg.locator('text=1 added ✓').count())
    bc('[data-a=cContact][data-v=wa]'); bc('[data-a=cReview]'); bc('[data-a=cSend]'); bpg.wait_for_timeout(1200); print('buyer toast:', toast(bpg))
    spg.goto(BASE); spg.wait_for_timeout(1500); sc('[data-a=openMode]'); sc('[data-a=setMode][data-v=seller]'); spg.wait_for_timeout(1500)
    print('home banner:', spg.locator('text=/complaint.* need/').count())
    sc('[data-a=sNav][data-v=issues]'); spg.wait_for_timeout(800)
    sc('[data-a=sSortOpen][data-v=s%d]'%oid); sc('[data-a=sSortHow]',1); sc('[data-a=sSortSend][data-v=s%d]'%oid); spg.wait_for_timeout(1200); print('seller toast:', toast(spg))
    bpg.reload(); bpg.wait_for_timeout(2000); bpg.locator('[data-a=bSorted][data-v="o%d|yes"]'%oid).click(); bpg.wait_for_timeout(1200); print('buyer toast 2:', toast(bpg))
    print('case now:', [o['case']['status'] for o in bu('/api/orders')['orders'] if o['id']==oid])
    bpg.locator('[data-a=allGood][data-v=o%d]'%oid).click(); bpg.wait_for_timeout(1500)
    for q in ['desc|1','time|1','again|0']: bc('[data-a=rateQ][data-v="%s"]'%q)
    bc('[data-a=rateSend]'); bpg.wait_for_timeout(1000); print('rate toast:', toast(bpg))
    print('ERRORS', errs)
