// ---- Buyer account: saves, follows, price alerts, size and saved searches live on the server,
// so they're the same on every phone. Alerts come from the server too.
var BUY={loaded:false,snap:null,unread:0,timer:null,busy:false,pushOn:false,pushState:'',seenPosting:false};
function buyerSnap(){var r={},o={},w={},f={},rp={},wp={};S.rfor=S.rfor||{};S.wfor=S.wfor||{};
 Object.keys(S.reactions||{}).forEach(function(k){if(Number(k)>=100000){r[k]=S.reactions[k];rp[k]=S.rfor[k]||'';}});
 Object.keys(S.offers||{}).forEach(function(k){if(Number(k)>=100000&&r[k]==='price'&&typeof S.offers[k]==='number')o[k]=S.offers[k];});
 Object.keys(S.watch||{}).forEach(function(k){if(Number(k)>=100000&&S.watch[k]){w[k]=S.watch[k].at||0;wp[k]=S.wfor[k]||'';}});
 Object.keys(S.followed||{}).forEach(function(k){if(S.followed[k]&&k!=='mtumba_queen'&&(!SHOPS[k]||SHOPS[k].real))f[k]=1;});
 // Stage 8b: while shopping for someone, S.size is theirs; the buyer's own size is kept in PPL.mySize.
 return {r:r,o:o,w:w,f:f,rp:rp,wp:wp,p:JSON.stringify({size:(PW?PPL.mySize:S.size)||0,searches:(S.searches||[]).filter(function(s){return s.crit;}),mute:S.mute||{},quiet:!!S.quiet,askWho:!!PPL.askWho})};}
function loadBuyer(){if(!ME.user||BUY.busy)return Promise.resolve();BUY.busy=true;
 return api('/api/buyer').then(function(d){var first=!S.buyerSynced,loc=buyerSnap();
  // The first time on this phone, keep what was saved before signing in too.
  var r=Object.assign({},first?loc.r:{},d.reactions),o=Object.assign({},first?loc.o:{},d.offers),w={},f=Object.assign({},first?loc.f:{},d.followed);
  if(first)Object.keys(loc.w).forEach(function(k){w[k]={at:loc.w[k]};});Object.keys(d.watch).forEach(function(k){w[k]=d.watch[k];});
  S.reactions=r;S.offers=Object.assign({},o);S.watch=w;S.followed=f;
  // Stage 8b: who each save and price alert is for, the people, and "ask each time".
  S.rfor=Object.assign({},d.rfor||{});if(first)Object.keys(loc.r).forEach(function(k){if(!d.reactions[k]&&PW)S.rfor[k]=PW;});
  S.wfor={};Object.keys(d.watch).forEach(function(k){if(d.watch[k].pid)S.wfor[k]=d.watch[k].pid;});
  var pr=d.prefs||{};PPL.askWho=!!pr.askWho;BUY.loaded=true;pplSet(pr.people||[]);
  if(pr.size!==undefined&&(!first||pr.size)){if(PW)PPL.mySize=pr.size;else S.size=pr.size;}if(Array.isArray(pr.searches)&&(!first||pr.searches.length))S.searches=pr.searches;else if(first)S.searches=(S.searches||[]).filter(function(s){return s.crit;});
  if(pr.mute)S.mute=pr.mute;if(pr.quiet!==undefined)S.quiet=!!pr.quiet;
  BUY.snap=first?{r:d.reactions,o:d.offers,w:(function(){var x={};Object.keys(d.watch).forEach(function(k){x[k]=d.watch[k].at||0;});return x;})(),f:d.followed,rp:Object.assign({},d.rfor||{}),wp:(function(){var x={};Object.keys(d.watch).forEach(function(k){x[k]=d.watch[k].pid||'';});return x;})(),p:JSON.stringify(pr)}:buyerSnap();
  S.buyerSynced=1;BUY.loaded=true;BUY.busy=false;render();syncBuyerNow();fqIds(Object.keys(S.reactions||{}).concat(Object.keys(S.watch||{})));fqKeys(Object.keys(S.followed||{}));}).catch(function(){BUY.busy=false;});}
