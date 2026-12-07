// ---- Stage 8a: Looking For (6 Dec 2026). See src/looking.js and tools/data/styles.json (made by tools/build_styles.py).
// 1. Types and details: the seller picks Women/Men, a type from the drawings, then optional detail rows
//    (on upload, and from Stock → "+ Add style"). Saved on the piece as g, type, det.
// 2. Buyers' Looking For posts (free, up to 5, editable): who it's for, type, details, sizes, top price, note, photo.
//    Each post has its own ranked list; very close matches come as alerts.
// LFD (the lists and drawings) and the big screens are moved into app-more.js by post_build.mjs.
var LFD=LFDATA_HERE;
var LF={tab:'',addP:null,st:null,posts:null,max:5,people:[],busy:false,err:false,form:null,view:null};
var LF_NOSIZE=['hat','bag','belt'],LF_SHOE=[35,36,37,38,39,40,41,42,43,44,45,46,47],LF_PRICES=[500,1000,1500,2000,3000,5000];
var LF_ONE={dress:'dress',top:'top',shirt:'shirt',knit:'knitwear',skirt:'skirt',shorts:'shorts',trousers:'trousers',jeans:'jeans',jumpsuit:'jumpsuit',twopiece:'two-piece',jacket:'jacket',suit:'suit',active:'activewear',swim:'swimwear',shoes:'shoes',local:'local wear',sleep:'sleepwear',hat:'hat',bag:'bag',belt:'belt or scarf'};
var LF_EXTRA=[['pattern','Pattern'],['fabric','Fabric'],['stretch','Stretch'],['colour','Colour']];
// Shoe sizes are saved as EU; the UK size is shown beside it (about: makes differ a little).
var LF_UK={35:'2.5',36:'3.5',37:'4',38:'5',39:'6',40:'6.5',41:'7.5',42:'8',43:'9',44:'9.5',45:'10.5',46:'11',47:'12'};
function lfShoe(z,long){return LF_UK[z]?(long?'EU '+z+' · UK '+LF_UK[z]:z+' · UK '+LF_UK[z]):String(z);}
function lfOk(){if(LFD)return true;kbMore(0);return false;}
function lfG(g){return g==='m'?'m':'w';}
function lfTypes(g){return LFD?LFD.types[lfG(g)]:[];}
function lfType(g,t){return lfTypes(g).filter(function(x){return x[0]===t;})[0];}
function lfRows(g,t){return (LFD&&LFD.rows[lfG(g)][t])||[];}
function lfNoSize(k){return LF_NOSIZE.indexOf(k.type)>-1;}
function lfCat(t){if(t==='dress')return 'dress';if(['skirt','shorts','trousers','jeans'].indexOf(t)>-1)return 'bottom';if(t==='jacket'||t==='suit')return 'outer';if(t==='shoes')return 'shoes';if(t==='bag')return 'bag';if(t==='hat'||t==='belt')return 'acc';if(['top','shirt','knit'].indexOf(t)>-1)return 'top';return 'other';}
function lfLastG(){var g='';try{g=localStorage.getItem('kb_lfg')||'';}catch(e){}return g==='m'?'m':'w';}
function lfCopy(o){return JSON.parse(JSON.stringify(o||{}));}
function lfSvg(id,w){var d=LFD&&LFD.draw[id];if(!d)return '';return '<svg width="'+w+'" height="'+Math.round(w*d[0]/100)+'" viewBox="0 0 100 '+d[0]+'" fill="none" stroke="#1A1410" stroke-width="2" stroke-linejoin="round" aria-hidden="true">'+d[1]+'</svg>';}
function lfList(v){return v==null||v===''?[]:(Array.isArray(v)?v:[v]);}
function lfHas(det,row,opt){return lfList(det&&det[row]).indexOf(opt)>-1;}
// Tap a tile: sellers pick one per row (colour: up to 3); buyers tick as many as they like.
function lfTog(det,row,opt,multi){var cur=lfList(det[row]).slice();var at=cur.indexOf(opt);
 if(at>-1)cur.splice(at,1);else if(multi||row==='colour'){if(!multi&&cur.length>=3){say('Up to 3 colours. Choose Multi for more.');return;}cur.push(opt);}else cur=[opt];
 if(!cur.length)delete det[row];else det[row]=(multi||row==='colour')?cur:cur[0];}
function lfOpts(g,t,row){var r=lfRows(g,t).filter(function(x){return x[0]===row;})[0];if(r)return r[2];return (LFD&&LFD[row])||[];}
function lfLabel(g,t,row,opt){var o=lfOpts(g,t,row).filter(function(x){return x[0]===opt;})[0];return o?o[1]:'';}
// "Flared · High" for a piece; "Leg: flared or skinny · Rise: high" for a post.
function lfDetText(g,t,det,post){if(!LFD||!det)return '';var rows=lfRows(g,t).map(function(r){return [r[0],r[1]];}).concat(LF_EXTRA);
 return rows.map(function(r){var L=lfList(det[r[0]]).map(function(o){return lfLabel(g,t,r[0],o);}).filter(Boolean);if(!L.length)return '';return post?r[1]+': '+L.join(' or ').toLowerCase():L.join(', ');}).filter(Boolean).join(' · ');}
// A name to suggest for a new piece: "Flared jeans", "Skater dress", "Cardigan".
function lfName(k){var one=LF_ONE[k.type]||'piece';var r=lfRows(k.g,k.type)[0];var o=r&&k.det&&k.det[r[0]]?lfLabel(k.g,k.type,r[0],k.det[r[0]]):'';
 if(!o)return one.charAt(0).toUpperCase()+one.slice(1);if(k.type==='belt')return o+(/^belt_/.test(k.det[r[0]])&&!/belt/i.test(o)?' belt':'');
 return ['style','kind'].indexOf(r[0])>-1&&k.type!=='shirt'&&k.type!=='shorts'?o:o+' '+one;}
