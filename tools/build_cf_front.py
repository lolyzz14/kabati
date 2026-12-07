"""Builds public/index.html for the Cloudflare app from the test version.
Adds: real icons + manifest, service worker, sign-in (Google + email code), admin only for admins."""
import re, subprocess, sys
src = 'tools/prototype/index.html'
dst = 'public/index.html'
s = open(src).read()

def chk(tag):
    i = s.find('<script>'); j = s.rfind('</script>')
    open('/tmp/cf.js', 'w').write(s[i+8:j])
    r = subprocess.run(['node', '--check', '/tmp/cf.js'], capture_output=True, text=True)
    if r.returncode:
        print('BROKE', tag[:80]); print(r.stderr[:500]); sys.exit(1)

def rep(a, b, n=1):
    global s
    c = s.count(a); assert c == n, (c, a[:90]); s = s.replace(a, b); chk(a)

# 1. icons and manifest instead of the inline pictures
s = re.sub(r'<link rel="apple-touch-icon" href="data:image/png;base64,[^"]+">', '<link rel="apple-touch-icon" href="/icons/apple-touch-icon.png">', s)
s = re.sub(r'<link rel="icon" type="image/png" href="data:image/png;base64,[^"]+">', '<link rel="icon" type="image/png" href="/icons/favicon-32.png">\n<link rel="manifest" href="/manifest.webmanifest">', s)
assert 'manifest.webmanifest' in s and 'base64,iVBOR' not in s[:20000]

# 2. who is signed in
rep("var S;\ntry{var saved=localStorage.getItem(KEY);",
    "var ME={user:null,signIn:{google:false,email:false}},SIGNOK=false;try{ME.user=JSON.parse(localStorage.getItem('kb_me')||'null');}catch(e){}var SI={step:'start',email:'',code:'',busy:false,err:''};\n"
    "function loadMe(){fetch('/api/me',{credentials:'same-origin'}).then(function(r){return r.json();}).then(function(d){ME=d;if(d.user){loadBuyer();loadNotes();loadBuyerOrders();var pq=null;try{pq=localStorage.getItem('kb_preq');}catch(e){}if(pq)setTimeout(function(){openPayLink(pq);},400);}checkPush();try{if(d.user)localStorage.setItem('kb_me',JSON.stringify(d.user));else localStorage.removeItem('kb_me');}catch(e){}var ap=document.getElementById('app');if(ap)ap.style.visibility='';if(S.sheet==='welcome'&&d.user&&!d.user.welcome&&!WPREVIEW)S.sheet=null;if(SIGNOK&&!(d.user&&d.user.welcome))setTimeout(function(){say('You’re signed in.');},50);SIGNOK=false;if(S.mode==='admin'&&!(ME.user&&ME.user.admin))S.mode='buyer';render();}).catch(function(){});}\n"
    "var S;\ntry{var saved=localStorage.getItem(KEY);")

# 3. account block at the top of the ⋯ menu; Admin only for admins
rep("""h+='<p class="h2" style="margin:0 0 4px">Test menu</p><p class="small muted" style="margin:0 0 12px">Only in this test version. View the app as:</p>'+[['buyer','Buyer','Browse, react, order and track'],['seller','Seller','Dashboard, orders, Pro plan, launch kit'],['admin','Admin','Gift Pro to selected shops']].map(""",
    """h+=(ME.user?'<div class="card row" style="justify-content:space-between;align-items:center;flex-wrap:nowrap;gap:10px;margin:0 44px 12px 0"><span class="small" style="min-width:0;overflow:hidden;text-overflow:ellipsis">Signed in as<br><strong>'+esc(ME.user.email)+'</strong></span><button class="pill sm" data-a="signOut">Sign out</button></div><p style="margin:-6px 44px 12px 0;text-align:right"><button class="link tiny" style="font-weight:400;opacity:.75" data-a="delOpen">Delete my account</button></p>':'<button class="pill dark" style="width:calc(100% - 44px);margin:0 0 12px" data-a="signInOpen">Sign in</button>')+'<p class="h2" style="margin:0 0 4px">View the app as</p><p class="small muted" style="margin:0 0 12px">Sample shops for now, while we connect real ones.</p>'+[['buyer','Buyer','Browse, react, order and track'],['seller','Seller','Dashboard, orders, Pro plan, launch kit']].concat(ME.user&&ME.user.admin?[['admin','Admin','Gift Pro, cases, suspicious shops']]:[]).map(""")
rep("setMode:function(v){S.mode=v;", "setMode:function(v){if(v==='admin'&&!(ME.user&&ME.user.admin)){say('Admin is only for Kabati staff.');return;}S.mode=v;")

# 4. sign-in sheet
rep("S.sheet==='stillCheck'?'Weekly check'", "S.sheet==='signin'?'Sign in':S.sheet==='welcome'?'Welcome to Kabati':S.sheet==='invite'?'Invite a shop':S.sheet==='invited'?'Welcome':S.sheet==='tpl'?'Messages for buyers':S.sheet==='bales'?'Bales':S.sheet==='help'?'Help':S.sheet==='crop'?'Crop':S.sheet==='igsave'?'Instagram':S.sheet==='baleForm'?'Bale':S.sheet==='stillCheck'?'Weekly check'")
rep(" if(S.sheet==='stillCheck'){", r""" if(S.sheet==='invite')h+=inviteSheet();
 if(S.sheet==='invited')h+=invitedSheet();
 if(S.sheet==='tpl')h+=tplSheet();
 if(S.sheet==='bales')h+=balesSheet();
 if(S.sheet==='help')h+=helpSheet();
 if(S.sheet==='crop'&&CROPV)h+=cropSheet();
 if(S.sheet==='igsave')h+=igSheet();
 if(S.sheet==='baleForm'&&BALED)h+=baleFormSheet();
 if(S.sheet==='welcome'&&!ME.user)h+=foWelcome();
 else if(S.sheet==='welcome'){var wo=function(v,ic,t,sub){return '<button data-a="welcomeGo" data-v="'+v+'" style="display:flex;gap:14px;align-items:center;width:100%;text-align:left;border:2px solid var(--ink);background:var(--card);color:var(--ink);border-radius:16px;padding:16px;margin-top:10px"><span style="font-size:30px">'+ic+'</span><span><strong style="display:block;font-size:17px">'+t+'</strong><span class="small muted">'+sub+'</span></span></button>';};
  h+='<p class="serif" style="margin:0 44px 6px 0;font-size:26px;font-weight:800;line-height:1.2">Welcome to Kabati</p><p class="small" style="margin:0;line-height:1.6">You’re in. You can shop on Kabati, and you can also sell here. What would you like to do first?</p>'+wo('buyer','🛍️','Shop','Find pieces from Kenyan Instagram shops, in your size.')+wo('seller','🏷️','Sell','Your Instagram shop, organised. Free to open.')+'<p class="tiny muted" style="margin:14px 0 0;line-height:1.5">You can switch between shopping and selling any time from the ⋯ menu at the top.</p>';
 }
 if(S.sheet==='signin')h+=foSignSheet();
 if(S.sheet==='stillCheck'){""")
rep(" wkOpen:function(){", r""" welcomeGo:function(v){if(ME.user){ME.user.welcome=false;try{localStorage.setItem('kb_me',JSON.stringify(ME.user));}catch(e){}}fetch('/api/me/welcomed',{method:'POST',credentials:'same-origin'}).catch(function(){});S.sheet=null;S.mode=v==='seller'?'seller':'buyer';render();window.scrollTo(0,0);},
 signInOpen:function(){SI={step:'start',email:SI.email||'',code:'',busy:false,err:''};S.sheet='signin';render();},
 siBack:function(){SI.step='start';SI.err='';SI.code='';render();},
 siSend:function(){var e=String(SI.email||'').trim();if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)){SI.err='That email doesn’t look right.';render();return;}SI.busy=true;SI.err='';render();
  fetch('/api/auth/email/start',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({email:e})}).then(function(r){return r.json().then(function(d){return {ok:r.ok,d:d};});}).then(function(x){SI.busy=false;if(!x.ok){SI.err=x.d.error||'Something went wrong.';}else{SI.step='code';SI.dev=x.d.devCode||'';}render();var c=document.getElementById('sicode');if(c)c.focus();}).catch(function(){SI.busy=false;SI.err='No connection. Try again.';render();});},
 siVerify:function(){var c=String(SI.code||'').replace(/\D/g,'');if(c.length!==6){SI.err='Type the 6-digit code.';render();return;}SI.busy=true;SI.err='';render();
  fetch('/api/auth/email/verify',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({email:SI.email,code:c})}).then(function(r){return r.json().then(function(d){return {ok:r.ok,d:d};});}).then(function(x){SI.busy=false;if(!x.ok){SI.err=x.d.error||'Something went wrong.';render();return;}ME.user=x.d.user;S.sheet=null;SI={step:'start',email:'',code:'',busy:false,err:''};render();say('Signed in as '+ME.user.email+'.');loadMe();}).catch(function(){SI.busy=false;SI.err='No connection. Try again.';render();});},
 signOut:function(){fetch('/api/logout',{method:'POST',credentials:'same-origin'}).then(function(){ME.user=null;if(S.mode==='admin')S.mode='buyer';S.sheet=null;render();say('Signed out.');});},
 wkOpen:function(){""")
rep("else if(k==='lateIn')", "else if(k==='siEmail')SI.email=el.value;else if(k==='siCode')SI.code=el.value;else if(k==='lateIn')")

# 5. start-up: who am I, Google result, service worker
rep("\nrender();\n})();\n</script>",
    "\nif(ME.user&&ME.user.welcome&&!S.sheet&&!FO.chosen)S.sheet='welcome';loadLearned();NOTES.length=0;(function(){var c=function(o){Object.keys(o||{}).forEach(function(k){if(Number(k)<100000)delete o[k];});};c(S.reactions);c(S.offers);c(S.watch);if(S.followed)delete S.followed.mtumba_queen;var q=new URLSearchParams(location.search);if(q.get('alerts')){S.mode='buyer';S.screen='alerts';S.sheet=null;history.replaceState(null,'',location.pathname);}})();document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible'&&ME.user){loadNotes();reloadOrders();}});S.preqs=[];S.sOrders=[];S.orders=[];S.sQs=[];S.holds={};if(!S.payReal){S.pay.num='';S.pay.name='';S.payReal=1;}(function(){var q=new URLSearchParams(location.search),pc=q.get('p');if(pc&&/^[A-Z0-9]{6}$/.test(pc)){history.replaceState(null,'',location.pathname);setTimeout(function(){openPayLink(pc);},300);}if(q.get('orders')){S.mode='buyer';S.screen='purchases';S.sheet=null;history.replaceState(null,'',location.pathname);}})();document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible'&&ME.user&&MY&&(MY.waCode||(MY.igIn&&MY.igState!=='ok')))loadMine();});\n"
    "(function(){var q=new URLSearchParams(location.search),iv=q.get('invite');if(iv&&/^[a-z0-9._]{2,30}$/.test(iv)){INVITED=iv;S.sheet='invited';history.replaceState(null,'',location.pathname);}})();\n"
    "var WPREVIEW=/[?&]welcome=1/.test(location.search);if(WPREVIEW){S.sheet='welcome';history.replaceState(null,'',location.pathname);}\n"
    "(function(){var q=new URLSearchParams(location.search);var r=q.get('signin');if(r==='ok'&&!ME.user){var ap=document.getElementById('app');if(ap){ap.style.visibility='hidden';setTimeout(function(){ap.style.visibility='';},3000);}}})();\n"
    "render();\n"
    "(function(){var q=new URLSearchParams(location.search);var r=q.get('signin');if(r){history.replaceState(null,'',location.pathname);if(r==='ok'){SIGNOK=true;return;}setTimeout(function(){say(r==='unavailable'?'Google sign-in isn’t set up yet.':'Sign-in didn’t work. Please try again.');},300);}})();\n"
    "loadMe();\n"
    "if('serviceWorker' in navigator){var hadSW=!!navigator.serviceWorker.controller;navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'}).then(function(r){r.update().catch(function(){});document.addEventListener('visibilitychange',function(){if(document.visibilityState==='visible')r.update().catch(function(){});});}).catch(function(){});var swReloaded=false;navigator.serviceWorker.addEventListener('controllerchange',function(){if(!hadSW||swReloaded)return;swReloaded=true;location.reload();});}\n"
    "})();\n</script>")

# 6. local storage key separate from the test version
rep("var KEY = 'kabati-demo-v1';", "var KEY = 'kabati-app-v1';")

# ================= Stage 2: real shops and pieces =================
rep("function items(){var m=saleMap();", "function items(){var m=saleMap();if(!REALOK)return [];")
rep("o.held=!o.sold&&!!(S.holds||{})[i.id];return o;});}", "o.held=!o.sold&&(!!(S.holds||{})[i.id]||!!i.srvHold);return o;});}")
rep("function stockItems(){return (S.stock||[]).filter(stockLive).map(function(k,n){var at=k.shownAt||k.made;return {id:1000+Number(String(k.sid).replace(/\\D/g,'')||n),",
    "function stockItems(){return (S.stock||[]).filter(stockLive).map(function(k,n){var at=k.shownAt||k.made;return {id:k.id||(1000+Number(String(k.sid).replace(/\\D/g,'')||n)),srvHold:!!k.srvHold,")
