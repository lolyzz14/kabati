// ---- Stage 7b: First shops (the pilot). Server: src/pilot.js.
// Join the pilot (invite links ?pilot=<code>, and buyers from the sign-in sheet), the open-shop gate,
// Send feedback, the pilot notice line, and Admin → Pilot (shops, invites, Gmails, feedback, settings).
var PIL={f:{},j:null,boot:true,code:null,admin:false,viaShop:null,fbWhere:'',fbBusy:false,fbDone:false};
var PILA={d:null,busy:false,tab:'shops',made:null,gift:''};
function plOn(){return !!(ME&&ME.pilot);}
function plDate(iso){if(!iso)return '';try{return new Date(iso+'T00:00:00Z').toLocaleDateString('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'});}catch(e){return iso;}}
function plInput(k,ph,type,extra){return '<input type="'+(type||'text')+'" data-pl="'+k+'" value="'+esc(PIL.f[k]==null?'':PIL.f[k])+'" placeholder="'+esc(ph||'')+'"'+(extra||'')+' style="width:100%;box-sizing:border-box;font-size:16px;border:2px solid var(--ink);border-radius:12px;padding:12px;background:var(--card);color:var(--ink)">';}

// ---- the pilot notice (9B): a small line on the Picks feed and the seller home.
function pilotLine(){if(!plOn()||!ME.pilot.notice)return '';
 return '<div class="wrap" style="margin-top:8px;margin-bottom:14px"><p class="tiny" style="margin:0;background:var(--sand);border-radius:10px;padding:7px 12px;line-height:1.5">🧪 Kabati pilot – things may change. <button class="link tiny" style="padding:0" data-a="fbOpen">Send feedback ›</button></p></div>';}

// ---- sign-in sheet: while Google's test list is needed, explain "Access blocked" and offer Join.
function pilotSignNote(){if(!plOn()||!ME.pilot.listMode)return '';
 return '<p class="small" style="margin:0 0 14px;line-height:1.5;background:var(--sand);border-radius:12px;padding:10px 12px">Kabati is in a small pilot. If Google says <strong>Access blocked</strong>, <button class="link small" style="padding:0" data-a="pjOpen">join the pilot</button> first and we’ll add you.</p>';}

// ---- Join the pilot sheet
function pjSheet(){var J=PIL.j||{},h='';
 if(J.state==='loading')return '<p class="small muted">Loading…</p>';
 if(J.state==='bad')return '<p class="h2" style="margin:0 44px 8px 0">Invite link</p><p class="small" style="margin:0 0 12px;line-height:1.6">'+esc(J.err)+'</p><button class="pill dark" style="width:100%" data-a="closeSheet">OK</button>';
 if(J.state==='done'){var R=J.res||{},seller=!!J.code;
  h+='<p class="serif" style="margin:0 44px 8px 0;font-size:24px;font-weight:800">'+(seller?'You’re on the list 🎉':'Thanks! You’re on the list')+'</p>';
  if(R.listMode&&!R.added)h+='<p class="small" style="margin:0 0 12px;line-height:1.6">Kabati will add <strong>'+esc(R.email)+'</strong>, usually within a day, and let you know. Then open Kabati, tap <strong>Sign in</strong> and use that Gmail.'+(seller?' After that, tap <strong>Sell</strong> to open your shop.':'')+'</p><button class="pill dark" style="width:100%" data-a="closeSheet">OK</button>';
  else h+='<p class="small" style="margin:0 0 12px;line-height:1.6">Now sign in with Google using <strong>'+esc(R.email)+'</strong>.'+(seller?' Then you can open your shop.':'')+'</p><button class="pill dark" style="width:100%;min-height:50px" data-a="signInOpen">Sign in</button>';
  return h;}
 h+='<p class="tiny" style="margin:0 44px 4px 0;font-weight:800;letter-spacing:.04em;text-transform:uppercase;color:var(--rust)">Kabati: '+esc(SM_HEAD)+'</p>';
 if(J.code){h+='<p class="serif" style="margin:0 44px 6px 0;font-size:24px;font-weight:800">'+(J.name?'Hi '+esc(J.name.split(' ')[0])+'! ':'')+'Join the Kabati pilot</p><p class="small" style="margin:0 0 10px;line-height:1.6">You’re invited to be one of the first shops on Kabati. Listing is free.</p>'+pjWhy(true);}
 else h+='<p class="serif" style="margin:0 44px 6px 0;font-size:24px;font-weight:800">Join the Kabati pilot</p><p class="small" style="margin:0 0 10px;line-height:1.6">Kabati is open to a small group for now. Leave your Gmail and we’ll add you.</p>'+pjWhy(false);
 if(J.err)h+='<p class="small" style="margin:0 0 10px;background:#FBE7E3;border-radius:12px;padding:8px 12px">'+esc(J.err)+'</p>';
 h+='<label class="lbl">Your name</label>'+plInput('jname','e.g. Wanjiru')+'<label class="lbl" style="margin-top:10px">Your Gmail</label>'+plInput('jemail','you@gmail.com','email',' inputmode="email" autocomplete="email"')
  +'<p class="tiny muted" style="margin:6px 0 0;line-height:1.5">Use the Gmail you’ll sign in with. We only use it to let you into Kabati.</p>'
  +'<button class="pill dark" style="width:100%;margin-top:12px;min-height:50px" data-a="pjSend"'+(J.busy?' disabled':'')+'>'+(J.busy?'Sending…':'Join')+'</button>'
  +'<p class="tiny muted" style="margin:12px 0 0;line-height:1.5">See our <a href="/privacy.html" style="color:inherit">privacy policy</a>.</p>';
 return h;}