function lfTile(on,label,draw,a,v,hint){return '<button class="lft'+(on?' on':'')+'" aria-pressed="'+on+'" data-a="'+a+'" data-v="'+esc(v)+'">'+lfSvg(draw,50)+'<span>'+esc(label)+(on?' ✓':'')+'</span>'+(hint?'<span class="tiny muted" style="font-weight:400">'+esc(hint)+'</span>':'')+'</button>';}
function lfRowHead(label,det,row,multi,must){var n=lfList(det[row]).length;var on=must&&must.indexOf(row)>-1;
 return '<div class="row" style="justify-content:space-between;align-items:center;flex-wrap:nowrap;margin:14px 0 6px"><span class="lbl" style="margin:0">'+esc(label)+'</span>'+(multi?(n?'<button class="pill sm'+(on?' on':'')+'" style="min-height:30px;padding:2px 10px;font-size:12px" aria-pressed="'+on+'" data-a="lfFMust" data-v="'+row+'">'+(on?'Must have ✓':'Must have?')+'</button>':'<span class="tiny muted">Any</span>'):'')+'</div>';}
// The rows of drawings for one type, then More details (pattern, fabric, stretch, colour).
function lfDetBody(g,t,det,multi,a,must,more){
 var h=lfRows(g,t).map(function(r){return lfRowHead(r[1],det,r[0],multi,must)+'<div class="lfg">'+r[2].map(function(o){return lfTile(lfHas(det,r[0],o[0]),o[1],o[2],a,r[0]+'|'+o[0],o[3]);}).join('')+'</div>';}).join('');
 var nx=LF_EXTRA.filter(function(r){return lfList(det[r[0]]).length;}).length;
 h+='<button class="pill sm" style="width:100%;margin-top:16px;justify-content:space-between" aria-expanded="'+!!more+'" data-a="'+a+'More"><span>More details (optional)'+(nx?' · '+nx+' picked':'')+'</span><span>'+(more?'▴':'▾')+'</span></button>';
 if(!more)return h;
 h+=lfRowHead('Pattern',det,'pattern',multi,must)+'<div class="row" style="gap:8px">'+LFD.pattern.map(function(p){var on=lfHas(det,'pattern',p[0]);return '<button class="lfsw'+(on?' on':'')+'" aria-pressed="'+on+'" data-a="'+a+'" data-v="pattern|'+p[0]+'"><svg width="48" height="48" viewBox="0 0 76 76" aria-hidden="true">'+p[2]+'</svg><span>'+esc(p[1])+(on?' ✓':'')+'</span></button>';}).join('')+'</div>';
 h+=lfRowHead('Fabric',det,'fabric',multi,must)+'<div class="row" style="gap:4px">'+LFD.fabric.filter(function(f){return !multi||f[0]!=='not_sure';}).map(function(f){return chip(lfHas(det,'fabric',f[0]),f[1],a,'fabric|'+f[0]);}).join('')+'</div>';
 h+=lfRowHead('Stretch',det,'stretch',multi,must)+'<div class="row" style="gap:4px">'+LFD.stretch.map(function(f){return chip(lfHas(det,'stretch',f[0]),f[1],a,'stretch|'+f[0]);}).join('')+'</div>';
 h+=lfRowHead('Colour',det,'colour',multi,must)+'<div class="row" style="gap:6px">'+LFD.colour.map(function(c){var on=lfHas(det,'colour',c[0]);return '<button class="lfsw'+(on?' on':'')+'" aria-pressed="'+on+'" data-a="'+a+'" data-v="colour|'+c[0]+'"><span class="dot" style="background:'+c[2]+'"></span><span>'+esc(c[1])+(on?' ✓':'')+'</span></button>';}).join('')+'</div>';
 return h;}

/* ---------- sellers: the type and details of a piece ---------- */
// LF.st = {mode:'add'|'stock', sid, g, type, det, more}: a working copy, written back on Done.
function lfStyleSheet(){lfH();if(!LFD)return '<p class="small muted" style="margin:20px 0">Loading…</p>';var T=LF.st;if(!T)return '';
 if(S.sheet==='lfType')return '<p class="h2" style="margin:0 44px 4px 0">What is it?</p><div class="row" style="gap:6px;margin:10px 0 12px">'+chip(T.g==='w','Women','lfSG','w')+chip(T.g==='m','Men','lfSG','m')+'</div><div class="lfg">'+lfTypes(T.g).map(function(t){return lfTile(T.type===t[0],t[1],t[2],'lfST',t[0]);}).join('')+'</div>';
 var ty=lfType(T.g,T.type);if(!ty)return '';
 return '<p class="h2" style="margin:0 44px 4px 0">'+esc(ty[1])+'</p><p class="small muted" style="margin:0;line-height:1.5">Tap what fits this piece. Skip any row you’re not sure of. Buyers looking for these details see it first.</p>'+lfDetBody(T.g,T.type,T.det,false,'lfSD',null,T.more)
  +'<div class="row" style="gap:8px;margin-top:16px;flex-wrap:nowrap"><button class="pill" data-a="lfSBack">‹ Type</button><button class="pill dark" style="flex:1" data-a="lfSDone">Done</button></div>';}
