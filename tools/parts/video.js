// ---- Product videos (4 Dec 2026). Server: src/videos.js. The trimming kit: public/video-kit.js (tools/video_kit_src.mjs).
// One video per piece, up to 15 seconds, no sound. The seller's phone cuts and shrinks it before uploading:
// a light and a sharp viewing copy, plus an Instagram-size copy kept for 30 days.
// Liz's picks (4 Dec 2026): a longer video gets a "pick the 15 seconds" slider; a phone that can't prepare videos
// adds no video (counted for Admin → Errors); a video piece needs at least 1 photo (or a still from the video).
// Buyers: tap to play with the size shown, no autoplay; Video quality in the ⋯ menu (Automatic / Data saver /
// Always sharp); ▶ on small pictures; stops on the photo with Replay; full screen from the player; a watched video
// is kept on the phone (newest 30) so replaying costs no data. No "videos this month" total.
var VID_MAX=15;
var VBASE=location.hostname==='kabati.co.ke'?'https://videos.kabati.co.ke/':'/videos/';
var VJOB={};            // seller, while adding: key -> {file, blobs:{l,s,i}, ready:Promise}
var VP={id:null,url:'',busy:false,pct:0,done:null,k:''};   // buyer: the video being played
var VKIT=null,VSLOW=false;
try{VSLOW=Date.now()-Number(localStorage.getItem('kb_vslow')||0)<6*3600000;}catch(e){}

// ---------- seller: add a video ----------
function vidKit(){if(VKIT)return VKIT;VKIT=new Promise(function(res,rej){if(window.KBV){res(window.KBV);return;}var sc=document.createElement('script');sc.src='/video-kit.js?v=1';sc.onload=function(){window.KBV?res(window.KBV):rej(new Error('kit'));};sc.onerror=function(){VKIT=null;rej(new Error('Couldn’t reach Kabati. Check your internet and try again.'));};document.head.appendChild(sc);});return VKIT;}
function vidCant(why){if(ME.user)api('/api/videos/cant',{method:'POST',body:{why:why}}).catch(function(){});}
var VID_CANT_MSG='This phone can’t prepare videos. Add this piece with photos, or add it from a newer phone.';
function vidAddBtn(){return '<label for="svp" class="pill" style="cursor:pointer">🎥 A piece with a video (up to '+VID_MAX+' seconds)</label><input id="svp" type="file" accept="video/*" data-file="stockVideo" style="position:absolute;width:1px;height:1px;opacity:0">';}
function vidRead(file){
 if(!file||!S.addF)return;
 if(typeof VideoEncoder==='undefined'||typeof VideoDecoder==='undefined'){say(VID_CANT_MSG);vidCant('old');return;}
 var url=URL.createObjectURL(file);var v=document.createElement('video');v.muted=true;v.playsInline=true;v.preload='metadata';
 v.onerror=function(){URL.revokeObjectURL(url);say('That video couldn’t be opened. Try another one.');};
 v.onloadedmetadata=function(){var d=v.duration;if(!isFinite(d)||d<1){URL.revokeObjectURL(url);say('That video is too short. Try another one.');return;}
  var key='v'+Date.now();VURL[key]=url;VJOB[key]={file:file,blobs:{}};
  if(d>VID_MAX+0.5){S.addF.trim={key:key,full:d,start:0};render();setTimeout(function(){var el=document.getElementById('vtrim');if(el&&el.scrollIntoView)el.scrollIntoView({block:'center'});},60);return;}
  vidPiece(key,0,d);};
 v.src=url;
}
function vidPiece(key,start,end){var F=S.addF;if(!F)return;var k=newPiece();k.vid={key:key,start:start,end:end,dur:Math.round((end-start)*10)/10,keepIG:!S.noIGCopy,st:'prep',pct:0};F.list.push(k);F.trim=null;render();vidPrep(k);}
// Makes the copies one after another, showing how far it is on the piece's card.
function vidPrep(k){var J=VJOB[k.vid.key];if(!J)return;var kinds=k.vid.keepIG?['l','s','i']:['l','s'];var share={l:0.2,s:0.3,i:0.5};if(!k.vid.keepIG)share={l:0.4,s:0.6};
 var show=function(){var el=document.getElementById('vpc-'+k.vid.key);if(el)el.textContent='Preparing the video… '+Math.round(k.vid.pct*100)+'%';};
 J.ready=vidKit().then(function(K){return K.can().then(function(ok){if(!ok){var e=new Error(VID_CANT_MSG);e.code='old';throw e;}
   var done=0,chain=Promise.resolve();
   kinds.forEach(function(kind){chain=chain.then(function(){return K.make(J.file,k.vid.start,k.vid.end,kind,function(p){k.vid.pct=done+p*share[kind];show();});}).then(function(r){J.blobs[kind]=r.blob;done+=share[kind];k.vid.pct=done;k.vid[kind]=r.blob.size;show();});});
   return chain;});})
  .then(function(){k.vid.st='ready';k.vid.pct=1;render();return true;})
  .catch(function(e){var why=e&&e.code==='old'?'old':e&&e.code==='format'?'format':'failed';if(!(e&&/reach Kabati/.test(e.message||'')))vidCant(why);
   var F=S.addF;var gone=k.vid.key;k.vid=null;delete VJOB[gone];
   if(F&&F.list.indexOf(k)>=0&&!(k.imgs&&k.imgs.length))F.list.splice(F.list.indexOf(k),1);
   render();say(why==='old'?VID_CANT_MSG:why==='format'?'This phone can’t read that video. Try another one, or add this piece with photos.':(e&&/reach Kabati/.test(e.message||'')?e.message:'The video couldn’t be prepared. Try again, or add this piece with photos.'));return false;});
 return J.ready;}
