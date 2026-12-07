// ---- Stage 8b: shopping for others (Liz, 7 Dec 2026: 2A with 2C as an option, 3A, 4B, 5A, 6A, 7A, 8A, 9A, 10A, 11A).
// The "Shopping for" pill at the top switches the whole app to a person: Picks show their Women's/Men's and sizes,
// and new saves, price alerts and saved searches are theirs. Alerts and Orders stay one list each, tagged by person,
// with chips to show one person. Who each thing is for is kept on the server ('' = the buyer, else the person's name).
var PW='';                       // who the buyer is shopping for now ('' = themselves)
var PPL={list:[],mySize:null,myShip:null,askWho:false,af:'all',of:'all',share:{},shareAt:{},addP:null,stopAsk:null,item:0,ord:'',busy:false};
var SHEETLBL={people:'Shopping for',pplWho:'Who is it for?',pplShare:'Share a list'};
try{PW=localStorage.getItem('kb_pw')||'';var _ms=localStorage.getItem('kb_pw_me');if(_ms)PPL.mySize=JSON.parse(_ms);}catch(e){}
function pplP(n){return PPL.list.filter(function(x){return x.name===n;})[0]||null;}
function pplCol(n){var k=PPL.list.map(function(x){return x.name;}).indexOf(n);return n?PCOL[(k<0?PPL.list.length:k)%PCOL.length]:'';}
function pplArr(z){return z===0||z==null||z===''?[]:Array.isArray(z)?z.slice():[z];}
function pplSz(a){return !a||!a.length?0:(a.length===1?a[0]:a.slice());}
function pplProf(){var p=pplP(PW)||{g:'w'};return {id:PW,name:PW,kind:p.g==='m'?'men':'women',size:S.size,addr:''};}
function pplSavedN(){return Object.keys(S.reactions||{}).filter(function(k){return !REAL||(S.rfor&&S.rfor[k]||'')===PW;}).length;}
function pplSet(list){PPL.list=(list||[]).slice();if(typeof LF!=='undefined')LF.people=PPL.list;if(PW&&BUY.loaded&&!pplP(PW))pplSwitch('',true);
 if(PPL.payPend!=null&&BUY.loaded){var v=PPL.payPend;PPL.payPend=null;if(S.openReq&&pplP(v)){pplPayPick(v,true);setTimeout(render,0);}}}
function pplSync(){if(typeof LF==='undefined')return;
 if(LF.people&&LF.people!==PPL.list&&JSON.stringify(LF.people)!==JSON.stringify(PPL.list)){var had=PPL.list.map(function(x){return x.name;});PPL.list=LF.people.slice();if(PW&&!pplP(PW))pplSwitch('',true);
  // Someone removed on the Looking for tab: their saves and alerts went on the server too.
  if(had.some(function(n){return !pplP(n);})){loadBuyer();loadNotes();}}
 // The Looking for tab's "Shopping for" chips switch the whole app too.
 if(S.screen!=='looking'||LF.addP||LF.form)return;
 if(PPL.lfSeen===undefined){LF.tab=PW;PPL.lfSeen=PW;}
 else if(LF.tab!==PPL.lfSeen){PPL.lfSeen=LF.tab;if(LF.tab!==PW&&(!LF.tab||pplP(LF.tab)))pplSwitch(LF.tab||'',true);}}
function pplSwitch(n,quiet){if(n===PW)return;
 if(!PW)PPL.mySize=S.size;
 PW=n;var p=pplP(n);S.size=n?pplSz(p&&p.sizes):(PPL.mySize==null?S.size:PPL.mySize);S.idx=0;S.deck=null;PPL.lastSz=JSON.stringify(pplArr(S.size));
 if(typeof LF!=='undefined'&&!LF.form&&!LF.addP){LF.tab=n;PPL.lfSeen=n;}
 try{localStorage.setItem('kb_pw',n);localStorage.setItem('kb_pw_me',JSON.stringify(PPL.mySize==null?0:PPL.mySize));}catch(e){}
 if(!quiet)render();}
