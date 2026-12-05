// ---- Stage 7d: the seller message. How Kabati tells sellers what it's for, at joining and through use.
// Three lines, each for a different moment (Liz, 3 Dec 2026):
//  headline (invite, Join page, welcome), explanation (Open your shop, Help), action moments (notes, Instagram, round-up).
var SM_HEAD='Your Instagram shop, organised',
 SM_SHOP='Your stock and orders in one place. Keep posting on Instagram.',
 SM_ACT='Upload once. Track every piece and order. Post to Instagram from here.',
 SM_BUY='Find clothes from Instagram shops in your size. Prices shown, sold pieces marked, pay the shop directly.';
var SM={just:null};
var SM_PTS=[['📦','Upload once. Always know what’s sold and what’s left.'],['🧾','Orders and payments in one list'],['📸','Post to Instagram straight from Kabati']];

// The 3 points, at the start of "Open your shop" (and on the signed-out Sell page).
function smPoints(){return '<div class="card stack" style="gap:8px;background:var(--sand);border:none;margin-top:10px"><p class="small" style="margin:0;font-weight:800;line-height:1.5">'+esc(SM_SHOP)+'</p>'
 +SM_PTS.map(function(p){return '<p class="small" style="margin:0;line-height:1.5;display:flex;gap:8px"><span>'+p[0]+'</span><span>'+p[1]+'</span></p>';}).join('')+'</div>';}

// The numbers for "This week" (last 7 days), from what the app already has: no extra requests.
function smWeek(){var wk=Date.now()-7*864e5,st=S.stock||[],os=S.sOrders||[];
 return {live:st.filter(function(k){return k.status!=='sold';}).length,
  sold:st.filter(function(k){return k.status==='sold'&&(k.soldAt||0)>wk;}).length,
  send:os.filter(function(o){return o.status==='paid'||o.status==='packing';}).length,
  confirm:(S.preqs||[]).filter(function(r){return r.status==='waiting'&&r.mpesa;}).length,
  money:os.filter(function(o){return (o.made||0)>wk;}).reduce(function(a,o){return a+Math.max(0,(Number(o.total)||0)-(o.podDue&&!o.podPaid?(Number(o.podDue)||0):0));},0)};}
function smReady(){try{var n=sellSteps().need;return n.filter(function(x){return x.done;}).length===n.length;}catch(e){return false;}}
// The seller home "today" card: shown once the getting-ready checklist is done (3b).
function todayCard(){var w=smWeek();
 var tile=function(n,t,a,v,hi){return '<button data-a="'+a+'" data-v="'+v+'" class="card" style="text-align:left;border:1.5px solid '+(hi?'var(--ink)':'var(--line)')+';color:var(--ink);padding:12px;min-width:0'+(hi?';background:#FFF6E0':'')+'"><span class="serif" style="display:block;font-size:26px;font-weight:800;line-height:1.1;word-break:break-word">'+n+'</span><span class="tiny muted">'+t+'</span></button>';};
 var h='<div class="stack" style="gap:8px" data-sm="today"><div class="row" style="justify-content:space-between;align-items:baseline"><strong style="font-size:17px">Your shop this week</strong><span class="tiny muted">last 7 days</span></div>';
 h+='<div style="display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:8px">'+tile(w.live,w.live===1?'piece live':'pieces live','sNav','stock')+tile(w.sold,'sold','sNav','stock')+tile(w.send,w.send===1?'order to send':'orders to send','sNav','orders',w.send>0)+tile('KSh '+fmt(w.money),'paid to you','sNav','orders')+'</div>';
 if(w.confirm)h+='<button class="pill sm dark" style="align-self:flex-start" data-a="sNav" data-v="orders">'+w.confirm+(w.confirm===1?' order':' orders')+' to confirm ›</button>';
 return h+'</div>';}
// After a batch upload: "Saved. Ready to post on Instagram", with 📸 on each new piece (4a).
function justCard(){var J=SM.just;if(!J)return '';var ks=(S.stock||[]).filter(function(k){return J.sids.indexOf(k.sid)>-1&&k.status!=='sold';});if(!ks.length)return '';
 return '<div class="card stack" style="gap:8px;border:2px solid #1F7A4D" data-sm="just"><div class="row" style="justify-content:space-between;align-items:flex-start;flex-wrap:nowrap"><span><strong style="display:block">✅ '+ks.length+(ks.length===1?' piece':' pieces')+' saved. Ready to post on Instagram</strong><span class="tiny muted">'+esc(SM_ACT)+'</span></span><button class="link" aria-label="Close" data-a="smJustX" style="font-size:18px;padding:0 4px">✕</button></div>'
  +'<div class="row" style="gap:8px;flex-wrap:nowrap;overflow-x:auto">'+ks.slice(0,12).map(function(k){return '<span style="flex-shrink:0;width:76px;text-align:center">'+sthumb(k,76)+'<button class="pill sm" style="margin-top:4px;width:76px;padding:4px 0" data-a="igPrep" data-v="'+k.sid+'">📸 Post</button></span>';}).join('')+'</div>'+igBatchRow(ks)+'</div>';}
// The Instagram bio link box on the seller home: a reminder until the seller has copied it (5c).
function bioBox(){var on=!S.linkShared;
 return '<div class="board stack" style="gap:8px'+(on?';border:3px solid var(--mustard)':'')+'">'+(on?'<p style="margin:0;font-weight:800;font-size:16px">📌 Put your Kabati link in your Instagram bio</p><p class="small soft" style="margin:0;line-height:1.5">Followers tap it and shop your pieces by size.</p>':'<p class="small soft" style="margin:0">Link for your Instagram bio</p>')
  +'<p style="margin:0;font-weight:800;font-size:16px;word-break:break-all">'+esc(shopLink())+'</p><button class="pill sm" style="align-self:flex-start;background:#fff;color:#1A1410;border-color:#fff" data-a="copyShopLink">Copy link</button></div>';}

function installSeller(){
 A.smJustX=function(){SM.just=null;render();};
 A.smHome=function(){S.mode='seller';S.sTab='home';S.screen='feed';S.sheet=null;render();window.scrollTo(0,0);};
 // The weekly round-up push opens the seller home.
 try{var q=new URLSearchParams(location.search);if(q.get('seller')==='home'){S.mode='seller';S.sTab='home';q.delete('seller');var qs=q.toString();history.replaceState(null,'',location.pathname+(qs?'?'+qs:''));}}catch(e){}
}