function vidWantIg(k){var J=VJOB[k.vid.key];if(!J||!J.ready||J.wantIg)return;J.wantIg=true;var v=k.vid;
 J.ready=J.ready.then(function(ok){if(!ok||J.blobs.i||!k.vid)return ok;v.st='prep';v.pct=0;render();
  return vidKit().then(function(K){return K.make(J.file,v.start,v.end,'i',function(p){v.pct=p;var el=document.getElementById('vpc-'+v.key);if(el)el.textContent='Preparing the video… '+Math.round(p*100)+'%';});}).then(function(r){J.blobs.i=r.blob;v.i=r.blob.size;v.st='ready';render();return true;}).catch(function(){v.st='ready';v.keepIG=false;render();return true;});});}
// The "pick the 15 seconds" box, shown in the Photos step while a longer video is waiting.
function vidTrimBox(F){var T=F&&F.trim;if(!T||!VURL[T.key])return '';var max=Math.max(0,T.full-VID_MAX);
 return '<div id="vtrim" class="card stack" style="gap:10px;border:2px solid var(--ink)"><p style="margin:0;font-weight:700">Pick the '+VID_MAX+' seconds to keep</p><p class="small muted" style="margin:0;line-height:1.5">Your video is '+vdur(T.full)+'. Videos on Kabati are up to '+VID_MAX+' seconds. Slide to where it should start.</p>'
  +'<video id="tv" src="'+VURL[T.key]+'#t='+T.start+'" muted playsinline preload="auto" style="width:100%;max-height:46vh;border-radius:12px;background:#000"></video>'
  +'<input id="tvr" type="range" min="0" max="'+max.toFixed(1)+'" step="0.1" value="'+T.start+'" aria-label="Where the '+VID_MAX+' seconds start" style="width:100%">'
  +'<p id="tvl" class="small" style="margin:0;font-weight:700">'+vidSpan(T.start)+'</p>'
  +'<div class="row" style="gap:8px"><button class="pill sm" data-a="trimPlay">▶ Play these '+VID_MAX+' seconds</button></div>'
  +'<div class="row" style="gap:8px"><button class="pill dark" style="flex:1 1 150px;min-height:50px" data-a="trimUse">Keep these '+VID_MAX+' seconds</button><button class="pill" data-a="trimCancel">Cancel</button></div></div>';}
