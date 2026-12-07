// ---- Orders on the server: payment requests, payments, delivery. The screens are the same as the
// test version; the data and every step that matters (paid, code, delivered) go through Kabati's server.
var RQX=[],PAYCTX=null,ORD={sell:false,buy:false,pendingReq:null};
function numId(v){return Number(String(v||'').replace(/^[a-z]+/i,''));}
function logTxt(ms){if(!ms)return '';if(typeof ms==='string')return ms;var d=new Date(ms);var h=d.getHours(),mi=d.getMinutes();return d.getDate()+' '+['Jan','Feb','Mar','Apr','May','Jun','Jul','Aug','Sep','Oct','Nov','Dec'][d.getMonth()]+', '+((h%12)||12)+':'+String(mi).padStart(2,'0')+(h<12?'am':'pm');}
function mapLog(o){var l={};Object.keys(o.log||{}).forEach(function(k){l[k]=logTxt(o.log[k]);});o.log=l;return o;}
function payLink(code){return location.host+'/?p='+code;}
function loadSellerOrders(){if(!ME.user||!MY)return Promise.resolve();return api('/api/reqs').then(function(d){
  S.preqs=(d.reqs||[]).map(function(r){r.made=r.made||Date.now();return r;});
  S.sOrders=(d.orders||[]).map(mapLog);
  S.holds={};S.preqs.forEach(function(r){if(r.status==='waiting')r.items.forEach(function(x){S.holds[x.id]=r.id;});});
  if(d.pay){S.pay=Object.assign({},S.pay,d.pay);MYPAY=true;}ORD.sell=true;render();}).catch(function(){});}
var MYPAY=false;
function loadBuyerOrders(){if(!ME.user)return Promise.resolve();return api('/api/orders').then(function(d){
  var os=(d.orders||[]).map(mapLog);
  (d.waiting||[]).forEach(function(w){if(!w.mpesa&&!w.podAll)return;os.unshift({oid:'o'+w.reqId,reqId:w.reqId,for:w.for||'',shop:'@'+w.shopKey,shopKey:w.shopKey,items:w.items,total:w.total,ship:w.ship,mpesa:w.mpesa,status:'confirming',details:null,log:{},codeMode:'off',method:'delivery'});});
  S.orders=os;ORD.buy=true;render();}).catch(function(){});}
function reloadOrders(){return Promise.all([loadSellerOrders(),loadBuyerOrders()]);}
function openPayLink(code){api('/api/req/'+code).then(function(d){var r=d.req;r.id='r'+r.sid;RQX=RQX.filter(function(x){return x.code!==r.code;});RQX.push(r);
  if(r.taken&&!r.mine){say('Someone else has already paid on this link. Ask the shop for a new one.');}
  if(r.status==='paid'&&r.mine){loadBuyerOrders().then(function(){S.mode='buyer';go('purchases');});return;}
  if(r.status!=='waiting'){say(r.status==='paid'?'This order is already paid.':'This payment link has ended. Ask the shop for a new one.');return;}
  A.rqOpen(r.id);}).catch(function(e){say(e.message||'This payment link isn’t on Kabati.');});}
function rqShopKey(r){return (REAL&&r&&r.shop)||'mtumba_queen';}
function rqShopName(r){var k=rqShopKey(r);return (SHOPS[k]&&SHOPS[k].handle)||(r&&r.shopName)||'@'+k;}

// Seller makes a payment request.
function ordCreate(){var R=S.rq;if(!MYPAY){S.sheet='payset';render();say('First add how buyers pay you: your M-Pesa till, Pochi or number.');return;}
 var op=popt(R.opt);var ids=Object.keys(R.sel);if(!R.buyer.trim()){say('Add the buyer’s Instagram or phone.');return;}if(!ids.length){say('Tap the pieces they’re buying.');return;}
 if(ids.some(function(k){return !(Number(R.sel[k])>0);})){say('Add the agreed price for each piece.');return;}
 if(R.addTo){say('Adding pieces to an order is coming soon. For now, make a new payment request.');return;}
 var dv=op.mode==='fixed'?op.price:(op.mode==='free'?0:Number(String(R.deliv).replace(/\D/g,'')));if(op.mode==='dm'&&!dv){say('Add the delivery price you agreed.');return;}
 var b=R.buyer.trim();if(/^[a-z0-9._]+$/i.test(b))b='@'+b;
 var body={buyer:b,items:ids.map(function(k){return {id:Number(k),price:Number(R.sel[k])};}),opt:op.id,deliv:dv,pod:!!R.pod,podAll:S.pay.rule==='pod'&&op.id==='home'&&!!R.podAll,hold:R.hold,codeMode:rqCodeOn(R,op)?'on':'off'};
 api('/api/reqs',{method:'POST',body:body}).then(function(d){var r=d.req;S.preqs.unshift(r);r.items.forEach(function(x){S.holds[x.id]=r.id;});S.sheet=null;S.sTab='orders';render();A.rqShare(r.id);loadMine();}).catch(function(e){say(e.message||'Couldn’t make the request. Try again.');});}