function syncBuyer(){if(!REAL||!ME.user||!BUY.loaded)return;clearTimeout(BUY.timer);BUY.timer=setTimeout(syncBuyerNow,500);}
function syncBuyerNow(){if(!ME.user||!BUY.loaded||!BUY.snap)return;var a=BUY.snap,jobs=[];
 // Stage 8b: anything saved or watched since the last sync goes to whoever the buyer is shopping for (unless already set).
 S.rfor=S.rfor||{};S.wfor=S.wfor||{};
 Object.keys(S.reactions||{}).forEach(function(k){if(!a.r[k]&&S.rfor[k]===undefined&&PW)S.rfor[k]=PW;});Object.keys(S.rfor).forEach(function(k){if(!S.reactions[k])delete S.rfor[k];});
 Object.keys(S.watch||{}).forEach(function(k){if(S.watch[k]&&a.w[k]===undefined&&S.wfor[k]===undefined&&PW)S.wfor[k]=PW;});Object.keys(S.wfor).forEach(function(k){if(!S.watch||!S.watch[k])delete S.wfor[k];});
 (S.searches||[]).forEach(function(x){if(x.pid===undefined)x.pid=PW;});
 pplSizeCheck();
 var b=buyerSnap(),arp=a.rp||{},awp=a.wp||{};
 Object.keys(Object.assign({},a.r,b.r)).forEach(function(k){if(a.r[k]!==b.r[k]||(b.r[k]&&(arp[k]||'')!==(b.rp[k]||''))||(b.r[k]==='price'&&a.o[k]!==b.o[k]))jobs.push(api('/api/buyer/react',{method:'POST',body:{id:Number(k),kind:b.r[k]||null,offer:b.o[k]||0,pid:b.rp[k]||''}}));});
 Object.keys(Object.assign({},a.f,b.f)).forEach(function(k){if(!!a.f[k]!==!!b.f[k])jobs.push(api('/api/buyer/follow',{method:'POST',body:{shop:k,on:!!b.f[k]}}));});
 Object.keys(Object.assign({},a.w,b.w)).forEach(function(k){if(a.w[k]!==b.w[k]||(b.w[k]!==undefined&&(awp[k]||'')!==(b.wp[k]||'')))jobs.push(api('/api/buyer/watch',{method:'POST',body:{id:Number(k),on:b.w[k]!==undefined,at:b.w[k]||0,pid:b.wp[k]||''}}).catch(function(e){delete S.watch[k];render();say(e.message||'Couldn’t set that alert.');}));});
 if(a.p!==b.p)jobs.push(api('/api/buyer/prefs',{method:'PUT',body:JSON.parse(b.p)}));
 BUY.snap=b;if(jobs.length)Promise.all(jobs).catch(function(e){say(e.message||'Couldn’t save that. Check your connection.');});}
function loadNotes(){if(!ME.user)return Promise.resolve();return api('/api/notes').then(function(d){NOTES.length=0;(d.list||[]).forEach(function(n){NOTES.push(n);});BUY.unread=d.unread||0;render();fqIds(NOTES.map(function(n){return n.item;}).filter(Boolean));}).catch(function(){});}
function markNotesSeen(){if(!BUY.unread||BUY.seenPosting)return;BUY.seenPosting=true;api('/api/notes/seen',{method:'POST',body:{}}).then(function(){BUY.unread=0;BUY.seenPosting=false;NOTES.forEach(function(n){n.unread=false;});render();}).catch(function(){BUY.seenPosting=false;});}

// ---- Phone notifications
function isIOS(){return /iphone|ipad|ipod/i.test(navigator.userAgent)||(navigator.platform==='MacIntel'&&navigator.maxTouchPoints>1);}
function isStandalone(){return window.navigator.standalone===true||(window.matchMedia&&window.matchMedia('(display-mode: standalone)').matches);}
function pushSupported(){return 'serviceWorker' in navigator&&'PushManager' in window&&'Notification' in window;}
function checkPush(){if(!pushSupported())return;navigator.serviceWorker.ready.then(function(reg){return reg.pushManager.getSubscription();}).then(function(s){BUY.pushOn=!!s&&Notification.permission==='granted';if(BUY.pushOn&&ME.user)api('/api/push/sub',{method:'POST',body:{sub:s.toJSON()}}).catch(function(){});render();}).catch(function(){});}
function b64ToBytes(s){s=s.replace(/-/g,'+').replace(/_/g,'/');while(s.length%4)s+='=';var b=atob(s),a=new Uint8Array(b.length);for(var i=0;i<b.length;i++)a[i]=b.charCodeAt(i);return a;}
function pushEnable(){if(!ME.user){A.signInOpen();return;}if(!pushSupported()){say('This phone can’t show Kabati alerts yet.');return;}
 BUY.pushState='asking';render();
 Notification.requestPermission().then(function(p){if(p!=='granted'){BUY.pushState=p==='denied'?'denied':'';render();if(p==='denied')say('Alerts are blocked. You can turn them on in your phone’s Settings.');return;}
  return Promise.all([navigator.serviceWorker.ready,api('/api/push/key')]).then(function(r){return r[0].pushManager.getSubscription().then(function(old){return old||r[0].pushManager.subscribe({userVisibleOnly:true,applicationServerKey:b64ToBytes(r[1].key)});});})
   .then(function(sub){return api('/api/push/sub',{method:'POST',body:{sub:sub.toJSON(),test:true}});}).then(function(){BUY.pushOn=true;BUY.pushState='';render();say('Alerts are on. We sent you a test.');});})
 .catch(function(e){BUY.pushState='';render();say('Couldn’t turn on alerts. Try again.');});}