function vidSpan(t){return 'From '+vdur(t)+' to '+vdur(t+VID_MAX);}
// Under a video piece's photos: what's being made and how much data it takes.
function vidNote(k,n){var v=k.vid,kb=(v.l||0)+(v.s||0);var mb=function(b){return vfmt(b/1048576);};
 var h='<p class="tiny" style="margin:0;line-height:1.5">🎥 Video '+vdur(v.dur)+', no sound. '+(v.st==='ready'?'Ready: Kabati’s copies are '+mb(kb)+'.':'<span id="vpc-'+v.key+'">Preparing the video… '+Math.round((v.pct||0)*100)+'%</span>')+' <button class="link tiny" style="padding:0;font-weight:400" data-a="vidRemove" data-v="'+n+'">Remove video</button></p>';
 h+='<div class="stack" style="gap:6px;border-top:1px solid var(--line);padding-top:8px"><p class="tiny muted" style="margin:0;line-height:1.5">'+(v.keepIG?'Kabati also keeps an Instagram-size copy'+(v.i?' ('+mb(v.i)+')':'')+' for 1 month, so you can post it to Instagram without the original. After that it’s deleted.':'Only Kabati’s viewing copies are uploaded. To post this to Instagram, you’ll use the video on your phone.')+'</p>'
  +'<button class="link tiny" style="padding:0;align-self:flex-start;font-weight:400" data-a="noIGCopy" aria-pressed="'+!v.keepIG+'">'+(v.keepIG?'Save data: don’t upload Instagram copies':'Upload Instagram copies again')+'</button></div>';
 return h;}
// Called while saving a piece: uploads the copies and answers with the video's name (or '' if there's none).
function vidUpload(k){var v=k.vid,J=v&&VJOB[v.key];if(!J||!J.ready)return Promise.resolve('');
 var put=function(kind,of){return api('/api/videos?k='+kind+(of?'&of='+encodeURIComponent(of):''),{method:'POST',headers:{'content-type':'video/mp4'},body:J.blobs[kind]});};
 return J.ready.then(function(ok){if(!ok||!J.blobs.l||!J.blobs.s)return '';
  return put('l').then(function(d){return put('s',d.b).then(function(){return J.blobs.i&&v.keepIG?put('i',d.b).catch(function(){}):null;}).then(function(){return d.b;});});})
  .then(function(b){try{URL.revokeObjectURL(VURL[v.key]);}catch(e){}delete VURL[v.key];delete VJOB[v.key];return b;});}

// ---------- seller: add, change or remove the video on a piece that's already listed (Liz 21A, 5 Dec 2026) ----------
var VE={sid:null,trim:null,k:null,st:''};
function vidEditLink(k){var v=k.vid,id='sve-'+k.sid,inp='<input id="'+id+'" type="file" accept="video/*" data-vedit="'+k.sid+'" style="position:absolute;width:1px;height:1px;opacity:0">';
 if(VE.sid===k.sid)return '';
 if(v&&v.b)return '<p class="tiny" style="margin:4px 0 0">🎥 '+vdur(v.dur)+' video · <label for="'+id+'" class="link tiny" style="cursor:pointer;padding:0">Change</label> · <button class="link tiny" style="padding:0" data-a="veRemove" data-v="'+k.sid+'">Remove</button>'+inp+'</p>';
 return '<p class="tiny" style="margin:4px 0 0"><label for="'+id+'" class="link tiny" style="cursor:pointer;padding:0">🎥 Add a video</label>'+inp+'</p>';}
function vidEditBox(k){if(VE.sid!==k.sid)return '';
 if(VE.trim)return '<div style="margin-top:-4px">'+vidTrimBox(VE)+'</div>';
 var v=VE.k&&VE.k.vid;if(!v)return '';
 return '<div class="card stack" style="gap:6px;margin-top:-4px"><p class="small" style="margin:0">🎥 '+vdur(v.dur)+' video for “'+esc(k.name)+'”, no sound.</p><p class="tiny" style="margin:0">'+(VE.st==='up'?'Uploading the video…':'<span id="vpc-'+v.key+'">Preparing the video… '+Math.round((v.pct||0)*100)+'%</span>')+'</p>'+(VE.st==='up'?'':'<button class="link tiny" style="padding:0;align-self:flex-start" data-a="veCancel">Cancel</button>')+'</div>';}
function veRead(sid,file){var k=S.stock.filter(function(x){return x.sid===sid;})[0];if(!k||!file)return;
 if(typeof VideoEncoder==='undefined'||typeof VideoDecoder==='undefined'){say(VID_CANT_MSG);vidCant('old');return;}
 var url=URL.createObjectURL(file),el=document.createElement('video');el.muted=true;el.playsInline=true;el.preload='metadata';
 el.onerror=function(){URL.revokeObjectURL(url);say('That video couldn’t be opened. Try another one.');};
 el.onloadedmetadata=function(){var d=el.duration;if(!isFinite(d)||d<1){URL.revokeObjectURL(url);say('That video is too short. Try another one.');return;}
  var key='v'+Date.now();VURL[key]=url;VJOB[key]={file:file,blobs:{}};
  if(d>VID_MAX+0.5){VE={sid:sid,trim:{key:key,full:d,start:0},k:null,st:''};render();setTimeout(function(){var t=document.getElementById('vtrim');if(t&&t.scrollIntoView)t.scrollIntoView({block:'center'});},60);return;}
  veStart(sid,key,0,d);};
 el.src=url;}