// Stage 7d: what Kabati does, for shops and for buyers (the joiner's own side first). Lines are in parts/seller.js.
function pjWhy(seller){var b=function(t,x){return '<div style="background:var(--sand);border-radius:12px;padding:8px 12px"><p class="tiny" style="margin:0;font-weight:800">'+t+'</p><p class="small" style="margin:2px 0 0;line-height:1.5">'+x+'</p></div>';};
 var a=b('For shops',SM_SHOP),c=b('For buyers',SM_BUY);return '<div class="stack" style="gap:6px;margin:0 0 14px">'+(seller?a+c:c+a)+'</div>';}
// ---- open-shop gate (2B): signed in, no shop, no invite.
function pilotGateView(){var h=topBar('for sellers')+'<main class="wrap stack" style="margin-top:10px;gap:14px"><button class="link" style="align-self:flex-start" data-a="setMode" data-v="buyer">← Back</button>';
 h+='<h1 class="h1">Selling on Kabati</h1><p class="small" style="margin:0;line-height:1.6">Kabati is in a small pilot with a few hand-picked shops. To open a shop now, you need an invite from Kabati.</p>';
 h+='<div class="card stack" style="gap:8px"><p class="small" style="margin:0;font-weight:800">Have an invite?</p><p class="tiny muted" style="margin:0;line-height:1.5">Open the invite link again on this phone, or type the code from it (the letters after <strong>pilot=</strong>).</p>'+plInput('gcode','e.g. k7m2xq9a','text',' autocapitalize="off" autocomplete="off"')+'<button class="pill dark" data-a="pgClaim"'+(PIL.gBusy?' disabled':'')+'>'+(PIL.gBusy?'Checking…':'Use my invite')+'</button></div>';
 h+='<div class="card stack" style="gap:8px"><p class="small" style="margin:0;font-weight:800">Want to sell on Kabati?</p><p class="tiny muted" style="margin:0;line-height:1.5">Tell us about your shop and we’ll let you know when there’s a place.</p><div class="row" style="gap:8px">'+(ME.kabatiWa?'<a class="pill sm" style="text-decoration:none;color:var(--ink)" target="_blank" rel="noopener" href="https://wa.me/'+esc(ME.kabatiWa)+'?text='+encodeURIComponent('Hi Kabati! I’d like to sell on Kabati. My shop is: ')+'">Message on WhatsApp</a>':'')+'<button class="pill sm" data-a="fbOpen" data-v="shop">Tell us about my shop</button></div></div>';
 return h+'<p class="tiny muted" style="margin:0">Signed in as '+esc(ME.user.email)+'.</p></main>';}

// ---- Send feedback (8B/8C)
function fbSheet(){var h='<p class="h2" style="margin:0 44px 4px 0">Send feedback</p>';
 if(PIL.fbDone)return h+'<p class="small" style="margin:8px 0 12px;line-height:1.6">Thank you! Kabati reads every message.</p>'+fbGroup()+'<button class="pill dark" style="width:100%;margin-top:10px" data-a="closeSheet">Done</button>';
 h+='<p class="small muted" style="margin:0 0 12px;line-height:1.5">'+(PIL.fbKind==='shop'?'Tell us your shop’s name, where you sell, and your Instagram or WhatsApp.':'What’s working, what’s confusing, or what went wrong? We see which screen you were on.')+'</p>';
 h+='<textarea data-pl="fb" rows="5" placeholder="Type here…" style="width:100%;box-sizing:border-box;font:16px/1.4 inherit;border:2px solid var(--ink);border-radius:12px;padding:12px;background:var(--card);color:var(--ink)">'+esc(PIL.f.fb||'')+'</textarea>';
 if(!ME.user)h+='<label class="lbl" style="margin-top:8px">Your email (so we can reply)</label>'+plInput('fbemail','you@gmail.com','email');
 h+='<button class="pill dark" style="width:100%;margin-top:10px;min-height:48px" data-a="fbSend"'+(PIL.fbBusy?' disabled':'')+'>'+(PIL.fbBusy?'Sending…':'Send')+'</button>';
 return h+fbGroup();}
