// ---- Posting photos to Instagram from Kabati (5 Dec 2026). Server: src/instagram.js.
// Liz's picks: Instagram Login (no Facebook Page); Post now, Post later, and "Post new pieces automatically";
// after a batch: each piece, Post all at once, or one every N minutes; all shops (once Meta approves, until then the
// test shops Liz lists in Admin → Pilot → Settings); videos are never posted automatically (music); counts in Admin.
var IGS={d:null,busy:false,gap:30,later:null,poll:0};
// Someone opened Kabati from a shop link (an Instagram caption or bio, WhatsApp): counted once per visit, read before
// the app tidies the address (PENDSHOP is read from the address at the very start).
(function(){try{if(typeof PENDSHOP==='undefined'||!PENDSHOP||sessionStorage.getItem('kb_sl'))return;sessionStorage.setItem('kb_sl','1');fetch('/api/ig/visit',{method:'POST'}).catch(function(){});}catch(e){}})();
function igLoad(){if(!REAL||!ME.user||!MY||IGS.busy)return;IGS.busy=true;api('/api/ig').then(function(d){IGS.d=d;IGS.busy=false;render();}).catch(function(){IGS.busy=false;});}
function igOn(){return !!(IGS.d&&IGS.d.can&&IGS.d.ready);}
function igAcc(){return IGS.d&&IGS.d.acc;}
function igLinked(){var a=igAcc();return !!(a&&a.state==='ok');}
function igPostOf(rid){var L=(IGS.d&&IGS.d.posts)||[];var best=null;L.forEach(function(p){if(p.rid===rid&&(!best||p.id>best.id))best=p;});return best;}
function igWhen(ms){var d=new Date(ms),n=new Date(),t=d.getHours()%12||12,mm=('0'+d.getMinutes()).slice(-2),ap=d.getHours()<12?'am':'pm';var hm=t+':'+mm+' '+ap;
 var day=function(x){return new Date(x.getFullYear(),x.getMonth(),x.getDate()).getTime();};var diff=Math.round((day(d)-day(n))/86400000);
 if(diff===0)return 'today '+hm;if(diff===1)return 'tomorrow '+hm;if(diff===-1)return 'yesterday '+hm;
 return ['Sun','Mon','Tue','Wed','Thu','Fri','Sat'][d.getDay()]+' '+d.getDate()+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]+', '+hm;}
// One line about a piece's Instagram post.
function igLine(k,withBtns){var p=k&&k.rid?igPostOf(k.rid):null;if(!p)return '';
 if(p.status==='queued')return '<p class="tiny" style="margin:0;line-height:1.5">⏰ Posting to Instagram '+igWhen(p.run_at)+(withBtns?' <button class="link tiny" style="padding:0" data-a="igCancel" data-v="'+p.id+'">Cancel</button>':'')+'</p>';
 if(p.status==='posting')return '<p class="tiny" style="margin:0">⏳ Posting to Instagram…</p>';
 if(p.status==='posted')return '<p class="tiny" style="margin:0;line-height:1.5">✓ Posted to Instagram '+igWhen(p.done_at)+(p.permalink?' · <a class="tiny" href="'+esc(p.permalink)+'" target="_blank" rel="noopener">View</a>':'')+'</p>';
 if(p.status==='failed')return '<p class="tiny" style="margin:0;line-height:1.5;color:var(--red)">⚠️ Couldn’t post to Instagram. '+esc(p.error||'')+'</p>';
 return '';}