// While shopping for someone, changing the size filter changes their sizes; sizes changed elsewhere (a Looking
// For post) change the filter.
function pplSizeCheck(){if(!PW)return;var p=pplP(PW);if(!p)return;var cur=JSON.stringify(pplArr(S.size)),theirs=JSON.stringify(p.sizes||[]);
 if(PPL.lastSz===undefined)PPL.lastSz=cur;
 if(cur!==PPL.lastSz){PPL.lastSz=cur;if(cur===theirs)return;p.sizes=pplArr(S.size);clearTimeout(PPL.sizeT);PPL.sizeT=setTimeout(function(){pplSave().catch(function(){});},800);}
 else if(theirs!==cur){S.size=pplSz(p.sizes);PPL.lastSz=JSON.stringify(pplArr(S.size));}}
function pplH(){if(KBMORE===2&&!PPL.h){PPL.h=1;pplHandlers();}}
// 2A: the bar under the top while shopping for someone.
function pplBanner(){pplH();pplSync();if(S.mode!=='buyer'||!PW||!ME.user)return '';var c=pplCol(PW),p=pplP(PW)||{},z=pplArr(S.size);
 return '<div style="background:'+c+';color:'+onCol(c)+';position:sticky;top:0;z-index:30"><div class="wrap row" style="justify-content:space-between;flex-wrap:nowrap;gap:10px;padding-top:9px;padding-bottom:9px"><span class="small" style="min-width:0"><strong>Shopping for '+esc(PW)+'</strong> · '+(p.g==='m'?'men’s':'women’s')+' · '+(z.length?'size '+esc(z.join(' & ')):'all sizes')+'<br><span class="tiny" style="opacity:.9">Saves, price alerts and orders go to '+esc(PW)+'’s list</span></span><button class="pill sm" style="flex-shrink:0;background:#fff;color:#1A1410;border-color:#fff" data-a="pplPick" data-v="">Back to me</button></div></div>';}
function installPeople(){if(!REAL)return;
 NTYPE.share='“picked a piece” alerts';
 // Saved: only the pieces for the person you're shopping for, with their shared list on top.
 var sv=savedView;savedView=function(){return !PPL.list.length&&!PW?sv():pplSavedView(sv);};
 // Alerts: one list for everyone, each alert tagged; the chips show one person (6A). Price alerts and saved searches follow the chips too.
 var av=alertsView;alertsView=function(){pplSync();return !PPL.list.length?av():pplAlertsView(av);};
 // Orders: one list, each order tagged, with chips (6A, 7A).
 var pv=purchasesView;purchasesView=function(){pplSync();return !PPL.list.length&&!S.orders.some(function(o){return o.for;})?pv():pplOrdersView(pv);};
 // A new save goes to the person you're shopping for; with "ask each time" on (2C), Kabati asks.
 var re=A.react;A.react=function(v){var i=cur&&cur();var id=i&&i.id,had=id&&S.reactions[id];re(v);if(!REAL||!id)return;S.rfor=S.rfor||{};
  if(S.reactions[id]&&!had){if(PW)S.rfor[id]=PW;else delete S.rfor[id];if(PPL.askWho&&PPL.list.length){PPL.item=id;PPL.ord='';S.sheet='pplWho';render();}}
  else if(!S.reactions[id])delete S.rfor[id];syncBuyer();};
 var ro=A.rqOpen;A.rqOpen=function(v){PPL.payFor=null;PPL.payPend=null;ro(v);if(REAL&&PW){pplPayPick(PW,true);render();}};
}
function pplShareUrl(code){return location.origin+'/l/'+code;}
function pplPayPick(v,quiet){if(!BUY.loaded){PPL.payPend=v;return;}if(PPL.payFor===v)return;
 if(!PPL.payFor)PPL.myShip=Object.assign({},S.ship);
 PPL.payFor=v;var how=S.ship&&S.ship.how;
 if(v){var p=pplP(v)||{};var sh=p.ship||{};S.ship=Object.assign({},S.ship,{name:sh.name||'',phone:sh.phone||'',area:sh.area||'',spot:sh.spot||'',map:sh.map||'',note:sh.note||'',company:sh.company||'',town:sh.town||'',point:sh.point||''});}
 else if(PPL.myShip)S.ship=Object.assign({},PPL.myShip);
 S.ship.how=how;if(!quiet)say(v?(pplP(v)&&pplP(v).ship?v+'’s delivery details are filled in.':'Add '+v+'’s name and phone for the parcel.'):'Your delivery details are back.');}

