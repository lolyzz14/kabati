// ---- Stage 6d: rider link and saved riders (both Pro). Server: src/riders.js. Rider page: public/rider.html.
var RIDERS=[],RIDERS_ON=false,RMSG={};
function loadRiders(){if(!REAL||!ME.user||!MY)return Promise.resolve();return api('/api/myshop/riders').then(function(d){RIDERS=d.riders||[];RIDERS_ON=true;render();}).catch(function(){});}
// Saved riders above the rider fields: tap one to fill in name, phone and plate.
function riderChips(){if(!REAL)return '';if(!isPro())return '<button class="link tiny" style="align-self:flex-start;font-weight:400" data-a="riderPro" data-v="saved">🔒 Save your riders with Pro</button>';if(!RIDERS_ON){RIDERS_ON=true;setTimeout(loadRiders,0);}if(!RIDERS.length)return '';var F=S.sForm;
 return '<div class="stack" style="gap:6px"><span class="tiny" style="font-weight:700">Your riders</span><div class="row" style="gap:6px">'+RIDERS.map(function(r){var on=String(F.name||'').trim().toLowerCase()===String(r.name).toLowerCase()&&String(F.phone||'').replace(/\D/g,'')===String(r.phone||'').replace(/\D/g,'');
  return '<span class="row" style="gap:0;flex-wrap:nowrap"><button class="pill sm'+(on?' on':'')+'" aria-pressed="'+on+'" data-a="riderPick" data-v="'+r.id+'">'+esc(r.name)+(r.plate?' · '+esc(r.plate):'')+'</button><button class="link tiny" style="padding:0 6px" aria-label="Remove '+esc(r.name)+'" data-a="riderDel" data-v="'+r.id+'">✕</button></span>';}).join('')+'</div></div>';}
// The buttons on an order that's on the way (Pro).
function riderLinkBtns(o){if(!REAL)return '<button class="pill sm" data-a="riderLink" data-v="'+o.oid+'">Send the rider a link</button>';
 if(!o.details||o.details.type!=='rider')return '';
 if(!o.rlink)return '<button class="pill sm" data-a="riderLink" data-v="'+o.oid+'">Send the rider a link</button>';
 var n=S.sOrders.filter(function(x){return x.rlink===o.rlink&&x.status==='onway';}).length;
 return riderMsgBox(o)+'<span class="tiny" style="flex-basis:100%;font-weight:700;color:var(--green)">✓ Rider link is on'+(n>1?' · '+n+' drops':'')+'</span><button class="pill sm" data-a="riderLink" data-v="'+o.oid+'">Send the link again</button><button class="link tiny" style="font-weight:400" data-a="riderNew" data-v="'+o.oid+'">New link</button><button class="link tiny" style="font-weight:400" data-a="riderStop" data-v="'+o.oid+'">Stop link</button>';}
// Ready-to-send message for the rider. Opening WhatsApp needs a real tap, so it's a button the seller taps.
function riderShare(o,d){var url='https://'+location.host+d.path;var first=String(d.rider||'').split(/\s+/)[0];
 var msg='Hi'+(first?' '+first:'')+', your '+(MY&&MY.name||'Kabati')+' deliveries'+(d.drops>1?' ('+d.drops+')':'')+' are here: '+url+'\n\nAt each door, ask the buyer for their 4-digit code and type it at the link. No app needed.';
 RMSG[o.oid]={msg:msg,wa:d.phone?'https://wa.me/'+d.phone+'?text='+encodeURIComponent(msg):'',first:first};render();}
function riderMsgBox(o){var m=RMSG[o.oid];if(!m)return '';return '<div class="stack" style="flex-basis:100%;gap:8px;background:#E6F1EA;border-radius:12px;padding:10px 12px"><p class="small" style="margin:0;line-height:1.5">Link ready'+(m.first?' for '+esc(m.first):'')+'. Send it to your rider:</p><div class="row" style="gap:8px">'+(m.wa?'<a class="pill green" href="'+esc(m.wa)+'" target="_blank" rel="noopener" style="text-decoration:none">Send on WhatsApp</a>':'')+'<button class="pill sm" data-a="riderCopy" data-v="'+o.oid+'">Copy message</button><button class="link tiny" style="font-weight:400" data-a="riderMsgX" data-v="'+o.oid+'">Close</button></div></div>';}
function riderCall(v,action){var o=soById(v);if(!o)return;api('/api/orders/'+numId(v)+'/riderlink',{method:'POST',body:{action:action}}).then(function(d){
  if(action==='stop'){say('Link stopped. Your rider can’t use it any more.');return loadSellerOrders();}
  return loadSellerOrders().then(function(){riderShare(o,d);});
 }).catch(function(e){say(e.message||'Couldn’t make the link. Try again.');});}
function installRider(){if(!REAL)return;
 A.riderLink=function(v){riderCall(v,'make');};
 A.riderNew=function(v){riderCall(v,'new');};
 A.riderStop=function(v){delete RMSG[v];riderCall(v,'stop');};
 A.riderCopy=function(v){var m=RMSG[v];if(m)shareText(m.msg,'Message copied. Paste it in WhatsApp or SMS to your rider.');};
 A.riderMsgX=function(v){delete RMSG[v];render();};
 A.riderPro=function(v){say(v==='saved'?'Saved riders are part of Pro. Tap your rider instead of typing their name, phone and plate each time.':'The rider link is part of Pro. Your rider types the buyer’s code at a link, so there are no calls to pass it on.');A.openPlan();};
 A.riderPick=function(v){var r=RIDERS.filter(function(x){return String(x.id)===String(v);})[0];if(!r)return;S.sForm.name=r.name;S.sForm.phone=r.phone||'';S.sForm.plate=r.plate||'';render();};
 A.riderDel=function(v){api('/api/myshop/riders/'+v+'/delete',{method:'POST',body:{}}).then(function(){RIDERS=RIDERS.filter(function(x){return String(x.id)!==String(v);});render();say('Rider removed from your list.');}).catch(function(){say('Couldn’t remove. Try again.');});};
 var _sd=ordSendDetails;ordSendDetails=function(v){var F=S.sForm,isR=F.type==='rider'&&isPro();var r=_sd.apply(this,arguments);if(isR)setTimeout(loadRiders,1500);return r;};
}
