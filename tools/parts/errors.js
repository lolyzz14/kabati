// ---- Stage 7a: plain error messages, offline note, error reports to Admin → Errors, delete account, small photo copies.
// Server: src/errors.js (error log), src/account.js (delete account), src/worker.js (/api/photos?of=, /photos/...?v=m).

// Technical messages from the browser never reach the screen: they become plain words.
var NET_MSG='No internet connection. Check it and try again.';
var GENERIC_MSG='Something went wrong. Please try again.';
function plainMsg(m){m=String(m||'');
 if(/failed to fetch|load failed|networkerror|network request failed|the internet connection appears|network connection was lost/i.test(m))return navigator.onLine===false?NET_MSG:'Couldn’t reach Kabati. Check your internet and try again.';
 if(/is not a function|is not defined|\bundefined\b|\bnull\b|unexpected token|json|syntaxerror|typeerror|referenceerror|rangeerror|quota|\bobject\b|NaN|cannot read|can't find variable|is not iterable|maximum call stack/i.test(m))return GENERIC_MSG;
 return m||GENERIC_MSG;}

// ---- error reports (Admin → Errors). At most 5 per page load; nothing personal beyond who is signed in.
var ERRN=0;
function errWhere(){try{return [S.mode,S.mode==='buyer'?S.screen:S.mode==='seller'?S.sTab:S.aView,S.sheet?'sheet '+S.sheet:''].filter(Boolean).join(' / ')+' · version '+KBUILD;}catch(e){return 'start-up · version '+(typeof KBUILD!=='undefined'?KBUILD:'?');}}
function reportErr(msg,stack){if(ERRN>=5)return;msg=String(msg||'');
 if(!msg||/^Script error\.?$/.test(msg)||/ResizeObserver loop/.test(msg))return; // other sites' scripts and harmless browser notes
 ERRN++;try{fetch('/api/errors',{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify({where:errWhere(),msg:msg.slice(0,300),stack:String(stack||'').slice(0,1500)}),keepalive:true}).catch(function(){});}catch(e){}}

// ---- offline note: a thin bar at the top while the phone has no connection.
function offlineBar(){var b=document.getElementById('kboff');var off=navigator.onLine===false;
 if(off&&!b){b=document.createElement('div');b.id='kboff';b.setAttribute('role','status');b.style.cssText='position:fixed;left:0;right:0;top:0;z-index:9999;background:#1A1410;color:#FBF7F0;font:600 13px/1.4 -apple-system,Helvetica,Arial,sans-serif;text-align:center;padding:calc(env(safe-area-inset-top,0px) + 6px) 12px 6px';b.textContent='You’re offline. Kabati will catch up when you’re back.';document.body.appendChild(b);}
 else if(!off&&b){b.remove();if(ME.user){loadNotes();reloadOrders();}loadMine();}}

// ---- small photo copies (speed): the phone makes an 800px copy of each photo it uploads.
// The app shows the small copy; the full photo stays for zooming, Instagram and the sale designer.
function smallCopy(blob,cb){var u=URL.createObjectURL(blob);var im=new Image();im.onload=function(){URL.revokeObjectURL(u);var sc=Math.min(1,800/Math.max(im.width,im.height));if(sc>=1&&blob.size<150000){cb(null);return;}
  var cv=document.createElement('canvas');cv.width=Math.round(im.width*sc);cv.height=Math.round(im.height*sc);cv.getContext('2d').drawImage(im,0,0,cv.width,cv.height);
  cv.toBlob(function(b){if(b&&b.type==='image/webp')cb(b);else cv.toBlob(function(j){cb(j);},'image/jpeg',0.72);},'image/webp',0.72);};
 im.onerror=function(){URL.revokeObjectURL(u);cb(null);};im.src=u;}
function smallPics(h){return h.replace(/(src="|url\(['"]?)(\/photos\/[^"'?)\s]+)(["')])/g,'$1$2?v=m$3');}

// ---- Admin → Errors
var ERRS={list:null,busy:false,open:{}};
function errLoad(){if(ERRS.busy)return;ERRS.busy=true;api('/api/admin/errors').then(function(d){ERRS.list=d.list||[];ERRS.keep=d.keepDays;ERRS.busy=false;render();}).catch(function(e){ERRS.busy=false;ERRS.list=[];say(e.message);});}
function adminErrors(){if(ERRS.list===null){errLoad();return '<main class="wrap" style="margin-top:12px"><p class="small muted">Loading…</p></main>';}
 var L=ERRS.list,K={server:'Server',cron:'Timed job',phone:'Phone'};
 var h='<main class="wrap stack" style="margin-top:6px"><h1 class="h1">Errors</h1><p class="small muted" style="margin:0;line-height:1.5">Things that went wrong in the app, on the server or in the timed jobs. The same error is counted on one line. Lines are removed after '+(ERRS.keep||30)+' days, or when you tap Clear.</p>';
 h+=vidAdminCard();
 if(!L.length)return h+'<div class="card"><p class="small" style="margin:0">✓ No errors. All quiet.</p></div><button class="pill sm" data-a="errRefresh">Check again</button></main>';
 h+='<div class="row" style="gap:6px"><button class="pill sm" data-a="errRefresh">Refresh</button><button class="pill sm" data-a="errClearAll">Clear all</button></div>';
 L.forEach(function(e){var op=ERRS.open[e.sig];
  h+='<article class="card stack" style="gap:6px"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:nowrap"><span class="tiny" style="font-weight:700">'+esc(K[e.kind]||e.kind)+(e.n>1?' · '+e.n+' times':'')+'</span><span class="tiny muted">'+esc(ago(e.last))+'</span></div>'
   +'<p class="small" style="margin:0;font-weight:700;word-break:break-word">'+esc(e.msg)+'</p>'
   +'<p class="tiny muted" style="margin:0;word-break:break-word">'+esc(e.where||'')+(e.phone?' · '+esc(e.phone):'')+(e.email?' · '+esc(e.email):'')+(e.n>1?' · first '+esc(ago(e.first)):'')+'</p>'
   +(op&&e.detail?'<pre class="tiny" style="margin:0;white-space:pre-wrap;word-break:break-word;background:var(--bg);border-radius:8px;padding:8px;max-height:220px;overflow:auto">'+esc(e.detail)+'</pre>':'')
   +'<div class="row" style="gap:6px">'+(e.detail?'<button class="pill sm" data-a="errMore" data-v="'+esc(e.sig)+'">'+(op?'Hide details':'Details')+'</button>':'')+'<button class="pill sm" data-a="errClear" data-v="'+esc(e.sig)+'">Clear</button></div></article>';});
 return h+'</main>';}

// ---- Delete my account (⋯ menu → Delete my account)
var DEL={state:'',msg:'',shop:'',email:''};
function delSheet(){var h='<p class="h2" style="margin:0 44px 8px 0">Delete your account?</p>';
 if(DEL.state==='checking')return h+'<p class="small muted">Checking…</p>';
 if(DEL.state==='blocked')return h+'<p class="small" style="margin:0 0 12px;line-height:1.6">'+esc(DEL.msg)+'</p><button class="pill dark" style="width:100%" data-a="closeSheet">OK</button>';
 h+='<p class="small" style="margin:0 0 10px;line-height:1.6">This deletes <strong>'+esc(DEL.email)+'</strong> from Kabati'+(DEL.shop?', and closes your shop <strong>'+esc(DEL.shop)+'</strong>':'')+'. You can’t undo it.</p>'
  +'<ul class="small" style="margin:0 0 10px;padding-left:18px;line-height:1.6"><li>Gone straight away: your account, saves, follows, alerts, sizes'+(DEL.shop?', your shop, its pieces, photos, bales and saved riders':' and photos')+'.</li>'
  +(DEL.shop?'<li>Any Pro time left ends. Kabati doesn’t refund it.</li>':'')
  +'<li>Kept without your name or phone: finished orders (the other side’s record), ratings and complaint records, and payment records.</li></ul>'
  +'<p class="tiny muted" style="margin:0 0 12px;line-height:1.5">More in our <a href="/privacy.html" style="color:inherit">privacy policy</a>.</p>';
 return h+'<button class="pill" style="width:100%;background:#B4232A;color:#fff;border-color:#B4232A;min-height:48px" data-a="delGo"'+(DEL.state==='busy'?' disabled':'')+'>'+(DEL.state==='busy'?'Deleting…':'Yes, delete my account')+'</button><button class="pill" style="width:100%;margin-top:8px" data-a="closeSheet">Keep my account</button>';}

function installErrors(){
 window.addEventListener('error',function(e){reportErr(e.message,e.error&&e.error.stack||((e.filename||'')+':'+(e.lineno||'')));});
 window.addEventListener('unhandledrejection',function(e){var r=e.reason;var m=r&&r.message||String(r);if(/failed to fetch|load failed|networkerror/i.test(m))return;reportErr('Promise: '+m,r&&r.stack);});
 window.addEventListener('online',offlineBar);window.addEventListener('offline',offlineBar);offlineBar();
 // Every message shown on screen goes through say(): keep it plain.
 var _say=say;say=function(m){var p=plainMsg(m);if(p!==String(m||''))reportErr('Shown to user as “'+p+'”: '+m);return _say(p);};
 // If a screen fails to draw, show a way out instead of a blank page.
 var _render=render;render=function(){try{return _render.apply(this,arguments);}catch(e){reportErr('Screen failed: '+(e&&e.message),e&&e.stack);
  var root=document.getElementById('app');if(root)root.innerHTML='<main class="wrap stack" style="margin-top:40px;text-align:center"><p class="h2" style="margin:0">Something went wrong on this screen</p><p class="small muted" style="margin:0">We’ve been told. You can go back to the start, or reload.</p><div class="row" style="justify-content:center;gap:8px"><button class="pill dark" data-a="errHome">Back to start</button><button class="pill" data-a="errReload">Reload</button></div></main>';
  var ly=document.getElementById('layer');if(ly)ly.innerHTML='';}};
 A.errHome=function(){S.sheet=null;S.mode='buyer';S.screen='feed';S.sTab='home';S.aView='checks';render();window.scrollTo(0,0);};
 A.errReload=function(){location.reload();};
 // Small photo copies: upload one next to every photo, and show them in the app.
 upload=function(blob){return api('/api/photos',{method:'POST',headers:{'content-type':blob.type||'image/jpeg'},body:blob}).then(function(d){
   return new Promise(function(res){smallCopy(blob,function(sm){if(!sm){res(d.url);return;}
    api('/api/photos?of='+encodeURIComponent(d.url.slice(8)),{method:'POST',headers:{'content-type':sm.type},body:sm}).catch(function(){}).then(function(){res(d.url);});});});});};
 var _rt=realText;realText=function(h){return smallPics(_rt(h));};
 var _sv=sheetView;sheetView=function(){return smallPics(_sv());};
 // Test hook, only on a computer running Kabati locally (never on the live site).
 if(location.hostname==='localhost')window.__kb={api:function(){return api.apply(null,arguments);},say:function(m){say(m);},upload:function(b){return upload(b);},S:function(){return S;},render:function(){render();},ev:function(c){return eval(c);}};
 // Admin → Errors
 A.errRefresh=function(){VADM.d=null;ERRS.list=null;render();};
 A.errMore=function(v){ERRS.open[v]=!ERRS.open[v];render();};
 A.errClear=function(v){ERRS.list=(ERRS.list||[]).filter(function(e){return e.sig!==v;});render();api('/api/admin/errors',{method:'POST',body:{sig:v}}).catch(function(e){say(e.message);});};
 A.errClearAll=function(){ERRS.list=[];render();api('/api/admin/errors',{method:'POST',body:{all:true}}).catch(function(e){say(e.message);});};
 // Delete account
 A.delOpen=function(){if(!ME.user)return;DEL={state:'checking',msg:'',shop:'',email:ME.user.email};S.sheet='delacct';render();
  api('/api/me/delete').then(function(d){DEL.state=d.ok?'ask':'blocked';DEL.msg=d.blocked||'';DEL.shop=d.shop||'';DEL.email=d.email||DEL.email;render();}).catch(function(e){S.sheet=null;render();say(e.message);});};
 A.delGo=function(){DEL.state='busy';render();api('/api/me/delete',{method:'POST',body:{confirm:'DELETE'}}).then(function(){
   try{localStorage.clear();}catch(e){}ME.user=null;MY=null;S.sheet=null;S.mode='buyer';render();say('Your account is deleted. Thank you for using Kabati.');setTimeout(function(){location.href='/';},2500);
  }).catch(function(e){DEL.state='blocked';DEL.msg=e.message;render();});};
}