// In the add-a-piece form: Women / Men / Home, then the picked type with its details.
function lfAddBlock(k){lfH();var home=k.cat==='home';var g=k.g||lfLastG();
 var h='<div><span class="lbl">What is it?</span><div class="row" style="gap:4px">'+chip(!home&&g==='w','Women','lfAG','w')+chip(!home&&g==='m','Men','lfAG','m')+chip(home,'Home','addCat','home')+'</div>';
 if(!home){var ty=k.type&&lfType(k.g,k.type);
  if(ty)h+='<button class="lfpick" data-a="lfAOpen" data-v="det">'+lfSvg(ty[2],30)+'<span style="flex:1;min-width:0"><strong class="small" style="display:block">'+esc(ty[1])+'</strong><span class="tiny muted" style="display:block">'+esc(lfDetText(k.g,k.type,k.det)||'Add details, so buyers find it faster')+'</span></span><span class="tiny" style="font-weight:700;flex-shrink:0">Change ›</span></button>';
  else h+='<button class="pill" style="width:100%;margin-top:8px" data-a="lfAOpen" data-v="type">Choose the type ›</button>';}
 return h+'</div>';}
function lfSizeRow(k){if(k.cat==='home'||lfNoSize(k))return '';var shoe=k.type==='shoes';var L=shoe?LF_SHOE:SSIZES.concat(['XXL']);
 return '<div><span class="lbl">'+(shoe?'Shoe size (EU · UK)':'Size')+'</span><div class="row" style="gap:4px">'+L.map(function(z){return chip(k.size===z,shoe?lfShoe(z):String(z),'addSize',z);}).join('')+'</div></div>';}
// In Stock, under a live piece.
function lfStockLink(k){lfH();if(!REAL||!k.rid||k.cat==='home'||k.cat==='pillow')return '';var ty=k.type&&lfType(k.g,k.type);var t=ty?lfDetText(k.g,k.type,k.det):'';
 return '<button class="link tiny" style="display:block;padding:4px 0 0;font-weight:'+(ty&&t?400:700)+'" data-a="lfKOpen" data-v="'+k.sid+'">'+(ty?esc(ty[1]+(t?' · '+t:''))+' · '+(t?'Change':'+ Add style'):'+ Add style')+'</button>';}

/* ---------- buyers: Looking For ---------- */
function lfLoad(){if(LF.busy||!ME.user)return;LF.busy=true;LF.err=false;
 api('/api/wants').then(function(d){LF.busy=false;LF.posts=d.list||[];LF.max=d.max||5;LF.people=d.people||[];fqAdd(d);render();}).catch(function(){LF.busy=false;LF.err=true;LF.posts=LF.posts||[];render();});}
function lfThumb(x,w){return '<span style="position:relative;display:block;width:'+w+'px;height:'+Math.round(w*1.25)+'px;border-radius:8px;overflow:hidden;background:'+(x.tone||'#D8CDBE')+';flex-shrink:0">'+picOf(x)+'</span>';}
function lfSizesText(p){if(!p.sizes||!p.sizes.length)return '';return p.type==='shoes'?'Shoe size '+p.sizes.map(function(z){return lfShoe(z,true);}).join(' or '):'Size '+p.sizes.join(' or ');}
function lfPostLine(p){return [lfSizesText(p),p.max?'up to KSh '+fmt(p.max):'any price',p.who?'for '+p.who:''].filter(Boolean).join(' · ');}
function lfPostCard(p){var ty=lfType(p.g,p.type)||['','Piece',0];var wish=lfDetText(p.g,p.type,p.det,true);
 var h='<article class="card stack" style="gap:10px"><div class="row" style="flex-wrap:nowrap;align-items:flex-start;gap:12px"><span style="flex-shrink:0;background:var(--sand);border-radius:12px;padding:6px 8px;display:block">'+lfSvg(ty[2],40)+'</span><div style="flex:1;min-width:0"><p class="serif" style="margin:0;font-weight:800;font-size:18px">'+esc(ty[1])+' <span class="tiny muted" style="font-family:inherit;font-weight:400">· '+(p.g==='m'?'Men':'Women')+'</span></p>'+(wish?'<p class="small" style="margin:2px 0 0;line-height:1.5">'+esc(wish)+'</p>':'')+'<p class="tiny muted" style="margin:3px 0 0">'+esc(lfPostLine(p))+'</p>'+(p.note?'<p class="tiny muted" style="margin:3px 0 0;font-style:italic">“'+esc(p.note)+'”</p>':'')+'</div>'+(p.photo?'<img src="'+esc(p.photo)+'?v=m" alt="Your photo" style="width:44px;height:55px;object-fit:cover;border-radius:8px;flex-shrink:0">':'')+'</div>';
 if(p.ended)return h+'<p class="small" style="margin:0;background:var(--mustard);border-radius:10px;padding:8px 10px;line-height:1.5"><strong>Still looking?</strong> Posts last 30 days. This one has ended.</p><div class="row" style="gap:8px"><button class="pill sm dark" style="flex:1" data-a="lfRenew" data-v="'+p.id+'">Yes, keep looking</button><button class="pill sm" style="flex:1" data-a="lfFound" data-v="'+p.id+'">Found it</button></div></article>';
 var tops=(p.top||[]).map(function(id){return byId(id);}).filter(Boolean);
 if(p.n)h+='<button data-a="lfOpen" data-v="'+p.id+'" style="display:flex;width:100%;align-items:center;gap:8px;text-align:left;border:none;background:var(--sand);border-radius:12px;padding:8px 10px;color:var(--ink)">'+tops.map(function(x){return lfThumb(x,34);}).join('')+'<span class="small" style="flex:1;min-width:0"><strong>'+p.n+(p.n===1?' piece fits':' pieces fit')+'</strong>'+(p.close?'<span style="display:block" class="tiny">'+p.close+' very close</span>':'')+'</span><span style="font-weight:700">See ›</span></button>';
 else h+='<p class="small muted" style="margin:0;line-height:1.5">Nothing fits yet. We check every new piece and tell you when one does.</p>';
 return h+'<div class="row" style="gap:14px"><button class="link tiny" data-a="lfEdit" data-v="'+p.id+'">Change</button><button class="link tiny" style="font-weight:400" data-a="lfFound" data-v="'+p.id+'">Found it</button><button class="link tiny" style="font-weight:400" data-a="lfDel" data-v="'+p.id+'">Remove</button></div></article>';}