rep("var S;\ntry{var saved=localStorage.getItem(KEY);", r"""var PLACESJS=PLACESJS_HERE;var WACC=WACC_HERE;
function plLabel(n,ci){var c=COUNTIES[ci];return n&&n!==c?n+', '+c:c;}
function plNorm(x){return String(x||'').toLowerCase().replace(/['’`]/g,'').replace(/[\/\-().,]+/g,' ').replace(/\s+/g,' ').trim();}
function plDist(a,b,max){if(Math.abs(a.length-b.length)>max)return max+1;var p=[],c,i,j;for(j=0;j<=b.length;j++)p[j]=j;for(i=1;i<=a.length;i++){c=[i];var lo=i;for(j=1;j<=b.length;j++){c[j]=Math.min(p[j]+1,c[j-1]+1,p[j-1]+(a[i-1]===b[j-1]?0:1));if(c[j]<lo)lo=c[j];}if(lo>max)return max+1;p=c;}return p[b.length];}
var PLIDX=null;function plIndex(){if(PLIDX)return PLIDX;var al={},lr={};Object.keys(ALIASES).forEach(function(a){var t=ALIASES[a];(al[t]=al[t]||[]).push(a);});(typeof LEARNED!=='undefined'?LEARNED:[]).forEach(function(l){var k=l[1]+'|'+l[2]+'|'+l[3];(lr[k]=lr[k]||[]).push(l[0]);});PLIDX=[];
 COUNTIES.forEach(function(c,i){PLIDX.push({e:[c,i,'','c',-1-i],n:plNorm(c),cs:'',al:[]});});
 PLACES.forEach(function(p,i){PLIDX.push({e:[p[0],p[1],p[2],p[3],i],n:plNorm(p[0]),cs:plNorm(p[2]),al:(al[p[0]]||[]).map(function(a){return [a,plNorm(a)];}).concat((lr[p[0]+'|'+p[1]+'|'+p[2]]||[]).map(function(t){return ['',t];}))});});return PLIDX;}
function plFind(q){q=plNorm(q);if(q.length<2)return [];var qs=q.replace(/ /g,''),KO={c:0,t:1,p:2,w:3},X=plIndex(),hit=[];
 var pre=function(n){return n.indexOf(q)===0||n.replace(/ /g,'').indexOf(qs)===0;},word=function(n){return n.split(' ').some(function(w){return w.indexOf(q)===0;});};
 X.forEach(function(x){var sc=9,via='';if(pre(x.n))sc=0;else{x.al.forEach(function(a){if(sc>0&&pre(a[1])){sc=0;via=a[0];}});if(sc>0&&word(x.n))sc=1;else if(sc>1&&x.cs&&(pre(x.cs)||word(x.cs)))sc=2;}if(sc<9)hit.push([sc,x,via]);});
 if(!hit.length&&qs.length>=4){var mx=qs.length>=7?2:1;X.forEach(function(x){var best=9,via='';var tryOne=function(n,v){var t=n.replace(/ /g,'');var d=Math.min(plDist(qs,t,mx),plDist(qs,t.slice(0,qs.length),mx));n.split(' ').forEach(function(w){if(w.length>=4)d=Math.min(d,plDist(qs,w,mx));});if(d<best){best=d;via=v;}};tryOne(x.n,'');x.al.forEach(function(a){tryOne(a[1],a[0]);});if(best<=mx)hit.push([3+best,x,via,1]);});}
 return hit.sort(function(a,b){return a[0]-b[0]||KO[a[1].e[3]]-KO[b[1].e[3]]||a[1].e[0].localeCompare(b[1].e[0]);}).slice(0,8).map(function(h){var e=h[1].e.slice();e[5]=h[2];e[6]=!!h[3];return e;});}
function plSub(e){var c=COUNTIES[e[1]]+' County';return (e[3]==='c'?'Whole county':e[3]==='w'?'Ward · '+e[2]+', '+c:e[3]==='t'?'Town · '+c:'Area · '+c)+(e[5]?' · also spelled '+e[5]:'');}
function placeBox(D,inKey,target,label,id){var picked=!!D.pick,res=picked?[]:plFind(D.city);if(!picked){var qn=plNorm(D.city);D.fz=res.length&&res[0][6]?qn:'';if(!res.length&&qn.length>=4)D.miss=qn;}
 var h='<div class="stack" style="gap:6px"><label class="lbl" for="'+id+'" style="margin:0">'+label+'</label><input id="'+id+'" type="text" autocomplete="off" data-in="'+inKey+'" data-live="1" value="'+esc(D.city||'')+'" placeholder="Type your ward, town or area" style="width:100%;box-sizing:border-box;font-size:16px;border:2px solid '+(picked?'var(--ink)':'var(--ink)')+';border-radius:12px;padding:12px;background:var(--card);color:var(--ink)">';
 if(picked)h+='<p class="tiny" style="margin:0;font-weight:700">✓ '+esc(plLabel(D.pick.n,D.pick.c))+(D.pick.cons?' · '+esc(D.pick.cons):'')+'</p>';
 else if(res.length)h+=(res[0][6]?'<p class="tiny muted" style="margin:0">Did you mean:</p>':'')+'<div class="stack" style="gap:0;border:2px solid var(--line);border-radius:12px;overflow:hidden;background:var(--card)">'+res.map(function(e,i){return '<button data-a="placePick" data-v="'+target+'|'+e[4]+'" style="text-align:left;padding:10px 14px;background:none;border:none;'+(i?'border-top:1px solid var(--line);':'')+'color:var(--ink)"><strong style="display:block;font-size:16px">📍 '+esc(e[0])+'</strong><span class="tiny muted">'+esc(plSub(e))+'</span></button>';}).join('')+'</div>';
 else if(String(D.city||'').trim().length>=2)h+='<p class="tiny muted" style="margin:0;line-height:1.5">Nothing matches yet. Try your ward, your town, or the nearest big town. You can also pick your county.</p>';
 else h+='<p class="tiny muted" style="margin:0">Then tap it in the list. Every ward in Kenya is here.</p>';
 return h+'</div>';}
function plPickFrom(v){var n=Number(v);if(n<0){var ci=-1-n;return {n:COUNTIES[ci],c:ci,cons:'',k:'c'};}var p=PLACES[n];return p?{n:p[0],c:p[1],cons:p[2],k:p[3]}:null;}
var REAL=true,REALOK=false,MY=null,MYLOADED=false,FULL={},SHOPDRAFT={ig:'',name:'',city:'',pick:null,area:'',wa:'',waC:'KE'},SHOPBUSY=false;
function api(path,opts){opts=opts||{};opts.credentials='same-origin';if(opts.body&&typeof opts.body!=='string'&&!(opts.body instanceof Blob)){opts.headers=Object.assign({'content-type':'application/json'},opts.headers||{});opts.body=JSON.stringify(opts.body);}return fetch(path,opts).then(function(r){return r.json().catch(function(){return {};}).then(function(d){if(!r.ok)throw new Error(d.error||(r.status>=500?'Kabati is having a problem. Try again in a minute.':r.status===429?'Too many tries. Wait a minute and try again.':'Something went wrong. Please try again.'));return d;});},function(){throw new Error(navigator.onLine===false?'No internet connection. Check it and try again.':'Couldn’t reach Kabati. Check your internet and try again.');});}
function realShop(sh){return {handle:sh.ig?'@'+sh.ig:(sh.name||sh.handle),name:sh.name,code:sh.code,since:String(sh.since),area:sh.area||'',location:(function(){var lb=sh.place&&sh.place!==sh.city?sh.place+', '+sh.city:sh.city;return sh.stall?[sh.location,sh.area&&sh.area!==sh.place?sh.area:'',lb].filter(Boolean).join(', '):(lb?'Online only · sends from '+lb:'');})(),igName:sh.ig||'',switched:sh.switched||null,waNum:sh.wa||'',waOk:!!sh.waOk,hours:sh.hours||'',landmark:sh.landmark||'',deliv:[],delivery:'',buyers:0,back:0,sales:0,level:'New',stall:!!sh.stall,ig:!!sh.ig,wa:!!sh.wa,waNum:sh.wa||'',reviewsOn:true,reviews:[],real:true};}
function realMeta(sh){return {city:sh.place&&sh.place!==sh.city?sh.place+', '+sh.city:(sh.city||'Nairobi'),days:sh.days||['mon','tue','wed','thu','fri','sat'],cutoff:sh.cutoff||'',showArea:!!sh.stall&&sh.showArea!==false,logo:sh.logo||'',col:'#1A1410'};}
function realPiece(it){var home=it.cat==='home'||it.cat==='pillow';return {id:it.id,rid:it.rid,shop:it.shop,code:it.code,name:it.name,price:it.price,cat:home?'pillow':it.cat,sub:it.sub,size:home?null:it.size,home:home,g:typeof it.size==='string'?'m':'w',cond:it.cond,tone:it.tone,hours:Math.max(1,Math.round((Date.now()-it.created)/3600000)),wants:it.wants||0,pricey:it.pricey||0,offer:it.offer||0,img:it.photos[0]||null,imgs:it.photos.length?it.photos:null,vid:it.vid||null,sold:it.status==='sold',srvHold:it.status==='hold'};}
function realStock(it){return {sid:'r'+it.rid,rid:it.rid,id:it.id,name:it.name,cat:it.cat==='pillow'?'home':it.cat,sub:it.sub,size:it.size,price:it.price,code:it.code,tone:it.tone,img:it.photos[0]||null,imgs:it.photos.slice(),vid:it.vid||null,igFirst:it.igFirst||null,cond:it.cond,show:'now',status:it.status==='sold'?'sold':'posted',made:it.created,shownAt:it.created,srvHold:it.status==='hold',wants:it.wants||0,pricey:it.pricey||0,offer:it.offer||0,watching:it.watching||0};}
function realReset(){
 if(S.realV!==1){['stock','sOrders','preqs','sQs','orders','purchases','searches','staleLog','helpers','sales','receipts','askNotes','fakeFlags','lateCases','aShops','aLog'].forEach(function(k){S[k]=[];});
  ['reactions','followed','soldReps','holds','loyc','badCases','lastDrop','asked','watch','offers','claimedSold','back','backPrice','srNoAns','share','sharePicks','mute','pdata','holdWatch'].forEach(function(k){S[k]={};});
  S.drop=null;S.profiles=(S.profiles||[]).filter(function(p){return p.id==='me';});S.who='me';S.claimFor='me';S.shopProf=null;S.realV=1;S.sTab='home';S.idx=0;}
 ITEMS=[];Object.keys(SHOPS).forEach(function(k){if(k!=='mtumba_queen')delete SHOPS[k];});
 SHOPS.mtumba_queen=realShop({handle:'@yourshop',name:'',code:'YS',since:new Date().getFullYear(),city:'Nairobi'});delete SHOPX.mtumba_queen;}
function applyFeed(d){var myKey=MY&&MY.key;ITEMS=[];d.shops.forEach(function(sh){if(sh.key===myKey)return;SHOPS[sh.key]=realShop(sh);SHOPMETA[sh.key]=realMeta(sh);});
 d.items.forEach(function(it){if(it.shop!==myKey&&SHOPS[it.shop])ITEMS.push(realPiece(it));});REALOK=true;}
function applyMine(d){MY=d.shop;MYLOADED=true;if(MY){SHOPS.mtumba_queen=realShop(MY);var mm=realMeta(MY);S.shopProf={logo:mm.logo,city:mm.city,area:MY.area,showArea:mm.showArea,days:mm.days,cutoff:mm.cutoff};S.stock=d.items.map(realStock);}else{S.stock=[];}}
var LEARNED=[];function loadLearned(){return fetch('/api/places/learned',{credentials:'same-origin'}).then(function(r){return r.json();}).then(function(d){LEARNED=d.list||[];PLIDX=null;}).catch(function(){});}
function learnPlace(typed,pk){if(!ME.user||!pk||pk.k==='c')return;fetch('/api/places/learn',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({typed:typed,name:pk.n,county:COUNTIES[pk.c],cons:pk.cons||''})}).then(function(){LEARNED.push([plNorm(typed),pk.n,pk.c,pk.cons||'']);PLIDX=null;}).catch(function(){});}
function loadFeed(){return api('/api/feed').then(function(d){applyFeed(d);render();}).catch(function(){REALOK=true;render();});}
function loadMine(){if(!ME.user){MY=null;MYLOADED=true;S.stock=[];return Promise.resolve();}return api('/api/myshop').then(function(d){applyMine(d);return loadFeed();}).catch(function(){MYLOADED=true;render();});}
function shrinkBlob(src,max,q,cb){var im=new Image();im.onload=function(){var sc=Math.min(1,max/Math.max(im.width,im.height));var cv=document.createElement('canvas');cv.width=Math.round(im.width*sc);cv.height=Math.round(im.height*sc);cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);cv.toBlob(function(b){cb(b);},'image/jpeg',q);};im.onerror=function(){cb(null);};im.src=src;}
function realSave(){var F=S.addF;var list=F.list.slice();var n=list.length;var done=0,failed=0,novid=0,smj=[];S.addF=null;render();window.scrollTo(0,0);say('Saving '+n+(n===1?' piece':' pieces')+'…');
 var chain=Promise.resolve();
 list.forEach(function(k,j){chain=chain.then(function(){if(n>1)say('Uploading piece '+(j+1)+' of '+n+'…');return Promise.all((k.imgs||[]).map(function(src,j){return uploadCropped(src,(k.crop||[])[j]);}));}).then(function(urls){if(k.vid)say(n>1?'Uploading the video for piece '+(j+1)+'…':'Uploading the video…');return (k.vid?vidUpload(k).catch(function(){return '';}):Promise.resolve('')).then(function(vb){if(k.vid&&!vb)novid++;return api('/api/items',{method:'POST',body:{name:(k.name||'').trim()||suggestName(k),price:k.price,cat:k.cat,sub:k.sub,size:k.size,cond:k.cond,tone:k.tone,photos:urls,video:vb||undefined,bale:F.bale!==undefined?F.bale:(BALES.current||null)}});});}).then(function(d){done++;S.stock.unshift(realStock(d.item));smj.push('r'+d.item.rid);render();}).catch(function(e){failed++;say(e.message);});});
 chain.then(function(){BALES.state='';return loadMine();}).then(function(){if(smj.length)SM.just={sids:smj};render();say(done+(done===1?' piece':' pieces')+' saved and live on Kabati'+(failed?'. '+failed+' didn’t save, so try those again':'')+'.'+(novid?' '+(novid===1?'One video':novid+' videos')+' didn’t upload, so '+(novid===1?'that piece has':'those pieces have')+' photos only.':'')+(done?' Ready to post on Instagram: see Home.':''));});}
function upload(blob){return api('/api/photos',{method:'POST',headers:{'content-type':blob.type||'image/jpeg'},body:blob}).then(function(d){return d.url;});}
function uploadSrc(src){if(/^\/photos\//.test(src))return Promise.resolve(src);var b=FULL[src];if(b)return upload(b);return new Promise(function(res){shrinkBlob(src,1600,0.85,res);}).then(function(bl){if(!bl)throw new Error('A photo couldn’t be read.');return upload(bl);});}
var S;
try{var saved=localStorage.getItem(KEY);""")
# keep a full-size copy of each photo for uploading
rep("cb({src:cv.toDataURL('image/jpeg',0.7),dark:sum/(d.length/4)<75});};im.onerror=function(){cb(null);};im.src=fr.result;};fr.onerror=function(){cb(null);};fr.readAsDataURL(f);}",
    "var out={src:cv.toDataURL('image/jpeg',0.7),dark:sum/(d.length/4)<75};var big=document.createElement('canvas');var s2=Math.min(1,1600/Math.max(im.width,im.height));big.width=Math.round(im.width*s2);big.height=Math.round(im.height*s2);big.getContext('2d').drawImage(im,0,0,big.width,big.height);big.toBlob(function(b){if(b)FULL[out.src]=b;cb(out);},'image/jpeg',0.85);};im.onerror=function(){cb(null);};im.src=fr.result;};fr.onerror=function(){cb(null);};fr.readAsDataURL(f);}")
# save pieces to the server
rep(" addSave:function(){var F=S.addF,now=Date.now();", r""" addSave:function(){if(REAL){realSave();return;}var F=S.addF,now=Date.now();""")
rep(" stockSold:function(v){", r""" stockSold:function(v){var rk=S.stock.filter(function(k){return k.sid===v;})[0];if(REAL&&rk&&rk.rid){api('/api/items/'+rk.id,{method:'PATCH',body:{status:'sold'}}).catch(function(e){say(e.message);loadMine();});}""")
rep(" stockDel:function(v){", r""" stockDel:function(v){var rk=S.stock.filter(function(k){return k.sid===v;})[0];if(REAL&&rk&&rk.rid){api('/api/items/'+rk.id,{method:'PATCH',body:{status:'removed'}}).catch(function(e){say(e.message);loadMine();});}""")
rep(" spSave:function(){", r""" spSave:function(){if(REAL){var D=S.spDraft;var lg=D.logo&&!/^\/photos\//.test(D.logo)?uploadSrc(D.logo):Promise.resolve(D.logo||'');say('Saving…');if(!D.pick&&String(D.city||'').trim()!==String(S.shopProf.city||'')){say('Tap your place in the list under the box.');return;}if(D.stall&&!String(D.location||'').trim()){say('Add your exact spot, so buyers can find you.');return;}lg.then(function(url){return api('/api/myshop',{method:'POST',body:{logo:url,county:D.pick?COUNTIES[D.pick.c]:undefined,place:D.pick?D.pick.n:undefined,placeKind:D.pick?D.pick.k:undefined,cons:D.pick?D.pick.cons:undefined,area:D.area||'',showArea:D.showArea!==false,days:D.days,cutoff:D.cutoff||'',stall:!!D.stall,location:D.stall?D.location||'':'',hours:D.stall?D.hours||'':'',landmark:D.stall?D.landmark||'':''}});}).then(function(d){S.spDraft=null;S.sheet=null;applyMine({shop:d.shop,items:[]});return loadMine();}).then(function(){say('Shop page saved. Buyers see your logo, city and send days.');}).catch(function(e){say(e.message);});return;}""")
rep(" wkOpen:function(){", r"""
 shopOpen:function(){var D=SHOPDRAFT;var nm=String(D.name||'').trim();if(nm.replace(/[^a-z0-9]/gi,'').length<2){say('Add your shop’s name.');return;}var ig=String(D.ig||'').trim().replace(/^@+/,'').replace(/^https?:\/\/(www\.)?instagram\.com\//i,'').replace(/[/?].*$/,'').toLowerCase();if(ig&&!/^[a-z0-9._]{2,30}$/.test(ig)){say('That Instagram handle doesn’t look right. It’s the name after @, like @mtumba_queen.');return;}if(!D.pick){say(String(D.city||'').trim()?'Tap your place in the list under the box.':'Add where you are: your ward, town or area.');return;}SHOPBUSY=true;render();
  var st=D.kind==='stall';if(st&&!String(D.location||'').trim()){say('Add your exact spot, so buyers can find you.');SHOPBUSY=false;render();return;}api('/api/myshop',{method:'POST',body:{ig:ig,name:nm,county:COUNTIES[D.pick.c],place:D.pick.n,placeKind:D.pick.k,cons:D.pick.cons,wa:String(D.wa||'').trim(),waCountry:D.waC||'KE',stall:st,area:st?D.area:'',location:st?D.location:'',hours:st?D.hours:'',landmark:st?D.landmark:''}}).then(function(d){SHOPBUSY=false;applyMine({shop:d.shop,items:[]});S.sTab='home';render();window.scrollTo(0,0);say('Step 1 done: your shop is open. Next, add how buyers pay you.');}).catch(function(e){SHOPBUSY=false;render();say(e.message);});},
 placePick:function(v){var p=String(v).split('|');var D=p[0]==='sp'?S.spDraft:SHOPDRAFT;if(!D)return;var pk=plPickFrom(p[1]);if(!pk)return;if(D.fz)learnPlace(D.fz,pk);else if(D.miss&&D.miss!==plNorm(D.city))learnPlace(D.miss,pk);D.fz='';D.miss='';D.pick=pk;D.city=plLabel(pk.n,pk.c);render();},
 shopKind:function(v){SHOPDRAFT.kind=v;render();window.scrollTo(0,0);},
 wkOpen:function(){""")