function fbGroup(){var g=plOn()&&ME.pilot.waGroup;if(!g)return '';return '<a class="pill" style="display:flex;justify-content:center;width:100%;box-sizing:border-box;margin-top:10px;text-decoration:none;color:var(--ink)" target="_blank" rel="noopener" href="'+esc(g)+'">💬 Join the pilot WhatsApp group</a>';}

// ---- Admin → Pilot
function plaLoad(){if(PILA.busy)return;PILA.busy=true;api('/api/admin/pilot').then(function(d){PILA.d=d;PILA.busy=false;var s=d.settings||{};PIL.f.sGate=!!s.gate;PIL.f.sList=!!s.listMode;PIL.f.sNotice=!!s.notice;PIL.f.sWa=s.waGroup||'';PIL.f.sPro=s.proUntil||'';render();}).catch(function(e){PILA.busy=false;PILA.d={err:e.message};render();});}
function plaPost(body){return api('/api/admin/pilot',{method:'POST',body:body});}
function inviteMsg(name,code){var S2=(PILA.d&&PILA.d.settings)||{},link=location.origin+'/?pilot='+code;
 return '*Kabati: your Instagram shop, organised*\n\nHi '+name.split(' ')[0]+'! 👋 I’d love you to be one of the first shops on Kabati.\n\n*For you:* upload your pieces once, and your stock, orders and payments are in one place. Keep posting on Instagram, straight from Kabati.\n*For your buyers:* they find your pieces in their size, with prices shown and sold pieces marked. Fewer “is this available?” and “price?” DMs for you.\n\nListing is free'+(S2.proUntil?', and you get Kabati Pro free until '+plDate(S2.proUntil):'')+'.\nJoin here: '+link+'\n\n'+(S2.listMode?'Use the Gmail you’ll sign in with. I’ll let you know as soon as you can sign in.':'Sign in with Google, then open your shop. It takes about 5 minutes.');}
function plaStep(r){var c=r.step.who==='kabati'?'#B4532A':r.step.who==='seller'?'var(--ink)':'#1F7A4D';var since=r.step.since||r.opened;
 return '<span class="small" style="font-weight:800;color:'+c+'">'+(r.step.who==='kabati'?'🟠 ':r.step.who==='seller'?'⏳ ':'✅ ')+esc(r.step.t)+'</span>'+(r.step.who?'<span class="tiny muted"> · '+esc(ago(since))+'</span>':'');}
function adminPilot(){if(!PILA.d){plaLoad();return '<main class="wrap" style="margin-top:12px"><p class="small muted">Loading…</p></main>';}
 var D=PILA.d;if(D.err)return '<main class="wrap stack" style="margin-top:12px"><p class="small">'+esc(D.err)+'</p><button class="pill sm" data-a="plaRefresh">Try again</button></main>';
 var Sx=D.settings||{},T=PILA.tab,kab=D.shops.filter(function(r){return r.step.who==='kabati';}).length;
 var h='<main class="wrap stack" style="margin-top:6px"><div class="row" style="justify-content:space-between;align-items:baseline"><h1 class="h1">Pilot</h1><button class="pill sm" data-a="plaRefresh">Refresh</button></div>';
 if(D.summary)h+='<div class="card stack" style="gap:4px"><p class="tiny muted" style="margin:0">7pm summary · '+esc(ago(D.summary.at))+'</p><p class="small" style="margin:0;line-height:1.5">'+esc(D.summary.text)+'</p></div>';
 var tab=function(k,l){return chip(T===k,l,'plaTab',k);};
 h+='<div class="row" style="gap:6px">'+tab('shops','Shops · '+D.shops.length+(kab?' · '+kab+' to do':''))+tab('invites','Invites')+tab('gmails','Gmails'+(Sx.listMode&&D.people.length?' · '+D.people.length:''))+tab('fb','Feedback'+(D.feedback.length?' · '+D.feedback.length:''))+tab('set','Settings')+'</div>';
 if(T==='shops')h+=plaShops(D);else if(T==='invites')h+=plaInvites(D);else if(T==='gmails')h+=plaGmails(D);else if(T==='fb')h+=plaFb(D);else h+=plaSettings(D);
 return h+'</main>';}