function veStart(sid,key,start,end){var k=S.stock.filter(function(x){return x.sid===sid;})[0];if(!k)return;
 VE={sid:sid,trim:null,st:'prep',k:{vid:{key:key,start:start,end:end,dur:Math.round((end-start)*10)/10,keepIG:!S.noIGCopy,st:'prep',pct:0}}};render();
 var P=VE.k;vidPrep(P).then(function(ok){if(VE.k!==P)return;if(!ok){VE={sid:null};render();return;}VE.st='up';render();
  return vidUpload(P).then(function(b){if(!b)throw new Error('The video didn’t upload. Check your internet and try again.');return api('/api/items/'+k.id,{method:'PATCH',body:{video:b}});})
   .then(function(d){k.vid=d.item&&d.item.vid||null;VE={sid:null};render();say(k.vid?'Video added to “'+k.name+'”.':'Saved.');})
   .catch(function(e){VE={sid:null};render();say(e.message);});});}

// ---------- seller: post the video on Instagram ----------
function vidIgLine(k){var v=k&&k.vid;if(!v||!v.b)return '';var ig=v.i>0;var mb=vfmt((ig?v.i:v.s)/1048576);
 return '<div class="stack" style="gap:6px;border-top:1px solid var(--line);margin-top:12px;padding-top:12px"><p class="small" style="margin:0;line-height:1.6">🎥 This piece has a '+vdur(v.dur)+' video. Tap <strong>Save video</strong> ('+mb+'), then post it as a Reel and paste the caption. The video has no sound, so <strong>add your music in Instagram before you post</strong>.'+(ig?' Kabati keeps this Instagram copy until '+vidDay(v.igUntil)+'.':' The Instagram copy is gone, so this is Kabati’s sharp copy: a little softer on Instagram.')+'</p><button class="pill" style="align-self:flex-start" data-a="vidIgSave">Save video</button></div>';}
function vidDay(ms){var d=new Date(ms);return d.getDate()+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()];}

// ---------- buyers: play ----------
function vidQ(){var q='';try{q=localStorage.getItem('kb_vq')||'';}catch(e){}return q==='light'||q==='sharp'?q:'auto';}
function vidKind(){var q=vidQ();if(q==='light')return 'l';if(q==='sharp')return 's';var c=navigator.connection;if(c&&(c.saveData||/(^|-)(2g|3g)$/.test(c.effectiveType||'')))return 'l';return VSLOW?'l':'s';}
function vidFile(v,kind){return VBASE+v.b+'-'+kind+'.mp4';}
function vidBtn(i){var v=i.vid;if(!v||!v.b)return '';var kind=vidKind();var st='position:absolute;top:44px;right:10px;z-index:3;border:none;background:rgba(26,20,16,.85);color:#fff;border-radius:999px;padding:8px 12px;font-weight:700;font-size:13px';
 if(VP.busy&&VP.id===i.id)return '<span id="vpb" role="status" style="'+st+'">Loading… '+VP.pct+'%</span>';
 return '<button data-a="playVid" aria-label="'+(VP.done===i.id?'Replay':'Play')+' the video, '+Math.round(v.dur)+' seconds" style="'+st+'">'+(VP.done===i.id?'↻ Replay · '+vdur(v.dur):'▶ '+vdur(v.dur)+' · '+vfmt((kind==='l'?v.l:v.s)/1048576))+'</button>';}