// ---- Moved to app-more.js (see LATER in tools/post_build.mjs)
function pplSavedView(sv){var all=S.reactions,f={};Object.keys(all).forEach(function(k){if(((S.rfor&&S.rfor[k])||'')===PW)f[k]=all[k];});S.reactions=f;var h;try{h=sv();}finally{S.reactions=all;}return pplSavedTop()+h;}
function pplAlertsView(av){var F=PPL.af,keep={n:NOTES.slice(),w:S.watch,s:S.searches};
 var inF=function(pid){return F==='all'||(pid||'')===F;};
 var nl=NOTES.filter(function(n){return inF(n.pid);});NOTES.length=0;nl.forEach(function(n){NOTES.push(n);});
 var w={};Object.keys(S.watch||{}).forEach(function(k){if(inF(S.wfor&&S.wfor[k]))w[k]=S.watch[k];});S.watch=w;
 S.searches=(S.searches||[]).filter(function(s){return inF(s.pid);}).map(function(s){return F==='all'&&s.pid?Object.assign({},s,{label:s.pid+' · '+s.label}):s;});
 var h;try{h=av();}finally{NOTES.length=0;keep.n.forEach(function(n){NOTES.push(n);});S.watch=keep.w;S.searches=keep.s;}
 return pplChips(F,'pplAF')+h;}
function pplOrdersView(pv){var F=PPL.of,all=S.orders;S.orders=all.filter(function(o){return F==='all'||(o.for||'')===F;});var h;try{h=pv();}finally{S.orders=all;}return pplChips(F,'pplOF')+h;}
// The coloured dot and tag that show who something is for.
function pplDot(n){return '<span aria-hidden="true" style="display:inline-block;width:10px;height:10px;border-radius:50%;background:'+(n?pplCol(n):'var(--ink)')+';flex-shrink:0;margin-right:5px;vertical-align:baseline"></span>';}
function pplTag(n){if(!n||!PPL.list.length&&!n)return '';var gone=!pplP(n);return '<span class="tiny" style="display:inline-flex;align-items:center;font-weight:700;margin-right:6px;white-space:nowrap">'+pplDot(gone?'':n)+(gone?'Was for '+esc(n):'For '+esc(n))+'</span>';}
function pplWatchCount(){return Object.keys(S.watch||{}).filter(function(k){return S.watch[k]&&((S.wfor&&S.wfor[k])||'')===PW;}).length;}
function pplSearchCount(){return (S.searches||[]).filter(function(s){return (s.pid||'')===PW;}).length;}
// The people list comes from the server (buyer prefs, and the Looking for tab, which can add people too).
function pplSave(){return api('/api/wants/people',{method:'PUT',body:{people:PPL.list}}).then(function(d){pplSet(d.people);return d;});}
// Switch the app to a person (3A: Picks follow their Women's/Men's and sizes) or back to the buyer.
// On a piece: whose list it's saved to, and moving it (9A).
function pplSavedLine(i){if(!PPL.list.length)return '';var w=(S.rfor&&S.rfor[i.id])||'';
 return '<p class="small" style="margin:0;display:flex;gap:6px;align-items:center;flex-wrap:wrap">'+pplDot(w)+'Saved to '+(w?esc(w)+'’s':'your')+' list. <button class="link small" style="padding:0" data-a="pplMoveOpen" data-v="'+i.id+'">'+(w===PW?'Meant it for someone else? Move it':'Move it')+'</button></p>';}
// Chips that show one person's alerts or orders (6A).
function pplChips(cur,act){if(!PPL.list.length)return '';return '<div class="wrap" style="margin-top:10px"><div class="row" style="gap:6px;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none"><span class="tiny muted" style="flex-shrink:0;font-weight:700">Show</span>'+chip(cur==='all','Everyone',act,'all')+chip(cur==='','Me',act,'')+PPL.list.map(function(p){return chip(cur===p.name,p.name,act,p.name);}).join('')+'</div></div>';}