rep("else if(k==='siEmail')", "else if(k.indexOf('shopD.')===0){SHOPDRAFT[k.slice(6)]=el.value;if(k==='shopD.city')SHOPDRAFT.pick=null;}else if(k==='spDraft.city'&&S.spDraft){S.spDraft.city=el.value;S.spDraft.pick=null;}else if(k==='inv.ig'){INV.ig=el.value;}else if(k==='help.q'){HELP.q=el.value;HELP.open=-1;}else if(k==='help.ask'){HELP.ask=el.value;}else if(k.indexOf('spDraft.')===0&&S.spDraft){S.spDraft[k.slice(8)]=el.value;}else if(k.indexOf('bale.')===0&&BALED){BALED[k.slice(5)]=el.value;}else if(k.indexOf('tpl.')===0){TPL[k.slice(4)]=el.value;if(k==='tpl.pay'){try{localStorage.setItem('kb_pay',el.value);}catch(e){}}}else if(k==='siEmail')")
# seller side: sign in first, then open a shop
rep("function sellerView(){\n if(S.asHelper&&!isPro())S.asHelper=null;", r"""function openShopView(){var D=SHOPDRAFT;var h=topBar('for sellers');var bk=ME.user&&MYLOADED&&D.kind?'data-a="shopKind" data-v=""':'data-a="setMode" data-v="buyer"';h+='<main class="wrap stack" style="margin-top:10px;gap:14px"><button class="link" style="align-self:flex-start" '+bk+'>← Back</button>';
 if(!ME.user)return h+'<h1 class="h1">Sell on Kabati</h1>'+smPoints()+'<p class="small muted" style="margin:0;line-height:1.6">Sign in to open your shop. It’s free.</p><button class="pill dark" style="min-height:52px" data-a="signInOpen">Sign in</button></main>';
 if(!MYLOADED)return h+'<p class="small muted">Loading your shop…</p></main>';h+=openStepsBar();
 var inp=function(id,k,ph,type){return '<input id="'+id+'" type="'+(type||'text')+'" data-in="shopD.'+k+'" value="'+esc(D[k]||'')+'" placeholder="'+ph+'" style="width:100%;box-sizing:border-box;font-size:16px;border:2px solid var(--ink);border-radius:12px;padding:12px;background:var(--card);color:var(--ink)">';};
 var opt=function(v,t,sub,ic){return '<button data-a="shopKind" data-v="'+v+'" style="display:flex;gap:14px;align-items:center;width:100%;text-align:left;border:2px solid var(--ink);background:var(--card);color:var(--ink);border-radius:16px;padding:16px"><span style="font-size:30px">'+ic+'</span><span><strong style="display:block;font-size:17px">'+t+'</strong><span class="small muted">'+sub+'</span></span></button>';};
 if(!D.kind)return h+'<div><h1 class="h1">Open your shop</h1>'+smPoints()+'<p class="serif" style="margin:14px 0 0;font-size:24px;font-weight:800;line-height:1.25;color:var(--ink)">Where do you sell?</p></div>'+opt('online','I only sell online','Buyers order from you, and you send or deliver.','📱')+opt('stall','I also have a shop or stall','Buyers can order online, or visit you at a market, mall or street.','🏪')+'</main>';
 var stall=D.kind==='stall';
 h+='<div><h1 class="h1">Open your shop</h1><p class="small muted" style="margin:4px 0 0;line-height:1.6">'+(stall?'🏪 Online, and buyers can visit your shop':'📱 Online only')+' · <button class="link tiny" style="padding:0" data-a="shopKind" data-v="">Change</button></p></div>';
 h+='<div class="stack" style="gap:6px"><label class="lbl" for="shn" style="margin:0">Shop name</label>'+inp('shn','name','e.g. Mtumba Queen')+'</div>';
 h+=placeBox(D,'shopD.city','shop',stall?'Where is your shop?':'Where do you send from?','shc');
 if(stall){h+='<div class="card stack" style="gap:12px;border:2px solid var(--line)"><p class="small" style="margin:0;font-weight:800">Where buyers can find you</p>';
  h+='<div class="stack" style="gap:6px"><label class="lbl" for="sha" style="margin:0">Market, mall or area</label>'+inp('sha','area','e.g. Gikomba, Sawa Mall')+'</div>';
  h+='<div class="stack" style="gap:6px"><label class="lbl" for="shl" style="margin:0">Your exact spot</label>'+inp('shl','location','e.g. 2nd floor, Shop 14, Moi Avenue')+'</div>';
  h+='<div class="stack" style="gap:6px"><label class="lbl" for="sho" style="margin:0">Opening hours (optional)</label>'+inp('sho','hours','e.g. Mon–Sat, 9am–6pm')+'</div>';
  h+='<div class="stack" style="gap:6px"><label class="lbl" for="shk" style="margin:0">How to find you (optional)</label>'+inp('shk','landmark','e.g. Next to the M-Pesa shop, turn left')+'</div></div>';}
 var wc=D.waC||'KE',fl=function(c){return String.fromCodePoint.apply(null,c.split('').map(function(x){return 0x1F1E6+x.charCodeAt(0)-65;}));},cur=WACC.filter(function(x){return x&&x[0]===wc;})[0]||WACC[0];
 h+='<div class="stack" style="gap:6px"><label class="lbl" for="shw" style="margin:0">WhatsApp number (optional)</label><div class="row" style="gap:6px;flex-wrap:nowrap"><label style="position:relative;flex:none;border:2px solid var(--ink);border-radius:12px;padding:12px 10px;background:var(--card);font-size:16px;white-space:nowrap">'+fl(cur[0])+' +'+cur[2]+' ▾<select aria-label="Country code" data-in="shopD.waC" data-live="1" style="position:absolute;inset:0;opacity:0;width:100%;font-size:16px">'+WACC.map(function(x){return x?'<option value="'+x[0]+'"'+(x[0]===wc?' selected':'')+'>'+fl(x[0])+' '+esc(x[1])+' (+'+x[2]+')</option>':'<option disabled>──────────</option>';}).join('')+'</select></label><input id="shw" type="tel" inputmode="tel" autocomplete="tel" data-in="shopD.wa" value="'+esc(D.wa||'')+'" placeholder="'+(wc==='KE'?'0712 345 678':'Phone number')+'" style="flex:1;min-width:0;box-sizing:border-box;font-size:16px;border:2px solid var(--ink);border-radius:12px;padding:12px;background:var(--card);color:var(--ink)"></div></div>';
 h+='<div class="card stack" style="gap:8px;border:2px solid var(--line)"><p class="small" style="margin:0;font-weight:800">Have an Instagram shop? (optional)</p><p class="small muted" style="margin:0;line-height:1.5">If you want to connect your Kabati page to your Instagram shop, enter your Instagram handle below and we’ll link them. After you open your shop, we’ll give you a short code to add to your Instagram bio, so we can confirm the account is yours.</p>'+inp('shi','ig','@yourshop')+'</div>';
 return h+'<button class="pill dark" style="min-height:54px;font-size:16px" data-a="shopOpen"'+(SHOPBUSY?' disabled':'')+'>'+(SHOPBUSY?'Opening…':'Open my shop')+'</button></main>';}
function sellerView(){
 if(REAL&&!S.asHelper&&!MY)return openShopView();
 if(S.asHelper&&!isPro())S.asHelper=null;""")
# start-up: reset sample data, then load real data
rep("\nrender();\n(function(){var q=new URLSearchParams(location.search);", "\nrealReset();\nrender();\n(function(){var q=new URLSearchParams(location.search);")
rep("loadMe();\nif('serviceWorker'", "loadMe();loadFeed();\nif('serviceWorker'")
rep("function loadMe(){fetch('/api/me',{credentials:'same-origin'}).then(function(r){return r.json();}).then(function(d){ME=d;", "function loadMe(){fetch('/api/me',{credentials:'same-origin'}).then(function(r){return r.json();}).then(function(d){ME=d;loadMine();if(FO.chosen&&ME.user)ME.user.welcome=false;if(ME.user&&ME.user.welcome&&!FO.chosen){if(!S.sheet||S.sheet==='signin'){S.sheet='welcome';S.toast=null;}}")
rep("ME.user=x.d.user;S.sheet=null;", "ME.user=x.d.user;S.sheet=null;loadMine();")
rep("signOut:function(){fetch('/api/logout',{method:'POST',credentials:'same-origin'}).then(function(){ME.user=null;", "signOut:function(){fetch('/api/logout',{method:'POST',credentials:'same-origin'}).then(function(){ME.user=null;try{localStorage.removeItem('kb_me');}catch(e){}MY=null;S.stock=[];S.mode='buyer';")


# real seller home, real handle everywhere, shop links
rep(" root.innerHTML=S.mode==='buyer'?buyerView():(S.mode==='seller'?sellerView():adminView());", " root.innerHTML=realText(S.mode==='buyer'?buyerView():(S.mode==='seller'?sellerView():adminView()));")
rep("function sellerHome(){\n var h=", "function sellerHome(){if(REAL)return realSellerHome();\n var h=")
rep("function openShopView(){", r"""function shopLink(){return location.host+'/?shop='+(MY?MY.key:'yourshop');}
function realText(h){if(!REAL)return h;var hd=SHOPS.mtumba_queen&&SHOPS.mtumba_queen.handle||'@yourshop';return h.split('kabati.co/mtumba_queen').join(shopLink()).split('@mtumba_queen').join(hd);}
function igInvite(){return '🛍️ We’re now on Kabati!\n\nSee our pieces sorted by your size, and follow us there so you never miss a new drop:\n'+'https://'+shopLink()+'\n\n⚠️ This is our only Kabati page. The link is also in our bio. Pages with similar names are not us.';}
TPLJS_HERE
BALESJS_HERE
HELPJS_HERE
BUYERJS_HERE
BATCHJS_HERE
ORDERSJS_HERE
STEPSJS_HERE
TRUSTJS_HERE
PLANSJS_HERE
RIDERJS_HERE
ERRORSJS_HERE
function realKindBox(D){if(D.stall===undefined){D.stall=!!(MY&&MY.stall);D.stall0=D.stall;D.location=MY&&MY.location||'';D.hours=MY&&MY.hours||'';D.landmark=MY&&MY.landmark||'';D.area=MY&&MY.area||'';}
 var inp2=function(id,k,lab,ph){return '<div class="stack" style="gap:6px"><label class="lbl" for="'+id+'" style="margin:0">'+lab+'</label><input id="'+id+'" type="text" data-in="spDraft.'+k+'" value="'+esc(D[k]||'')+'" placeholder="'+esc(ph)+'" style="width:100%;box-sizing:border-box;font-size:16px;border:2px solid var(--ink);border-radius:12px;padding:12px;background:var(--card);color:var(--ink)"></div>';};
 var h='<div class="stack" style="gap:8px;margin-top:14px"><span class="lbl" style="margin:0">Where do you sell?</span><div class="row" style="gap:6px">'+chip(!D.stall,'📱 Online only','spKind','online')+chip(!!D.stall,'🏪 Online + a shop or stall','spKind','stall')+'</div>';
 if(D.stall!==D.stall0)h+='<p class="tiny" style="margin:0;line-height:1.5;background:var(--bg);border:1.5px solid var(--line);border-radius:10px;padding:8px 10px">'+(D.stall?'Buyers will see that you now have a shop they can visit.':'Buyers will see that you moved online, with your old address, for 30 days. That way nobody goes to the old place expecting to find you.')+'</p>';
 if(D.stall)h+='<div class="card stack" style="gap:10px;border:1.5px solid var(--line)"><p class="small" style="margin:0;font-weight:800">Where buyers can find you</p>'+inp2('spsa','area','Market, mall or area','e.g. Gikomba, Sarit Centre')+inp2('spsl','location','Your exact spot','e.g. Stall 214, Lane 3')+inp2('spsh','hours','Opening hours (optional)','e.g. Mon–Sat, 8am–6pm')+inp2('spsk','landmark','How to find you (optional)','e.g. Behind the shoe section')+'</div>';
 return h+'</div>';}
function realConfirmCards(){var h=payCheckCard()+(MY.asked?'<div class="card row" style="gap:10px;align-items:center;border:2px solid #1F7A4D"><span style="font-size:22px">🎉</span><span class="small" style="line-height:1.5"><strong>'+MY.asked+(MY.asked===1?' customer':' customers')+' asked for your shop on Kabati.</strong> Add your pieces so they can find them.</span></div>':''),st=MY.igState,code='<span style="font-family:ui-monospace,Menlo,monospace;font-weight:800;font-size:20px;letter-spacing:1px">'+esc(MY.igCode||'')+'</span>';
 if(MY.igIn&&st!=='ok'){h+='<div class="card stack" style="gap:8px;border:2px solid var(--ink)"><p style="margin:0;font-weight:800">📸 Link your Instagram @'+esc(MY.igIn)+'</p>';
  if(st==='ready')h+='<p class="small" style="margin:0;line-height:1.6">We’re checking your bio for '+code+'</p><p class="small muted" style="margin:0;line-height:1.6">We check within 24 hours. <strong>Keep the code in your Instagram bio until you see ✓ here.</strong> After that, you can delete it.</p>';
  else h+=(st==='notfound'?'<p class="small" style="margin:0;line-height:1.6;color:#B4232A">We couldn’t find the code in @'+esc(MY.igIn)+'’s bio. Check it’s there exactly as below, then tap the button again.</p>':'<p class="small" style="margin:0;line-height:1.6">To show buyers your Instagram, confirm the account is yours:</p>')+'<ol class="small" style="margin:0;padding-left:20px;line-height:1.7"><li>Copy this code: '+code+' <button class="link tiny" data-a="copyIgCode">Copy</button></li><li>Add it anywhere in your Instagram bio and save.</li><li>Tap <strong>I’ve added it</strong>.</li></ol><p class="tiny muted" style="margin:0;line-height:1.5">We check within 24 hours. Keep the code in your bio until you see ✓ here, then you can delete it.</p><button class="pill sm dark" style="align-self:flex-start" data-a="igReady">I’ve added it</button>';
  h+='</div>';}
 else if(MY.igIn&&st==='ok')h+='<div class="card row" style="gap:10px;align-items:center"><span style="font-size:20px">✅</span><span class="small" style="line-height:1.5"><strong>@'+esc(MY.igIn)+' is linked.</strong> You can delete '+esc(MY.igCode||'the code')+' from your Instagram bio now.</span></div>';
 if(MY.wa&&MY.waCode&&ME.kabatiWa)h+='<div class="card stack" style="gap:8px;border:2px solid var(--ink)"><p style="margin:0;font-weight:800">💬 Confirm your WhatsApp '+esc(MY.wa)+'</p><p class="small muted" style="margin:0;line-height:1.6">Tap the button, then press send in WhatsApp. Send it from '+esc(MY.wa)+'. Buyers will see a ✓ next to your number.</p><a class="pill sm dark" style="align-self:flex-start;text-decoration:none" href="https://wa.me/'+esc(ME.kabatiWa)+'?text='+encodeURIComponent('Confirm my Kabati shop: '+MY.waCode)+'" target="_blank" rel="noopener">Confirm on WhatsApp</a></div>';
 return h;}
function realSellerHome(){if(!ORD.sell&&!ORD.sBusy&&MY){ORD.sBusy=true;setTimeout(function(){loadSellerOrders().then(function(){ORD.sBusy=false;});},0);}var SP=smeta('mtumba_queen');var live=S.stock.filter(function(k){return k.status!=='sold';}),sold=S.stock.filter(function(k){return k.status==='sold';});
 var h='<main class="wrap stack" style="margin-top:6px;gap:16px">';
 h+='<button data-a="spOpen" style="display:flex;align-items:center;gap:12px;width:100%;text-align:left;border:1.5px solid var(--line);background:var(--card);border-radius:16px;padding:12px 14px;color:var(--ink)">'+shopLogo('mtumba_queen',48)+'<span style="flex:1;min-width:0"><strong style="display:block">'+esc(MY.name||MY.handle)+'</strong><span class="tiny muted">'+esc(MY.handle)+' · 📍 '+esc(placeTxt('mtumba_queen'))+' · 🚚 '+esc(daysTxt(SP.days))+'</span></span><span class="small" style="font-weight:700">Edit ›</span></button>';
 h+=readyCard();
 h+=justCard();
 if(smReady())h+=todayCard();
 h+=realConfirmCards();
 h+=baleHomeCard();
 h+='<button class="pill dark" style="min-height:56px;font-size:16px" data-a="stockAdd">＋ Add new pieces</button>';
 if(!smReady())h+='<div class="row" style="gap:10px;flex-wrap:nowrap"><button data-a="sNav" data-v="stock" class="card" style="flex:1;text-align:left;border:1.5px solid var(--line);color:var(--ink)"><span class="serif" style="display:block;font-size:30px;font-weight:800">'+live.length+'</span><span class="small muted">live on Kabati</span></button><button data-a="sNav" data-v="stock" class="card" style="flex:1;text-align:left;border:1.5px solid var(--line);color:var(--ink)"><span class="serif" style="display:block;font-size:30px;font-weight:800">'+sold.length+'</span><span class="small muted">sold</span></button></div>';
 if(live.length)h+='<div class="card stack" style="gap:8px"><div class="row" style="justify-content:space-between"><strong>Your latest pieces</strong><button class="link tiny" data-a="sNav" data-v="stock">See all ›</button></div><div class="row" style="gap:8px;flex-wrap:nowrap;overflow-x:auto">'+live.slice(0,8).map(function(k){return '<span style="flex-shrink:0;text-align:center;width:72px">'+sthumb(k,72)+'<span class="tiny" style="display:block;margin-top:4px">KSh '+fmt(k.price)+'</span></span>';}).join('')+'</div></div>';
 else h+='<div class="card"><p class="small" style="margin:0;line-height:1.6"><strong>No pieces yet.</strong> Tap <strong>Add new pieces</strong>: take photos, choose the size, price and condition, and they go live on Kabati straight away.</p></div>';
 h+=bioBox()+igHomeCard();
 h+='<button data-a="tplOpen" class="card row" style="gap:12px;align-items:center;width:100%;text-align:left;border:1.5px solid var(--line);color:var(--ink)"><span style="font-size:26px">🧾</span><span style="flex:1"><strong style="display:block">Sold on Instagram or WhatsApp?</strong><span class="small muted">Make an invoice, payment note, on-its-way message or thank-you card for their DMs.</span></span><span style="font-weight:800">›</span></button>';
 h+='<div class="card stack" style="gap:8px"><p style="margin:0;font-weight:800">📣 Tell your Instagram followers</p><p class="small muted" style="margin:0;line-height:1.5">Post this on your story or as a caption, and put your Kabati link in your bio. Then your buyers know which Kabati page is really you.</p><p class="small" style="margin:0;line-height:1.6;white-space:pre-line;background:var(--bg);border:1.5px solid var(--line);border-radius:12px;padding:12px">'+esc(igInvite())+'</p><div class="row" style="gap:8px"><button class="pill sm dark" data-a="inviteShare">Share</button><button class="pill sm" data-a="inviteCopy">Copy</button></div></div>';
 h+='<button class="link" style="align-self:center" data-a="helpOpen">❓ Need help? See Help &amp; questions</button>';
 h+='<div class="card stack" style="gap:6px"><p class="small" style="margin:0;font-weight:800">Coming next</p><p class="small muted" style="margin:0;line-height:1.6">Complaints, sales and Pro tools are being connected one by one. Orders, payment requests and delivery codes are ready in the Orders tab.</p></div>';
 return h+'</main>';}
function openShopView(){""")
rep(" placePick:function(v){", r""" copyIgCode:function(){shareText(MY&&MY.igCode||'','Code copied. Paste it in your Instagram bio.');},
 igReady:function(){api('/api/myshop/ig-ready',{method:'POST',body:{}}).then(function(d){MY=d.shop;render();say('Thanks. We’ll check within 24 hours. Keep the code in your bio until you see ✓.');}).catch(function(e){say(e.message||'Try again.');});},
 copyShopLink:function(){S.linkShared=1;render();shareText('https://'+shopLink(),'Link copied. Paste it in your Instagram bio.');},
 placePick:function(v){""")