function vidTag(i){return '<video id="pv" src="'+VP.url+'" controls autoplay muted playsinline controlslist="nodownload noplaybackrate noremoteplayback" disablepictureinpicture style="position:absolute;inset:0;width:100%;height:100%;object-fit:contain;background:#000;z-index:2"></video>';}
// Gets a video for playing: from the phone's saved copies if it's there, otherwise downloads it (showing how far),
// then keeps it. Newest 30 are kept.
function vidGet(url,bytes,onPct){
 var store=window.caches?caches.open('kb-vid').catch(function(){return null;}):Promise.resolve(null);
 return store.then(function(c){return (c?c.match(url):Promise.resolve(null)).then(function(hit){
  if(hit)return hit.blob();
  var t0=Date.now();
  return fetch(url,{mode:'cors',credentials:'omit'}).then(function(r){if(!r.ok)throw new Error('video '+r.status);
   var total=Number(r.headers.get('content-length'))||bytes||0;if(!r.body||!r.body.getReader)return r.blob();
   var rd=r.body.getReader(),parts=[],got=0;var step=function(){return rd.read().then(function(x){if(x.done)return new Blob(parts,{type:'video/mp4'});parts.push(x.value);got+=x.value.length;if(total)onPct(Math.min(99,Math.round(got/total*100)));return step();});};return step();
  }).then(function(blob){var ms=Math.max(1,Date.now()-t0),mbps=blob.size*8/ms/1000;
   if(blob.size>300000){if(mbps<1.2){VSLOW=true;try{localStorage.setItem('kb_vslow',String(Date.now()));}catch(e){}}else if(mbps>3&&VSLOW){VSLOW=false;try{localStorage.removeItem('kb_vslow');}catch(e){}}}
   if(c){c.put(url,new Response(blob,{headers:{'content-type':'video/mp4'}})).then(function(){return c.keys();}).then(function(ks){var extra=ks.length-30;for(var j=0;j<extra;j++)c.delete(ks[j]);}).catch(function(){});}
   return blob;});});});}
function vidStop(){if(VP.url&&/^blob:/.test(VP.url)){try{URL.revokeObjectURL(VP.url);}catch(e){}}VP.url='';VP.busy=false;}
function vidPlay(){var i=cur();if(!i||!i.vid||!i.vid.b||(VP.busy&&VP.id===i.id))return;var v=i.vid,kind=vidKind(),url=vidFile(v,kind);
 vidStop();VP={id:i.id,url:'',busy:true,pct:0,done:null,k:kind};S.playing=null;render();
 var bytes=kind==='l'?v.l:v.s,onP=function(p){VP.pct=p;var el=document.getElementById('vpb');if(el)el.textContent='Loading… '+p+'%';};
 // If the videos address can't be reached, the same file comes through Kabati's own server.
 vidGet(url,bytes,onP).catch(function(e){if(VBASE.charAt(0)==='/'||navigator.onLine===false)throw e;return vidGet('/videos/'+v.b+'-'+kind+'.mp4',bytes,onP);})
  .then(function(blob){if(VP.id!==i.id||!VP.busy)return;var c=cur();if(!c||c.id!==i.id){VP.busy=false;return;}VP.url=URL.createObjectURL(blob);VP.busy=false;S.playing=i.id;render();})
  .catch(function(){if(VP.id!==i.id)return;VP.busy=false;VP.id=null;render();say(navigator.onLine===false?'No internet connection. Check it and try again.':'The video couldn’t load. Check your internet and try again.');});}
// ⋯ menu: Video quality.
function vidQualityRow(){var q=vidQ();var b=function(v,t){return '<button class="pill sm'+(q===v?' dark':'')+'" data-a="vidQ" data-v="'+v+'" aria-pressed="'+(q===v)+'">'+t+'</button>';};
 return '<div style="margin:0 0 14px"><p class="small" style="margin:0 0 6px;font-weight:700">Video quality</p><div class="row" style="gap:6px">'+b('auto','Automatic')+b('light','Data saver')+b('sharp','Always sharp')+'</div><p class="tiny muted" style="margin:6px 0 0;line-height:1.5">'+(q==='light'?'Videos play in the lighter copy: about half the data.':q==='sharp'?'Videos always play in the sharper copy.':'Lighter on slow connections, sharper on good ones.')+' Videos only play when you tap them.</p></div>';}

