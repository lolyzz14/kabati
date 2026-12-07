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
 h+=L.map(function(o,j){var x=o.x,s=o.s;var tag=!s.of?'':(s.met===s.of?'Every wish ✓':s.met+' of '+s.of+' wishes')+(s.unknown?' · '+s.unknown+' not known yet':'');if(s.offered)tag='The shop says: I have this'+(tag?' · '+tag:'');
  return '<button class="card row" style="width:100%;text-align:left;flex-wrap:nowrap;gap:12px;align-items:center;color:var(--ink)'+(s.close||s.offered?';border:2px solid var(--ink)':'')+'" data-a="lfSee" data-v="'+x.id+'">'+lfThumb(x,56)+'<span style="flex:1;min-width:0"><strong style="display:block;font-size:15px">'+esc(x.name)+'</strong><span class="small" style="display:block">KSh '+fmt(x.price)+(x.size?' · '+(x.type==='shoes'?esc(lfShoe(x.size,true)):'size '+esc(x.size)):'')+'</span><span class="tiny muted" style="display:block">'+esc((SHOPS[x.shop]||{}).handle||'')+'</span>'+(tag?'<span class="tiny" style="display:inline-block;margin-top:4px;border-radius:999px;padding:2px 9px;font-weight:700;background:'+(s.close||s.offered?'var(--mustard)':'var(--sand)')+'">'+tag+'</span>':'')+'</span><span style="font-weight:700">›</span></button>';}).join('');
 return h+'</main>';}
function lfNewForm(p){var me=prof();var mine=lfList(me.size).filter(function(z){return z!==0;});
 return p?{id:p.id,step:'det',who:p.who||'',g:p.g,type:p.type,det:lfCopy(p.det),must:(p.must||[]).slice(),sizes:(p.sizes||[]).slice(),max:p.max||0,note:p.note||'',photo:p.photo||'',near:!!p.near,more:LF_EXTRA.some(function(r){return p.det&&p.det[r[0]];})}
  :(function(){var who=LF.tab||'';var pp=LF.people.filter(function(x){return x.name===who;})[0];return {step:'type',who:who,g:pp?pp.g:(isMen()?'m':'w'),type:'',det:{},must:[],sizes:pp?(pp.sizes||[]).slice():mine,max:0,note:'',photo:'',near:false,more:false};})();}
function lfRefresh(msg){LF.posts=null;LF.form=null;LF.view=null;lfLoad();if(msg)say(msg);else render();window.scrollTo(0,0);}
/* ---------- sellers: the Looking for page (Pro) ---------- */
// LF.shop = {busy, err, pro, count, posts, demand, types, scope, type, sort, left, typed, pick}
function lfShopLoad(quiet){var Z=LF.shop=LF.shop||{};if(Z.busy)return;Z.busy=true;Z.err=false;if(!quiet)render();
 api('/api/shop/wants?scope='+(Z.scope||'')+'&type='+encodeURIComponent(Z.type||'')+'&sort='+(Z.sort||'')).then(function(d){Z.busy=false;Z.at=Date.now();Z.pro=!!d.pro;Z.count=d.count||0;Z.posts=d.posts||[];Z.demand=d.demand||[];Z.types=d.types||[];Z.scope=d.scope||'mine';Z.left=d.left;Z.typed=d.typed;Z.total=d.total||0;render();}).catch(function(){Z.busy=false;Z.err=true;Z.at=Date.now();render();});}