function pplShareLoad(n,force){if(!n||!ME.user)return;var t=PPL.shareAt[n]||0;if(!force&&Date.now()-t<60000)return;PPL.shareAt[n]=Date.now();
 api('/api/share?pid='+encodeURIComponent(n)).then(function(d){PPL.share[n]=d;var ids=Object.keys(d.picks||{});if(ids.length)fqIds(ids);render();}).catch(function(){PPL.shareAt[n]=0;});}
function pplName(n){return n?n:'Me';}
// The buttons' actions (installed once app-more.js is in, by pplH).
function pplHandlers(){
 A.openPeople=function(){PPL.addP=null;PPL.stopAsk=null;PPL.stopOpen=false;S.sheet='people';render();};
 A.pplPick=function(v){S.sheet=null;pplSwitch(v||'');if(['saved','purchases','alerts','looking'].indexOf(S.screen)<0)go('feed');else render();say(v?'You’re shopping for '+v+'. Picks show '+(pplP(v)&&pplP(v).g==='m'?'men’s':'women’s')+' pieces'+(pplArr(S.size).length?' in their size':'')+'.':'Back to shopping for you.');};
 A.pplAF=function(v){PPL.af=v;render();};
 A.pplOF=function(v){PPL.of=v;render();};
 A.pplMoveOpen=function(v){PPL.item=Number(v);PPL.ord='';S.sheet='pplWho';render();};
 A.pplOrdFor=function(v){PPL.ord=v;PPL.item=0;S.sheet='pplWho';render();};
 A.pplFor=function(v){v=v||'';S.sheet=null;
  if(PPL.ord){var o=S.orders.filter(function(x){return x.oid===PPL.ord;})[0];if(!o){render();return;}var id=o.status==='confirming'&&o.reqId?o.reqId:'o'+o.id;var was=o.for||'';o.for=v;render();
   api('/api/orders/for',{method:'POST',body:{id:id,for:v}}).then(function(){say(v?'Moved to '+v+'’s orders.':'Moved to your orders.');}).catch(function(e){o.for=was;render();say(e.message);});return;}
  var k=PPL.item;if(!k||!S.reactions[k]){render();return;}S.rfor=S.rfor||{};if(v)S.rfor[k]=v;else delete S.rfor[k];
  if(S.watch&&S.watch[k]){S.wfor=S.wfor||{};if(v)S.wfor[k]=v;else delete S.wfor[k];}
  syncBuyer();render();say(v?'Saved to '+v+'’s list.':'Saved to your list.');};
 A.pplAsk=function(){PPL.askWho=!PPL.askWho;syncBuyer();render();say(PPL.askWho?'Kabati will ask who it’s for each time you save.':'Saves go to whoever you’re shopping for.');};
 A.pplAddOpen=function(){if(PPL.list.length>=5){say('You can shop for 5 people besides yourself.');return;}PPL.addP={name:'',g:'w',sizes:[]};render();};
 A.pplAddG=function(v){PPL.addP.g=v;PPL.addP.sizes=[];render();};
 A.pplAddSz=function(v){var a=PPL.addP.sizes,z=isNaN(Number(v))?v:Number(v),j=a.indexOf(z);if(j>=0)a.splice(j,1);else a.push(z);render();};
 A.pplAddCancel=function(){PPL.addP=null;render();};
 A.pplAdd=function(){var P=PPL.addP;if(!P||PPL.busy)return;var n=String(P.name||'').trim().slice(0,30);if(!n){say('Type their name first, like Mum or Otieno.');return;}
  if(/^me$/i.test(n)||PPL.list.some(function(x){return x.name.toLowerCase()===n.toLowerCase();})){say('You already have that name. Choose another.');return;}
  PPL.busy=true;var was=PPL.list;PPL.list=was.concat([{name:n,g:P.g,sizes:P.sizes.slice(),shoe:[]}]);
  pplSave().then(function(){PPL.busy=false;PPL.addP=null;S.sheet=null;pplSwitch(n,true);go('feed');say('Added '+n+'. You’re now shopping for '+n+'.');}).catch(function(e){PPL.busy=false;PPL.list=was;render();say(e.message);});};
 A.pplStopOpen=function(){PPL.stopOpen=!PPL.stopOpen;PPL.stopAsk=null;render();};
 A.pplStop=function(v){if(PPL.stopAsk!==v){PPL.stopAsk=v;render();return;}PPL.stopAsk=null;var was=PPL.list;PPL.list=was.filter(function(x){return x.name!==v;});if(PW===v)pplSwitch('',true);
  pplSave().then(function(){S.sheet=null;if(PPL.af===v)PPL.af='all';if(PPL.of===v)PPL.of='all';delete PPL.share[v];if(typeof LF!=='undefined')LF.posts=null;
   Object.keys(S.rfor||{}).forEach(function(k){if(S.rfor[k]===v){delete S.reactions[k];delete S.rfor[k];}});Object.keys(S.wfor||{}).forEach(function(k){if(S.wfor[k]===v){delete S.watch[k];delete S.wfor[k];}});
   S.searches=(S.searches||[]).filter(function(s){return s.pid!==v;});for(var j=NOTES.length-1;j>=0;j--)if(NOTES[j].pid===v)NOTES.splice(j,1);
   BUY.snap=buyerSnap();render();say('You’ve stopped shopping for '+v+'. Their orders stay in Orders.');}).catch(function(e){PPL.list=was;render();say(e.message);});};
 // 7A, 8A: who an order is for, picked when paying; a person's delivery details are filled in.
 A.pplPayFor=function(v){pplPayPick(v||'');render();};
 // 11A: share a person's list.
 A.pplShareOpen=function(){S.sheet='pplShare';S.pplPin='';PPL.pinEdit=false;PPL.pinShow=false;pplShareLoad(PW,true);render();};
 A.pplShareMake=function(){var pin=String(S.pplPin||'').replace(/\D/g,'');if(pin.length!==4){say('Type 4 digits.');return;}var n=PW,was=PPL.share[n]&&PPL.share[n].on;
  api('/api/share',{method:'POST',body:{pid:n,pin:pin}}).then(function(d){PPL.share[n]=d;S.pplPin='';PPL.pinEdit=false;render();say(was?'PIN changed. The old one stops working.':'Link made. Send the PIN separately, by call or SMS.');}).catch(function(e){say(e.message);});};
 A.pplShareOff=function(){var n=PW;api('/api/share/off',{method:'POST',body:{pid:n}}).then(function(){if(PPL.share[n])PPL.share[n].on=false;render();say('Link turned off. Nobody can open it now.');}).catch(function(e){say(e.message);});};
 A.pplShareCopy=function(){var d=PPL.share[PW];if(!d)return;shareText('Hi '+PW+'! Tap ♥ on the pieces you like: '+pplShareUrl(d.code)+' (I’ll send you the PIN).','Link copied. Send the PIN separately.');};
 A.pplShareWa=function(){var d=PPL.share[PW];if(!d)return;window.open('https://wa.me/?text='+encodeURIComponent('Hi '+PW+'! Tap ♥ on the pieces you like: '+pplShareUrl(d.code)+' (I’ll send you the PIN).'),'_blank');};
 A.pplPinShow=function(){PPL.pinShow=!PPL.pinShow;render();};
 A.pplPinNew=function(){PPL.pinEdit=true;S.pplPin='';render();};
 A.pplPinCancel=function(){PPL.pinEdit=false;render();};
 // typing the name of a new person (kept without redrawing)
 document.addEventListener('input',function(e){var el=e.target;if(el&&el.getAttribute&&el.getAttribute('data-ppl')==='name'&&PPL.addP)PPL.addP.name=el.value;});
}
// The "Shopping for" sheet (2A): pick a person, add one, stop shopping for one, and "ask each time" (2C).
function pplSheet(){pplSync();var h='<p class="h2" style="margin:0 44px 4px 0">Shopping for</p><p class="small muted" style="margin:0 0 12px;line-height:1.5">Picks, Saved, price alerts and saved searches follow who you pick. Shop for up to 5 people. Free.</p>';
 if(!ME.user)return h+'<p class="small" style="margin:0 0 10px">Sign in to shop for family and friends.</p><button class="pill dark" data-a="signInOpen">Sign in</button>';
 h+=[''].concat(PPL.list.map(function(p){return p.name;})).map(function(n){var on=n===PW,p=pplP(n),z=n?(p.sizes||[]):pplArr(PW?PPL.mySize:S.size);
  return '<button data-a="pplPick" data-v="'+esc(n)+'" aria-pressed="'+on+'" style="display:flex;width:100%;justify-content:space-between;align-items:center;gap:10px;padding:12px 14px;margin-bottom:8px;border-radius:14px;border:1.5px solid '+(on?'var(--ink)':'var(--line)')+';background:'+(on?'var(--ink)':'var(--card)')+';color:'+(on?'var(--paper)':'var(--ink)')+';text-align:left"><span style="display:flex;align-items:center;min-width:0">'+(n?'<span style="width:12px;height:12px;border-radius:50%;background:'+pplCol(n)+';margin-right:10px;flex-shrink:0"></span>':'')+'<span><strong style="font-size:16px">'+esc(pplName(n))+'</strong><br><span class="tiny" style="opacity:.8">'+(n?(p.g==='m'?'Men’s':'Women’s')+' · ':'')+(z.length?'size '+esc(z.join(' & ')):'all sizes')+'</span></span></span>'+(on?'<span>✓</span>':'')+'</button>';}).join('');
 var P=PPL.addP;
 if(P){var SZ=P.g==='m'?MSIZES:WSIZES;h+='<div class="card stack" style="gap:10px;margin-bottom:10px"><div><label class="lbl" for="pplname">Their name</label><input id="pplname" type="text" maxlength="30" data-ppl="name" value="'+esc(P.name||'')+'" placeholder="e.g. Mum, Otieno"></div><div><span class="lbl">They wear</span><div class="row" style="gap:4px">'+chip(P.g==='w','Women’s','pplAddG','w')+chip(P.g==='m','Men’s','pplAddG','m')+'<span class="pill sm" style="opacity:.45" aria-disabled="true">Kids · later</span></div></div><div><span class="lbl">Their sizes <span class="tiny muted" style="font-weight:400">(optional)</span></span><div class="row" style="gap:4px">'+SZ.map(function(z){return chip(P.sizes.indexOf(z)>=0,String(z),'pplAddSz',z);}).join('')+'</div></div><div class="row" style="gap:8px;flex-wrap:nowrap"><button class="pill" data-a="pplAddCancel">Cancel</button><button class="pill dark" style="flex:1" data-a="pplAdd"'+(PPL.busy?' disabled':'')+'>'+(PPL.busy?'Adding…':'Add')+'</button></div></div>';}
 else if(PPL.list.length<5)h+='<button class="pill" style="width:100%;margin-bottom:10px" data-a="pplAddOpen">+ Add a person</button>';
 h+='<div class="card row" style="justify-content:space-between;align-items:center;flex-wrap:nowrap;gap:10px;margin-top:4px"><span class="small" style="flex:1"><strong>Ask who it’s for each time I save</strong><br><span class="tiny muted">Handy if you save for several people at once.</span></span><button class="pill sm'+(PPL.askWho?' on':'')+'" role="switch" aria-checked="'+PPL.askWho+'" data-a="pplAsk">'+(PPL.askWho?'On':'Off')+'</button></div>';
 if(PW)h+='<button class="pill sm" style="margin-top:12px" data-a="pplShareOpen">🔗 Share '+esc(PW)+'’s list</button>';
 if(PPL.list.length)h+='<button class="link tiny" style="display:block;margin-top:14px;font-weight:700;padding:0" aria-expanded="'+!!PPL.stopOpen+'" data-a="pplStopOpen">Stop shopping for someone '+(PPL.stopOpen?'▴':'▾')+'</button>'+(!PPL.stopOpen?'':'<div class="stack" style="gap:6px;margin-top:8px">'+PPL.list.map(function(p){var ask=PPL.stopAsk===p.name;return '<div class="stack" style="gap:4px"><button class="pill sm" style="align-self:flex-start'+(ask?';background:#C8102E;border-color:#C8102E;color:#fff':'')+'" data-a="pplStop" data-v="'+esc(p.name)+'">'+(ask?'Tap again to stop shopping for '+esc(p.name):'Stop shopping for '+esc(p.name))+'</button>'+(ask?'<p class="tiny muted" style="margin:0;line-height:1.5">'+esc(p.name)+'’s saves, price alerts, saved searches, alerts, Looking For posts and shared list will be removed. Orders you placed for them stay in Orders.</p>':'')+'</div>';}).join('')+'</div>');
 return h;}