// ---------- Admin → Errors: how often a phone couldn't prepare a video ----------
var VADM={d:null,busy:false};
function vidAdminLoad(){if(VADM.busy)return;VADM.busy=true;api('/api/admin/videos').then(function(d){VADM.d=d;VADM.busy=false;render();}).catch(function(){VADM.busy=false;VADM.d={cant:{n:0,people:0,phones:{}},videos:0,bytes:0};render();});}
function vidAdminCard(){if(!VADM.d){vidAdminLoad();return '';}var d=VADM.d,c=d.cant;var ph=Object.keys(c.phones||{}).sort(function(a,b){return c.phones[b]-c.phones[a];});
 return '<div class="card stack" style="gap:6px"><p class="small" style="margin:0;font-weight:700">🎥 Videos</p><p class="small" style="margin:0;line-height:1.5">'+d.videos+(d.videos===1?' video':' videos')+' on Kabati · '+vfmt(d.bytes/1048576)+' stored.</p>'
  +'<p class="small" style="margin:0;line-height:1.5">'+(c.n?'A phone couldn’t prepare a video <strong>'+c.n+(c.n===1?' time':' times')+'</strong> ('+c.people+(c.people===1?' seller':' sellers')+')'+(c.last?', last on '+vidDay(c.last):'')+'.':'✓ No phone has failed to prepare a video yet.')+'</p>'
  +(ph.length?'<ul class="tiny muted" style="margin:0;padding-left:18px;line-height:1.6">'+ph.slice(0,8).map(function(p){return '<li>'+esc(p)+' × '+c.phones[p]+'</li>';}).join('')+'</ul>':'')+'</div>';}