function lfShopTick(){var who=ME.user?ME.user.email:'';if(LF.swho!==who){LF.swho=who;LF.shop=null;}if(!ME.user||!MY)return;var Z=LF.shop;if(!Z||(!Z.busy&&Date.now()-(Z.at||0)>60000&&!Z.pick))setTimeout(function(){lfShopLoad(!!Z);},0);}
function lfShopPost(p){var ty=lfType(p.g,p.type)||['','Piece',0];var wish=lfDetText(p.g,p.type,p.det,true);
 var h='<article class="card stack" style="gap:10px"><div class="row" style="flex-wrap:nowrap;align-items:flex-start;gap:12px"><span style="flex-shrink:0;background:var(--sand);border-radius:12px;padding:6px 8px;display:block">'+lfSvg(ty[2],40)+'</span><div style="flex:1;min-width:0"><p class="serif" style="margin:0;font-weight:800;font-size:18px">'+esc(ty[1])+' <span class="tiny muted" style="font-family:inherit;font-weight:400">· '+(p.g==='m'?'Men':'Women')+'</span></p>'+(wish?'<p class="small" style="margin:2px 0 0;line-height:1.5">'+esc(wish)+'</p>':'<p class="small muted" style="margin:2px 0 0">Any style</p>')+'<p class="tiny muted" style="margin:3px 0 0">'+esc([lfSizesText(p),p.max?'up to KSh '+fmt(p.max):'any price'].filter(Boolean).join(' · '))+'</p>'+(p.note?'<p class="tiny muted" style="margin:3px 0 0;font-style:italic">“'+esc(p.note)+'”</p>':'')+'</div>'+(p.photo?'<img src="'+esc(p.photo)+'?v=m" alt="The buyer’s photo" style="width:56px;height:70px;object-fit:cover;border-radius:8px;flex-shrink:0">':'')+'</div>';
 if(p.offered&&p.offered.length)h+='<p class="tiny" style="margin:0;font-weight:700;color:var(--green)">You sent '+p.offered.length+(p.offered.length===1?' piece':' pieces')+' ✓ The buyer has been told.</p>';
 if(p.fits)h+='<button class="pill dark" data-a="lfZPick" data-v="'+p.id+'">I have this · '+p.fits+(p.fits===1?' of your pieces fits':' of your pieces fit')+'</button>';
 else h+='<p class="tiny muted" style="margin:0">None of your live pieces fit this size and price yet.</p>';
 return h+'<button class="link tiny" style="align-self:flex-start;font-weight:400" data-a="lfZReport" data-v="'+p.id+'">Report this post</button></article>';}