// Top of the "Post on Instagram" sheet.
function igAutoBlock(P){if(!igOn())return '';var k=S.stock.filter(function(x){return x.sid===P.sid;})[0];if(!k)return '';var a=igAcc();
 var or='<p class="small" style="margin:14px 0 8px;font-weight:800;border-top:1px solid var(--line);padding-top:12px">Or post it yourself</p>';
 if(!a)return '<div class="card stack" style="gap:8px;margin-bottom:4px"><p style="margin:0;font-weight:800">Post straight to Instagram</p><p class="small" style="margin:0;line-height:1.5">Connect your Instagram once. Then post a piece in one tap, or pick a time.</p><button class="pill dark" style="align-self:flex-start" data-a="igConnect">Connect Instagram</button><p class="tiny muted" style="margin:0;line-height:1.5">Needs a Creator or Business account. Kabati never sees your password. Videos you post yourself, with your music.</p></div>'+or;
 if(a.state!=='ok')return '<div class="card stack" style="gap:8px;margin-bottom:4px"><p class="small" style="margin:0;line-height:1.5"><strong>Kabati’s connection to your Instagram has ended.</strong> Connect again to post from Kabati.</p><button class="pill dark" style="align-self:flex-start" data-a="igConnect">Connect Instagram again</button></div>'+or;
 var p=igPostOf(k.rid),waiting=p&&(p.status==='queued'||p.status==='posting');var ps=(k.imgs||[]).filter(function(u){return /^\/photos\//.test(u);}).slice(0,10);
 var h='<div class="card stack" style="gap:10px;margin-bottom:4px"><p style="margin:0;font-weight:800">Post to @'+esc(a.username||'your Instagram')+'</p>'+igLine(k,true);
 if(!waiting){
  h+='<div class="row" style="gap:6px;flex-wrap:nowrap;overflow-x:auto">'+ps.map(function(u){return '<img src="'+esc(u)+'?v=m" alt="" style="width:56px;height:70px;object-fit:cover;border-radius:8px;flex:none">';}).join('')+'</div>'
   +'<p class="tiny muted" style="margin:0">'+(ps.length>1?ps.length+' photos as one carousel post.':'1 photo.')+' Caption (you can change it):</p>'
   +'<textarea id="igcap" rows="6" maxlength="2200" style="width:100%;font:inherit;font-size:15px;border:1.5px solid var(--line);border-radius:12px;padding:10px;background:var(--bg);color:var(--ink);resize:vertical">'+esc(P.cap)+'</textarea>'
   +(k.vid&&k.vid.b?'<p class="tiny" style="margin:0;line-height:1.5">🎥 Kabati posts the photos. Post the video yourself, with your music (below).</p>':'');
  if(IGS.later===k.sid)h+='<div class="stack" style="gap:6px"><label class="lbl" for="igat">Post at</label><input id="igat" type="datetime-local" value="'+igDefaultAt()+'" min="'+igLocal(Date.now()+5*60000)+'" style="font-size:16px;border:2px solid var(--ink);border-radius:12px;padding:10px;background:var(--card);color:var(--ink)"><div class="row" style="gap:8px"><button class="pill dark" data-a="igLaterGo">Schedule</button><button class="pill" data-a="igLaterX">Cancel</button></div></div>';
  else h+='<div class="row" style="gap:8px"><button class="pill dark" data-a="igNow">Post now</button><button class="pill" data-a="igLater">Post later</button></div>';
 }
 return h+'</div>'+or;}
function igLocal(ms){var d=new Date(ms);var z=function(n){return ('0'+n).slice(-2);};return d.getFullYear()+'-'+z(d.getMonth()+1)+'-'+z(d.getDate())+'T'+z(d.getHours())+':'+z(d.getMinutes());}
function igDefaultAt(){var t=Date.now()+60*60000;t=Math.ceil(t/(30*60000))*30*60000;return igLocal(t);}
function igGapSel(){return '<select data-iggap aria-label="Minutes between posts" style="width:auto;flex:0 0 auto;font-size:15px;border:1.5px solid var(--ink);border-radius:999px;padding:6px 8px;background:var(--card);color:var(--ink)">'+[15,30,60,120].map(function(g){return '<option value="'+g+'"'+(IGS.gap===g?' selected':'')+'>'+(g<60?g+' min':g===60?'1 hour':'2 hours')+'</option>';}).join('')+'</select>';}
// Under the "Ready to post on Instagram" card after a batch upload.
function igBatchRow(ks){if(!igOn()||!igLinked()||!ks.length)return '';var todo=ks.filter(function(k){var p=igPostOf(k.rid);return !p||p.status==='failed'||p.status==='cancelled';});
 var waiting=ks.length-todo.length;if(!todo.length)return '<p class="tiny" style="margin:0">⏰ '+waiting+(waiting===1?' piece is':' pieces are')+' posting to Instagram. See them on Home.</p>';
 return '<div class="stack" style="gap:6px;border-top:1px solid var(--line);padding-top:8px"><p class="small" style="margin:0;font-weight:700">Post '+(todo.length===1?'it':'all '+todo.length)+' to Instagram</p><div class="row" style="gap:6px;align-items:center"><button class="pill sm dark" data-a="igAll" data-v="all">All now</button><button class="pill sm" data-a="igAll" data-v="spaced">One every</button>'+igGapSel()+'</div><p class="tiny muted" style="margin:0;line-height:1.5">Spacing them out means followers see each piece, not a flood. Or tap 📸 Post on one piece.</p></div>';}
// The Instagram card on the seller home.
function igHomeCard(){if(!igOn())return '';var a=igAcc();
 if(!a)return '<div class="card stack" style="gap:6px"><p style="margin:0;font-weight:800">📸 Post to Instagram from Kabati</p><p class="small" style="margin:0;line-height:1.5">Connect your Instagram, then post pieces in one tap, at a time you pick, or automatically.</p><button class="pill sm dark" style="align-self:flex-start" data-a="igConnect">Connect Instagram</button></div>';
 if(a.state!=='ok')return '<div class="card stack" style="gap:6px;border:2px solid var(--red)"><p class="small" style="margin:0;line-height:1.5"><strong>📸 Kabati’s connection to your Instagram has ended.</strong> Connect again to keep posting from Kabati.</p><button class="pill sm dark" style="align-self:flex-start" data-a="igConnect">Connect Instagram again</button></div>';
 var L=(IGS.d.posts||[]),q=L.filter(function(p){return p.status==='queued'||p.status==='posting';}).sort(function(x,y){return x.run_at-y.run_at;}),bad=L.filter(function(p){return p.status==='failed'&&p.done_at>Date.now()-3*86400000;}).slice(0,3);
 var nm=function(rid){var k=S.stock.filter(function(x){return x.rid===rid;})[0];return k?esc(k.name):'A piece';};
 var h='<div class="card stack" style="gap:10px"><div class="row" style="justify-content:space-between;align-items:center"><p style="margin:0;font-weight:800">📸 Instagram: @'+esc(a.username||'')+'</p><button class="link tiny" style="padding:0" data-a="igDisconnect">Disconnect</button></div>'
  +'<label class="row" style="gap:10px;align-items:flex-start;flex-wrap:nowrap"><input type="checkbox" data-igauto'+(a.auto?' checked':'')+' style="width:22px;height:22px;margin-top:2px;flex:none"><span><strong class="small" style="display:block">Post new pieces automatically</strong><span class="tiny muted" style="line-height:1.5">Each new piece goes up on Instagram, one every '+(a.gap<60?a.gap+' minutes':a.gap===60?'hour':'2 hours')+'. Videos you post yourself.</span></span></label>';
 if(a.auto)h+='<div class="row" style="gap:6px;align-items:center"><span class="tiny">Time between posts:</span><select data-igautogap style="width:auto;flex:0 0 auto;font-size:15px;border:1.5px solid var(--ink);border-radius:999px;padding:4px 8px;background:var(--card);color:var(--ink)">'+[15,30,60,120].map(function(g){return '<option value="'+g+'"'+(a.gap===g?' selected':'')+'>'+(g<60?g+' min':g===60?'1 hour':'2 hours')+'</option>';}).join('')+'</select></div>';
 if(q.length)h+='<div class="stack" style="gap:4px"><p class="tiny" style="margin:0;font-weight:700">Waiting to post · '+q.length+'</p>'+q.slice(0,8).map(function(p){return '<div class="row" style="justify-content:space-between;gap:6px;flex-wrap:nowrap"><span class="tiny" style="min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap">'+nm(p.rid)+' · '+(p.status==='posting'?'posting now…':igWhen(p.run_at))+'</span>'+(p.status==='queued'?'<button class="link tiny" style="padding:0;flex:none" data-a="igCancel" data-v="'+p.id+'">Cancel</button>':'')+'</div>';}).join('')+(q.length>8?'<p class="tiny muted" style="margin:0">and '+(q.length-8)+' more</p>':'')+'</div>';
 if(bad.length)h+='<div class="stack" style="gap:4px">'+bad.map(function(p){return '<p class="tiny" style="margin:0;line-height:1.5;color:var(--red)">⚠️ '+nm(p.rid)+': '+esc(p.error||'Couldn’t post.')+' <button class="link tiny" style="padding:0" data-a="igRetry" data-v="'+p.rid+'">Try again</button></p>';}).join('')+'</div>';
 return h+'</div>';}
function igPost(rids,when,extra){var b=Object.assign({do:'post',rids:rids,when:when,gap:IGS.gap},extra||{});
 var ks=S.stock.filter(function(k){return rids.indexOf(k.rid)>-1;});
 return igEnsureAll(ks).then(function(){return api('/api/ig',{method:'POST',body:b});}).then(function(d){igLoad();if(when==='now'||when==='all')igWatch();return d;});}
// After "Post now": check every 4 seconds for up to a minute, so the sheet shows "Posted ✓".
function igWatch(){IGS.poll=15;var tick=function(){if(IGS.poll--<=0)return;api('/api/ig').then(function(d){IGS.d=d;render();var busy=(d.posts||[]).some(function(p){return p.status==='posting'||(p.status==='queued'&&p.run_at<=Date.now()+5000);});if(busy)setTimeout(tick,4000);}).catch(function(){});};setTimeout(tick,3000);}
// The first photo with "SH001 · Kabati" in a corner (Liz 31A, 5 Dec 2026): for Save photos, and uploaded once per
// piece for posts Kabati makes (the server uses it as the first photo).
function igLabel(blob,code){return new Promise(function(res,rej){var url=URL.createObjectURL(blob),im=new Image();im.onload=function(){try{var W=im.naturalWidth,H=im.naturalHeight,cv=document.createElement('canvas');cv.width=W;cv.height=H;var c=cv.getContext('2d');c.drawImage(im,0,0);
 var u=W/1080,fs=Math.round(34*u),pad=Math.round(18*u),m=Math.round(32*u),txt=String(code).replace(/^#/,'')+' · Kabati';c.font='700 '+fs+'px system-ui,-apple-system,Segoe UI,Roboto,sans-serif';var tw=c.measureText(txt).width,bw=tw+pad*2,bh=fs+pad*1.3,x=m,y=H-m-bh,r=bh/2;
 c.fillStyle='rgba(26,20,16,0.78)';c.beginPath();c.moveTo(x+r,y);c.lineTo(x+bw-r,y);c.arc(x+bw-r,y+r,r,-Math.PI/2,Math.PI/2);c.lineTo(x+r,y+bh);c.arc(x+r,y+r,r,Math.PI/2,Math.PI*1.5);c.fill();
 c.fillStyle='#FBF7F0';c.textBaseline='middle';c.fillText(txt,x+pad,y+bh/2+1);URL.revokeObjectURL(url);cv.toBlob(function(o){o?res(o):rej(new Error('label'));},'image/jpeg',0.9);}catch(e){rej(e);}};im.onerror=function(){URL.revokeObjectURL(url);rej(new Error('label'));};im.src=url;});}
function igEnsureLabel(k){if(!k||!k.id||!k.code||k.igFirst||!(k.imgs&&/^\/photos\//.test(k.imgs[0]||'')))return Promise.resolve();
 return fetch(k.imgs[0]).then(function(r){if(!r.ok)throw new Error('photo');return r.blob();}).then(function(b){return igLabel(b,k.code);}).then(upload).then(function(url){return api('/api/items/'+k.id,{method:'PATCH',body:{igFirst:url}}).then(function(){k.igFirst=url;});}).catch(function(){});}
function igEnsureAll(ks){var ch=Promise.resolve();ks.forEach(function(k){ch=ch.then(function(){return igEnsureLabel(k);});});return ch;}
function igCount(k){if(REAL&&ME.user)api('/api/ig/used',{method:'POST',body:{k:k}}).catch(function(){});}

// Admin → Pilot → Settings: who can use it, and the pilot counts.
var IGA={d:null,busy:false,f:null};
function igAdminLoad(){if(IGA.busy)return;IGA.busy=true;api('/api/admin/ig').then(function(d){IGA.d=d;IGA.f={open:!!d.settings.open,test:(d.settings.test||[]).join(', ')};IGA.busy=false;render();}).catch(function(){IGA.busy=false;});}
function igAdminCard(){if(!IGA.d){igAdminLoad();return '';}var d=IGA.d,w=d.week||{},t=d.all||{};var n=function(o,k){return o[k]||0;};
 var row=function(label,k){return '<tr><td class="tiny" style="padding:3px 8px 3px 0">'+label+'</td><td class="tiny" style="text-align:right;font-weight:700">'+n(w,k)+'</td><td class="tiny muted" style="text-align:right;padding-left:8px">'+n(t,k)+'</td></tr>';};
 return '<div class="card stack" style="gap:10px"><p class="small" style="margin:0;font-weight:800">📸 Instagram posting</p>'
  +'<p class="tiny" style="margin:0;line-height:1.5">'+(d.ready?'✓ Meta app connected.':'⚠️ Not set up yet: add IG_APP_ID and IG_APP_SECRET in Cloudflare.')+' '+d.connected+(d.connected===1?' shop has':' shops have')+' Instagram connected'+(d.auto?' ('+d.auto+' posting automatically)':'')+'.</p>'
  +'<label class="row" style="gap:10px;align-items:flex-start;flex-wrap:nowrap"><input type="checkbox" data-igaopen'+(IGA.f.open?' checked':'')+' style="width:22px;height:22px;margin-top:2px;flex:none"><span><strong class="small" style="display:block">Open to all shops</strong><span class="tiny muted" style="line-height:1.5">Tick only after Meta gives Kabati Advanced Access. Until then Instagram refuses everyone except your testers.</span></span></label>'
  +'<div><label class="lbl" for="igatest">Test shops (shop links or names, separated by commas)</label><input id="igatest" data-igatest value="'+esc(IGA.f.test)+'" placeholder="liz_closet, kabati.co.ke/?shop=test_shop" style="width:100%;font-size:16px;border:2px solid var(--ink);border-radius:12px;padding:10px;background:var(--card);color:var(--ink)"><p class="tiny muted" style="margin:4px 0 0;line-height:1.5">These shops see “Connect Instagram”. Their Instagram must also be an Instagram Tester in the Meta app. Your own shop always sees it.</p></div>'
  +'<button class="pill sm dark" style="align-self:flex-start" data-a="igaSave">Save</button>'
  +'<table style="border-collapse:collapse;width:100%"><tr><td class="tiny muted">Pilot counts</td><td class="tiny muted" style="text-align:right">7 days</td><td class="tiny muted" style="text-align:right;padding-left:8px">All</td></tr>'
  +row('Posted through Kabati','ig_posted')+row('Couldn’t post','ig_failed')+row('“Save photos” (posting by hand)','helper_photos')+row('“Copy caption”','helper_caption')+row('“Save video”','helper_video')+row('Opened Kabati from a shop link','shop_link')+'</table>'
  +'<p class="tiny muted" style="margin:0;line-height:1.5">“Shop link” counts visits that start from a shop’s link (Instagram captions and bios, WhatsApp), once per visit.</p></div>';}

function installIgPost(){if(!REAL)return;
 A.igConnect=function(){if(!igOn()){say('Posting from Kabati isn’t open yet.');return;}location.href='/api/ig/connect';};
 A.igNow=function(){var P=IGPREP;var k=P&&S.stock.filter(function(x){return x.sid===P.sid;})[0];if(!k)return;var el=document.getElementById('igcap');var cap=el?el.value:P.cap;
  say('Posting to Instagram…');igPost([k.rid],'now',{caption:cap}).then(function(){say('Sent to Instagram. It goes up in a few seconds.');}).catch(function(e){say(e.message);});};
 A.igLater=function(){var P=IGPREP;if(!P)return;IGS.later=P.sid;render();};
 A.igLaterX=function(){IGS.later=null;render();};
 A.igLaterGo=function(){var P=IGPREP;var k=P&&S.stock.filter(function(x){return x.sid===P.sid;})[0];if(!k)return;var v=(document.getElementById('igat')||{}).value;var at=v?new Date(v).getTime():0;if(!at){say('Pick a day and time.');return;}
  var el=document.getElementById('igcap');igPost([k.rid],'later',{at:at,caption:el?el.value:P.cap}).then(function(){IGS.later=null;say('Scheduled for '+igWhen(at)+'.');}).catch(function(e){say(e.message);});};
 A.igAll=function(v){var J=SM.just;if(!J)return;var ks=(S.stock||[]).filter(function(k){return J.sids.indexOf(k.sid)>-1&&k.status!=='sold';}).filter(function(k){var p=igPostOf(k.rid);return !p||p.status==='failed'||p.status==='cancelled';});if(!ks.length)return;
  igPost(ks.map(function(k){return k.rid;}),v).then(function(d){say(v==='all'?'Posting '+d.queued+(d.queued===1?' piece':' pieces')+' to Instagram now.':d.queued+' pieces will post one every '+(IGS.gap<60?IGS.gap+' minutes':IGS.gap===60?'hour':'2 hours')+', starting now. The last goes up '+igWhen(d.last)+'.');}).catch(function(e){say(e.message);});};
 A.igCancel=function(v){api('/api/ig',{method:'POST',body:{do:'cancel',id:Number(v)}}).then(function(){igLoad();say('Post cancelled.');}).catch(function(e){say(e.message);});};
 A.igRetry=function(v){igPost([Number(v)],'now').then(function(){say('Trying again…');}).catch(function(e){say(e.message);});};
 A.igDisconnect=function(){if(!(IGS.dis&&Date.now()-IGS.dis<8000)){IGS.dis=Date.now();say('Tap Disconnect again to disconnect Instagram. Posts waiting to go up are cancelled.');return;}IGS.dis=0;api('/api/ig',{method:'POST',body:{do:'disconnect'}}).then(function(){igLoad();say('Instagram disconnected. Kabati’s key is deleted.');}).catch(function(e){say(e.message);});};
 A.igaSave=function(){api('/api/admin/ig',{method:'POST',body:{open:!!IGA.f.open,test:IGA.f.test||''}}).then(function(d){IGA.d.settings=d.settings;IGA.f.test=d.settings.test.join(', ');render();igLoad();say('Saved.');}).catch(function(e){say(e.message);});};
 document.addEventListener('change',function(e){var t=e.target;if(!t||!t.hasAttribute)return;
  if(t.hasAttribute('data-iggap')){IGS.gap=Number(t.value)||30;}
  if(t.hasAttribute('data-igauto')||t.hasAttribute('data-igautogap')){var a=igAcc();if(!a)return;var auto=t.hasAttribute('data-igauto')?t.checked:a.auto,gap=t.hasAttribute('data-igautogap')?Number(t.value):a.gap;
   api('/api/ig',{method:'POST',body:{do:'settings',auto:auto,gap:gap}}).then(function(){a.auto=auto;a.gap=gap;render();say(auto?(t.hasAttribute('data-igauto')?'New pieces will post to Instagram automatically.':'Saved.'):'Automatic posting is off.');}).catch(function(e2){say(e2.message);render();});}
  if(t.hasAttribute('data-igaopen')&&IGA.f)IGA.f.open=t.checked;});
 document.addEventListener('input',function(e){var t=e.target;if(t&&t.hasAttribute&&t.hasAttribute('data-igatest')&&IGA.f)IGA.f.test=t.value;});
 // counts for Admin: the manual helper
 var _s=A.igSave,_c=A.igCopy,_v=A.vidIgSave;A.igSave=function(){igCount('photos');return _s.apply(this,arguments);};A.igCopy=function(){igCount('caption');return _c.apply(this,arguments);};if(_v)A.vidIgSave=function(){igCount('video');return _v.apply(this,arguments);};
 // New pieces: when automatic posting is on, add the labelled first photo straight away (the post waits 2 minutes for it).
 if(typeof loadMine==='function'){var _lm=loadMine;loadMine=function(){var r=_lm.apply(this,arguments);Promise.resolve(r).then(function(){var a=igAcc();if(a&&a.auto&&a.state==='ok')igEnsureAll(S.stock.filter(function(k){return k.status!=='sold'&&!k.igFirst&&k.made>Date.now()-10*60000;}));}).catch(function(){});return r;};}
 // load the seller's Instagram state with the shop
 var _r=render;render=function(){var out=_r.apply(this,arguments);if(S.mode==='seller'&&MY&&!IGS.d&&!IGS.busy&&ME.user)setTimeout(igLoad,0);return out;};
 // back from Instagram's own screen
 try{var q=new URLSearchParams(location.search),r=q.get('ig');if(r){q.delete('ig');var qs=q.toString();history.replaceState(null,'',location.pathname+(qs?'?'+qs:''));
  setTimeout(function(){var M={ok:'Instagram connected. Post any piece from its 📸 button.',no:'Instagram wasn’t connected.',perm:'Instagram connected without permission to post. Connect again and allow posting.',err:'Couldn’t connect Instagram. Check it’s a Creator or Business account, then try again.'};say(M[r]||M.err);IGS.d=null;igLoad();},900);}
 }catch(e){}
}