rep("function applyFeed(d){", "var PENDSHOP=(new URLSearchParams(location.search)).get('shop');\nfunction applyFeed(d){")
rep("d.items.forEach(function(it){if(it.shop!==myKey&&SHOPS[it.shop])ITEMS.push(realPiece(it));});REALOK=true;}",
    "d.items.forEach(function(it){if(it.shop!==myKey&&SHOPS[it.shop])ITEMS.push(realPiece(it));});REALOK=true;if(PENDSHOP){var pk=PENDSHOP===myKey?'mtumba_queen':PENDSHOP;if(SHOPS[pk]){PENDSHOP=null;history.replaceState(null,'',location.pathname);S.mode='buyer';setTimeout(function(){A.goShop(pk);},0);}}}")


# real mode: one piece video (tools/parts/video.js), no haul video or sample pieces; no tick next to an unverified handle
_a=s.find('<div class="row" style="gap:8px"><label for="svp"');_b=s.find('data-file="stockHaul" style="position:absolute;width:1px;height:1px;opacity:0"></div>',_a)+len('data-file="stockHaul" style="position:absolute;width:1px;height:1px;opacity:0"></div>')
assert _a>0 and _b>_a
s=s[:_a]+"'+(REAL?vidAddBtn():'"+s[_a:_b]+"')+'"+s[_b:];chk('video')
rep("""  h+='<button class="link" style="align-self:flex-start" data-a="addSamples">No photos handy? Use 3 sample pieces</button>';""","""  if(!REAL)h+='<button class="link" style="align-self:flex-start" data-a="addSamples">No photos handy? Use 3 sample pieces</button>';""")
rep("for sellers · @mtumba_queen ✓", "for sellers · @mtumba_queen'+(REAL&&!verified(SHOPS.mtumba_queen)?'':' ✓')+'")


# real photos wherever a small picture of a piece is shown; honest shop labels
import re as _re
s=_re.sub(r"garment\(x\.cat\)","picOf(x)",s);s=_re.sub(r"garment\(p\.cat\)","picOf(p)",s);chk('pics')
rep("function shopLink(){", "function picOf(x){return x&&x.img?'<img src=\"'+x.img+'\" alt=\"\" loading=\"lazy\" style=\"position:absolute;inset:0;width:100%;height:100%;object-fit:cover\">':garment(x&&x.cat);}\nfunction shopLink(){")
rep("esc(shop.handle)+' ✓</button>· '", "esc(shop.handle)+(REAL&&!verified(shop)?'':' ✓')+'</button>· '")
rep("'Identity checked · '+(shop.stall?'physical stall':'online only')+'</p>", "(REAL&&shop.real?'New on Kabati · '+(shop.stall?'shop online or visit the shop':'online only'):'Identity checked · '+(shop.stall?'physical stall':'online only'))+'</p>")

chk('final')
rep("""<p class="small" style="margin:0;line-height:1.6">Find us: '+esc(shop.location)+'</p>""", """<p class="small" style="margin:0;line-height:1.6">'+(shop.real&&!shop.stall?'':'Find us: ')+esc(shop.location)+'</p>""")
rep("""<p class="h2" style="margin:0">Find us</p><p style="margin:0;font-size:15px;line-height:1.5">'+esc(shop.location)+'</p>""", """<p class="h2" style="margin:0">'+(shop.real?'Visit the shop':'Find us')+'</p>'+(shop.real?'<p class="small muted" style="margin:0">Shop online here, or come and see the pieces in person.</p>':'')+'<p style="margin:0;font-size:15px;line-height:1.5">'+esc(shop.location)+'</p>""")
rep("""if(smeta(key).showArea)h+='<div class="card stack" style="margin-top:14px;gap:6px">""", """if(shop.real&&shop.switched){var sw=shop.switched,pv=sw.prev||{},swd=new Date(sw.at).toLocaleDateString('en-GB',{day:'numeric',month:'short'});h+=shop.stall?'<div class="card stack" style="margin-top:14px;gap:4px;border:2px solid var(--ink)"><p style="margin:0;font-weight:800">🏪 New: you can now visit this shop</p><p class="small muted" style="margin:0;line-height:1.5">They were online only until '+swd+'. Their shop’s address is below.</p></div>':'<div class="card stack" style="margin-top:14px;gap:4px;border:2px solid #B4532A"><p style="margin:0;font-weight:800">📦 Moved online on '+swd+'</p><p class="small" style="margin:0;line-height:1.5">This shop no longer has a place to visit. Order online and they’ll send to you.</p>'+(pv.stall?'<p class="small muted" style="margin:0;line-height:1.5">They used to be at: '+esc([pv.location,pv.area&&pv.area!==pv.place?pv.area:'',pv.place&&pv.place!==pv.city?pv.place:'',pv.city].filter(Boolean).join(', '))+(pv.hours?' ('+esc(pv.hours)+')':'')+'</p>':'')+'</div>';}
 if(shop.real)h+=shop.igName?'<div class="card stack" style="margin-top:14px;gap:4px;border:2px solid #1F7A4D"><p style="margin:0;font-weight:800;color:#1F7A4D">✓ This is the real @'+esc(shop.igName)+'</p><p class="small muted" style="margin:0;line-height:1.5">Kabati checked that this shop owns that Instagram account. Follow them here to hear when they post pieces in your size.</p></div>':'<div class="card stack" style="margin-top:14px;gap:4px"><p style="margin:0;font-weight:800">🔍 Know this shop from Instagram?</p><p class="small muted" style="margin:0;line-height:1.5">To be sure it’s really them, open Kabati from the link in their Instagram bio. Shops whose Instagram Kabati has checked show a green ✓.</p></div>';
 if(shop.real&&shop.igName)h+='<a class="card row" style="margin-top:14px;gap:10px;align-items:center;text-decoration:none;color:var(--ink)" href="https://instagram.com/'+encodeURIComponent(shop.igName)+'" target="_blank" rel="noopener"><span style="font-size:22px">📸</span><span><strong style="display:block">@'+esc(shop.igName)+' on Instagram</strong><span class="small muted">See their Instagram shop</span></span></a>';
 if(shop.real&&shop.waNum)h+='<a class="card row" style="margin-top:10px;gap:10px;align-items:center;text-decoration:none;color:var(--ink)" href="https://wa.me/'+shop.waNum.replace(/[^0-9]/g,'')+'" target="_blank" rel="noopener"><span style="font-size:22px">💬</span><span><strong style="display:block">WhatsApp '+esc(shop.waNum)+(shop.waOk?' <span style="color:#1F7A4D">✓</span>':'')+'</strong><span class="small muted">'+(shop.waOk?'Confirmed by Kabati':'Chat with the shop')+'</span></span></a>';
 if(smeta(key).showArea)h+='<div class="card stack" style="margin-top:14px;gap:6px">""")