function pushDisable(){BUY.pushState='off';render();navigator.serviceWorker.ready.then(function(reg){return reg.pushManager.getSubscription();}).then(function(sub){if(!sub)return;var ep=sub.endpoint;return sub.unsubscribe().then(function(){return api('/api/push/sub',{method:'DELETE',body:{endpoint:ep}});});}).then(function(){BUY.pushOn=false;BUY.pushState='was';render();say('Alerts are off for this phone.');}).catch(function(){BUY.pushState='';render();say('Couldn’t turn off alerts. Try again.');});}
function pushCard(){if(!ME.user)return '<div class="card stack" style="gap:8px;border:2px solid var(--ink)"><p style="margin:0;font-weight:800">🔔 Get alerts</p><p class="small muted" style="margin:0;line-height:1.5">Sign in to get alerts for price drops, pieces you saved and new pieces from shops you follow.</p><button class="pill sm dark" style="align-self:flex-start" data-a="signInOpen">Sign in</button></div>';
 if(BUY.pushOn)return '<div class="card row" style="gap:10px;align-items:center"><span style="font-size:20px">✅</span><span class="small" style="flex:1;line-height:1.5"><strong>Alerts are on for this phone.</strong><br><span class="tiny muted">To stop some kinds only, use “Opt out” under an alert, or Quiet at night below.</span></span><button class="pill sm" data-a="pushDisable"'+(BUY.pushState==='off'?' disabled':'')+'>'+(BUY.pushState==='off'?'Turning off…':'Turn off')+'</button></div>';
 if(BUY.pushState==='was')return '<div class="card stack" style="gap:8px"><p style="margin:0;font-weight:800">🔕 Alerts are off for this phone</p><p class="small muted" style="margin:0;line-height:1.5">You’ll still see alerts here in the app. Turn them back on any time.</p><button class="pill sm dark" style="align-self:flex-start" data-a="pushEnable">Turn on alerts</button></div>';
 if(isIOS()&&!isStandalone())return '<div class="card stack" style="gap:8px;border:2px solid var(--ink)"><p style="margin:0;font-weight:800">🔔 Get alerts on your phone</p><p class="small" style="margin:0;line-height:1.6">On iPhone, add Kabati to your Home Screen first:</p><ol class="small" style="margin:0;padding-left:20px;line-height:1.7"><li>In Safari, tap the Share button <strong>⬆︎</strong></li><li>Tap <strong>Add to Home Screen</strong>, then <strong>Add</strong></li><li>Open Kabati from your Home Screen and come back here</li></ol><p class="tiny muted" style="margin:0">Needs iOS 16.4 or newer.</p></div>';
 if(!pushSupported())return '<div class="card"><p class="small muted" style="margin:0;line-height:1.5">This browser can’t show Kabati alerts on your phone. You’ll still see them here.</p></div>';
 if(Notification.permission==='denied'||BUY.pushState==='denied')return '<div class="card stack" style="gap:6px"><p style="margin:0;font-weight:800">🔕 Alerts are blocked</p><p class="small muted" style="margin:0;line-height:1.5">To turn them on, open your phone’s Settings, then Notifications, then Kabati.</p></div>';
 return '<div class="card stack" style="gap:8px;border:2px solid var(--ink)"><p style="margin:0;font-weight:800">🔔 Get alerts on your phone</p><p class="small muted" style="margin:0;line-height:1.5">Price drops and “Free again” come straight away. Everything else comes in one round-up at 7pm.</p><button class="pill sm dark" style="align-self:flex-start" data-a="pushEnable"'+(BUY.pushState==='asking'?' disabled':'')+'>'+(BUY.pushState==='asking'?'Turning on…':'Turn on alerts')+'</button></div>';}