function lookingView(){
 var head='<div><h1 class="h1">Looking for</h1><p class="small muted" style="margin:4px 0 0;line-height:1.6">Can’t find it? Say what you want. Kabati checks every new piece and tells you when one fits. Free.</p></div>';
 if(!ME.user)return '<main class="wrap stack" style="margin-top:6px;gap:14px">'+head+'<div class="card stack" style="gap:10px"><p class="small" style="margin:0;line-height:1.6">Pick the type, the details from simple drawings, your size and your top price. You can have up to 5 posts, and 5 more for each person you shop for. Change them any time.</p><button class="pill dark" data-a="signInOpen">Sign in to post</button></div></main>';
 if(!LFD)return '<main class="wrap" style="padding:40px 0;text-align:center"><p class="small muted">Loading…</p></main>';
 if(LF.form)return lfFormView();
 if(LF.view)return lfMatchesView();
 var h='<main class="wrap stack" style="margin-top:6px;gap:14px">'+head;
 if(LF.posts===null)return h+'<p class="small muted" style="margin:0">Loading your posts…</p></main>';
 if(LF.err)h+='<div class="card stack" style="gap:8px"><p class="small" style="margin:0">Couldn’t load your posts. Check your internet and try again.</p><button class="pill sm" style="align-self:flex-start" data-a="lfRetry">Try again</button></div>';
 if(LF.tab&&!LF.people.some(function(p){return p.name===LF.tab;}))LF.tab='';
 // One page for me and one for each person I shop for: 5 posts each.
 h+='<div><span class="lbl">Shopping for</span><div class="row" style="gap:4px">'+chip(!LF.tab&&!LF.addP,'Me','lfTab','')+LF.people.map(function(p){return chip(LF.tab===p.name&&!LF.addP,p.name,'lfTab',p.name);}).join('')+(LF.people.length<5?chip(!!LF.addP,'+ Add a person','lfPAdd',''):'')+'</div></div>';
 if(LF.addP)return h+'<div class="card stack" style="gap:10px"><div><label class="lbl" for="lfpn">Their name</label><input id="lfpn" type="text" maxlength="30" data-lfp="name" value="'+esc(LF.addP.name||'')+'" placeholder="e.g. Mum, Otieno"></div><div><span class="lbl">They wear</span><div class="row" style="gap:4px">'+chip(LF.addP.g==='w','Women’s','lfPG','w')+chip(LF.addP.g==='m','Men’s','lfPG','m')+'<span class="pill sm" style="opacity:.45" aria-disabled="true">Kids · later</span></div></div><p class="tiny muted" style="margin:0">You can shop for up to 5 people besides yourself. Each has their own 5 posts. Free.</p><div class="row" style="gap:8px;flex-wrap:nowrap"><button class="pill" data-a="lfPCancel">Cancel</button><button class="pill dark" style="flex:1" data-a="lfPSave">Add</button></div></div></main>';
 var mine=LF.posts.filter(function(p){return (p.who||'')===LF.tab;});
 h+=mine.map(function(p){return lfPostCard(p);}).join('');
 var full=mine.length>=LF.max;
 h+='<button class="pill dark" style="min-height:54px;font-size:16px'+(full?';opacity:.5':'')+'" data-a="lfNew">＋ New post'+(LF.tab?' for '+esc(LF.tab):'')+'</button><p class="tiny muted" style="margin:-6px 0 0;text-align:center">'+mine.length+' of '+LF.max+' posts'+(LF.tab?' for '+esc(LF.tab):'')+(full?'. Change one, or tap “Found it” to make room.':'')+'</p>';
 if(LF.tab)h+='<button class="link tiny" style="align-self:center;font-weight:400" data-a="lfPDel" data-v="'+esc(LF.tab)+'">Stop shopping for '+esc(LF.tab)+'</button>';
 return h+'</main>';}