rep("'On Instagram since'", "(shop.real?'On Kabati since':'On Instagram since')")
rep("""<p class="small muted" style="margin:0 0 12px">Sample shops for now, while we connect real ones.</p>""", """<p class="small muted" style="margin:0 0 12px">Switch between shopping and selling any time. <span style="opacity:.6">· Version '+KBUILD+' · <a href="/privacy.html" style="color:inherit">Privacy</a></span></p>""")
rep("""h+='<div style="margin-top:14px"><span class="lbl">Your city</span><div class="row" style="gap:4px">'+CITIES.map(function(c){return chip(D.city===c,c,'spCity',c);}).join('')+'</div></div>';""", """h+=REAL?realKindBox(D)+'<div style="margin-top:14px">'+placeBox(D,'spDraft.city','sp',D.stall?'Where is your shop?':'Where do you send from?','spc')+'</div>':'<div style="margin-top:14px"><span class="lbl">Your city</span><div class="row" style="gap:4px">'+CITIES.map(function(c){return chip(D.city===c,c,'spCity',c);}).join('')+'</div></div>';""")
rep("""h+='<div class="wrap row" style="gap:6px;margin-top:6px">'+chip(S.aView!=='cases'&&S.aView!=='later'&&S.aView!=='ring','Gift Pro','aView','pro')""", """if(REAL&&!S.admV){S.aView='checks';S.admV=1;}var RC=REAL&&S.aView==='checks';h+='<div class="wrap row" style="gap:6px;margin-top:6px">'+(REAL?chip(RC,'Checks','aView','checks'):'')+chip(!RC&&S.aView!=='cases'&&S.aView!=='later'&&S.aView!=='ring','Gift Pro','aView','pro')""")
rep("""h+=S.aView==='cases'?adminCases():""", """h+=RC?adminChecks():S.aView==='cases'?adminCases():""")
rep("function adminView(){", r"""var ADM={state:'',ig:[],learned:[]};
function admLoad(){ADM.state='loading';Promise.all([api('/api/admin/ig'),api('/api/admin/learned'),api('/api/admin/invites'),api('/api/admin/questions'),api('/api/admin/paychecks')]).then(function(r){ADM.qs=r[3].list||[];ADM.pays=r[4].list||[];ADM.ig=r[0].list||[];ADM.learned=r[1].list||[];ADM.inv=r[2].list||[];ADM.state='ok';render();}).catch(function(e){ADM.state='err';ADM.err=e.message||'Could not load.';render();});}
function adminChecks(){if(!ADM.state)setTimeout(admLoad,0);var h='<main class="wrap stack" style="margin-top:12px;gap:14px">';
 if(ADM.state!=='ok')return h+'<p class="small muted">'+(ADM.state==='err'?esc(ADM.err):'Loading…')+'</p></main>';
 var ago=function(t){var m=Math.round((Date.now()-t)/60000);return m<60?m+' min ago':m<1440?Math.round(m/60)+' h ago':Math.round(m/1440)+' days ago';};
 var ready=ADM.ig.filter(function(x){return x.state==='ready';}),wait=ADM.ig.filter(function(x){return x.state!=='ready';});
 h+='<div class="card stack" style="gap:10px"><p class="h2" style="margin:0">Instagram checks</p><p class="small muted" style="margin:0;line-height:1.5">Open the Instagram account and look for the code in the bio. Check within 24 hours of the seller tapping “I’ve added it”.</p>';
 if(!ready.length)h+='<p class="small" style="margin:0">Nothing to check right now.</p>';
 ready.forEach(function(x){h+='<div class="stack" style="gap:6px;border-top:1px solid var(--line);padding-top:10px"><div class="row" style="justify-content:space-between;align-items:baseline"><strong>'+esc(x.name||x.key)+'</strong><span class="tiny muted">'+ago(x.at)+'</span></div><a href="https://instagram.com/'+encodeURIComponent(x.ig)+'" target="_blank" rel="noopener" style="color:var(--ink);font-weight:700">@'+esc(x.ig)+' ↗</a><p class="small" style="margin:0">Look for <span style="font-family:ui-monospace,Menlo,monospace;font-weight:800;font-size:18px">'+esc(x.code)+'</span></p><div class="row" style="gap:8px"><button class="pill sm dark" data-a="admIg" data-v="'+esc(x.key)+'|1">Found it ✓</button><button class="pill sm" data-a="admIg" data-v="'+esc(x.key)+'|0">Not in the bio</button></div></div>';});
 if(wait.length)h+='<p class="tiny muted" style="margin:0">'+wait.length+' more '+(wait.length===1?'shop hasn’t':'shops haven’t')+' added the code yet.</p>';
 h+='</div>';
 h+='<div class="card stack" style="gap:10px"><p class="h2" style="margin:0">Payment names to check</p><p class="small muted" style="margin:0;line-height:1.5">In your M-Pesa app, start paying the till or number below. Read the name M-Pesa shows, then cancel before entering your PIN.</p>'+((ADM.pays||[]).length?ADM.pays.map(function(x){var P=x.pay||{},c=x.check||{},fl=x.flags;return '<div class="stack" style="gap:6px;border-top:1px solid var(--line);padding-top:10px"><strong>'+esc(x.shop)+'</strong><p class="small" style="margin:0">'+esc(KINDNAME[P.kind]||P.kind)+' <span style="font-family:ui-monospace,Menlo,monospace;font-weight:800;font-size:17px">'+esc(P.num)+'</span>'+(P.acc?' · account '+esc(P.acc):'')+'</p><p class="small" style="margin:0">Seller says M-Pesa shows: <strong>'+esc(P.name)+'</strong></p>'+(c.state==='fix'?'<p class="tiny" style="margin:0;color:#B4532A">Waiting for the seller to confirm “'+esc(c.adminName)+'”.</p>':'')+(c.note?'<p class="tiny muted" style="margin:0">'+esc(c.note)+'</p>':'')+(fl?'<p class="tiny" style="margin:0;color:#B4532A;font-weight:700">⚠ Buyers’ M-Pesa messages showed a different name: '+Object.keys(fl.names).map(function(k){return esc(k)+' ('+fl.names[k]+'×)';}).join(', ')+'</p>':'')+(c.state==='pending'?'<div class="row" style="gap:8px;flex-wrap:wrap"><button class="pill sm dark" data-a="admPay" data-v="'+esc(x.key)+'|ok">Name matches ✓</button></div><div class="row" style="gap:6px;flex-wrap:nowrap"><input id="apn_'+esc(x.key)+'" type="text" placeholder="Or type the name M-Pesa showed" style="flex:1;min-width:0;font-size:15px;border:1.5px solid var(--line);border-radius:10px;padding:8px"><button class="pill sm" data-a="admPay" data-v="'+esc(x.key)+'|name">Send</button></div>':'')+(fl&&c.state!=='pending'?'<button class="link tiny" style="align-self:flex-start" data-a="admPay" data-v="'+esc(x.key)+'|clear">Clear warning</button>':'')+'</div>';}).join(''):'<p class="small" style="margin:0">Nothing to check right now.</p>')+'</div>';
 h+='<div class="card stack" style="gap:8px"><p class="h2" style="margin:0">Questions from the Help page</p><p class="small muted" style="margin:0;line-height:1.5">People couldn’t find these answers. Reply by email, and tell me which to add to the Help page.</p>'+((ADM.qs||[]).length?ADM.qs.map(function(x){return '<div class="stack" style="gap:4px;border-top:1px solid var(--line);padding-top:8px"><p class="small" style="margin:0;line-height:1.5">“'+esc(x.text)+'”</p><div class="row" style="gap:10px;align-items:center"><span class="tiny muted" style="flex:1">'+(x.email?'<a href="mailto:'+esc(x.email)+'?subject='+encodeURIComponent('Your Kabati question')+'" style="color:var(--ink)">'+esc(x.email)+'</a>':'Not signed in')+' · '+new Date(x.created_at).toLocaleDateString('en-GB',{day:'numeric',month:'short'})+'</span><button class="link tiny" data-a="admQDone" data-v="'+x.id+'">Done</button></div></div>';}).join(''):'<p class="small" style="margin:0">None yet.</p>')+'</div>';
 h+='<div class="card stack" style="gap:8px"><p class="h2" style="margin:0">Shops buyers asked for</p><p class="small muted" style="margin:0;line-height:1.5">Instagram shops buyers invited to Kabati, most asked first. Good shops to reach out to.</p>'+((ADM.inv||[]).length?ADM.inv.map(function(x){return '<div class="row" style="gap:8px;align-items:center;border-top:1px solid var(--line);padding-top:8px"><a href="https://instagram.com/'+encodeURIComponent(x.ig)+'" target="_blank" rel="noopener" style="flex:1;color:var(--ink);font-weight:700">@'+esc(x.ig)+' ↗</a><span class="small">'+x.n+(x.n===1?' buyer':' buyers')+'</span><span class="tiny muted">'+(x.shop?'on Kabati':'not yet')+'</span></div>';}).join(''):'<p class="small" style="margin:0">None yet.</p>')+'</div>';
 h+='<div class="card stack" style="gap:8px"><p class="h2" style="margin:0">Spellings learned</p><p class="small muted" style="margin:0;line-height:1.5">What sellers typed, and the place they tapped. The next person who types it is offered that place. Remove any that look wrong.</p>';
 if(!ADM.learned.length)h+='<p class="small" style="margin:0">None yet.</p>';
 ADM.learned.forEach(function(x,i){h+='<div class="row" style="gap:8px;align-items:center;border-top:1px solid var(--line);padding-top:8px"><span class="small" style="flex:1;line-height:1.5">“'+esc(x.typed)+'” → <strong>'+esc(x.name)+'</strong>, '+esc(x.county)+(x.cons?' <span class="tiny muted">('+esc(x.cons)+')</span>':'')+' <span class="tiny muted">· '+x.n+'×</span></span><button class="link tiny" data-a="admUnlearn" data-v="'+i+'">Remove</button></div>';});
 return h+'</div></main>';}
function adminView(){""")
rep(" copyIgCode:function(){", r""" inviteShare:function(){shareText(igInvite());},
 inviteOpen:function(){INV.res=null;S.sheet='invite';render();},
 inviteSend:function(){var ig=invIg();if(!/^[a-z0-9._]{2,30}$/.test(ig)){say('Type the shop’s Instagram handle, like @mtumba_queen.');return;}sharePic(inviteCard(ig),'kabati-invite-'+ig+'.png',inviteText(ig));if(ME.user)inviteRecord(ig);else setTimeout(function(){say('Sign in so your invite counts towards the shop’s total.');},800);},
 inviteCopyMsg:function(){var ig=invIg();if(!/^[a-z0-9._]{2,30}$/.test(ig))return;copyText(inviteText(ig),'Message copied. Paste it in their DMs.');if(ME.user)inviteRecord(ig);},
 invitedGo:function(){S.sheet=null;if(!ME.user){A.signInOpen();return;}S.mode='seller';render();window.scrollTo(0,0);},
 tplOpen:function(){tplOpen();},
 pushEnable:function(){pushEnable();},
 payCheckOk:function(){api('/api/myshop/paycheck',{method:'POST',body:{ok:true}}).then(function(d){MY.pay=d.pay;MY.payCheck=d.payCheck;S.pay=Object.assign({},S.pay,d.pay);render();say('Done. Buyers now see “'+d.pay.name+'” · checked by Kabati.');}).catch(function(e){say(e.message);});},
 payCheckNo:function(){api('/api/myshop/paycheck',{method:'POST',body:{ok:false}}).then(function(d){MY.payCheck=d.payCheck;if(MY.pay)S.pay=Object.assign({},S.pay,MY.pay);S.sheet='payset';render();say('Check your till or number and the name, then save. Kabati will check again.');}).catch(function(e){say(e.message);});},
 admPay:function(v){var p=String(v).split('|');if(p[1]==='name'){var nm=String((document.getElementById('apn_'+p[0])||{}).value||'').trim();if(!nm){say('Type the name M-Pesa showed.');return;}api('/api/admin/paychecks',{method:'POST',body:{key:p[0],name:nm}}).then(function(){say('Sent to the seller to confirm.');admLoad();}).catch(function(e){say(e.message);});return;}api('/api/admin/paychecks',{method:'POST',body:p[1]==='ok'?{key:p[0],ok:true}:{key:p[0],clearFlags:true}}).then(function(){say(p[1]==='ok'?'Confirmed ✓ The seller has been told.':'Cleared.');admLoad();}).catch(function(e){say(e.message);});},
 stepPay:function(){if(MY&&MY.pay)S.pay=Object.assign({},S.pay,MY.pay);S.sheet='payset';render();},
 stepShare:function(){S.linkShared=1;A.copyShopLink();render();},
 readyHide:function(){S.readyHide=1;render();},
 bTap:function(v){var k=Number(v),i=BATCH.sel.indexOf(k);if(i>=0)BATCH.sel.splice(i,1);else BATCH.sel.push(k);render();},
 bClear:function(){BATCH.sel=[];render();},
 bMake:function(){if(BATCH.sel.length>PIECE_MAX){say('A piece can have up to '+PIECE_MAX+' photos.');return;}if(BATCH.groups.length>=BATCH_PIECES&&BATCH.sel.every(function(k){return groupOf(k)<0;})){say('That’s '+BATCH_PIECES+' pieces. Save these first.');return;}if(bSet(BATCH.sel,-1)){BATCH.sel=[];render();}},
 bMove:function(v){if(bSet(BATCH.sel,Number(v))){BATCH.sel=[];render();}},
 bLoose:function(){bSet(BATCH.sel,null);BATCH.sel=[];render();},
 bDrop:function(){var gone=BATCH.sel.slice();bSet(gone,null);BATCH.gone=(BATCH.gone||[]).concat(gone);BATCH.groups=BATCH.groups;BATCH.sel=[];var keep=BATCH.photos.map(function(p,k){return k;}).filter(function(k){return BATCH.gone.indexOf(k)<0;});var map={};var np=keep.map(function(k,n){map[k]=n;return BATCH.photos[k];});BATCH.groups=BATCH.groups.map(function(g){return g.map(function(k){return map[k];});});BATCH.photos=np;BATCH.gone=[];render();say(gone.length+(gone.length===1?' photo':' photos')+' deleted.');},
 bUngroup:function(v){BATCH.groups.splice(Number(v),1);render();},
 bCancel:function(){BATCH=null;S.addF.step='photos';render();window.scrollTo(0,0);},
 bDone:function(){var F=S.addF,room=BATCH_PIECES-F.list.length,gs=BATCH.groups.slice(0,Math.max(0,room));gs.forEach(function(g){var k=newPiece();g.forEach(function(i){var p=BATCH.photos[i];k.imgs.push(p.src);k.darks.push(p.dark);});setCover(k);F.list.push(k);});var cut=BATCH.groups.length-gs.length;BATCH=null;F.step='crop';render();window.scrollTo(0,0);say(gs.length+(gs.length===1?' piece':' pieces')+' ready. Check the crop next.'+(cut?' '+cut+' more didn’t fit, so add them after saving these.':''));},
 cropOpen:function(v){var p=String(v).split('|');CROPV={n:Number(p[0]),j:Number(p[1])};S.sheet='crop';render();},
 cropFit:function(){var k=S.addF.list[CROPV.n],c=cropOf(k,CROPV.j);c.fit=!c.fit;render();},
 cropReset:function(){var k=S.addF.list[CROPV.n];k.crop[CROPV.j]={x:0.5,y:0.5,z:1,fit:false};render();},
 cropAll:function(){var k=S.addF.list[CROPV.n],c=cropOf(k,CROPV.j);k.imgs.forEach(function(src,j){k.crop[j]={x:c.x,y:c.y,z:c.z,fit:c.fit};});render();say('Done for all '+k.imgs.length+' photos of this piece.');},
 cropDone:function(){CROPV=null;S.sheet=null;render();},
 igPrep:function(v){S.sheet='igsave';igPrep(v);},
 igSave:function(){igSave();},
 igCopy:function(){if(IGPREP)copyText(IGPREP.cap,'Caption copied.');},
 pushDisable:function(){pushDisable();},
 helpOpen:function(){HELP.sent=false;HELP.q='';HELP.open=-1;S.sheet='help';render();},
 helpToggle:function(v){v=Number(v);HELP.open=HELP.open===v?-1:v;render();},
 helpGo:function(v){S.sheet=null;if(v==='goSell'){if(!ME.user){A.signInOpen();return;}S.mode='seller';render();window.scrollTo(0,0);return;}if(HELPSELL[v]){if(!ME.user){A.signInOpen();return;}S.mode='seller';render();window.scrollTo(0,0);if(!MY){say('Open your shop first.');return;}}else render();setTimeout(function(){if(A[v])A[v]();},60);},
 helpAsk:function(){var t=String(HELP.ask||'').trim();if(t.length<5){say('Type your question first.');return;}api('/api/help/ask',{method:'POST',body:{text:t}}).then(function(){HELP.sent=true;HELP.ask='';render();}).catch(function(e){say(e.message||'Try again.');});},
 helpAgain:function(){HELP.sent=false;render();},
 admQDone:function(v){api('/api/admin/questions',{method:'POST',body:{id:Number(v)}}).then(function(){admLoad();}).catch(function(e){say(e.message);});},
 balesOpen:function(){BALEV=null;S.sheet='bales';loadBales();render();},
 baleGoPro:function(){S.sheet=null;A.openPlan();},
 spKind:function(v){if(!S.spDraft)return;S.spDraft.stall=v==='stall';if(S.spDraft.stall&&!S.spDraft.stall0)S.spDraft.showArea=true;render();},
 baleView:function(v){BALEV=Number(v);render();},
 baleNew:function(){BALED={opened:new Date(Date.now()+3*3600000).toISOString().slice(0,10),grade:''};S.sheet='baleForm';render();},
 baleEdit:function(v){var b=baleById(Number(v));if(!b)return;BALED={id:b.id,name0:b.name,name:b.name,opened:b.opened,cost:b.cost,extra:b.extra||'',type:b.type,grade:b.grade,supplier:b.supplier,kg:b.kg||'',pieces:b.pieces||'',rejects:b.rejects||''};S.sheet='baleForm';render();},
 baleGrade:function(v){BALED.grade=BALED.grade===v?'':v;render();},
 baleSave:function(){var D=BALED;if(!(Number(D.cost)>0)){say('Add what you paid for the bale.');return;}var body={name:D.name||'',opened:D.opened,cost:D.cost,extra:D.extra||0,type:D.type||'',grade:D.grade||'',supplier:D.supplier||'',kg:D.kg||0,pieces:D.pieces||0};if(D.id)body.rejects=D.rejects||0;
  api(D.id?'/api/bales/'+D.id:'/api/bales',{method:D.id?'PATCH':'POST',body:body}).then(function(d){BALES.list=d.bales||[];BALES.current=d.current;BALES.state='ok';BALEV=D.id||d.current;BALED=null;S.sheet='bales';render();say(D.id?'Bale saved.':'Bale opened. New pieces will be linked to it.');}).catch(function(e){say(e.message||'Try again.');});},
 baleCurrent:function(v){api('/api/bales/'+v,{method:'PATCH',body:{current:true}}).then(function(d){BALES.list=d.bales;BALES.current=d.current;render();say('New pieces will be linked to this bale.');}).catch(function(e){say(e.message);});},
 baleClose:function(v){api('/api/bales/'+v,{method:'PATCH',body:{closed:true}}).then(function(d){BALES.list=d.bales;BALES.current=d.current;render();say('Bale closed. Its numbers are kept.');}).catch(function(e){say(e.message);});},
 baleReopen:function(v){api('/api/bales/'+v,{method:'PATCH',body:{closed:false}}).then(function(d){BALES.list=d.bales;BALES.current=d.current;render();}).catch(function(e){say(e.message);});},
 addBale:function(v){S.addF.bale=Number(v)||null;render();},
 tplMarkSold:function(){var ks=S.stock.filter(function(k){return TPL.sel[k.sid]&&k.status!=='sold';});if(!ks.length)return;Promise.all(ks.map(function(k){return api('/api/items/'+k.id,{method:'PATCH',body:{status:'sold',off:true}}).then(function(){k.status='sold';});})).then(function(){BALES.state='';render();say(ks.length+(ks.length===1?' piece':' pieces')+' marked sold. Your bale numbers are updated.');}).catch(function(e){say(e.message||'Try again.');});},
 tplTab:function(v){TPL.t=v;render();},
 tplPick:function(v){TPL.sel[v]=!TPL.sel[v];render();},
 tplCopy:function(){copyText(tplText(),'Copied. Paste it in their DMs.');},
 tplShare:function(){shareText(tplText());},
 tplPic:function(){sharePic(TPL.t==='invoice'?invoiceCard():thanksCard(),(TPL.t==='invoice'?'invoice-'+TPL.no:'thank-you')+'.png',tplText());},
 inviteCopy:function(){try{navigator.clipboard.writeText(igInvite()).then(function(){say('Copied. Paste it on Instagram.');},function(){say('Couldn’t copy. Tap Share instead.');});}catch(e){say('Couldn’t copy. Tap Share instead.');}},
 admIg:function(v){var p=String(v).split('|');api('/api/admin/ig',{method:'POST',body:{key:p[0],ok:p[1]==='1'}}).then(function(){say(p[1]==='1'?'Confirmed. The seller now sees ✓.':'Marked as not found. The seller is asked to add the code again.');admLoad();}).catch(function(e){say(e.message||'Try again.');});},
 admUnlearn:function(v){var x=ADM.learned[Number(v)];if(!x)return;api('/api/admin/learned',{method:'DELETE',body:{typed:x.typed,name:x.name,county:x.county,cons:x.cons}}).then(function(){LEARNED=LEARNED.filter(function(l){return !(l[0]===x.typed&&l[1]===x.name);});PLIDX=null;admLoad();}).catch(function(e){say(e.message||'Try again.');});},
 copyIgCode:function(){""")