function plaShops(D){var h='<p class="tiny muted" style="margin:0;line-height:1.5">Every shop, with your turn first (🟠), then sellers who are stuck (⏳), then shops that are selling. You do name checks and Instagram bios in Checks.</p>';
 if(!D.shops.length)return h+'<div class="card"><p class="small" style="margin:0">No shops yet. Send an invite from the Invites tab.</p></div>';
 D.shops.forEach(function(r){h+='<article class="card stack" style="gap:6px"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:nowrap"><span style="min-width:0"><strong>'+esc(r.name)+'</strong> <span class="tiny muted">@'+esc(r.key)+'</span></span><span class="tiny" style="white-space:nowrap">'+(r.pro?'⭐ Pro ':'')+(r.alerts?'🔔':'🔕')+'</span></div>'
  +'<div>'+plaStep(r)+'</div>'
  +(r.ig==='check'?'<p class="tiny" style="margin:0;color:#B4532A;font-weight:700">🟠 Instagram bio to check</p>':'')
  +'<p class="tiny muted" style="margin:0;line-height:1.5">'+r.live+' live · '+r.orders+(r.orders===1?' order':' orders')+(r.done?' ('+r.done+' delivered)':'')+' · seen '+(r.seen?esc(ago(r.seen)):'never')+(r.errors?' · <span style="color:#B4232A;font-weight:700">'+r.errors+' errors this week</span>':'')+(r.alerts?'':' · alerts off')+'</p>'
  +'<p class="tiny muted" style="margin:0;overflow-wrap:anywhere">'+esc(r.email)+(r.invite?' · invite: '+esc(r.invite):'')+' · opened '+esc(ago(r.opened))+'</p>'
  +'<div class="row" style="gap:6px">'+(r.wa?'<a class="pill sm" style="text-decoration:none;color:var(--ink)" target="_blank" rel="noopener" href="https://wa.me/'+esc(r.wa.replace(/[^0-9]/g,''))+'">WhatsApp</a>':'')+'<button class="pill sm" data-a="plaSeeShop" data-v="'+esc(r.key)+'">See shop</button></div></article>';});
 var noPro=D.shops.filter(function(r){return r.invite&&!r.pro;}).length;
 if(noPro)h+='<div class="card stack" style="gap:8px"><p class="small" style="margin:0"><strong>'+noPro+' invited '+(noPro===1?'shop isn’t':'shops aren’t')+' on Pro.</strong> Gift them Pro until:</p><input type="date" data-pl="gift" value="'+esc(PIL.f.gift||D.settings.proUntil||'')+'" style="font-size:16px;border:2px solid var(--ink);border-radius:12px;padding:10px;background:var(--card);color:var(--ink)"><button class="pill sm dark" style="align-self:flex-start" data-a="plaGift">Gift Pro</button></div>';
 return h;}
function plaInvites(D){var h=plaMade()+'<div class="card stack" style="gap:8px"><p class="small" style="margin:0;font-weight:800">Invite a seller</p><p class="tiny muted" style="margin:0;line-height:1.5">One link per seller. It lets them open a shop while the pilot needs invites.</p><label class="lbl">Seller’s name</label>'+plInput('iname','e.g. Wanjiru Kamau')+'<label class="lbl">Note for you (optional)</label>'+plInput('inote','e.g. @wanjis_closet, Gikomba')+'<button class="pill dark" data-a="plaInvite">Make invite</button></div>';
 if(!D.invites.length)return h;
 h+='<p class="tiny" style="margin:6px 0 0;font-weight:800">All invites</p>';
 D.invites.forEach(function(i){var st=i.revoked?'Stopped':i.shop?'✅ Shop open: @'+i.shop:i.email?'⏳ Joined as '+i.email+', no shop yet':'Not opened yet';
  h+='<article class="card stack" style="gap:4px"><div class="row" style="justify-content:space-between;gap:8px;flex-wrap:nowrap"><strong class="small">'+esc(i.name)+'</strong><span class="tiny muted">'+esc(ago(i.at))+'</span></div>'+(i.note?'<p class="tiny muted" style="margin:0">'+esc(i.note)+'</p>':'')+'<p class="tiny" style="margin:0;word-break:break-all">'+esc(st)+'</p>'
   +(!i.revoked&&!i.shop?'<div class="row" style="gap:6px"><button class="pill sm" data-a="plaCopyInv" data-v="'+esc(i.code)+'">Copy message</button><button class="pill sm" data-a="plaRevoke" data-v="'+esc(i.code)+'">Stop invite</button></div>':'')+'</article>';});
 return h;}