function lfShopView(){lfH();var Z=LF.shop;
 var head='<div><h1 class="h1">Looking for</h1><p class="small muted" style="margin:4px 0 0;line-height:1.6">What buyers are asking for right now.</p></div>';
 var h='<main class="wrap stack" style="margin-top:6px;gap:14px">';
 if(!Z||(Z.busy&&Z.pro===undefined))return h+head+'<p class="small muted" style="margin:0">Loading…</p></main>';
 if(Z.err&&Z.pro===undefined)return h+head+'<div class="card stack" style="gap:8px"><p class="small" style="margin:0">Couldn’t load this page. Check your internet and try again.</p><button class="pill sm" style="align-self:flex-start" data-a="lfZRetry">Try again</button></div></main>';
 if(!Z.pro){var tried=!!S.proTrialUsed;
  return h+head+'<div class="card stack" style="gap:6px;border:2px solid var(--mustard);background:#FFF6E0">'+(Z.count?'<p class="serif" style="margin:0;font-size:22px;font-weight:800">'+Z.count+(Z.count===1?' buyer is':' buyers are')+' looking for pieces in your sizes this week</p>':'<p class="serif" style="margin:0;font-size:22px;font-weight:800">Buyers post what they’re looking for</p>')+'<p class="small" style="margin:0;line-height:1.5">With Pro you see what they want and can answer with your pieces.</p></div>'
   +'<div class="card stack" style="gap:8px"><p class="small" style="margin:0;line-height:1.6"><strong>See what buyers want:</strong> the type, the details, their size and their top price.</p><p class="small" style="margin:0;line-height:1.6"><strong>Tap “I have this”:</strong> the buyer gets an alert with your piece.</p><p class="small" style="margin:0;line-height:1.6"><strong>Hear about new posts</strong> for what you sell, at 7am and 7pm.</p><button class="pill dark" data-a="baleGoPro">'+(tried?'Get Pro':'Try Pro free for 1 month')+'</button></div></main>';}
 if(Z.pick)return lfShopPick();
 h+=head;
 if(Z.demand.length)h+='<div class="board stack" style="gap:4px"><p class="small" style="margin:0;font-weight:800">What buyers want</p>'+Z.demand.slice(0,4).map(function(d){var ty=lfType(d.g,d.type)||['','pieces'];return '<p class="small" style="margin:0;line-height:1.5">'+d.n+(d.n===1?' buyer wants ':' buyers want ')+esc((d.g==='m'?'men’s ':'')+ty[1].toLowerCase())+(d.top?' · '+d.top.n+' want '+esc(lfLabel(d.g,d.type,d.top.row,d.top.opt).toLowerCase()):'')+'</p>';}).join('')+'</div>';
 h+='<div class="row" style="gap:4px">'+(Z.typed?chip(Z.scope==='mine','What I sell','lfZScope','mine')+chip(Z.scope==='all','All posts','lfZScope','all'):'')+chip(Z.sort!=='wanted','Newest','lfZSort','')+chip(Z.sort==='wanted','Most wanted','lfZSort','wanted')+'</div>';
 if(!Z.typed)h+='<p class="tiny muted" style="margin:0;line-height:1.5">These are all posts. Add a style to your pieces in Stock (“+ Add style”) and Kabati will show the posts for what you sell, and which of your pieces fit.</p>';
 if(Z.types.length>1)h+='<div class="row" style="gap:4px">'+chip(!Z.type,'All types','lfZType','')+Z.types.map(function(t){var ty=lfType(t.g,t.type)||['','Pieces'];return chip(Z.type===t.g+'.'+t.type,(t.g==='m'?'Men’s ':'')+ty[1]+' '+t.n,'lfZType',t.g+'.'+t.type);}).join('')+'</div>';
 if(!Z.posts.length)h+='<div class="card"><p class="small" style="margin:0;line-height:1.6">'+(Z.scope==='mine'?'No posts for what you sell right now. We’ll tell you at 7am or 7pm when one comes in. You can also look at all posts.':'No posts yet. We’ll tell you when buyers start posting.')+'</p></div>';
 h+=Z.posts.map(function(p){return lfShopPost(p);}).join('');
 if(Z.total>Z.posts.length)h+='<p class="tiny muted" style="margin:0;text-align:center">Showing '+Z.posts.length+' of '+Z.total+' posts. Pick a type to see more.</p>';
 return h+'</main>';}