rep(" var key=S.shopId,shop=SHOPS[key],fol=!!S.followed[key];", " var key=S.shopId,shop=SHOPS[key],fol=!!S.followed[key];if(!shop)return '<main class=\"wrap\" style=\"margin-top:24px\"><p class=\"small muted\">'+(REAL&&!REALOK?'Loading…':'This shop isn’t on Kabati any more.')+'</p></main>';")
rep("""}).join('')+'<div class="card stack" style="gap:8px;margin:6px 0 4px"><p class="small" style="margin:0;font-weight:700">Test accounts</p>""", """}).join('')+(REAL?'<button data-a="helpOpen" style="display:flex;gap:12px;align-items:center;width:100%;text-align:left;padding:14px;margin:4px 0 8px;border-radius:14px;border:1.5px solid var(--ink);background:var(--card);color:var(--ink)"><span style="font-size:22px">❓</span><span><strong>Help &amp; questions</strong><span class="tiny" style="display:block;opacity:.8">How to do things on Kabati</span></span></button>':'')+(REAL?'<button data-a="inviteOpen" style="display:flex;gap:12px;align-items:center;width:100%;text-align:left;padding:14px;margin:4px 0 12px;border-radius:14px;border:1.5px dashed var(--ink);background:var(--card);color:var(--ink)"><span style="font-size:22px">💌</span><span><strong>Invite a shop to Kabati</strong><span class="tiny" style="display:block;opacity:.8">Ask a shop you love on Instagram to join</span></span></button>':'')+'<div class="card stack" style="gap:8px;margin:6px 0 4px"><p class="small" style="margin:0;font-weight:700">Test accounts</p>""")
rep("""h+='<div class="row" style="gap:8px">'+F.list.map(function(k){return sthumb(k,40);}).join('')+'</div>';""", """if(REAL)h+=baleAddPicker(F);h+='<div class="row" style="gap:8px">'+F.list.map(function(k){return sthumb(k,40);}).join('')+'</div>';""")
rep("catch(e2){}}}", "catch(e2){}}if(REAL)syncBuyer();}")
rep("S.searches.push({id:'s'+Date.now(),label:label,on:true});", "S.searches.push({id:'s'+Date.now(),label:label,on:true,crit:{cat:S.cat,sub:S.sub||'',size:S.size||0,maxPrice:S.maxPrice||0,area:S.area||'all',query:S.query.trim()}});")
rep("(n.type==='ask'?'<button class=\"link tiny\" style=\"padding:0;margin-top:2px\" data-a=\"viewItem\" data-v=\"'+n.item+'\">View the piece</button>'", "(n.type==='ask'||(REAL&&n.item&&byId(n.item))?'<button class=\"link tiny\" style=\"padding:0;margin-top:2px\" data-a=\"viewItem\" data-v=\"'+n.item+'\">View the piece</button>'")
rep("We’ll let you know when something you’d like arrives.</p></div>'+", "We’ll let you know when something you’d like arrives.</p></div>'+(REAL?pushCard():'')+")
rep("var nAlerts=S.searches", "var nAlerts=REAL?BUY.unread:S.searches")
rep("function alertsView(){", "function alertsView(){if(REAL&&S.screen==='alerts'&&BUY.unread)setTimeout(markNotesSeen,1500);")
rep("function hasPlus(){", "function hasPlus(){if(REAL)return false;")
rep("function plusSheet(){", "function plusSheet(){if(REAL)return '<p class=\"serif\" style=\"margin:0 44px 6px 0;font-size:24px;font-weight:800\">Kabati Plus is coming soon</p><p class=\"small\" style=\"margin:0 0 10px;line-height:1.6\">Plus will add price drops the moment they happen on everything you saved, unlimited price alerts and saved searches, and shopping for family.</p><p class=\"small muted\" style=\"margin:0;line-height:1.6\">For now, you get 3 price alerts that come straight away, 3 saved searches, and a 7pm round-up of everything else.</p>';")
rep("S.sheet='plus';render();say('Free keeps 3 saved searches. Delete one, or get Plus for unlimited.');", "if(REAL){say('You can have 3 saved searches. Delete one to add another.');return;}S.sheet='plus';render();say('Free keeps 3 saved searches. Delete one, or get Plus for unlimited.');")
rep("S.sheet='plus';render();say('Free has 3 price alerts at a time. Remove one in Alerts, or get Plus for unlimited, at your price.');", "if(REAL){say('You can have 3 price alerts at a time. Remove one in Alerts to add another.');return;}S.sheet='plus';render();say('Free has 3 price alerts at a time. Remove one in Alerts, or get Plus for unlimited, at your price.');")
rep("data-a=\"openPlus\">'+(S.plusTrialUsed?'See Plus':'Try Plus free for 1 month')+'</button>", "data-a=\"openPlus\">'+(REAL?'Coming soon':S.plusTrialUsed?'See Plus':'Try Plus free for 1 month')+'</button>")
import datetime as _dt
_stamp=(_dt.datetime.utcnow()+_dt.timedelta(hours=3)).strftime('%d %b %H:%M')
s=s.replace('var REAL=true,', 'var KBUILD='+repr(_stamp)+';var REAL=true,',1)
import re as _re
_sw=open('./public/sw.js').read()
_sw=_re.sub(r"const CACHE = '[^']*';", "const CACHE = 'kabati-"+_stamp.replace(' ','-').replace(':','')+"';", _sw)
open('./public/sw.js','w').write(_sw)
rep("function addFlow(){\n var F=S.addF;", "function addFlow(){\n var F=S.addF;if(REAL&&F.step==='batch'&&BATCH)return batchView();if(REAL&&F.step==='crop')return cropView();")
rep("""<label for="spa" class="pill" style="cursor:pointer">Many pieces, one photo each</label>""", """'+(REAL?'<label for="spb" class="pill" style="cursor:pointer;border:2px solid var(--ink)">📚 A batch of photos (up to 50), sorted into pieces</label><input id="spb" type="file" accept="image/*" multiple data-file="stockBatch" style="position:absolute;width:1px;height:1px;opacity:0">':'')+'<label for="spa" class="pill" style="cursor:pointer">Many pieces, one photo each</label>""")
rep("""data-a="addStep" data-v="details">Next: sizes and prices ('+F.list.length+')</button>';}""", """data-a="addStep" data-v="'+(REAL?'crop':'details')+'">'+(REAL?'Next: check the crop':'Next: sizes and prices')+' ('+F.list.length+')</button>';}""")
rep("readStockPhotos(kind==='stockNew'?", "if(kind==='stockBatch'){readBatch(el.files);el.value='';return;}readStockPhotos(kind==='stockNew'?")
rep("""(k.status==='sold'?'':'<button class="pill sm" data-a="stockSold" data-v="'+k.sid+'">Mark sold</button>')""", """(k.status==='sold'?'':(REAL&&k.rid?'<button class="pill sm" data-a="igPrep" data-v="'+k.sid+'">📸 Post on Instagram</button>':'')+'<button class="pill sm" data-a="stockSold" data-v="'+k.sid+'">Mark sold</button>')""")
rep("function rqById(id){return S.preqs.filter(function(r){return r.id===id;})[0];}", "function rqById(id){return S.preqs.filter(function(r){return r.id===id;})[0]||(REAL?RQX.filter(function(r){return r.id===id;})[0]:undefined);}")
rep("function popt(id){return S.pay.opts", "function popt(id){var PP=(REAL&&PAYCTX)||S.pay;return PP.opts.filter(function(o){return o.id===id;})[0]||PP.opts[0];return S.pay.opts")
rep("function payWhere(){return ({till:'Till',pochi:'Pochi la Biashara',phone:'M-Pesa number'})[S.pay.kind]+' '+S.pay.num+' · '+S.pay.name;}", "function payWhere(){var PP=(REAL&&PAYCTX)||S.pay;return ({till:'Till',pochi:'Pochi la Biashara',phone:'M-Pesa number',paybill:'Paybill'})[PP.kind]+' '+PP.num+(PP.acc?' · account '+PP.acc:'')+' · '+PP.name;}")
rep("function reqView(){var r=rqById(S.openReq);", "function reqView(){var r=rqById(S.openReq);PAYCTX=REAL&&r&&r.pay?r.pay:null;")
rep("function dcode(oid){", "function dcode(oid){if(REAL){var bo=(S.orders||[]).filter(function(x){return x.sOid===oid||x.oid===oid;})[0];return bo&&bo.dc?bo.dc:'····';}")
rep("function reqCodeBox(r){", "function reqCodeBox(r){if(REAL)return r.codeMode==='on'?'<p class=\"small\" style=\"margin:0;background:var(--sand);border-radius:12px;padding:8px 12px;line-height:1.5\">🔒 Your delivery code will show in Orders when your order is on the way. Give it to the rider only once the parcel is in your hands.</p>':'';")
rep("else if(o.codeMode==='on'&&['confirming','paid','packing'].indexOf(o.status)>=0)acts=", "else if(REAL&&o.codeMode==='on'&&['confirming','paid','packing'].indexOf(o.status)>=0)acts='<p class=\"small\" style=\"margin:0;background:var(--sand);border-radius:12px;padding:8px 12px\">🔒 Your delivery code will show here when your order is on the way.</p>';else if(o.codeMode==='on'&&['confirming','paid','packing'].indexOf(o.status)>=0)acts=")
rep("'kabati.co/o/'+codeFor(o.oid+'o')", "(REAL?location.host+'/?orders=1':'kabati.co/o/'+codeFor(o.oid+'o'))")
s=s.replace("kabati.co/p/'+r.code", "'+(REAL?payLink(r.code):'kabati.co/p/'+r.code)")
_i=s.find('function reqView(');_j=s.find('\nfunction ',_i+10);_t=s[_i:_j].replace("garment(it.cat||'dress')","(it.img?picOf(it):garment(it.cat||'dress'))").replace("'mtumba_queen'","rqShopKey(r)").replace("@mtumba_queen","'+esc(rqShopName(r))+'");s=s[:_i]+_t+s[_j:]
_i=s.find(' rqShare:function(');_j=s.find('\n ',_i+10);_t=s[_i:_j].replace("@mtumba_queen","'+(REAL&&MY?(MY.name||MY.handle):'@mtumba_queen')+'");s=s[:_i]+_t+s[_j:]
rep("function purchasesView(){", "function purchasesView(){if(REAL&&ME.user&&!ORD.buy&&!ORD.bBusy){ORD.bBusy=true;setTimeout(function(){loadBuyerOrders().then(function(){ORD.bBusy=false;});},0);}")
rep("function sellerOrders(){", "function sellerOrders(){if(REAL&&!ORD.sell&&!ORD.sBusy&&MY){ORD.sBusy=true;setTimeout(function(){loadSellerOrders().then(function(){ORD.sBusy=false;});},0);}")
import re as _r2
_m=_r2.search(r"\n rqNew:function\(([^)]*)\)\{", s)
assert _m
s=s[:_m.end()]+"if(REAL&&!MYPAY&&!(MY&&MY.pay&&MY.pay.num)){S.sheet='payset';render();say('First add how buyers pay you: your M-Pesa till, Pochi or number.');return;}if(REAL&&MY&&MY.payCheck&&MY.payCheck.state!=='ok'){say(MY.payCheck.state==='fix'?'Kabati checked your payment name. Confirm it on your home page first.':'Kabati is checking your payment name, within 24 hours. You can start selling once it checks out.');return;}"+s[_m.end():]
_m=_r2.search(r"\n rqCreate:function\(([^)]*)\)\{", s)
assert _m, "rqCreate"
s=s[:_m.end()]+'if(REAL)return ordCreate();'+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n rqSend:function\(([^)]*)\)\{", s)
assert _m, "rqSend"
s=s[:_m.end()]+'if(REAL)return ordSend(v);'+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n rqPaid:function\(([^)]*)\)\{", s)
assert _m, "rqPaid"
s=s[:_m.end()]+"if(REAL){var rr=rqById(v);return ordCall('/api/reqs/'+rr.sid+'/paid',{},rr.podAll?'Order accepted. '+rr.buyer+' pays when your rider arrives.':'Payment confirmed. Pieces marked sold everywhere, and the order is in your Orders list. '+rr.buyer+' can now track it.',function(){loadMine();});}"+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n rqCancel:function\(([^)]*)\)\{", s)
assert _m, "rqCancel"
s=s[:_m.end()]+"if(REAL){var rr=rqById(v);S.cancelAsk=null;return ordCall('/api/reqs/'+rr.sid+'/cancel',{},'Cancelled. The pieces are available again.',function(){loadMine();});}"+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n rqExpire:function\(([^)]*)\)\{", s)
assert _m, "rqExpire"
s=s[:_m.end()]+"if(REAL){var rr=rqById(v);return ordCall('/api/reqs/'+rr.sid+'/cancel',{},'Hold ended. The pieces are back on Kabati.',function(){loadMine();});}"+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n rqBuyerCancel:function\(([^)]*)\)\{", s)
assert _m, "rqBuyerCancel"
s=s[:_m.end()]+"if(REAL){var rr=rqById(v);return ordCall('/api/reqs/'+rr.sid+'/cancel',{},'Order cancelled. You paid nothing.',function(){go('purchases');});}"+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n sStep:function\(([^)]*)\)\{", s)
assert _m, "sStep"
s=s[:_m.end()]+"if(REAL){var pp=v.split('|');return ordCall('/api/orders/'+numId(pp[0])+'/step',{status:pp[1]},{packing:'Marked “Getting it ready”. The buyer has been told.',delivered:'Marked delivered. We’ll ask the buyer to confirm, then your shop numbers update.',done:'Complete.'}[pp[1]]||'Updated.');}"+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n sSend:function\(([^)]*)\)\{", s)
assert _m, "sSend"
s=s[:_m.end()]+'if(REAL)return ordSendDetails(v);'+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n sPack:function\(([^)]*)\)\{", s)
assert _m, "sPack"
s=s[:_m.end()]+"if(REAL){var pp=v.split('|');var so=soById(pp[0]);if(so)so.pack=pp[1];render();return ordCall('/api/orders/'+numId(pp[0])+'/step',{pack:pp[1]});}"+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n sMakeCode:function\(([^)]*)\)\{", s)
assert _m, "sMakeCode"
s=s[:_m.end()]+"if(REAL)return ordCall('/api/orders/'+numId(v)+'/step',{codeOn:true},'Delivery code made. The buyer sees it when you mark the order on the way.');"+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n sCode:function\(([^)]*)\)\{", s)
assert _m, "sCode"
s=s[:_m.end()]+"if(REAL){var tt=String(S['dc_'+v]||'').replace(/\\D/g,'');if(tt.length!==4){say('Type the 4-digit code the buyer gives you.');return;}S['dc_'+v]='';return ordCall('/api/orders/'+numId(v)+'/code',{code:tt},'Code matches ✓ Delivered and complete. The buyer has been told, and your shop numbers are updated.');}"+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n codeHave:function\(([^)]*)\)\{", s)
assert _m, "codeHave"
s=s[:_m.end()]+"if(REAL)return ordCall('/api/orders/'+numId(v)+'/received',{},'Thanks. The order is complete and the shop has been told.',function(){S.rateFor=v;S.rateD={tags:{}};S.sheet='rate';render();});"+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n allGood:function\(([^)]*)\)\{", s)
assert _m, "allGood"
s=s[:_m.end()]+"if(REAL)return ordCall('/api/orders/'+numId(v)+'/received',{},'Thanks. The order is complete and the shop has been told.',function(){S.rateFor=v;S.rateD={tags:{}};S.sheet='rate';render();});"+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n codeNew:function\(([^)]*)\)\{", s)
assert _m, "codeNew"
s=s[:_m.end()]+"if(REAL)return ordCall('/api/orders/'+numId(v)+'/newcode',{},'New code made. The old one no longer works. Give the new one only to the rider in front of you.');"+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n podSend:function\(([^)]*)\)\{", s)
assert _m, "podSend"
s=s[:_m.end()]+"if(REAL){var PMx=parseMpesa(S['podIn_'+v]||'');if(!PMx.code){say('Paste your M-Pesa message, or type the 10-character code.');return;}S['podIn_'+v]='';return ordCall('/api/orders/'+numId(v)+'/podpay',{mpesa:PMx.code},'Sent to the shop. Your delivery code appears as soon as they confirm.');}"+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n podOk:function\(([^)]*)\)\{", s)
assert _m, "podOk"
s=s[:_m.end()]+"if(REAL)return ordCall('/api/orders/'+numId(v)+'/podok',{},'Payment confirmed.');"+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n sLate:function\(([^)]*)\)\{", s)
assert _m, "sLate"
s=s[:_m.end()]+"if(REAL)return ordCall('/api/orders/'+numId(v)+'/step',{eta:'later today (running late)'},'The buyer was told it’s running late.');"+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n paySave:function\(([^)]*)\)\{", s)
assert _m, "paySave"
s=s[:_m.end()]+"if(REAL){if(!String(S.pay.num||'').trim()){say('Add your M-Pesa till, Pochi or number, so buyers know where to pay.');return;}api('/api/myshop/pay',{method:'PUT',body:{pay:S.pay}}).then(function(d){S.pay=Object.assign({},S.pay,d.pay);MYPAY=true;if(MY){MY.pay=d.pay;if(d.payCheck)MY.payCheck=d.payCheck;}S.sheet=null;render();say(d.payCheck&&d.payCheck.state==='pending'?'Saved. Kabati checks your name within 24 hours. Once it checks out, you can start selling.':'Saved. New payment requests use these settings.');}).catch(function(e){say(e.message);});return;}"+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n rqAddTo:function\(([^)]*)\)\{", s)
assert _m, "rqAddTo"
s=s[:_m.end()]+"if(REAL){say('Adding pieces to an order is coming soon. For now, make a new payment request.');return;}"+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n podDemo:function\(([^)]*)\)\{", s)
assert _m, "podDemo"
s=s[:_m.end()]+'if(REAL)return;'+s[_m.end():]
import re as _r2
_m=_r2.search(r"\n rqFake:function\(([^)]*)\)\{", s)
assert _m, "rqFake"
s=s[:_m.end()]+'if(REAL)return;'+s[_m.end():]
# ---- Stage 6d: rider link (see tools/parts/rider.js, src/riders.js, public/rider.html)
rep("""(isPro()?'<button class="pill sm" data-a="riderLink" data-v="'+o.oid+'">Send the rider a link</button>'""", """(isPro()?riderLinkBtns(o)""")
rep("""if(t==='rider'){h+='<div class="row">'+field('name'""", """if(t==='rider'){h+=riderChips()+'<div class="row">'+field('name'""")
rep("""act='<div class="row"><button class="pill green" data-a="sStep" data-v="'+o.oid+'|delivered">'+(o.status==='ready'?'Mark picked up':'Mark delivered')+'</button><button class="pill sm" data-a="sLate" data-v="'+o.oid+'">Running late</button></div>';""", """act='<div class="row"><button class="pill green" data-a="sStep" data-v="'+o.oid+'|delivered">'+(o.status==='ready'?'Mark picked up':'Mark delivered')+'</button><button class="pill sm" data-a="sLate" data-v="'+o.oid+'">Running late</button>'+(REAL&&o.status==='onway'&&o.details&&o.details.type==='rider'?(isPro()?riderLinkBtns(o):'<button class="pill sm" style="opacity:.6" data-a="riderPro">🔒 Rider link · Pro</button>'):'')+'</div>';""")
assert s.count("TODAY = '2026-11-23'")==1
s=s.replace("TODAY = '2026-11-23'","TODAY = new Date(Date.now()+3*3600000).toISOString().slice(0,10)")
rep("function tabbar(defs,cur,action){", "function tabbar(defs,cur,action){defs=defs.map(function(d){return d[2]==='0'?[d[0],d[1],'']:d;});")
rep("""<label class="lbl" for="pnm">Name buyers will see</label><input id="pnm" type="text" data-in="pay.name" value="'+esc(P.name)+'"></div>""", """<label class="lbl" for="pnm">'+(REAL?'Name M-Pesa shows when someone pays you':'Name buyers will see')+'</label><input id="pnm" type="text" data-in="pay.name" value="'+esc(P.name)+'"'+(REAL?' placeholder="e.g. MUTHONI W. KAMAU"':'')+'>'+(REAL?'<p class="tiny" style="margin:6px 0 0;line-height:1.5;background:var(--sand);border-radius:10px;padding:8px 10px">Write it exactly as M-Pesa shows it. It can be your own name. <strong>Kabati checks it within 24 hours. Once it checks out, you can start selling.</strong></p>':'')+'</div>""")
s=s.replace("nameMatch(PM.to,S.pay.name)","nameMatch(PM.to,((REAL&&PAYCTX)||S.pay).name)").replace("The name doesn’t match '+esc(S.pay.name)+'.","The name doesn’t match '+esc(((REAL&&PAYCTX)||S.pay).name)+'.")
s=s.replace(""". Pay the shop</p><div class="board row" style="justify-content:space-between;flex-wrap:nowrap">""",""". Pay the shop</p>'+payNameLine(r)+'<div class="board row" style="justify-content:space-between;flex-wrap:nowrap">""")

# ---- Stage 5: Trust & Admin (see tools/parts/trust.js)
_a = s.find("h+=stockQs();\n var st=stale30();")
_b = s.find("if(liveCases())h+=", _a); _b = s.find("\n", _b) + 1
assert _a > 0 and _b > _a, 'trustHome block'
_blk = s[_a:_b]
s = s[:_a] + "h+=trustHome();\n" + s[_b:]
rep("function sellerHome(){", "function trustHome(){var h='';\n" + _blk + " return h;}\nfunction sellerHome(){")
rep("(function(){var D=srDeadline();", "(function(){var D=srDeadline(id);")
rep("""data-a="bTime" data-v="'+o.oid+'|'+t[2]+'">""", """data-a="bTime" data-v="'+o.oid+'|'+(REAL?t[0]:t[2])+'">""")
rep("""h+='<div class="row" style="gap:4px"><span class="tiny muted">Demo, see each level:</span>'""", """if(!REAL)h+='<div class="row" style="gap:4px"><span class="tiny muted">Demo, see each level:</span>'""")
_i = s.rfind("\nrealReset();\nrender();\n")
assert _i > 0, 'boot'
s = s[:_i] + "\ninstallTrust();installPlans();installRider();installErrors();" + s[_i:]
# ---- Stage 6a: Plans (see tools/parts/plans.js): Pro alerts open the Plan tab; real "choose" can renew the same plan
rep("""'+(n.type==='ask'||(REAL&&n.item&&byId(n.item))?""", """'+(n.type==='pro'?'<button class="link tiny" style="padding:0;margin-top:2px" data-a="openPlan">See your plan</button>':n.type==='ask'||(REAL&&n.item&&byId(n.item))?""")
rep("choose:function(v){var pro=isPro();", "choose:function(v){if(REAL){if(PLN.stk&&PLN.stk.status!=='waiting')PLN.stk=null;S.planManual=false;set({choice:S.choice===v?null:v});return;}var pro=isPro();")
# ---- Stage 7a: delete account sheet, Admin → Errors (see tools/parts/errors.js)
rep(" if(S.sheet==='mdrop')h+=mdropSheet();", " if(S.sheet==='mdrop')h+=mdropSheet();\n if(S.sheet==='delacct')h+=delSheet();")
rep("chip(S.aView==='later','Later · '+(2+S.laterNotes.length),'aView','later')+'</div>';", "chip(S.aView==='later','Later · '+(2+S.laterNotes.length),'aView','later')+(REAL?chip(S.aView==='errors','Errors','aView','errors'):'')+'</div>';")
rep(" h+=RC?adminChecks():S.aView==='cases'", " h+=RC?adminChecks():REAL&&S.aView==='errors'?adminErrors():S.aView==='cases'")
# ---- Stage 7b: First shops (see tools/parts/pilot.js, src/pilot.js)
rep(" if(S.sheet==='delacct')h+=delSheet();", " if(S.sheet==='delacct')h+=delSheet();\n if(S.sheet==='pjoin')h+=pjSheet();\n if(S.sheet==='pfb')h+=fbSheet();")
rep("chip(!RC&&S.aView!=='cases'&&S.aView!=='later'&&S.aView!=='ring',", "chip(!RC&&S.aView!=='cases'&&S.aView!=='later'&&S.aView!=='ring'&&S.aView!=='pilot'&&S.aView!=='errors',")
rep("(REAL?chip(S.aView==='errors','Errors','aView','errors'):'')", "(REAL?chip(S.aView==='pilot','Pilot','aView','pilot')+chip(S.aView==='errors','Errors','aView','errors'):'')")
rep(" h+=RC?adminChecks():REAL&&S.aView==='errors'?adminErrors():", " h+=RC?adminChecks():REAL&&S.aView==='pilot'?adminPilot():REAL&&S.aView==='errors'?adminErrors():")
rep("""data-a="delOpen">Delete my account</button></p>'""", """data-a="delOpen">Delete my account</button></p><button class="pill" style="width:calc(100% - 44px);margin:0 0 12px" data-a="fbOpen">💬 Send feedback</button>'""")
rep("installTrust();installPlans();installRider();installErrors();", "installTrust();installPlans();installRider();installErrors();installPilot();")
# ---- Stage 7d: Seller message (see tools/parts/seller.js; Join page and invite in parts/pilot.js)
rep("installErrors();installPilot();", "installErrors();installPilot();installSeller();")
rep("S.stock.forEach(function(k){if(k.sid===v)k.status='sold';});say('Marked sold. It shows as SOLD on Kabati.');", "S.stock.forEach(function(k){if(k.sid===v){k.status='sold';k.soldAt=Date.now();}});say('Marked sold everywhere on Kabati. Buyers who saved it will be told.');")
rep("status:it.status==='sold'?'sold':'posted',made:it.created,", "status:it.status==='sold'?'sold':'posted',soldAt:it.soldAt||0,made:it.created,")
rep("(n.type==='pro'?'<button", "(n.type==='weekly'?'<button class=\"link tiny\" style=\"padding:0;margin-top:2px\" data-a=\"smHome\">See your shop</button>':n.type==='pro'?'<button")
# ---- Stage 7c: feed pages (see tools/parts/feedpages.js, feedPage in src/shops.js)
rep("function loadFeed(){return api('/api/feed').then(function(d){applyFeed(d);render();}).catch(function(){REALOK=true;render();});}", "function loadFeed(){return fqReset();}")
rep("function feedList(){\n var all=items();", "function feedList(){\n var all=items();if(REAL&&!S.deck){fqCheck();all=all.filter(function(x){return FQ.ids[x.id]||x.shop==='mtumba_queen';});}")
rep(" var list=feedList();var i=list[S.idx];\n if(i){", " var list=feedList();var i=list[S.idx];fqNear(list.length);\n if(i){")
rep(" }else{\n  h+='<section class=\"wrap\" style=\"margin-top:24px\"><div class=\"polaroid stack\" style=\"text-align:center;align-items:center\"><p class=\"h2\" style=\"margin:0\">Nothing fits these filters yet.</p>", " }else if(fqEndCard()){h+=fqEndCard();\n }else{\n  h+='<section class=\"wrap\" style=\"margin-top:24px\"><div class=\"polaroid stack\" style=\"text-align:center;align-items:center\"><p class=\"h2\" style=\"margin:0\">Nothing fits these filters yet.</p>")
# a ?shop= link: load that shop, then open it
rep("var PENDSHOP=(new URLSearchParams(location.search)).get('shop');\nfunction applyFeed(d){", "var PENDSHOP=(new URLSearchParams(location.search)).get('shop');FQPEND=PENDSHOP;if(PENDSHOP)try{history.replaceState(null,'',location.pathname);}catch(e){}\nfunction applyFeed(d){")
rep("installErrors();installPilot();installSeller();", "installErrors();installPilot();installSeller();installFeedPages();installFirstOpen();")
# ---- Product videos (4 Dec 2026, see tools/parts/video.js, src/videos.js, tools/video_kit_src.mjs)
rep("""Kabati warns you if a photo looks too dark.</p>';""", """Kabati warns you if a photo looks too dark.</p>';if(REAL)h+=vidTrimBox(F);""")
_a=s.find("""(k.vid?'<p class="tiny" style="margin:0">'+(k.vid.haul?""");_e="""+'</p>'+copyBlock(k,n)+'':'')+'</div>';}).join('');""";_b=s.find(_e,_a)
assert _a>0 and _b>_a
s=s[:_a]+"(k.vid?(REAL?vidNote(k,n):"+s[_a+len("(k.vid?"):_b]+"+'</p>'+copyBlock(k,n)+''):'')+'</div>';}).join('');"+s[_b+len(_e):];chk('video note')
rep("""max="'+(k.vid.haul?Math.min(k.vid.dur,(k.vid.start||0)+60):k.vid.dur).toFixed(1)+'\"""", """max="'+(k.vid.haul?Math.min(k.vid.dur,(k.vid.start||0)+60):(k.vid.end||k.vid.dur)).toFixed(1)+'\"""")
rep("""(S.playing===i.id&&i.vid&&VURL[i.vid.key]?'<video id="pv" src=""", """(REAL&&S.playing===i.id&&i.vid&&VP.url?vidTag(i):!REAL&&S.playing===i.id&&i.vid&&VURL[i.vid.key]?'<video id="pv" src=""")
_a=s.find("""(i.vid&&S.playing!==i.id?'<button data-a="playVid" """);_e="""S.dataSaver?'light':'sharp'))+'</button>':'')""";_b=s.find(_e,_a)
assert _a>0 and _b>_a
s=s[:_a]+"(i.vid&&S.playing!==i.id?(REAL?vidBtn(i):"+s[_a+len("(i.vid&&S.playing!==i.id?"):_b]+"S.dataSaver?'light':'sharp'))+'</button>'):'')"+s[_b+len(_e):];chk('video button')
rep("""(i.vid?'<p class="tiny muted" style="margin:6px 0 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap">Videos this month: """, """(i.vid&&!REAL?'<p class="tiny muted" style="margin:6px 0 0;display:flex;gap:8px;align-items:center;flex-wrap:wrap">Videos this month: """)
rep("""(x.video?'<span class="tag dark" style="top:6px;right:6px">▶ video</span>':'')""", """(x.vid&&REAL?'<span class="tag dark" style="top:6px;right:6px">▶ '+vdur(x.vid.dur)+'</span>':x.video?'<span class="tag dark" style="top:6px;right:6px">▶ video</span>':'')""")
rep("""<p class="h2" style="margin:0 0 4px">View the app as</p>""", """'+(REAL?vidQualityRow():'')+'<p class="h2" style="margin:0 0 4px">View the app as</p>""")
rep("""<p class="tiny muted" style="margin:2px 0 0">'+(k.status==='sold'?'Sold ✓':(k.igPending?'Live on Kabati ✓ · not on Instagram yet':'On Kabati and Instagram ✓ · '+({now:'posted automatically',music:'posted manually',drop:'in a drop',mdrop:'manual drop'}[k.via]||'posted')))+'</p>'""", """<p class="tiny muted" style="margin:2px 0 0">'+(REAL?(k.status==='sold'?'Sold ✓':'Live on Kabati ✓')+'</p>'+igLine(k,false)+(k.rid&&k.status!=='sold'?vidEditLink(k):''):(k.status==='sold'?'Sold ✓':(k.igPending?'Live on Kabati ✓ · not on Instagram yet':'On Kabati and Instagram ✓ · '+({now:'posted automatically',music:'posted manually',drop:'in a drop',mdrop:'manual drop'}[k.via]||'posted')))+'</p>')""")
rep("""data-a="stockSold" data-v="'+k.sid+'">Mark sold</button>')+'</div>';}).join('')+'</section>';""", """data-a="stockSold" data-v="'+k.sid+'">Mark sold</button>')+'</div>'+(REAL?vidEditBox(k):'');}).join('')+'</section>';""")
rep("installFeedPages();installFirstOpen();", "installFeedPages();installFirstOpen();installVideo();installIgPost();")

# ---- First open (4 Dec 2026, see tools/parts/firstopen.js): welcome card, sign-in card, i dot clock, empty feed
rep('Kabat<span class="ki" aria-hidden="true">ı</span><span class="sr">i</span>', "Kabat'+kiDot()+'")
rep(".ki{position:relative;display:inline-block}", ".ki{position:relative;display:inline-block;line-height:1}")
rep('aria-label="Test menu: switch between buyer, seller and admin"', 'aria-label="Menu"')
rep('''data-a="reportGeneric">Report a shop</button></div></footer>';''', '''data-a="reportGeneric">Report a shop</button></div>'+foTestLink()+'</footer>';''')  # TEST ONLY link, remove after testing
rep("""<p class="h2" style="margin:0">Nothing fits these filters yet.</p><p class="small" style="margin:0">Try another size or place, or let us tell you when something arrives.</p><div class="row" style="justify-content:center"><button class="pill mustard" data-a="clearFilters">Clear filters</button><button class="pill" data-a="saveSearch">Alert me</button></div>""",
    """'+(foNoFilters()?'<p class="h2" style="margin:0">Shops are adding their first pieces.</p><p class="small" style="margin:0">Tap Alert me and we’ll tell you when they’re in.</p><div class="row" style="justify-content:center"><button class="pill mustard" data-a="saveSearch">Alert me</button></div>':'<p class="h2" style="margin:0">Nothing fits these filters yet.</p><p class="small" style="margin:0">Try another size or place, or let us tell you when something arrives.</p><div class="row" style="justify-content:center"><button class="pill mustard" data-a="clearFilters">Clear filters</button><button class="pill" data-a="saveSearch">Alert me</button></div>')+'""")
# ---- Stage 8a (6 Dec 2026): Looking For (see tools/parts/looking.js, src/looking.js, tools/data/styles.json)
# Plus is dropped (Liz, 6 Dec 2026): no "Plus · Coming soon" anywhere in the real app.
rep("""'</div>'+(hasPlus()?'<div class="board stack" style="gap:4px"><p class="small" style="margin:0;font-weight:800">Kabati Plus ✓</p>""", """'</div>'+(REAL?'':hasPlus()?'<div class="board stack" style="gap:4px"><p class="small" style="margin:0;font-weight:800">Kabati Plus ✓</p>""")
rep("""+(hasPlus()?'':'<p class="tiny muted" style="margin:0 0 10px">You can still see orders""", """+(hasPlus()||REAL?'':'<p class="tiny muted" style="margin:0 0 10px">You can still see orders""")
rep("""<button class="pill" style="width:100%'+(hasPlus()?'':';opacity:.6')+'" data-a="openProfiles">""", """<button class="pill" style="width:100%'+(REAL?';display:none':'')+(hasPlus()?'':';opacity:.6')+'" data-a="openProfiles">""")
rep("""<button data-a="openPlus" style="display:flex;width:100%;""", """<button data-a="openPlus" style="display:'+(REAL?'none':'flex')+';width:100%;""")
rep("""<div class="row" style="gap:6px;align-items:center"><span class="small" style="width:56px">Buyer</span>""", """<div class="row" style="gap:6px;align-items:center'+(REAL?';display:none':'')+'"><span class="small" style="width:56px">Buyer</span>""")
rep("wl.length+' of 3 on Free'", "wl.length+' of 3'+(REAL?'':' on Free')")
rep("Math.min(S.searches.length,3)+' of 3 on Free'", "(REAL?S.searches.length+' of 10':Math.min(S.searches.length,3)+' of 3 on Free')")
# Saved searches: 10 for every buyer (Liz, 7 Dec 2026).
rep("if(!hasPlus()&&S.searches.length>=3){if(REAL){say('You can have 3 saved searches. Delete one to add another.');return;}", "if(!hasPlus()&&S.searches.length>=(REAL?10:3)){if(REAL){say('You can have 10 saved searches. Delete one to add another.');return;}")
# Types: the piece's own type when the seller picked one; jeans are their own type (13A).
rep("function kind(i){var n=(i.name||'').toLowerCase();", "function kind(i){if(i.type)return i.type;var n=(i.name||'').toLowerCase();")
rep("if(/jean|trouser|chino|pant/.test(n))return 'trousers';", "if(REAL&&/jean/.test(n))return 'jeans';if(/jean|trouser|chino|pant/.test(n))return 'trousers';")
rep("['trousers','Trousers & jeans'],", "['trousers',REAL?'Trousers':'Trousers & jeans'],['jeans','Jeans'],['jumpsuit','Jumpsuits & playsuits'],['twopiece','Two-pieces'],['suit','Suits'],")
rep("['jacket','Jackets & coats'],", "['jacket','Jackets & coats'],['active','Activewear'],['swim','Swimwear'],['shoes','Shoes'],['local','Local wear'],['sleep','Sleepwear'],['hat','Hats'],['bag','Bags'],['belt','Belts & scarves'],")
rep("g:typeof it.size==='string'?'m':'w',cond:it.cond", "g:it.g||(typeof it.size==='string'?'m':'w'),type:it.type||'',det:it.det||{},sizeLabel:it.type==='shoes'&&it.size?lfShoe(it.size,true):undefined,cond:it.cond")
rep("function realStock(it){return {sid:'r'+it.rid,", "function realStock(it){return {g:it.g||'',type:it.type||'',det:it.det||{},srt:it.srt||0,sid:'r'+it.rid,")
# The add-a-piece form: Women / Men / Home, the type from the drawings, then its details (optional).
rep("""  h+='<div><span class="lbl">What is it?</span><div class="row" style="gap:4px">'+SCATS.map(function(c){return chip(k.cat===c[0],c[1],'addCat',c[0]);}).join('')+'</div></div>';
  if(SSUBS[k.cat])h+='<div class="row" style="gap:4px">'+SSUBS[k.cat].map(function(c){return chip(k.sub===c[0],c[1],'addSub',c[0]);}).join('')+'</div>';
  if(k.cat!=='home')h+='<div><span class="lbl">Size</span><div class="row" style="gap:4px">'+SSIZES.map(function(z){return chip(k.size===z,String(z),'addSize',z);}).join('')+'</div></div>';""",
"""  if(REAL)h+=lfAddBlock(k)+lfSizeRow(k);else{
  h+='<div><span class="lbl">What is it?</span><div class="row" style="gap:4px">'+SCATS.map(function(c){return chip(k.cat===c[0],c[1],'addCat',c[0]);}).join('')+'</div></div>';
  if(SSUBS[k.cat])h+='<div class="row" style="gap:4px">'+SSUBS[k.cat].map(function(c){return chip(k.sub===c[0],c[1],'addSub',c[0]);}).join('')+'</div>';
  if(k.cat!=='home')h+='<div><span class="lbl">Size</span><div class="row" style="gap:4px">'+SSIZES.map(function(z){return chip(k.size===z,String(z),'addSize',z);}).join('')+'</div></div>';}""")
rep("var ok=k.cat&&k.price&&(k.cat==='home'||k.size);", "var ok=k.cat&&k.price&&(k.cat==='home'||k.size||lfNoSize(k));")
rep("if(k.cat!=='home'&&!k.size){say('Choose a size.');return;}", "if(k.cat!=='home'&&!k.size&&!lfNoSize(k)){say('Choose a size.');return;}")
rep("function suggestName(f){", "function suggestName(f){if(REAL&&f.type&&LFD)return lfName(f);")
rep("price:k.price,cat:k.cat,sub:k.sub,size:k.size,cond:k.cond,tone:k.tone,photos:urls", "price:k.price,cat:k.cat,sub:k.sub,g:k.g,type:k.type,det:k.det,size:k.size,cond:k.cond,tone:k.tone,photos:urls")
rep("(k.rid&&k.status!=='sold'?vidEditLink(k):'')", "(k.rid&&k.status!=='sold'?vidEditLink(k)+lfStockLink(k):'')")
rep(" if(S.sheet==='pfb')h+=fbSheet();", " if(S.sheet==='pfb')h+=fbSheet();\n if(S.sheet==='lfType'||S.sheet==='lfDet')h+=lfStyleSheet();")
# Stock → Posted: the buttons go under the text on a phone (the text column was squeezed to one word a line).
rep("""posted.map(function(k){return '<div class="card row" style="flex-wrap:nowrap;gap:12px">'+sthumb(k,40)+'<div style="flex:1;min-width:0">""", """posted.map(function(k){return '<div class="card row" style="flex-wrap:wrap;gap:8px 12px">'+sthumb(k,40)+'<div style="flex:1 1 60%;min-width:0">""")
# Buyers: the Looking for screen and its place in the bottom bar.
rep("if(S.screen==='alerts')h+=alertsView();", "if(S.screen==='alerts')h+=alertsView();\n if(REAL&&S.screen==='looking'){lfTick();h+=lookingView();}")
rep("['saved','Saved',Object.keys(S.reactions).length?String(Object.keys(S.reactions).length):''],", "['saved','Saved',Object.keys(S.reactions).length?String(Object.keys(S.reactions).length):''],...(REAL?[['looking','Looking for']]:[]),")
rep("installVideo();installIgPost();", "installVideo();installIgPost();installLooking();")
# Sellers: the Looking for tab (Pro; free shops see what it is and a live count).
rep("['issues','Complaints',", "...(REAL?[['looking','Looking for']]:[]),['issues','Complaints',")
# Sort my stock: the card above Posted, its All / No style yet / Sorted chips, and the sorting screen.
rep(" if(S.addF)return addFlow();\n var ready=S.stock.filter(", " if(S.addF)return addFlow();\n if(REAL&&LF.sort)return lfSortView();\n var ready=S.stock.filter(")
rep(""" if(posted.length)h+='<section class="stack" style="gap:8px"><h2 class="h2">Posted</h2>'+posted.map(""", """ h+=lfStockCard();posted=lfStockFilter(posted);
 if(posted.length)h+='<section class="stack" style="gap:8px"><h2 class="h2">Posted</h2>'+posted.map(""")
rep("if(S.sTab==='sold')h+=sellerSold();", "if(S.sTab==='sold')h+=sellerSold();\n if(REAL&&S.sTab==='looking'){lfShopTick();h+=lfShopView();}")
# ---- Stage 8b (7 Dec 2026): shopping for others (see tools/parts/people.js, src/shares.js, public/list.html)
rep("function otherBanner(){if(S.mode!=='buyer'||S.who==='me')return '';", "function otherBanner(){if(REAL)return pplBanner();if(S.mode!=='buyer'||S.who==='me')return '';")
rep("function prof(id){id=id||S.who;", "function prof(id){if(REAL&&!id&&PW)return pplProf();id=id||S.who;")
rep("function pcol(id){if(id==='me')return '';", "function pcol(id){if(REAL)return pplCol(PW);if(id==='me')return '';")
rep("function forWhom(){", "function forWhom(){if(REAL)return PW?(REL.indexOf(PW.toLowerCase())>-1?'my '+PW.toLowerCase():PW):'';")
rep("function watchCount(){return", "function watchCount(){if(REAL)return pplWatchCount();return")
rep("if(!hasPlus()&&S.searches.length>=(REAL?10:3)){if(REAL){say('You can have 10 saved searches. Delete one to add another.');return;}", "if(!hasPlus()&&(REAL?pplSearchCount():S.searches.length)>=(REAL?10:3)){if(REAL){say('You can have 10 saved searches'+(PW?' for '+PW:'')+'. Delete one to add another.');return;}")
rep("S.searches.push({id:'s'+Date.now(),label:label,on:true,crit:", "S.searches.push({id:'s'+Date.now(),pid:REAL?PW:'',label:label,on:true,crit:")
rep("if(S.searches.some(function(s){return s.label===label;}))", "if(S.searches.some(function(s){return s.label===label&&(!REAL||(s.pid||'')===PW);}))")
rep("if(S.who!=='me'&&r)h+=", "if(REAL&&r)h+=pplSavedLine(i);else if(S.who!=='me'&&r)h+=")
rep(""" if(S.sheet==='people'){
  h+='<p class="h2" style="margin:0 0 12px">Shopping for</p>'""", """ if(S.sheet==='people'){if(REAL)h+=pplSheet();else
  h+='<p class="h2" style="margin:0 0 12px">Shopping for</p>'""")
rep(" if(S.sheet==='lfType'||S.sheet==='lfDet')h+=lfStyleSheet();", " if(S.sheet==='lfType'||S.sheet==='lfDet')h+=lfStyleSheet();\n if(S.sheet==='pplWho')h+=pplWhoSheet();\n if(S.sheet==='pplShare')h+=pplShareSheet();")
rep("""aria-label="'+(S.sheet==='info'?""", """aria-label="'+(REAL&&SHEETLBL[S.sheet]?SHEETLBL[S.sheet]:S.sheet==='info'?""")
rep("wl.length+' of 3'+(REAL?'':' on Free')", "(REAL?(PPL.af==='all'&&PPL.list.length?wl.length+' set · 3 each':wl.length+' of 3'):wl.length+' of 3 on Free')")
rep("(REAL?S.searches.length+' of 10':", "(REAL?(PPL.af==='all'&&PPL.list.length?S.searches.length+' set · 10 each':S.searches.length+' of 10'):")
rep("""'<div style="flex:1;min-width:0"><p class="small" style="margin:0">'+esc(n.t)+'</p>""", """'<div style="flex:1;min-width:0"><p class="small" style="margin:0">'+(REAL?pplTag(n.pid):'')+esc(n.t)+'</p>""")
rep("""+'">'+selb+'<div><div class="row" style="justify-content:space-between;flex-wrap:nowrap;align-items:baseline">""", """+'">'+selb+(REAL?pplOrderTag(o):'')+'<div><div class="row" style="justify-content:space-between;flex-wrap:nowrap;align-items:baseline">""")
rep("""h+='<p class="small" style="margin:6px 0 0;font-weight:700">1. Your parcel details</p>""", """h+=(REAL?pplPayFor():'')+'<p class="small" style="margin:6px 0 0;font-weight:700">1. Your parcel details</p>""")
rep("['saved','Saved',Object.keys(S.reactions).length?String(Object.keys(S.reactions).length):''],", "['saved','Saved',pplSavedN()?String(pplSavedN()):''],")
rep("installVideo();installIgPost();installLooking();", "installVideo();installIgPost();installLooking();installPeople();")
assert s.count('ERRORSJS_HERE')==1
s=s.replace('ERRORSJS_HERE', open('tools/parts/errors.js').read()+'\n'+open('tools/parts/pilot.js').read()+'\n'+open('tools/parts/seller.js').read()+'\n'+open('tools/parts/feedpages.js').read()+'\n'+open('tools/parts/firstopen.js').read()+'\n'+open('tools/parts/video.js').read()+'\n'+open('tools/parts/igpost.js').read()+'\n'+open('tools/parts/looking.js').read().replace('LFDATA_HERE', open('tools/data/styles.json').read())+'\n'+open('tools/parts/people.js').read())
pl=open('./src/places.js').read().replace('export const ','var ')
assert 'var COUNTIES' in pl and 'var PLACES' in pl
s=s.replace('var PLACESJS=PLACESJS_HERE;', pl)
s=s.replace('TPLJS_HERE', open('tools/parts/tpl.js').read())
s=s.replace('BALESJS_HERE', open('tools/parts/bales.js').read())
s=s.replace('HELPJS_HERE', open('tools/parts/help.js').read())
s=s.replace('BUYERJS_HERE', open('tools/parts/buyer.js').read())
s=s.replace('BATCHJS_HERE', open('tools/parts/batch.js').read())
s=s.replace('ORDERSJS_HERE', open('tools/parts/orders.js').read())
s=s.replace('STEPSJS_HERE', open('tools/parts/steps.js').read())
s=s.replace('TRUSTJS_HERE', open('tools/parts/trust.js').read())
s=s.replace('PLANSJS_HERE', open('tools/parts/plans.js').read())
s=s.replace('RIDERJS_HERE', open('tools/parts/rider.js').read())
s=s.replace('ERRORSJS_HERE', open('tools/parts/errors.js').read())
s=s.replace('var WACC=WACC_HERE;', 'var WACC='+open('tools/data/countries.json').read()+';')
# Domain (3 Dec 2026): the old workers.dev address sends people on to kabati.co.ke (same page, same ?code).
# Done in the page because the worker doesn't see page loads (assets are served first); costs nothing.
MOVE = "<script>if(location.hostname==='kabati.19kabati88.workers.dev')location.replace('https://kabati.co.ke'+location.pathname+location.search+location.hash)</script>"
assert s.count('<head>') == 1
s = s.replace('<head>', '<head>' + MOVE, 1)
# Stage 7c: Cloudflare Web Analytics, added here instead of by Cloudflare (automatic adding re-compresses the page
# more lightly, which undid the fully compressed page). The token is the site's public analytics key.
CFWA = '''<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "2e838a64af9b4041b5cd305831e5e56b"}'></script>'''
_eb = s.rfind('</body>'); assert _eb > s.rfind('</script>')
s = s[:_eb] + CFWA + s[_eb:]
open(dst, 'w').write(s)
print('ok', len(s))
# Stage 7c: remove the radio, load seller/admin screens later, and make the fully compressed page.
import subprocess as _sp
_sp.run(['node', 'tools/post_build.mjs'], check=True)