// Buyer sends the M-Pesa code and delivery details.
function ordSend(v){var r=rqById(v);if(!r)return;PAYCTX=r.pay||null;var op=popt(r.opt);var d=S.ship;var PMs=parseMpesa(S.mpesaIn);var code=PMs.code;
 if(!ME.user){ORD.pendingReq=r.code;try{localStorage.setItem('kb_preq',r.code);}catch(e){}A.signInOpen();say('Sign in to send your payment, so you can track the order.');return;}
 if(!d.name.trim()||!d.phone.trim()){say('Add the name and phone for the parcel.');return;}if(op.how==='home'&&!String(d.area||'').trim()){say('Add your area and building so the rider can find you.');return;}
 if(d.map&&String(d.map).trim()&&!isMapLink(d.map)){say('That doesn’t look like a Google Maps link. Remove it or paste the link from Share in Google Maps.');return;}
 if(op.how==='parcel'&&(!String(d.company||'').trim()||!String(d.town||'').trim())){say('Add the bus company and the office to collect from.');return;}if(op.agent&&!String(d.point||'').trim()){say('Add the Pickup Mtaani agent you’ll collect from.');return;}
 if(!code&&!r.podAll){say('Paste your M-Pesa message, or type the 10-character code like TKR4X9AB2C.');return;}
 api('/api/req/'+r.code+'/pay',{method:'POST',body:{mpesa:code||'',mpesaMsg:PMs,ship:Object.assign({},d,{how:op.how}),for:PPL.payFor||''}}).then(function(){S.mpesaIn='';if(PPL.payFor){var pp=pplP(PPL.payFor);if(pp)pp.ship=Object.assign({},d);if(PPL.myShip)S.ship=Object.assign({},PPL.myShip,{how:S.ship.how});}PPL.payFor=null;try{localStorage.removeItem('kb_preq');}catch(e){}r.status='waiting';r.mpesa=code||'ON-DELIVERY';return loadBuyerOrders();}).then(function(){go('purchases');say(r.podAll?'Order sent to '+rqShopName(r)+'. You’ll pay when it arrives.':'Code sent to '+rqShopName(r)+'. You’ll get an alert when they confirm.');}).catch(function(e){say(e.message||'Couldn’t send. Try again.');});}

function ordCall(path,body,okMsg,then){return api(path,{method:'POST',body:body||{}}).then(function(d){if(okMsg)say(okMsg);return reloadOrders().then(function(){if(then)then(d);});}).catch(function(e){say(e.message||'Couldn’t update. Try again.');reloadOrders();});}
function soById(v){return S.sOrders.filter(function(x){return x.oid===v;})[0];}

// Seller marks an order on the way / ready for pickup, with the rider, courier, bus or pickup details.
function ordSendDetails(v){var o=soById(v);if(!o)return;var F=S.sForm;var d={type:F.type};
 if(F.type==='rider'){if(!String(F.name||'').trim()||!String(F.eta||'').trim()){say('Add the rider’s name and when they’ll arrive.');return;}d.name=F.name;d.phone=F.phone||'';d.plate=F.plate||'';d.eta=F.eta;}
 if(F.type==='courier'){if(!String(F.company||'').trim()||!String(F.waybill||'').trim()){say('Add the courier and waybill number.');return;}d.company=F.company;d.waybill=F.waybill;d.eta=F.eta||'';}
 if(F.type==='bus'){if(!String(F.company||'').trim()||!String(F.waybill||'').trim()){say('Add the company and parcel number.');return;}d.company=F.company;d.route=F.route||'';d.waybill=F.waybill;d.place=F.place||'';}
 if(F.type==='pickup'){d.place=F.place;d.hours=F.hours;}
 var to=F.type==='pickup'?'ready':'onway';S.sFormFor=null;
 ordCall('/api/orders/'+numId(v)+'/step',{status:to,details:d},to==='ready'?'Marked ready for pickup. '+o.buyer+' has been told.':'Marked on the way. '+o.buyer+' has been told'+(o.codeMode==='on'?' and can see their delivery code':'')+'.');}