function lfShopPick(){var Z=LF.shop,K=Z.pick,p=K.post;var ty=lfType(p.g,p.type)||['','Piece',0];var wish=lfDetText(p.g,p.type,p.det,true);
 var h='<main class="wrap stack" style="margin-top:6px;gap:12px"><button class="link small" style="align-self:flex-start;padding:0" data-a="lfZBack">‹ Looking for</button><div><h1 class="h1">I have this</h1><p class="small" style="margin:4px 0 0;line-height:1.5">'+esc(ty[1])+(wish?' · '+esc(wish):'')+'</p><p class="tiny muted" style="margin:3px 0 0">'+esc([lfSizesText(p),p.max?'up to KSh '+fmt(p.max):'any price'].filter(Boolean).join(' · '))+'</p></div>';
 if(K.busy)return h+'<p class="small muted" style="margin:0">Finding your pieces…</p></main>';
 if(K.err)return h+'<div class="card"><p class="small" style="margin:0">Couldn’t load your pieces. Go back and try again.</p></div></main>';
 if(!K.pieces.length)return h+'<div class="card"><p class="small" style="margin:0;line-height:1.6">None of your live pieces fit this post’s size and price now.</p></div></main>';
 h+='<p class="tiny muted" style="margin:0;line-height:1.5">Pick the piece to send. The buyer gets an alert with it. They don’t see your number, and you don’t see theirs. Up to 2 pieces for one post'+(Z.left!=null?', and '+Z.left+' more today':'')+'.</p>';
 h+=K.pieces.map(function(x){var sent=K.offered.indexOf(x.id)>-1;var tag=!x.of?'':(x.met===x.of?'Every wish ✓':x.met+' of '+x.of+' wishes')+(x.unknown?' · '+x.unknown+' not said yet':'');
  return '<div class="card row" style="flex-wrap:nowrap;gap:12px;align-items:center"><span style="display:block;width:56px;height:70px;border-radius:8px;overflow:hidden;background:#D8CDBE;flex-shrink:0">'+(x.img?'<img src="'+esc(x.img)+'?v=m" alt="" style="width:100%;height:100%;object-fit:cover">':'')+'</span><span style="flex:1;min-width:0"><strong style="display:block;font-size:15px">'+esc(x.name)+'</strong><span class="small" style="display:block">KSh '+fmt(x.price)+(x.size?' · '+(p.type==='shoes'?esc(lfShoe(x.size,true)):'size '+esc(x.size)):'')+'</span>'+(tag?'<span class="tiny" style="display:inline-block;margin-top:4px;border-radius:999px;padding:2px 9px;font-weight:700;background:var(--sand)">'+tag+'</span>':'')+'</span>'+(sent?'<span class="tiny" style="font-weight:700;color:var(--green);flex-shrink:0">Sent ✓</span>':'<button class="pill sm dark" style="flex-shrink:0" data-a="lfZHave" data-v="'+x.id+'">Send</button>')+'</div>';}).join('');
 return h+'</main>';}
/* ---------- sellers: Sort my stock (Pro) ---------- */
// Stock shows how many live pieces have a style; Pro shops go through the rest 10 at a time, one question a screen.
// LF.sort = {ids, i, cur:{g,type,det,typed,grid}, qi, hist, doneN, fin, demand}
function lfQList(){return S.stock.filter(function(k){return k.rid&&k.status!=='sold'&&k.cat!=='home'&&k.cat!=='pillow';});}
function lfStockFilter(L){if(!REAL||!LF.sf)return L;return L.filter(function(k){return k.status!=='sold'&&k.cat!=='home'&&k.cat!=='pillow'&&(LF.sf==='yes'?!!k.srt:!k.srt);});}
function lfStockCard(){if(!REAL)return '';lfH();var all=lfQList();if(!all.length)return '';var done=all.filter(function(k){return !!k.srt;}).length,left=all.length-done,n=Math.min(10,left);
 var h='<section class="card stack" style="gap:8px"><div class="row" style="justify-content:space-between;flex-wrap:nowrap"><p class="h2" style="margin:0">Help buyers find your pieces</p>'+(left?'':'<span class="tiny" style="font-weight:800;color:var(--green);white-space:nowrap">All sorted ✓</span>')+'</div><p class="small" style="margin:0">'+done+' of '+all.length+' sorted</p><div style="height:8px;border-radius:99px;background:var(--sand);overflow:hidden"><div style="height:100%;width:'+Math.round(done/all.length*100)+'%;background:var(--green)"></div></div>';
 if(left)h+=isPro()?'<button class="pill dark" data-a="lfQStart">Sort '+n+(n===1?' piece':' pieces')+'</button><p class="tiny muted" style="margin:0">Tap the drawings, no typing. Buyers looking for these details see your pieces first.</p>':'<button class="pill" data-a="baleGoPro">🔒 Sort my stock · Pro</button><p class="tiny muted" style="margin:0">With Pro, go through your pieces 10 at a time. You can still tap “+ Add style” on any piece.</p>';
 return h+'<div class="row" style="gap:4px">'+chip(!LF.sf,'All','lfQF','')+chip(LF.sf==='no','No style yet','lfQF','no')+chip(LF.sf==='yes','Sorted','lfQF','yes')+'</div></section>';}
