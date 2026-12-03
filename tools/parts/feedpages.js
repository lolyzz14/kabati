// ---- Stage 7c: the feed in pages. The server filters, searches and orders every live piece on Kabati and sends
// 40 at a time; the next 40 load while the buyer swipes towards the end. Shop pages, saved pieces, followed shops,
// alerts and links ask the server for just the pieces and shops they need.
var FQ={key:'',ids:{},n:0,done:false,busy:false,err:false,p:null},FQS={};
function fqParams(){var z=S.size?(Array.isArray(S.size)?S.size:[S.size]).join(','):'';
 return {cat:S.cat||'all',sub:S.sub||'',g:isMen()?'m':'w',size:z,area:S.area&&S.area!=='all'?S.area:'',via:S.via||'',max:S.maxPrice||'',q:String(S.query||'').trim().toLowerCase().replace('#',''),sort:S.sort==='low'||S.sort==='want'?S.sort:'new',x:MY&&MY.key||''};}
function fqQs(p){return Object.keys(p).filter(function(k){return p[k]!==''&&p[k]!==null&&p[k]!==undefined;}).map(function(k){return k+'='+encodeURIComponent(p[k]);}).join('&');}
// Pieces and shops from the server join what the phone already has (a newer copy replaces an older one).
function fqAdd(d){var myKey=MY&&MY.key;(d.shops||[]).forEach(function(sh){if(sh.key===myKey)return;SHOPS[sh.key]=realShop(sh);SHOPMETA[sh.key]=realMeta(sh);});
 var at={};ITEMS.forEach(function(x,j){at[x.id]=j;});
 (d.items||[]).forEach(function(it){if(it.shop===myKey||!SHOPS[it.shop])return;var p=realPiece(it);if(at[p.id]!==undefined)ITEMS[at[p.id]]=p;else{at[p.id]=ITEMS.length;ITEMS.push(p);}});}
function fqMore(){if(FQ.busy||FQ.done)return FQ.p||Promise.resolve();FQ.busy=true;var key=FQ.key;
 FQ.p=api('/api/feed?'+fqQs(fqParams())+'&o='+FQ.n).then(function(d){if(key!==FQ.key)return;fqAdd(d);(d.items||[]).forEach(function(it){FQ.ids[it.id]=1;});FQ.n=d.next||FQ.n+(d.items||[]).length;FQ.done=!!d.done;FQ.busy=false;FQ.err=false;REALOK=true;fqPendShop();render();})
  .catch(function(){if(key!==FQ.key)return;FQ.busy=false;FQ.err=true;REALOK=true;render();});return FQ.p;}
function fqCheck(){if(!REAL)return;var k=JSON.stringify(fqParams());if(k!==FQ.key){FQ={key:k,ids:{},n:0,done:false,busy:false,err:false,p:null};fqMore();}}
function fqReset(){FQ.key='';fqCheck();return FQ.p||Promise.resolve();}
// Near the end of what's loaded: get the next page.
function fqNear(len){if(REAL&&!S.deck&&!FQ.done&&!FQ.busy&&!FQ.err&&S.idx>=len-8)setTimeout(fqMore,0);}
function fqEndCard(){if(!REAL||S.deck)return '';
 if(FQ.err)return '<section class="wrap" style="margin-top:24px"><div class="polaroid stack" style="text-align:center;align-items:center"><p class="small" style="margin:0">Couldn’t load more pieces. Check your internet and try again.</p><button class="pill mustard" data-a="fqRetry">Try again</button></div></section>';
 if(!FQ.done)return '<section class="wrap" style="margin-top:24px"><div class="polaroid stack" style="text-align:center;align-items:center"><p class="small muted" style="margin:0">Loading more pieces…</p></div></section>';
 return '';}
// A shop page: all of that shop's pieces (once a minute at most).
function fqShop(k){if(!REAL||!k||k==='mtumba_queen')return Promise.resolve();var f=FQS[k];if(f&&(f==='busy'||Date.now()-f<60000))return Promise.resolve();FQS[k]='busy';
 return api('/api/feed?shop='+encodeURIComponent(k)+(MY&&MY.key?'&x='+encodeURIComponent(MY.key):'')).then(function(d){fqAdd(d);FQS[k]=Date.now();render();}).catch(function(){delete FQS[k];render();});}
var FQPEND;function fqPendShop(){if(!FQPEND)return;var k=FQPEND;FQPEND=null;fqShop(k).then(function(){if(SHOPS[k]){S.mode='buyer';A.goShop(k);}});}
// Saved, watched or alerted pieces, and followed shops, that aren't loaded yet.
function fqIds(ids){if(!REAL)return Promise.resolve();var have={};ITEMS.forEach(function(x){have[x.id]=1;});
 var need=ids.map(Number).filter(function(n){return n>=100000&&!have[n];}).filter(function(n,j,a){return a.indexOf(n)===j;});if(!need.length)return Promise.resolve();
 var jobs=[];for(var j=0;j<need.length;j+=100)jobs.push(api('/api/feed?ids='+need.slice(j,j+100).join(',')).then(fqAdd));
 return Promise.all(jobs).then(function(){render();}).catch(function(){});}
function fqKeys(keys){if(!REAL)return Promise.resolve();var need=keys.filter(function(k){return k&&k!=='mtumba_queen'&&!SHOPS[k];});if(!need.length)return Promise.resolve();
 return api('/api/feed?keys='+need.slice(0,100).map(encodeURIComponent).join(',')).then(function(d){fqAdd(d);render();}).catch(function(){});}
function installFeedPages(){
 A.fqRetry=function(){FQ.err=false;fqMore();render();};
 var gs=A.goShop;A.goShop=function(v){fqShop(v);gs(v);};
 var vi=A.viewItem;A.viewItem=function(v){var id=Number(v);if(REAL&&!byId(id)){fqIds([id]).then(function(){vi(v);});return;}vi(v);};
}