function plaMade(){var h='';
 if(PILA.made){var msg=inviteMsg(PILA.made.name,PILA.made.code);h+='<div class="card stack" style="gap:8px;border:2px solid #1F7A4D"><p class="small" style="margin:0;font-weight:800">✓ Invite for '+esc(PILA.made.name)+'</p><p class="small" style="margin:0;line-height:1.6;white-space:pre-line;background:var(--bg);border:1.5px solid var(--line);border-radius:12px;padding:12px">'+esc(msg)+'</p><div class="row" style="gap:8px"><a class="pill sm dark" style="text-decoration:none" target="_blank" rel="noopener" href="https://wa.me/?text='+encodeURIComponent(msg)+'">Send on WhatsApp</a><button class="pill sm" data-a="plaCopyInv" data-v="'+esc(PILA.made.code)+'">Copy message</button></div></div>';}
 return h;}
function plaGmails(D){var Sx=D.settings||{},h='';
 if(!Sx.listMode)h+='<div class="card"><p class="small" style="margin:0;line-height:1.5">✓ Google sign-in is published, so nobody needs adding. People who join still show here.</p></div>';
 else h+='<p class="tiny muted" style="margin:0;line-height:1.6">Until Google sign-in is published, only Gmails on Google’s test list can sign in (up to 100). Copy them, then in Google Cloud go to <strong>OAuth consent screen → Audience → Test users → Add users</strong> and paste. Then tap <strong>Mark all as added</strong>.</p><p class="small" style="margin:0"><strong>'+D.added+' of 100</strong> marked as added.</p>';
 if(!D.people.length)return h+'<div class="card"><p class="small" style="margin:0">No new Gmails waiting.</p></div>';
 h+='<div class="row" style="gap:6px"><button class="pill sm dark" data-a="plaCopyMails">Copy all ('+D.people.length+')</button><button class="pill sm" data-a="plaAddedAll">Mark all as added</button></div>';
 D.people.forEach(function(p){h+='<article class="card row" style="justify-content:space-between;gap:8px;flex-wrap:nowrap;align-items:center"><span style="min-width:0"><strong class="small" style="word-break:break-all">'+esc(p.email)+'</strong><span class="tiny muted" style="display:block">'+(p.role==='seller'?'🏷️ Seller':'🛍️ Buyer')+(p.name?' · '+esc(p.name):'')+(p.via_shop?' · via @'+esc(p.via_shop):'')+' · '+esc(ago(p.created_at))+'</span></span><span class="row" style="gap:4px;flex-wrap:nowrap"><button class="pill sm" data-a="plaAdded" data-v="'+esc(p.email)+'">Added ✓</button><button class="pill sm" aria-label="Remove" data-a="plaRemove" data-v="'+esc(p.email)+'">✕</button></span></article>';});
 return h;}
function plaFb(D){if(!D.feedback.length)return '<div class="card"><p class="small" style="margin:0">No new feedback.</p></div>';var h='';
 D.feedback.forEach(function(f){h+='<article class="card stack" style="gap:6px"><p class="small" style="margin:0;line-height:1.5;white-space:pre-line;word-break:break-word">'+esc(f.text)+'</p><p class="tiny muted" style="margin:0;word-break:break-word">'+esc(f.email||'Not signed in')+' · '+esc(ago(f.at))+(f.phone?' · '+esc(f.phone):'')+(f.where?'<br>'+esc(f.where):'')+'</p><div class="row" style="gap:6px">'+(f.email?'<a class="pill sm" style="text-decoration:none;color:var(--ink)" href="mailto:'+esc(f.email)+'?subject='+encodeURIComponent('Your Kabati feedback')+'">Reply by email</a>':'')+'<button class="pill sm" data-a="plaFbDone" data-v="'+f.id+'">Done</button></div></article>';});
 return h;}