function installVideo(){if(!REAL)return;
 readStockVideo=function(kind,file){vidRead(file);};
 // a longer video's slider
 document.addEventListener('input',function(e){var TT=(S.addF&&S.addF.trim)||VE.trim;if(e.target&&e.target.id==='tvr'&&TT){var t=Number(e.target.value);TT.start=t;var tv=document.getElementById('tv');if(tv){try{tv.pause();tv.currentTime=t;}catch(err){}}var l=document.getElementById('tvl');if(l)l.textContent=vidSpan(t);}});
 document.addEventListener('timeupdate',function(e){var el=e.target;var TT=(S.addF&&S.addF.trim)||VE.trim;if(el&&el.id==='tv'&&TT&&el.currentTime>=TT.start+VID_MAX){el.pause();}},true);
 // the buyer's video ends: back to the photo, with Replay
 document.addEventListener('ended',function(e){if(e.target&&e.target.id==='pv'&&REAL){var id=S.playing;try{if(document.fullscreenElement&&document.exitFullscreen)document.exitFullscreen();else if(e.target.webkitDisplayingFullscreen&&e.target.webkitExitFullscreen)e.target.webkitExitFullscreen();}catch(err){}vidStop();S.playing=null;VP.done=id;render();}},true);
 A.trimPlay=function(){var tv=document.getElementById('tv'),T=(S.addF&&S.addF.trim)||VE.trim;if(!tv||!T)return;try{tv.currentTime=T.start;var p=tv.play();if(p&&p.catch)p.catch(function(){});}catch(e){}};
 A.trimUse=function(){if(VE.trim){var T2=VE.trim;veStart(VE.sid,T2.key,T2.start,Math.min(T2.full,T2.start+VID_MAX));return;}var T=S.addF&&S.addF.trim;if(!T)return;if(S.addF.list.length>=12){say('That’s 12 pieces. Save these first, then add more.');return;}vidPiece(T.key,T.start,Math.min(T.full,T.start+VID_MAX));};
 A.trimCancel=function(){if(VE.trim){try{URL.revokeObjectURL(VURL[VE.trim.key]);}catch(e){}delete VURL[VE.trim.key];delete VJOB[VE.trim.key];VE={sid:null};render();return;}var T=S.addF&&S.addF.trim;if(T){try{URL.revokeObjectURL(VURL[T.key]);}catch(e){}delete VURL[T.key];delete VJOB[T.key];S.addF.trim=null;}render();};
 A.vidRemove=function(v){var k=S.addF&&S.addF.list[Number(v)];if(!k||!k.vid)return;var key=k.vid.key;k.vid=null;try{URL.revokeObjectURL(VURL[key]);}catch(e){}delete VURL[key];delete VJOB[key];if(!(k.imgs&&k.imgs.length))S.addF.list.splice(Number(v),1);S.addF.stillFor=null;render();say('Video removed.');};
 // A still from the video becomes a full-size photo (the test version kept only a small one).
 A.stillUse=function(v){var sv=document.getElementById('sv');var k=S.addF.list[Number(v)];if(!sv||!k)return;if(k.imgs.length>=10){say('That piece already has 10 photos.');return;}var fr;try{fr=grabFrame(sv);}catch(e){}if(!fr){say('Couldn’t take that still. Try another moment.');return;}
  var done=function(){k.imgs.push(fr.src);k.darks.push(fr.dark);setCover(k);S.addF.stillFor=null;render();say(fr.dark?'Still added, but it looks dark. Try a brighter moment if you can.':'Still added.');};
  try{var sc=Math.min(1,1600/Math.max(sv.videoWidth||1,sv.videoHeight||1));var cv=document.createElement('canvas');cv.width=Math.round(sv.videoWidth*sc);cv.height=Math.round(sv.videoHeight*sc);cv.getContext('2d').drawImage(sv,0,0,cv.width,cv.height);cv.toBlob(function(b){if(b)FULL[fr.src]=b;done();},'image/jpeg',0.85);}catch(e){done();}};
 // A video piece needs a photo before the next step (the real app's next step is the crop).
 var _addStep=A.addStep;A.addStep=function(v){if(v==='crop'||v==='details'){var miss=S.addF.list.map(function(k,n){return (k.vid&&(!k.imgs||!k.imgs.length))?n+1:0;}).filter(Boolean);if(miss.length){say('Piece '+miss.join(' and ')+(miss.length>1?' need':' needs')+' at least one photo. Add one, or pick a still from the video.');return;}if(S.addF.trim){say('Pick the '+VID_MAX+' seconds to keep first, or tap Cancel on the video.');return;}}return _addStep(v);};
 // Turning Instagram copies back on makes the copy for videos that were prepared without one.
 var _noIG=A.noIGCopy;A.noIGCopy=function(){_noIG();(S.addF?S.addF.list:[]).forEach(function(k){if(k.vid&&k.vid.keepIG)vidWantIg(k);});};
 A.playVid=function(){vidPlay();};
 A.veCancel=function(){var P=VE.k;if(P&&P.vid){try{URL.revokeObjectURL(VURL[P.vid.key]);}catch(e){}delete VJOB[P.vid.key];}VE={sid:null};render();};
 A.veRemove=function(v){var k=S.stock.filter(function(x){return x.sid===v;})[0];if(!k||!k.vid)return;if(!(VE.rm===v&&Date.now()-VE.rmAt<8000)){VE.rm=v;VE.rmAt=Date.now();say('Tap Remove again to delete this video.');return;}VE.rm=null;
  api('/api/items/'+k.id,{method:'PATCH',body:{video:null}}).then(function(){k.vid=null;render();say('Video removed.');}).catch(function(e){say(e.message);});};
 document.addEventListener('change',function(e){var t=e.target;if(t&&t.getAttribute&&t.getAttribute('data-vedit')){var f=t.files&&t.files[0];var sid=t.getAttribute('data-vedit');t.value='';veRead(sid,f);}});
 A.vidQ=function(v){try{if(v==='auto')localStorage.removeItem('kb_vq');else localStorage.setItem('kb_vq',v);}catch(e){}render();};
 A.vidIgSave=function(){var P=IGPREP;var k=P&&S.stock.filter(function(x){return x.sid===P.sid;})[0];var v=k&&k.vid;if(!v||!v.b)return;try{navigator.clipboard.writeText(P.cap).catch(function(){});}catch(e){}
  say('Getting the video…');fetch(vidFile(v,v.i>0?'i':'s'),{mode:'cors',credentials:'omit'}).then(function(r){if(!r.ok)throw new Error('x');return r.blob();}).then(function(b){var f=new File([b],(k.code||'kabati')+'-video.mp4',{type:'video/mp4'});
   if(navigator.canShare&&navigator.canShare({files:[f]})){navigator.share({files:[f]}).then(function(){say('Caption copied. Paste it when you post.');}).catch(function(){});}
   else{var a=document.createElement('a');a.href=URL.createObjectURL(f);a.download=f.name;document.body.appendChild(a);a.click();a.remove();say('Video saved and caption copied.');}
  }).catch(function(){say('Couldn’t get the video. Check your connection.');});};
 // Any redraw while a video plays would start it again from 0: carry on from where it was instead.
 var _render=render;render=function(){var old=document.getElementById('pv'),t=old&&!old.ended?old.currentTime:0,src=old&&old.getAttribute('src');var r=_render.apply(this,arguments);if(t>0.3){var nv=document.getElementById('pv');if(nv&&nv!==old&&nv.getAttribute('src')===src){try{nv.currentTime=t;}catch(e){}}}
  if(S.playing==null&&VP.url&&!VP.busy)vidStop();return r;};
}