// "Who is it for?" (2C ask each time, moving a save, and changing an order's person).
function pplWhoSheet(){var ord=PPL.ord?S.orders.filter(function(x){return x.oid===PPL.ord;})[0]:null;var cur=ord?ord.for||'':((S.rfor&&S.rfor[PPL.item])||'');
 var h='<p class="h2" style="margin:0 44px 4px 0">Who is it for?</p><p class="small muted" style="margin:0 0 12px">'+(ord?'Move this order to someone’s list. The shop isn’t told.':'Save it to someone’s list.')+'</p>';
 h+=[''].concat(PPL.list.map(function(p){return p.name;})).map(function(n){var on=n===cur;return '<button data-a="pplFor" data-v="'+esc(n)+'" aria-pressed="'+on+'" style="display:flex;width:100%;justify-content:space-between;align-items:center;padding:12px 14px;margin-bottom:8px;border-radius:14px;border:1.5px solid '+(on?'var(--ink)':'var(--line)')+';background:'+(on?'var(--ink)':'var(--card)')+';color:'+(on?'var(--paper)':'var(--ink)')+';font-size:16px;font-weight:700"><span style="display:flex;align-items:center">'+(n?'<span style="width:12px;height:12px;border-radius:50%;background:'+pplCol(n)+';margin-right:10px"></span>':'')+esc(pplName(n))+'</span>'+(on?'<span>✓</span>':'')+'</button>';}).join('');
 return h;}