function plaSettings(D){var cb=function(k,t,sub){return '<label class="row" style="gap:10px;align-items:flex-start;flex-wrap:nowrap"><input type="checkbox" data-pl="'+k+'"'+(PIL.f[k]?' checked':'')+' style="width:22px;height:22px;margin-top:2px;flex:none"><span><strong class="small" style="display:block">'+t+'</strong><span class="tiny muted" style="line-height:1.5">'+sub+'</span></span></label>';};
 return '<div class="card stack" style="gap:14px">'+cb('sGate','Sellers need an invite','New shops can only be opened with an invite link. Shops already open aren’t affected.')
  +cb('sList','Google sign-in not published yet','Shows “If Google says Access blocked, join the pilot” on the sign-in screen, and collects Gmails for you to add. Untick once you publish Google sign-in.')
  +cb('sNotice','Pilot notice','A small “Kabati pilot – things may change · Send feedback” line on Picks and the seller home.')
  +'<div><label class="lbl">Pilot WhatsApp group link (optional)</label>'+plInput('sWa','https://chat.whatsapp.com/…','url')+'<p class="tiny muted" style="margin:4px 0 0">Shown on the Send feedback screen to people who are signed in.</p></div>'
  +'<div><label class="lbl">Gift Pro to invited shops until (optional)</label><input type="date" data-pl="sPro" value="'+esc(PIL.f.sPro||'')+'" style="font-size:16px;border:2px solid var(--ink);border-radius:12px;padding:10px;background:var(--card);color:var(--ink)"><p class="tiny muted" style="margin:4px 0 0;line-height:1.5">A shop opened with an invite gets Pro free until this date, straight away. Empty = no gift. Also written in the invite message.</p></div>'
  +'<button class="pill dark" data-a="plaSave">Save</button></div>'
  +'<div class="card stack" style="gap:6px"><p class="small" style="margin:0;font-weight:800">7pm summary</p><p class="tiny muted" style="margin:0;line-height:1.5">Every evening at 7pm Kabati sends this phone a short summary (turn on alerts on this phone to get it). You can also make one now.</p><button class="pill sm" style="align-self:flex-start" data-a="plaSummary">Make summary now</button></div>'
  +'<div class="card stack" style="gap:6px"><p class="small" style="margin:0;font-weight:800">Sellers’ weekly round-up</p><p class="tiny muted" style="margin:0;line-height:1.5">Every Sunday at 7pm each shop gets its week in the app and on their phone: pieces added, sold, money paid to them, and orders waiting. Shops with nothing to report get nothing.</p><button class="pill sm" style="align-self:flex-start" data-a="plaWeekly">Send it now</button></div>'+igAdminCard()+plaUsage();}
// Stage 7c: how close Kabati is to the Cloudflare Free plan's limits (Cloudflare's own figures, last full day).
function plaUsage(){var u=PILA.d.usage;var fmt=function(x){var v=x.unit==='GB'?(Math.round(x.used*100)/100)+' GB':x.unit==='ms'?x.used+' ms':Math.round(x.used).toLocaleString('en-US');var l=x.unit==='GB'?x.limit+' GB':x.unit==='ms'?x.limit+' ms':x.limit.toLocaleString('en-US');return v+' of '+l+(x.per==='day'?' a day':x.per==='month'?' a month':x.per==='request'?' a request':'');};
 var h='<div class="card stack" style="gap:6px"><p class="small" style="margin:0;font-weight:800">Cloudflare Free plan</p><p class="tiny muted" style="margin:0;line-height:1.5">How close Kabati is to the free limits, from Cloudflare’s own figures. Anything at 70% or more goes into the 7pm summary (processing time only from 1,000 requests a day).</p>';
 if(!u)h+='<p class="tiny muted" style="margin:0">Not checked yet.</p>';
 else if(u.missing)h+='<p class="tiny" style="margin:0;line-height:1.5">Add the read-only key CF_ANALYTICS_TOKEN in Cloudflare (Workers & Pages → kabati → Settings → Variables and Secrets) to see this.</p>';
 else{h+=(u.items||[]).map(function(x){var c=x.pct>=90?'var(--rust)':x.pct>=70?'#B7791F':'var(--green)';return '<div style="display:flex;justify-content:space-between;gap:8px;font-size:13px"><span style="min-width:0">'+esc(x.label)+'<br><span class="tiny muted">'+esc(fmt(x))+'</span></span><strong style="color:'+c+';flex-shrink:0">'+x.pct+'%</strong></div>';}).join('');
  h+='<p class="tiny muted" style="margin:0">'+(u.day?'Day: '+esc(u.day)+' (UTC). ':'')+'Checked '+new Date(u.at).toLocaleString('en-GB',{day:'numeric',month:'short',hour:'2-digit',minute:'2-digit'})+'.</p>';
  if(u.errors&&u.errors.length)h+='<p class="tiny" style="margin:0;color:var(--rust);line-height:1.5">Couldn’t read: '+esc(u.errors.join(' · '))+'</p>';}
 return h+'<button class="pill sm" style="align-self:flex-start" data-a="plaUsage">Check now</button></div>';}