function lfQPiece(){var Q=LF.sort;return Q&&S.stock.filter(function(k){return k.sid===Q.ids[Q.i];})[0];}
// The questions for the piece on screen: its type first if it has none, then each row of drawings, then the extras.
function lfQs(c){var L=[];if(!c.typed)L.push({k:'type'});if(c.type){lfRows(c.g,c.type).forEach(function(r){L.push({k:r[0],label:r[1],opts:r[2]});});LF_EXTRA.forEach(function(r){L.push({k:r[0],label:r[1],extra:true});});}return L;}
function lfQOpen(){var Q=LF.sort,k=lfQPiece();if(!k){Q.fin=true;return;}var g=k.g||(typeof k.size==='string'?'m':'w');var guess=k.type||(lfType(g,kind(k))?kind(k):'');
 Q.cur={g:g,type:k.type||'',guess:guess,det:lfCopy(k.det),typed:!!k.type,grid:false};Q.qi=0;Q.hist=[];}
function lfSortView(){lfH();var Q=LF.sort;var h='<main class="wrap stack" style="margin-top:6px;gap:14px">';
 if(Q.fin){var all=lfQList(),done=all.filter(function(k){return !!k.srt;}).length,left=all.length-done;
  h+='<div style="text-align:center;padding:14px 0 0"><div style="width:96px;height:96px;border-radius:50%;border:8px solid var(--green);margin:0 auto;display:flex;align-items:center;justify-content:center"><span class="serif" style="font-size:34px;font-weight:800">'+Q.doneN+'</span></div><h1 class="h1" style="margin-top:12px">'+(Q.doneN?Q.doneN+(Q.doneN===1?' piece sorted!':' pieces sorted!'):'Nothing sorted this time')+'</h1><p class="small muted" style="margin:6px 0 0">'+done+' of '+all.length+' of your pieces are sorted'+(left?'':'. All sorted ✓')+'</p></div>';
  if(Q.demand)h+='<div class="board"><p class="small" style="margin:0;line-height:1.5">'+Q.demand+(Q.demand===1?' buyer’s post fits':' buyers’ posts fit')+' what you sell right now.</p><button class="link small" style="color:#fff;padding:6px 0 0" data-a="lfQSee">See what they want ›</button></div>';
  return h+(left?'<button class="pill dark" style="min-height:54px;font-size:16px" data-a="lfQStart">Sort '+Math.min(10,left)+' more</button>':'')+'<button class="pill" data-a="lfQEnd">Done for now</button></main>';}
 var k=lfQPiece(),c=Q.cur,qs=lfQs(c),q=qs[Q.qi];if(!k||!q)return h+'</main>';
 h+='<div class="row" style="flex-wrap:nowrap;justify-content:space-between;align-items:center"><p class="tiny" style="margin:0;font-weight:700;color:var(--rust)">Piece '+(Q.i+1)+' of '+Q.ids.length+'</p><button class="link tiny" data-a="lfQEnd">Done for now</button></div><div style="height:6px;border-radius:99px;background:var(--sand);overflow:hidden;margin-top:-8px"><div style="height:100%;width:'+Math.round((Q.i+(qs.length>1?Q.qi/qs.length:0))/Q.ids.length*100)+'%;background:var(--ink)"></div></div>';
 h+='<div class="card row" style="flex-wrap:nowrap;gap:12px;align-items:center;position:sticky;top:6px;z-index:2">'+sthumb(k,56)+'<div style="flex:1;min-width:0"><p style="margin:0;font-weight:700;font-size:15px">'+esc(k.name)+'</p><p class="small muted" style="margin:0">KSh '+fmt(k.price)+(k.size?' · '+(k.type==='shoes'||c.type==='shoes'?esc(lfShoe(k.size,true)):'size '+esc(szTxt(k.size))):'')+(c.type&&lfType(c.g,c.type)?' · '+esc(lfType(c.g,c.type)[1]):'')+'</p></div></div>';
 if(q.k==='type'){
  if(c.guess==='trousers'&&!c.grid)h+='<h1 class="h1">Trousers or jeans?</h1><div class="lfg" style="grid-template-columns:repeat(2,minmax(0,1fr))">'+['trousers','jeans'].map(function(t){var ty=lfType(c.g,t);return lfTile(false,ty[1],ty[2],'lfQA',t);}).join('')+'</div><button class="link small" style="align-self:flex-start" data-a="lfQElse">Something else</button>';
  else h+='<h1 class="h1">What is it?</h1><div class="row" style="gap:6px">'+chip(c.g==='w','Women','lfQG','w')+chip(c.g==='m','Men','lfQG','m')+'</div><div class="lfg">'+lfTypes(c.g).map(function(t){return lfTile(c.guess===t[0],t[1],t[2],'lfQA',t[0]);}).join('')+'</div>';
 }else if(q.extra){var one={};one[q.k]=c.det[q.k];
  h+='<h1 class="h1">'+esc(q.label)+'</h1>';
  if(q.k==='pattern')h+='<div class="row" style="gap:10px">'+LFD.pattern.map(function(p){var on=lfHas(c.det,'pattern',p[0]);return '<button class="lfsw'+(on?' on':'')+'" style="width:72px" aria-pressed="'+on+'" data-a="lfQA" data-v="'+p[0]+'"><svg width="60" height="60" viewBox="0 0 76 76" aria-hidden="true">'+p[2]+'</svg><span>'+esc(p[1])+'</span></button>';}).join('')+'</div>';
  else if(q.k==='colour')h+='<p class="small muted" style="margin:-8px 0 0">Up to 3. Then tap Next.</p><div class="row" style="gap:8px">'+LFD.colour.map(function(x){var on=lfHas(c.det,'colour',x[0]);return '<button class="lfsw'+(on?' on':'')+'" aria-pressed="'+on+'" data-a="lfQCol" data-v="'+x[0]+'"><span class="dot" style="background:'+x[2]+'"></span><span>'+esc(x[1])+(on?' ✓':'')+'</span></button>';}).join('')+'</div><button class="pill dark" data-a="lfQNext">'+(Q.qi===qs.length-1?'Save this piece':'Next')+'</button>';
  else h+='<div class="row" style="gap:6px">'+LFD[q.k].filter(function(f){return f[0]!=='not_sure';}).map(function(f){return chip(lfHas(c.det,q.k,f[0]),f[1],'lfQA',f[0]);}).join('')+'</div>';
 }else h+='<h1 class="h1">'+esc(q.label)+'</h1><div class="lfg">'+q.opts.map(function(o){return lfTile(lfHas(c.det,q.k,o[0]),o[1],o[2],'lfQA',o[0],o[3]);}).join('')+'</div>';
 return h+'<div class="row" style="gap:8px;flex-wrap:nowrap;margin-top:6px"><button class="pill sm" style="flex:1'+(Q.hist.length?'':';opacity:.4')+'" data-a="lfQUndo">↩ Undo</button>'+(q.k==='type'?'':'<button class="pill sm" style="flex:1" data-a="lfQNot">Not sure</button>')+'<button class="pill sm" style="flex:1" data-a="lfQSkip">Skip piece</button></div></main>';}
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
  api('/api/items/'+s.id,{method:'PATCH',body:{style:{g:T.g,type:T.type,det:T.det,sorted:true}}}).then(function(d){s.g=d.item.g;s.type=d.item.type;s.det=d.item.det;s.cat=d.item.cat;s.srt=d.item.srt||Date.now();LF.st=null;S.sheet=null;render();say('Style saved. Buyers looking for this will see it first.');}).catch(function(e){say(e.message);});};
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
 // Sort my stock
 var qStep=function(){var Q=LF.sort,c=Q.cur;Q.qi++;if(Q.qi<lfQs(c).length){render();window.scrollTo(0,0);return;}
  var k=lfQPiece();if(!k||Q.busy)return;Q.busy=true;
  api('/api/items/'+k.id,{method:'PATCH',body:{style:{g:c.g,type:c.type,det:c.det,sorted:true}}}).then(function(d){Q.busy=false;k.g=d.item.g;k.type=d.item.type;k.det=d.item.det;k.cat=d.item.cat;k.srt=d.item.srt||Date.now();Q.doneN++;qNext();}).catch(function(e){Q.busy=false;Q.qi--;render();say(e.message);});};
 var qNext=function(){var Q=LF.sort;Q.i++;if(Q.i>=Q.ids.length){Q.fin=true;render();window.scrollTo(0,0);if(isPro())api('/api/shop/wants').then(function(d){if(LF.sort&&d.posts&&d.scope==='mine'){LF.sort.demand=d.posts.length;render();}}).catch(function(){});return;}lfQOpen();render();window.scrollTo(0,0);};
 var qSave=function(){var Q=LF.sort;Q.hist.push(JSON.stringify({c:Q.cur,qi:Q.qi}));};
 A.lfQF=function(v){LF.sf=v;render();};
 A.lfQStart=function(){if(!isPro()){A.baleGoPro();return;}var ids=lfQList().filter(function(k){return !k.srt;}).slice(0,10).map(function(k){return k.sid;});if(!ids.length)return;LF.sort={ids:ids,i:0,doneN:0,fin:false};lfQOpen();render();window.scrollTo(0,0);};
 A.lfQEnd=function(){LF.sort=null;render();window.scrollTo(0,0);};
 A.lfQSee=function(){LF.sort=null;S.sTab='looking';render();window.scrollTo(0,0);};
 A.lfQG=function(v){var c=LF.sort.cur;c.g=v;if(!lfType(v,c.guess))c.guess='';render();};
 A.lfQElse=function(){LF.sort.cur.grid=true;render();};
 A.lfQA=function(v){var Q=LF.sort,c=Q.cur,q=lfQs(c)[Q.qi];if(!q||Q.busy)return;qSave();
  if(q.k==='type'){if(!lfType(c.g,v)){Q.hist.pop();return;}c.type=v;c.typed=true;var keep={};LF_EXTRA.forEach(function(r){if(c.det[r[0]])keep[r[0]]=c.det[r[0]];});c.det=keep;Q.qi=-1;}
  else c.det[q.k]=v;
  qStep();};
 A.lfQCol=function(v){lfTog(LF.sort.cur.det,'colour',v,false);render();};
 A.lfQNext=function(){if(LF.sort.busy)return;qSave();qStep();};
 A.lfQNot=function(){var Q=LF.sort,q=lfQs(Q.cur)[Q.qi];if(!q||Q.busy)return;qSave();delete Q.cur.det[q.k];qStep();};
 A.lfQSkip=function(){if(LF.sort.busy)return;qNext();};
 A.lfQUndo=function(){var Q=LF.sort;if(!Q.hist.length||Q.busy)return;var z=JSON.parse(Q.hist.pop());Q.cur=z.c;Q.qi=z.qi;render();};
 // sellers' Looking for page
 A.lfZRetry=function(){LF.shop=null;render();};
 A.lfZScope=function(v){LF.shop.scope=v;LF.shop.type='';lfShopLoad(true);};
 A.lfZSort=function(v){LF.shop.sort=v;lfShopLoad(true);};
 A.lfZType=function(v){LF.shop.type=v;lfShopLoad(true);};
 A.lfZBack=function(){LF.shop.pick=null;lfShopLoad(true);render();window.scrollTo(0,0);};
 A.lfZPick=function(v){var Z=LF.shop;var p=Z.posts.filter(function(x){return x.id===Number(v);})[0];if(!p)return;Z.pick={post:p,busy:true,pieces:[],offered:[]};render();window.scrollTo(0,0);
  api('/api/shop/wants/'+p.id+'/pieces').then(function(d){Z.pick={post:p,pieces:d.pieces||[],offered:d.offered||[]};render();}).catch(function(e){Z.pick={post:p,err:true,pieces:[],offered:[]};render();say(e.message);});};
 A.lfZHave=function(v){var Z=LF.shop,K=Z.pick;if(!K||K.sending)return;K.sending=true;
  api('/api/shop/wants/'+K.post.id+'/have',{method:'POST',body:{item:Number(v)}}).then(function(){K.sending=false;K.offered.push(Number(v));if(Z.left)Z.left--;render();say('Sent. The buyer has been told about your piece.');}).catch(function(e){K.sending=false;say(e.message);});};
 A.lfZReport=function(v){if(LF.repAsk!==v){LF.repAsk=v;say('Tap “Report this post” again to send it to Kabati.');return;}LF.repAsk=null;api('/api/shop/wants/'+v+'/report',{method:'POST',body:{why:'Reported from the shop’s Looking for page'}}).then(function(){say('Reported. Kabati will look at it.');}).catch(function(e){say(e.message);});};
 // typing in the post form (kept without redrawing the screen)
 document.addEventListener('input',function(e){var el=e.target,k=el&&el.getAttribute&&el.getAttribute('data-lf');if(el&&el.getAttribute&&el.getAttribute('data-lfp')&&LF.addP){LF.addP.name=el.value;return;}if(!k||!LF.form)return;if(k==='max'){var n=Math.round(Number(String(el.value).replace(/[^\d]/g,'')))||0;LF.form.max=Math.min(1000000,n);}else LF.form[k]=el.value;});
 document.addEventListener('change',function(e){var el=e.target;if(!el||!el.getAttribute||!el.getAttribute('data-lff')||!LF.form)return;var f=el.files&&el.files[0];el.value='';if(!f)return;var F=LF.form;F.upBusy=true;render();var src=URL.createObjectURL(f);
  uploadSrc(src).then(function(url){F.upBusy=false;F.photo=url;render();}).catch(function(err){F.upBusy=false;render();say(err&&err.message||'The photo didn’t upload. Try again.');});});
}
function lfH(){if(LFD&&!LF.h){LF.h=1;lfHandlers();}}
function installLooking(){if(!REAL)return;
 NTYPE.want='Looking For alerts';
 NTYPE.lfshop='Looking For posts for your shop';
 A.lfGo=function(){S.mode='buyer';S.sheet=null;go('looking');window.scrollTo(0,0);};
 TABIC.looking='<circle cx="10.5" cy="10.5" r="6.5"/><path d="M15.5 15.5 L21 21M10.5 7.8v5.4M7.8 10.5h5.4"/>';
 // An alert's link (/?looking=<post>) opens that post's pieces.
 try{var q=new URLSearchParams(location.search);var lk=q.get('looking');if(q.get('seller')==='looking'){S.mode='seller';S.sTab='looking';S.sheet=null;q.delete('seller');var qz=q.toString();history.replaceState(null,'',location.pathname+(qz?'?'+qz:''));}
  if(lk){S.mode='buyer';S.screen='looking';S.sheet=null;LF.openId=Number(lk)||0;q.delete('looking');var qs=q.toString();history.replaceState(null,'',location.pathname+(qs?'?'+qs:''));}}catch(e){}
}
// Called when the Looking for screen is drawn: load the posts once, then open the post an alert pointed at.
function lfTick(){var who=ME.user?ME.user.email:'';if(LF.who!==who){LF.who=who;LF.posts=null;LF.form=null;LF.view=null;LF.err=false;}if(S.screen!=='looking'||!ME.user)return;lfH();if(LF.posts===null&&!LF.busy&&!LF.err)setTimeout(function(){lfLoad();},0);
 if(LF.openId&&LF.posts&&LF.h){var id=LF.openId;LF.openId=0;var op=LF.posts.filter(function(p){return p.id===id;})[0];if(op)LF.tab=op.who||'';if(op&&!op.ended&&A.lfOpen)setTimeout(function(){A.lfOpen(id);},0);}}