// 11A: share a person's list with a link and a 4-digit PIN.
function pplShareSheet(){var n=PW,d=PPL.share[n]||{};var h='<p class="h2" style="margin:0 44px 4px 0">Share '+esc(n)+'’s list</p><p class="small muted" style="margin:0 0 12px;line-height:1.5">'+esc(n)+' opens the link, types the PIN, and taps ♥ on the pieces they like. No account needed. You see their picks in Saved.</p>';
 var pinBox=function(lbl,btn){return '<div class="stack" style="gap:6px"><label class="lbl" for="pplpin" style="margin:0">'+lbl+'</label><input id="pplpin" type="password" inputmode="numeric" maxlength="4" autocomplete="new-password" data-in="pplPin" value="'+esc(S.pplPin||'')+'" placeholder="4 digits" style="font:800 22px ui-monospace,monospace;letter-spacing:.4em"><p class="tiny muted" style="margin:0">Any 4 digits. You can always see it here. Don’t use your M-Pesa PIN.</p><button class="pill dark" style="width:100%" data-a="pplShareMake">'+btn+'</button></div>';};
 if(d.on===undefined)return h+'<p class="small muted">Loading…</p>';
 if(!d.on)return h+pinBox('Choose a 4-digit PIN for this link',d.code?'Turn the link back on':'Make the link');
 if(PPL.pinEdit)return h+pinBox('New 4-digit PIN','Save new PIN')+'<button class="link tiny" style="font-weight:400;margin-top:8px" data-a="pplPinCancel">Cancel</button>';
 return h+'<div class="board stack" style="gap:6px"><p class="small soft" style="margin:0">Link</p><p style="margin:0;font-weight:800;font-size:15px;word-break:break-all">'+esc(pplShareUrl(d.code).replace(/^https?:\/\//,''))+'</p><p class="small soft" style="margin:6px 0 0">PIN</p><div class="row" style="align-items:center;gap:12px"><p style="margin:0;font:800 26px ui-monospace,monospace;letter-spacing:.3em">'+(PPL.pinShow?esc(d.pin):'••••')+'</p><button class="pill sm" style="border-color:var(--paper);color:var(--paper)" data-a="pplPinShow">'+(PPL.pinShow?'Hide':'Show')+'</button></div></div><p class="tiny muted" style="margin:8px 0 0;line-height:1.5">The link keeps working, so '+esc(n)+' can check back when you save something new. Send the PIN separately, by call or SMS. Opened '+(d.opens||0)+' time'+(d.opens===1?'':'s')+'.</p><div class="row" style="margin-top:10px;gap:6px"><button class="pill sm dark" data-a="pplShareWa">Send on WhatsApp</button><button class="pill sm" data-a="pplShareCopy">Copy link</button><button class="pill sm" data-a="pplPinNew">Change PIN</button><button class="link tiny" style="font-weight:400" data-a="pplShareOff">Turn off link</button></div>';}
// The top of a person's Saved list: their picks from the shared list, and the Share button.
function pplSavedTop(){if(!PW){var o=PPL.list.map(function(p){var n=Object.keys(S.reactions||{}).filter(function(k){return S.rfor&&S.rfor[k]===p.name;}).length;return n?'<button class="pill sm" data-a="pplPick" data-v="'+esc(p.name)+'">'+pplDot(p.name)+esc(p.name)+' · '+n+'</button>':'';}).join('');return o?'<div class="wrap" style="margin-top:10px"><div class="row" style="gap:6px;align-items:center"><span class="tiny muted" style="font-weight:700">Saved for others</span>'+o+'</div></div>':'';}
 pplShareLoad(PW);var d=PPL.share[PW]||{},pk=d.picks||{};var yes=Object.keys(pk).filter(function(k){return pk[k]==='yes'&&S.reactions[k];}),no=Object.keys(pk).filter(function(k){return pk[k]==='no'&&S.reactions[k];});
 var h='<div class="wrap" style="margin-top:10px"><div class="card stack" style="gap:8px;border:2px solid '+pplCol(PW)+'"><div class="row" style="justify-content:space-between;align-items:center;gap:8px"><p class="small" style="margin:0;font-weight:800">'+pplDot(PW)+esc(PW)+'’s list</p><button class="pill sm" data-a="pplShareOpen">🔗 '+(d.on?'Shared':'Share it')+'</button></div>';
 if(yes.length||no.length)h+='<p class="small" style="margin:0;font-weight:700">'+esc(PW)+' likes '+yes.length+(no.length?' · not for them: '+no.length:'')+'</p>'+yes.concat(no).map(function(k){var x=byId(Number(k));return x?'<button class="link small" style="padding:0;text-align:left;font-weight:400" data-a="viewItem" data-v="'+x.id+'">'+(pk[k]==='yes'?'♥':'✕')+' '+esc(x.name)+' · KSh '+fmt(x.price)+'</button>':'';}).join('');
 else h+='<p class="tiny muted" style="margin:0;line-height:1.5">'+(d.on?'No picks yet. '+esc(PW)+' sees what you save here.':'Send '+esc(PW)+' a link so they can tap ♥ on what they like.')+'</p>';
 return h+'</div></div>';}
// 7A: "Who is this order for?" on the payment screen (8A fills in that person's delivery details).
function pplPayFor(){if(!PPL.list.length)return '';var v=PPL.payFor||'';return '<div><span class="lbl">Who is this order for?</span><div class="row" style="gap:4px">'+chip(v==='','Me','pplPayFor','')+PPL.list.map(function(p){return chip(v===p.name,p.name,'pplPayFor',p.name);}).join('')+'</div>'+(v?'<p class="tiny muted" style="margin:4px 0 0">Only you see who it’s for. Kabati remembers '+esc(v)+'’s delivery details for next time.</p>':'')+'</div>';}
// On an order card: who it's for, tap to change (9A).
function pplOrderTag(o){if(!PPL.list.length&&!o.for)return '';var n=o.for||'';var gone=n&&!pplP(n);
 return '<button class="link tiny" style="padding:0;align-self:flex-start;font-weight:700;display:inline-flex;align-items:center" data-a="pplOrdFor" data-v="'+esc(o.oid)+'" aria-label="Who this order is for: '+esc(n||'me')+'. Change">'+pplDot(gone?'':n)+(gone?'Was for '+esc(n):'For '+esc(pplName(n)))+' ▾</button>';}