function installPilot(){
 var q=new URLSearchParams(location.search),pc=q.get('pilot'),ad=q.get('admin');
 if(pc&&/^[a-z0-9]{6,20}$/i.test(pc)){PIL.code=pc.toLowerCase();try{localStorage.setItem('kb_pilot',PIL.code);}catch(e){}}
 if(ad==='pilot')PIL.admin=true;
 PIL.viaShop=q.get('shop');
 if(pc||ad){q.delete('pilot');q.delete('admin');var qs=q.toString();history.replaceState(null,'',location.pathname+(qs?'?'+qs:''));}
 document.addEventListener('input',function(e){var el=e.target,k=el.getAttribute&&el.getAttribute('data-pl');if(k)PIL.f[k]=el.type==='checkbox'?el.checked:el.value;});
 document.addEventListener('change',function(e){var el=e.target,k=el.getAttribute&&el.getAttribute('data-pl');if(k)PIL.f[k]=el.type==='checkbox'?el.checked:el.value;});
 // Once /api/me has answered: open the invite, or the admin's Pilot screen from the 7pm notification.
 var _render=render;render=function(){if(PIL.boot&&ME.pilot){PIL.boot=false;setTimeout(pilotBoot,0);}return _render.apply(this,arguments);};
 var _fv=feedView;feedView=function(){return pilotLine()+_fv();};
 var _sh=realSellerHome;realSellerHome=function(){return pilotLine()+_sh();};
 var _os=openShopView;openShopView=function(){if(ME.user&&MYLOADED&&!MY&&plOn()&&!ME.pilot.canOpen)return pilotGateView();return _os();};
 var _hs=helpSheet;helpSheet=function(){return _hs()+'<button class="pill" style="width:100%;margin-top:14px" data-a="fbOpen">💬 Send feedback to Kabati</button>';};
 A.pjOpen=function(){PIL.j={code:null};PIL.f.jemail=PIL.f.jemail||SI.email||'';S.sheet='pjoin';render();};
 A.pjSend=function(){var J=PIL.j||{};var e=String(PIL.f.jemail||'').trim();if(!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)){J.err='That email doesn’t look right.';render();return;}
  J.busy=true;J.err='';render();api('/api/pilot/join',{method:'POST',body:{email:e,name:PIL.f.jname||'',code:J.code||'',shop:PIL.viaShop||''}}).then(function(d){J.busy=false;J.state='done';J.res=d;SI.email=d.email;render();}).catch(function(err){J.busy=false;J.err=err.message;render();});};
 A.pgClaim=function(){var c=String(PIL.f.gcode||'').trim().toLowerCase().replace(/^.*pilot=/,'');if(!c){say('Type the code from your invite.');return;}PIL.gBusy=true;render();
  api('/api/pilot/claim',{method:'POST',body:{code:c}}).then(function(){PIL.gBusy=false;try{localStorage.removeItem('kb_pilot');}catch(e){}ME.pilot.canOpen=true;S.mode='seller';render();say('You’re in. Open your shop.');}).catch(function(e){PIL.gBusy=false;render();say(e.message);});};
 A.fbOpen=function(v){PIL.fbWhere=errWhere();PIL.fbKind=v||'';PIL.fbDone=false;S.sheet='pfb';render();};
 A.fbSend=function(){var t=String(PIL.f.fb||'').trim();if(t.length<3){say('Type your feedback first.');return;}PIL.fbBusy=true;render();
  api('/api/feedback',{method:'POST',body:{text:(PIL.fbKind==='shop'?'[Wants to sell] ':'')+t,email:PIL.f.fbemail||'',where:PIL.fbWhere}}).then(function(){PIL.fbBusy=false;PIL.fbDone=true;PIL.f.fb='';render();}).catch(function(e){PIL.fbBusy=false;render();say(e.message);});};
 // Admin → Pilot
 A.plaTab=function(v){PILA.tab=v;render();};
 A.plaRefresh=function(){PILA.d=null;render();};
 A.plaSeeShop=function(v){S.mode='buyer';render();setTimeout(function(){A.goShop(v);},0);};
 A.plaInvite=function(){var n=String(PIL.f.iname||'').trim();if(!n){say('Add the seller’s name.');return;}plaPost({do:'invite',name:n,note:PIL.f.inote||''}).then(function(d){PILA.made=d;PIL.f.iname='';PIL.f.inote='';PILA.d.invites.unshift({code:d.code,name:d.name,note:'',email:'',shop:'',revoked:false,at:Date.now()});render();}).catch(function(e){say(e.message);});};
 A.plaCopyInv=function(v){var i=(PILA.d.invites||[]).filter(function(x){return x.code===v;})[0];if(i)copyText(inviteMsg(i.name,i.code),'Invite message copied.');};
 A.plaRevoke=function(v){plaPost({do:'revoke',code:v}).then(function(){PILA.d.invites.forEach(function(i){if(i.code===v)i.revoked=true;});render();say('Invite stopped.');}).catch(function(e){say(e.message);});};
 A.plaCopyMails=function(){copyText(PILA.d.people.map(function(p){return p.email;}).join(', '),'Copied '+PILA.d.people.length+' Gmails. Paste them into Google.');};
 var added=function(list){plaPost({do:'added',emails:list}).then(function(){PILA.d.people=PILA.d.people.filter(function(p){return list.indexOf(p.email)<0;});PILA.d.added+=list.length;render();}).catch(function(e){say(e.message);});};
 A.plaAddedAll=function(){added(PILA.d.people.map(function(p){return p.email;}));};
 A.plaAdded=function(v){added([v]);};
 A.plaRemove=function(v){plaPost({do:'remove',email:v}).then(function(){PILA.d.people=PILA.d.people.filter(function(p){return p.email!==v;});render();}).catch(function(e){say(e.message);});};
 A.plaFbDone=function(v){PILA.d.feedback=PILA.d.feedback.filter(function(f){return String(f.id)!==String(v);});render();plaPost({do:'fbDone',id:Number(v)}).catch(function(e){say(e.message);});};
 A.plaSave=function(){plaPost({do:'settings',settings:{gate:!!PIL.f.sGate,listMode:!!PIL.f.sList,notice:!!PIL.f.sNotice,waGroup:PIL.f.sWa||'',proUntil:PIL.f.sPro||''}}).then(function(d){PILA.d.settings=d.settings;ME.pilot.notice=d.settings.notice;ME.pilot.listMode=d.settings.listMode;ME.pilot.gate=d.settings.gate;ME.pilot.waGroup=d.settings.waGroup;render();say('Saved.');}).catch(function(e){say(e.message);});};
 A.plaGift=function(){var u=PIL.f.gift||PILA.d.settings.proUntil||'';if(!u){say('Pick an end date.');return;}plaPost({do:'giftPilot',until:u}).then(function(d){say(d.n?'Gifted Pro to '+d.n+(d.n===1?' shop.':' shops.'):'Nothing to gift.');PILA.d=null;render();}).catch(function(e){say(e.message);});};
 A.plaWeekly=function(){plaPost({do:'weekly'}).then(function(d){say(d.sent===1?'Sent to 1 shop.':'Sent to '+d.sent+' shops.');}).catch(function(e){say(e.message);});};
 A.plaUsage=function(){say('Checking…');plaPost({do:'usage'}).then(function(d){PILA.d.usage=d.usage;render();say(d.usage&&d.usage.errors&&d.usage.errors.length?'Checked, but some figures couldn’t be read.':'Checked.');}).catch(function(e){say(e.message);});};
 A.plaSummary=function(){plaPost({do:'summary'}).then(function(d){PILA.d.summary=d.summary;render();say('Summary made.');}).catch(function(e){say(e.message);});};
}
function pilotBoot(){
 if(PIL.admin&&ME.user&&ME.user.admin){S.mode='admin';S.aView='pilot';S.admV=1;S.sheet=null;render();return;}
 var code=PIL.code;if(!code&&ME.user&&!MY){try{code=localStorage.getItem('kb_pilot');}catch(e){}}
 if(!code)return;
 if(ME.user){api('/api/pilot/claim',{method:'POST',body:{code:code}}).then(function(){try{localStorage.removeItem('kb_pilot');}catch(e){}ME.pilot.canOpen=true;if(PIL.code){S.mode='seller';S.sheet=null;render();say(MY?'You already have a shop on Kabati.':'You’re in. Open your shop.');}}).catch(function(e){if(PIL.code)say(e.message);try{localStorage.removeItem('kb_pilot');}catch(x){}});return;}
 if(!PIL.code)return;
 PIL.j={code:code,state:'loading'};S.sheet='pjoin';render();
 api('/api/pilot/invite?code='+encodeURIComponent(code)).then(function(d){PIL.j={code:code,name:d.name};PIL.f.jname=PIL.f.jname||d.name;render();}).catch(function(e){PIL.j={code:code,state:'bad',err:e.message};try{localStorage.removeItem('kb_pilot');}catch(x){}render();});
}