function lfSizeList(F){return F.type==='shoes'?LF_SHOE:(F.g==='m'?MSIZES:SSIZES.concat(['XXL']));}
function lfFormView(){var F=LF.form;var steps=['type','det','size'];var n=steps.indexOf(F.step)+1;
 var h='<main class="wrap stack" style="margin-top:6px;gap:14px"><div><p class="tiny" style="margin:0;font-weight:700;color:var(--rust)">'+(F.id?'Change your post':'New post')+' · step '+n+' of 3</p>';
 if(F.step==='type'){
  h+='<h1 class="h1">'+(F.who?'What is '+esc(F.who)+' looking for?':'What are you looking for?')+'</h1></div>';
  h+='<div><span class="lbl">Shopping for</span><div class="row" style="gap:4px">'+chip(F.g==='w','Women','lfFG','w')+chip(F.g==='m','Men','lfFG','m')+'<span class="pill sm" style="opacity:.45" aria-disabled="true">Kids · later</span></div></div>';
  h+='<div><span class="lbl">Type</span><div class="lfg">'+lfTypes(F.g).map(function(t){return lfTile(F.type===t[0],t[1],t[2],'lfFT',t[0]);}).join('')+'</div></div>';
  return h+'<button class="pill" data-a="lfFCancel">Cancel</button></main>';}
 var ty=lfType(F.g,F.type);
 if(F.step==='det'){
  h+='<h1 class="h1">What kind of '+esc(LF_ONE[F.type]||'piece')+'?</h1><p class="small muted" style="margin:4px 0 0;line-height:1.6">Tap all that work for you. Skip a row if it doesn’t matter.</p></div><div>'+lfDetBody(F.g,F.type,F.det,true,'lfFD',F.must,F.more)+'</div>';
  if(F.must.length)h+='<p class="tiny muted" style="margin:0;line-height:1.5">“Must have” hides every piece that misses that wish, or where the shop hasn’t said.</p>';
  return h+'<div class="row" style="gap:10px;flex-wrap:nowrap"><button class="pill" data-a="lfFStep" data-v="type">← Back</button><button class="pill" style="flex:1;min-height:50px;border:none;background:var(--rust);color:#fff" data-a="lfFStep" data-v="size">Next: size and price →</button></div></main>';}
 h+='<h1 class="h1">Size and price</h1><p class="small muted" style="margin:4px 0 0">'+esc(ty[1])+(lfDetText(F.g,F.type,F.det,true)?' · '+esc(lfDetText(F.g,F.type,F.det,true)):'')+'</p></div>';
 if(LF_NOSIZE.indexOf(F.type)<0)h+='<div><span class="lbl">'+(F.type==='shoes'?'Shoe size (EU · UK)':'Size')+' · tap all that fit</span><div class="row" style="gap:4px">'+lfSizeList(F).map(function(z){return chip(F.sizes.indexOf(z)>-1,F.type==='shoes'?lfShoe(z):String(z),'lfFSize',z);}).join('')+'</div></div>';
 h+='<div><span class="lbl">Top price (KSh)</span><div class="row" style="gap:4px">'+chip(!F.max,'Any price','lfFMax',0)+LF_PRICES.map(function(v){return chip(F.max===v,fmt(v),'lfFMax',v);}).join('')+'</div><div class="row" style="margin-top:8px;flex-wrap:nowrap"><label class="tiny muted" for="lfmx" style="white-space:nowrap">Other price</label><input id="lfmx" type="text" inputmode="numeric" data-lf="max" value="'+(F.max&&LF_PRICES.indexOf(F.max)<0?F.max:'')+'" placeholder="e.g. 1200" style="max-width:120px"></div></div>';
 h+='<div><label class="lbl" for="lfnt">A note (optional)</label><textarea id="lfnt" rows="2" maxlength="200" data-lf="note" placeholder="e.g. For a wedding in January">'+esc(F.note||'')+'</textarea></div>';
 h+='<div><span class="lbl">A photo (optional)</span>'+(F.photo?'<div class="row" style="gap:10px;flex-wrap:nowrap;align-items:center"><img src="'+esc(F.photo)+'" alt="" style="width:56px;height:70px;object-fit:cover;border-radius:8px"><button class="link tiny" data-a="lfFNoPhoto">Remove photo</button></div>':'<label class="pill sm" style="cursor:pointer">'+(F.upBusy?'Uploading…':'Add a photo')+'<input type="file" accept="image/*" data-lff="1" style="position:absolute;width:1px;height:1px;opacity:0"></label>')+'<p class="tiny muted" style="margin:6px 0 0">Shops will see this photo. A screenshot is fine.</p></div>';
 h+='<div><span class="lbl">Tell me about</span><div class="row" style="gap:4px">'+chip(!F.near,'Pieces that meet every wish','lfFNear','0')+chip(!!F.near,'Also pieces that miss just one','lfFNear','1')+'</div></div>';
 return h+'<div class="row" style="gap:10px;flex-wrap:nowrap"><button class="pill" data-a="lfFStep" data-v="det">← Back</button><button class="pill" style="flex:1;min-height:50px;border:none;background:var(--rust);color:#fff;opacity:'+(F.saving?.5:1)+'" data-a="lfFSave">'+(F.saving?'Saving…':(F.id?'Save changes':'Post it'))+'</button></div></main>';}
function lfMatchesView(){var V=LF.view,p=V.post;var ty=lfType(p.g,p.type)||['','Piece',0];var wish=lfDetText(p.g,p.type,p.det,true);
 var h='<main class="wrap stack" style="margin-top:6px;gap:12px"><button class="link small" style="align-self:flex-start;padding:0" data-a="lfBack">‹ Looking for</button><div><h1 class="h1">'+esc(ty[1])+'</h1>'+(wish?'<p class="small" style="margin:4px 0 0;line-height:1.5">'+esc(wish)+'</p>':'')+'<p class="tiny muted" style="margin:3px 0 0">'+esc(lfPostLine(p))+'</p></div>';
 if(V.busy)return h+'<p class="small muted" style="margin:0">Finding pieces…</p></main>';
 if(V.err)return h+'<div class="card stack" style="gap:8px"><p class="small" style="margin:0">Couldn’t load the pieces. Check your internet and try again.</p><button class="pill sm" style="align-self:flex-start" data-a="lfOpen" data-v="'+p.id+'">Try again</button></div></main>';
 var L=V.scores.map(function(s){return {s:s,x:byId(s.id)};}).filter(function(o){return o.x&&!o.x.sold;});
 if(!L.length)return h+'<div class="card"><p class="small" style="margin:0;line-height:1.6">Nothing fits right now. We check every new piece and tell you when one does.</p></div><button class="pill" data-a="lfEdit" data-v="'+p.id+'">Change this post</button></main>';
 h+='<p class="tiny muted" style="margin:0">'+(V.n>L.length?'The closest '+L.length+' of '+V.n+' pieces':L.length+(L.length===1?' piece':' pieces'))+', closest first.</p>';
 h+=L.map(function(o,j){var x=o.x,s=o.s;var tag=!s.of?'':(s.met===s.of?'Every wish ✓':s.met+' of '+s.of+' wishes')+(s.unknown?' · '+s.unknown+' not known yet':'');
  return '<button class="card row" style="width:100%;text-align:left;flex-wrap:nowrap;gap:12px;align-items:center;color:var(--ink)'+(s.close?';border:2px solid var(--ink)':'')+'" data-a="lfSee" data-v="'+x.id+'">'+lfThumb(x,56)+'<span style="flex:1;min-width:0"><strong style="display:block;font-size:15px">'+esc(x.name)+'</strong><span class="small" style="display:block">KSh '+fmt(x.price)+(x.size?' · '+(x.type==='shoes'?esc(lfShoe(x.size,true)):'size '+esc(x.size)):'')+'</span><span class="tiny muted" style="display:block">'+esc((SHOPS[x.shop]||{}).handle||'')+'</span>'+(tag?'<span class="tiny" style="display:inline-block;margin-top:4px;border-radius:999px;padding:2px 9px;font-weight:700;background:'+(s.close?'var(--mustard)':'var(--sand)')+'">'+tag+'</span>':'')+'</span><span style="font-weight:700">›</span></button>';}).join('');
 return h+'</main>';}
function lfNewForm(p){var me=prof();var mine=lfList(me.size).filter(function(z){return z!==0;});
 return p?{id:p.id,step:'det',who:p.who||'',g:p.g,type:p.type,det:lfCopy(p.det),must:(p.must||[]).slice(),sizes:(p.sizes||[]).slice(),max:p.max||0,note:p.note||'',photo:p.photo||'',near:!!p.near,more:LF_EXTRA.some(function(r){return p.det&&p.det[r[0]];})}
  :(function(){var who=LF.tab||'';var pp=LF.people.filter(function(x){return x.name===who;})[0];return {step:'type',who:who,g:pp?pp.g:(isMen()?'m':'w'),type:'',det:{},must:[],sizes:pp?(pp.sizes||[]).slice():mine,max:0,note:'',photo:'',near:false,more:false};})();}
function lfRefresh(msg){LF.posts=null;LF.form=null;LF.view=null;lfLoad();if(msg)say(msg);else render();window.scrollTo(0,0);}
// The buttons' actions. In app-more.js with the screens; set up once, the first time one of the screens is drawn.
function lfHandlers(){
 var st=document.createElement('style');st.textContent='.lfg{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}.lft{display:flex;flex-direction:column;align-items:center;gap:4px;padding:8px 4px;border:1.5px solid var(--line);border-radius:14px;background:#fff;color:var(--ink);font-size:13px;font-weight:500;line-height:1.25;text-align:center;min-height:44px}.lft.on{border:2px solid var(--ink);background:#F1EADF;font-weight:700;padding:7.5px 3.5px}.lfsw{display:flex;flex-direction:column;align-items:center;gap:3px;border:none;background:none;padding:2px;color:var(--ink);font-size:11px;width:60px;text-align:center;line-height:1.2}.lfsw svg{border-radius:12px;border:1.5px solid var(--line)}.lfsw.on{font-weight:700}.lfsw.on svg{border:2.5px solid var(--ink)}.lfsw .dot{width:30px;height:30px;border-radius:50%;border:1.5px solid #B8AC9C;display:block}.lfsw.on .dot{box-shadow:0 0 0 2px #fff,0 0 0 4.5px var(--ink)}.lfpick{display:flex;width:100%;align-items:center;gap:10px;margin-top:8px;text-align:left;border:1.5px solid var(--ink);background:#fff;border-radius:14px;padding:8px 12px;color:var(--ink)}';document.head.appendChild(st);
 // sellers
 var copySt=function(k,mode){var g=k.g||(mode==='stock'&&typeof k.size==='string'?'m':'')||lfLastG();var t=k.type||(mode==='stock'&&!k.type&&lfType(g,kind(k))?kind(k):'');LF.st={mode:mode,sid:k.sid,g:g,type:t,was:k.type||'',det:lfCopy(k.det),more:LF_EXTRA.some(function(r){return k.det&&k.det[r[0]];})};};
 var cur=function(){return S.addF&&S.addF.list[S.addF.i];};
 A.lfAG=function(v){var k=cur();if(!k)return;if(k.cat==='home'){k.cat='';k.size=k.size||0;}k.g=v;if(k.type&&!lfType(v,k.type)){k.type='';k.det={};k.cat='';}copySt(k,'add');LF.st.g=v;S.sheet='lfType';render();};
 A.lfAOpen=function(v){var k=cur();if(!k)return;copySt(k,'add');S.sheet=v==='det'&&k.type?'lfDet':'lfType';render();};
 A.lfKOpen=function(v){var k=S.stock.filter(function(x){return x.sid===v;})[0];if(!k)return;if(!lfOk()){say('Loading… try again in a moment.');return;}copySt(k,'stock');S.sheet=k.type?'lfDet':'lfType';render();};
 A.lfSG=function(v){var T=LF.st;if(!T)return;T.g=v;if(T.type&&!lfType(v,T.type)){T.type='';T.det={};}render();};
 A.lfST=function(v){var T=LF.st;if(!T)return;if(T.type!==v||T.was!==v){var keep={};LF_EXTRA.forEach(function(r){if(T.det[r[0]])keep[r[0]]=T.det[r[0]];});var rows=lfRows(T.g,v).map(function(r){return r[0];});Object.keys(T.det).forEach(function(k){if(rows.indexOf(k)>-1&&lfOpts(T.g,v,k).some(function(o){return o[0]===T.det[k];}))keep[k]=T.det[k];});T.det=keep;}T.type=v;T.was=v;S.sheet='lfDet';render();var sh=document.querySelector('.sheet');if(sh)sh.scrollTop=0;};
 A.lfSD=function(v){var T=LF.st;if(!T)return;var p=String(v).split('|');lfTog(T.det,p[0],p[1],false);render();};
 A.lfSDMore=function(){if(LF.st){LF.st.more=!LF.st.more;render();}};
 A.lfSBack=function(){S.sheet='lfType';render();};
 A.lfSDone=function(){var T=LF.st;if(!T||!T.type)return;try{localStorage.setItem('kb_lfg',T.g);}catch(e){}
  if(T.mode==='add'){var k=cur();if(k){var shoeWas=k.type==='shoes';k.g=T.g;k.type=T.type;k.det=T.det;k.cat=lfCat(T.type);k.sub='';if(lfNoSize(k)||shoeWas!==(T.type==='shoes'))k.size=lfNoSize(k)?null:0;}LF.st=null;S.sheet=null;render();return;}
  var s=S.stock.filter(function(x){return x.sid===T.sid;})[0];if(!s){S.sheet=null;render();return;}
  api('/api/items/'+s.id,{method:'PATCH',body:{style:{g:T.g,type:T.type,det:T.det,sorted:true}}}).then(function(d){s.g=d.item.g;s.type=d.item.type;s.det=d.item.det;s.cat=d.item.cat;LF.st=null;S.sheet=null;render();say('Style saved. Buyers looking for this will see it first.');}).catch(function(e){say(e.message);});};
 var ac=A.addCat;A.addCat=function(v){ac(v);var k=cur();if(k&&v==='home'){k.type='';k.g='';k.det={};}render();};
 var as=A.addSame;A.addSame=function(){var F=S.addF,p=F.list[F.i-1],k=F.list[F.i];as();if(p&&k){k.g=p.g;k.type=p.type;k.det=lfCopy(p.det);render();}};
 // buyers
 A.lfRetry=function(){LF.posts=null;LF.err=false;lfLoad();render();};
 A.lfNew=function(){var who=LF.tab||'';if(LF.posts&&LF.posts.filter(function(p){return (p.who||'')===who;}).length>=LF.max){say('You can have '+LF.max+' posts'+(who?' for '+who:'')+'. Change one, or tap “Found it” to make room.');return;}LF.form=lfNewForm();render();window.scrollTo(0,0);};
 A.lfTab=function(v){LF.tab=v||'';LF.addP=null;render();};
 A.lfPAdd=function(){LF.addP={name:'',g:'w'};render();var el=document.getElementById('lfpn');if(el)el.focus();};
 A.lfPG=function(v){if(LF.addP){LF.addP.g=v;render();}};
 A.lfPCancel=function(){LF.addP=null;render();};
 A.lfPSave=function(){var P=LF.addP;if(!P||P.busy)return;var name=String(P.name||'').trim().slice(0,30);if(!name){say('Type their name first.');return;}if(/^me$/i.test(name)||LF.people.some(function(x){return x.name.toLowerCase()===name.toLowerCase();})){say('You already have that name. Choose another.');return;}
  P.busy=true;api('/api/wants/people',{method:'PUT',body:{people:LF.people.concat([{name:name,g:P.g,sizes:[]}])}}).then(function(d){LF.people=d.people||[];LF.addP=null;LF.tab=name;render();say('Added. '+name+' has their own 5 posts.');}).catch(function(e){P.busy=false;say(e.message);});};
 A.lfPDel=function(v){var n=(LF.posts||[]).filter(function(p){return p.who===v;}).length;if(LF.pdAsk!==v){LF.pdAsk=v;say('Tap again to stop shopping for '+v+(n?'. Their '+n+(n===1?' post':' posts')+' will be removed.':'.'));return;}LF.pdAsk=null;
  api('/api/wants/people',{method:'PUT',body:{people:LF.people.filter(function(x){return x.name!==v;})}}).then(function(){LF.tab='';lfRefresh('Removed.');}).catch(function(e){say(e.message);});};
 A.lfEdit=function(v){var p=(LF.posts||[]).filter(function(x){return x.id===Number(v);})[0];if(!p)return;LF.view=null;LF.form=lfNewForm(p);render();window.scrollTo(0,0);};
 A.lfFCancel=function(){LF.form=null;render();window.scrollTo(0,0);};
 A.lfFG=function(v){var F=LF.form;if(F.g===v)return;F.g=v;F.sizes=[];var pp=LF.people.filter(function(x){return x.name===F.who;})[0];if(pp&&!F.id){pp.g=v;pp.sizes=[];}if(F.type&&!lfType(v,F.type)){F.type='';F.det={};F.must=[];}render();};
 A.lfFT=function(v){var F=LF.form;if(F.type!==v){var shoe=(F.type==='shoes')!==(v==='shoes');F.type=v;F.det={};F.must=[];if(shoe||LF_NOSIZE.indexOf(v)>-1)F.sizes=[];}F.step='det';render();window.scrollTo(0,0);};
 A.lfFD=function(v){var F=LF.form;var p=String(v).split('|');lfTog(F.det,p[0],p[1],true);if(!F.det[p[0]])F.must=F.must.filter(function(k){return k!==p[0];});render();};
 A.lfFDMore=function(){LF.form.more=!LF.form.more;render();};
 A.lfFMust=function(v){var F=LF.form;var at=F.must.indexOf(v);if(at>-1)F.must.splice(at,1);else F.must.push(v);render();};
 A.lfFStep=function(v){LF.form.step=v;render();window.scrollTo(0,0);};
 A.lfFSize=function(v){var F=LF.form;var z=isNaN(Number(v))?v:Number(v);var at=F.sizes.indexOf(z);if(at>-1)F.sizes.splice(at,1);else F.sizes.push(z);render();};
 A.lfFMax=function(v){LF.form.max=Number(v)||0;render();};
 A.lfFNear=function(v){LF.form.near=v==='1';render();};
 A.lfFNoPhoto=function(){LF.form.photo='';render();};
 A.lfFSave=function(){var F=LF.form;if(!F||F.saving)return;if(F.upBusy){say('The photo is still uploading.');return;}
  if(LF_NOSIZE.indexOf(F.type)<0&&!F.sizes.length){say('Choose at least one size.');return;}
  var who=F.who;F.saving=true;render();
  var body={who:who,g:F.g,type:F.type,det:F.det,must:F.must,sizes:F.sizes,max:F.max,note:String(F.note||'').trim(),photo:F.photo,near:F.near};
  var known=LF.people.filter(function(x){return x.name===who;})[0];var ppl=null;
  if(known&&F.type!=='shoes'&&LF_NOSIZE.indexOf(F.type)<0&&!(known.sizes||[]).length){known.g=F.g;known.sizes=F.sizes;ppl=LF.people;}
  (ppl?api('/api/wants/people',{method:'PUT',body:{people:ppl}}).catch(function(){}):Promise.resolve()).then(function(){return api(F.id?'/api/wants/'+F.id:'/api/wants',{method:F.id?'PATCH':'POST',body:body});})
   .then(function(){lfRefresh(F.id?'Saved. We’ll tell you when a piece fits.':'Posted. We’ll tell you when a piece fits.');}).catch(function(e){F.saving=false;say(e.message);});};
 A.lfOpen=function(v){var p=(LF.posts||[]).filter(function(x){return x.id===Number(v);})[0]||(LF.view&&LF.view.post);if(!p)return;LF.view={id:p.id,post:p,busy:true,scores:[],n:0};render();window.scrollTo(0,0);
  api('/api/wants/'+p.id+'/matches').then(function(d){fqAdd(d);LF.view={id:p.id,post:d.post,scores:d.scores||[],n:d.n||0};render();}).catch(function(){if(LF.view){LF.view.busy=false;LF.view.err=true;render();}});};
 A.lfBack=function(){LF.view=null;render();window.scrollTo(0,0);};
 A.lfSee=function(v){var V=LF.view;if(!V)return;var ids=V.scores.map(function(s){return s.id;}).filter(function(id){var x=byId(id);return x&&!x.sold;});var at=ids.indexOf(Number(v));var ty=lfType(V.post.g,V.post.type);go('feed',{deck:{title:'Looking for: '+(ty?ty[1].toLowerCase():'your post'),ids:ids},idx:Math.max(0,at),photo:0});window.scrollTo(0,0);};
 A.lfFound=function(v){api('/api/wants/'+v,{method:'PATCH',body:{found:true}}).then(function(){lfRefresh('Glad you found it. That post is closed.');}).catch(function(e){say(e.message);});};
 A.lfRenew=function(v){api('/api/wants/'+v,{method:'PATCH',body:{renew:true}}).then(function(){lfRefresh('Kept for another 30 days.');}).catch(function(e){say(e.message);});};
 A.lfDel=function(v){if(LF.delAsk!==v){LF.delAsk=v;say('Tap Remove again to delete this post.');return;}LF.delAsk=null;api('/api/wants/'+v,{method:'DELETE'}).then(function(){lfRefresh('Post removed.');}).catch(function(e){say(e.message);});};
 // typing in the post form (kept without redrawing the screen)
 document.addEventListener('input',function(e){var el=e.target,k=el&&el.getAttribute&&el.getAttribute('data-lf');if(el&&el.getAttribute&&el.getAttribute('data-lfp')&&LF.addP){LF.addP.name=el.value;return;}if(!k||!LF.form)return;if(k==='max'){var n=Math.round(Number(String(el.value).replace(/[^\d]/g,'')))||0;LF.form.max=Math.min(1000000,n);}else LF.form[k]=el.value;});
 document.addEventListener('change',function(e){var el=e.target;if(!el||!el.getAttribute||!el.getAttribute('data-lff')||!LF.form)return;var f=el.files&&el.files[0];el.value='';if(!f)return;var F=LF.form;F.upBusy=true;render();var src=URL.createObjectURL(f);
  uploadSrc(src).then(function(url){F.upBusy=false;F.photo=url;render();}).catch(function(err){F.upBusy=false;render();say(err&&err.message||'The photo didn’t upload. Try again.');});});
}
function lfH(){if(LFD&&!LF.h){LF.h=1;lfHandlers();}}
function installLooking(){if(!REAL)return;
 NTYPE.want='Looking For alerts';
 A.lfGo=function(){S.mode='buyer';S.sheet=null;go('looking');window.scrollTo(0,0);};
 TABIC.looking='<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 L21 21M10.5 7.8v5.4M7.8 10.5h5.4"/>';
 // An alert's link (/?looking=<post>) opens that post's pieces.
 try{var q=new URLSearchParams(location.search);var lk=q.get('looking');if(lk){S.mode='buyer';S.screen='looking';S.sheet=null;LF.openId=Number(lk)||0;q.delete('looking');var qs=q.toString();history.replaceState(null,'',location.pathname+(qs?'?'+qs:''));}}catch(e){}
}
// Called when the Looking for screen is drawn: load the posts once, then open the post an alert pointed at.
function lfTick(){var who=ME.user?ME.user.email:'';if(LF.who!==who){LF.who=who;LF.posts=null;LF.form=null;LF.view=null;LF.err=false;}if(S.screen!=='looking'||!ME.user)return;lfH();if(LF.posts===null&&!LF.busy&&!LF.err)setTimeout(function(){lfLoad();},0);
 if(LF.openId&&LF.posts&&LF.h){var id=LF.openId;LF.openId=0;var op=LF.posts.filter(function(p){return p.id===id;})[0];if(op)LF.tab=op.who||'';if(op&&!op.ended&&A.lfOpen)setTimeout(function(){A.lfOpen(id);},0);}}
