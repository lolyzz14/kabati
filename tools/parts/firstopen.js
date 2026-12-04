// ---- First open (4 Dec 2026): a welcome card over Picks for people who aren't signed in yet, the sign-in card's
// wording per way in, the email check (typo hint), and the code step (tries left, checks itself at 6 digits).
var FO={from:null,back:false,chosen:false};
var FO_KNOWN=['gmail.com','yahoo.com','outlook.com','hotmail.com','icloud.com','ymail.com'];
function foOk(e){return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(String(e||'').trim());}
// The i dot that fades through the awning colours. All dots on screen share one clock, so they change together
// and don't restart when the screen redraws.
function kiDot(){return '<span class="ki" aria-hidden="true" style="animation-delay:-'+(Date.now()%12000)+'ms">ı</span><span class="sr">i</span>';}
function kabatiDot(t){var i=t.indexOf('Kabati');return i<0?esc(t):esc(t.slice(0,i))+'Kabat'+kiDot()+esc(t.slice(i+6));}
// "Did you mean …@gmail.com?" for a domain one or two letters off a common one.
function foTypo(e){e=String(e||'').trim();var at=e.lastIndexOf('@');if(at<1)return '';var d=e.slice(at+1).toLowerCase();if(d.length<5||FO_KNOWN.indexOf(d)>=0)return '';
 var lev=function(a,b){var p=[],i,j;for(i=0;i<=a.length;i++){p[i]=[i];for(j=1;j<=b.length;j++)p[i][j]=i===0?j:Math.min(p[i-1][j]+1,p[i][j-1]+1,p[i-1][j-1]+(a[i-1]===b[j-1]?0:1));}return p[a.length][b.length];};
 var best=FO_KNOWN.map(function(k){return [lev(d,k),k];}).sort(function(x,y){return x[0]-y[0];})[0];return best[0]<=2?e.slice(0,at+1)+best[1]:'';}

// The welcome card for someone who isn't signed in (shown once per phone, over Picks).
function foWelcome(){var gate=plOn()&&ME.pilot.gate;
 return '<p class="serif" style="margin:0 44px 4px 0;font-size:26px;font-weight:800;line-height:1.2">'+kabatiDot('Welcome to Kabati')+'</p><p class="small muted" style="margin:0 0 12px">What would you like to do?</p>'
  +'<div class="stack" style="gap:10px;background:var(--card);border:2px solid var(--ink);border-radius:16px;padding:14px 16px"><div class="row" style="gap:12px;align-items:center;flex-wrap:nowrap"><span aria-hidden="true" style="font-size:28px">🛍️</span><span><strong style="display:block;font-size:17px">Shop</strong><span class="small muted">Find pieces from Kenyan Instagram shops, in your size.</span></span></div>'
  +'<button class="pill dark" style="width:100%;min-height:48px;font-size:15px" data-a="foBrowse">Start browsing</button>'
  +'<p class="tiny muted" style="margin:0;line-height:1.5">Just browsing? No sign-up needed. Want to save pieces, follow shops and get alerts? <button class="link tiny" style="padding:0" data-a="foSign" data-v="buyer">Create an account</button></p></div>'
  +'<div class="stack" style="gap:10px;background:var(--card);border:1.5px solid var(--line);border-radius:16px;padding:14px 16px;margin-top:10px"><div class="row" style="gap:12px;align-items:center;flex-wrap:nowrap"><span aria-hidden="true" style="font-size:28px">🏷️</span><span><strong style="display:block;font-size:17px">Sell</strong><span class="small muted">Your stock and orders in one place. Free to open.</span></span></div>'
  +'<div class="stack" style="gap:5px">'+SM_PTS.map(function(p){return '<p class="small" style="margin:0;line-height:1.45;display:flex;gap:8px"><span aria-hidden="true">'+p[0]+'</span><span>'+p[1]+'</span></p>';}).join('')+'</div>'
  +'<button class="pill" style="width:100%;min-height:48px;font-size:15px;border-color:var(--ink)" data-a="foSign" data-v="seller">Open your shop</button>'
  +(gate?'<p class="tiny muted" style="margin:-2px 0 0;text-align:center">Shops join with an invite during the pilot.</p>':'')+'</div>'
  +'<p class="small" style="margin:14px 0 0;text-align:center">Already have an account? <button class="link small" style="padding:0" data-a="foSign" data-v="">Sign in</button></p>';}

// The sign-in card.
function foSignSheet(){var G=ME.signIn||{},f=FO.from,h='';
 var inBox='width:100%;box-sizing:border-box;border:2px solid var(--ink);border-radius:12px;padding:12px;background:var(--card);color:var(--ink)';
 if(SI.step==='code'){var cl=!!(SI.locked||SI.expired);
  h+='<p class="h2" style="margin:0 44px 4px 0">Enter your code</p><p class="small muted" style="margin:0 0 12px;line-height:1.5">We sent a 6-digit code to <strong style="color:var(--ink)">'+esc(SI.email)+'</strong>. Check your spam folder if it’s not there.'+(SI.dev?' (Test code: '+esc(SI.dev)+')':'')+'</p>';
  h+='<label class="lbl" for="sicode">Code</label><input id="sicode" type="text" inputmode="numeric" autocomplete="one-time-code" maxlength="6" data-in="siCode" value="'+esc(SI.code)+'" placeholder="······"'+(cl?' disabled':'')+' style="'+inBox+';font:800 24px ui-monospace,monospace;letter-spacing:.3em;text-align:center'+(SI.bad?';border-color:#C8102E':'')+(cl?';opacity:.4':'')+'">';
  if(SI.sent&&!SI.err)h+='<p class="small" role="status" style="margin:8px 0 0;background:#E3F1E8;border-radius:10px;padding:7px 12px;line-height:1.5">New code sent to '+esc(SI.email)+'. It can take a minute to arrive.</p>';
  h+='<p id="sicodemsg" class="small" role="alert" style="margin:8px 0 0;background:#FBE7E3;border-radius:10px;padding:7px 12px;line-height:1.5'+(SI.err?'':';display:none')+'">'+esc(SI.err||'')+'</p>';
  if(cl)h+='<button class="pill dark" style="width:100%;margin-top:10px;min-height:50px" data-a="siResend"'+(SI.busy?' disabled':'')+'>'+(SI.busy?'Sending…':'Send a new code')+'</button>';
  else h+='<button class="pill dark" style="width:100%;margin-top:10px;min-height:50px" data-a="siVerify"'+(SI.busy?' disabled':'')+'>'+(SI.busy?'Checking…':(f==='buyer'?'Create account':'Sign in'))+'</button><p class="small" style="margin:12px 0 0;text-align:center">Didn’t get it? <button class="link small" style="padding:0" data-a="siResend">Send again</button></p>';
  h+='<p style="margin:4px 0 0;text-align:center"><button class="link tiny" style="font-weight:400" data-a="siBack">Use a different email</button></p>';
 }else{var t=f==='buyer'?'Create your Kabati account':f==='seller'?'Sign in to open your shop':'Sign in to Kabati';
  var sub=f==='buyer'?'Use Google or your email. No password needed.':f==='seller'?'New to Kabati? This makes your account too. No password needed.':'No password needed.';
  h+='<p class="h2" style="margin:0 44px 4px 0">'+kabatiDot(t)+'</p><p class="small muted" style="margin:0 0 14px;line-height:1.5">'+sub+'</p>'+pilotSignNote();
  h+=G.google?'<a class="pill" href="/api/auth/google" style="display:flex;align-items:center;justify-content:center;gap:10px;width:100%;min-height:50px;text-decoration:none;color:var(--ink)"><svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true"><path fill="#EA4335" d="M24 9.5c3.5 0 6.6 1.2 9.1 3.6l6.8-6.8C35.8 2.4 30.3 0 24 0 14.6 0 6.6 5.4 2.7 13.3l7.9 6.1C12.5 13.6 17.8 9.5 24 9.5z"/><path fill="#4285F4" d="M46.5 24.5c0-1.6-.1-3.1-.4-4.5H24v9h12.7c-.6 3-2.3 5.5-4.8 7.2l7.7 6c4.5-4.2 6.9-10.3 6.9-17.7z"/><path fill="#FBBC05" d="M10.6 28.6c-.5-1.4-.8-3-.8-4.6s.3-3.2.8-4.6l-7.9-6.1C1 16.6 0 20.2 0 24s1 7.4 2.7 10.7l7.9-6.1z"/><path fill="#34A853" d="M24 48c6.5 0 11.9-2.1 15.9-5.8l-7.7-6c-2.2 1.5-5 2.3-8.2 2.3-6.2 0-11.5-4.1-13.4-9.8l-7.9 6.1C6.6 42.6 14.6 48 24 48z"/></svg>Continue with Google</a>':'<p class="small muted" style="margin:0">Google sign-in is being set up.</p>';
  h+='<div class="row" style="align-items:center;gap:10px;margin:16px 0"><span style="flex:1;border-top:1px solid var(--line)"></span><span class="tiny muted">or</span><span style="flex:1;border-top:1px solid var(--line)"></span></div>';
  if(G.email){var ok=foOk(SI.email),ty=foTypo(SI.email);
   h+='<label class="lbl" for="siemail">Email</label><input id="siemail" type="email" autocomplete="email" inputmode="email" data-in="siEmail" value="'+esc(SI.email)+'" placeholder="you@example.com" style="'+inBox+';font-size:16px">';
   h+='<p id="sityp" class="small" style="margin:8px 0 0'+(ty?'':';display:none')+'">Did you mean <button class="link small" style="padding:0" data-a="siFix">'+esc(ty)+'</button>?</p>';
   h+='<p id="siemsg" class="small" role="alert" style="margin:8px 0 0;background:#FBE7E3;border-radius:10px;padding:7px 12px;line-height:1.5'+(SI.err?'':';display:none')+'">'+esc(SI.err||'')+'</p>';
   h+='<button id="sisend" class="pill dark" style="width:100%;margin-top:10px;min-height:50px'+(ok?'':';opacity:.4')+'" aria-disabled="'+(!ok)+'" data-a="siSend"'+(SI.busy?' disabled':'')+'>'+(SI.busy?'Sending…':'Send code')+'</button>';}
  else h+='<p class="small muted" style="margin:0">Sign-in with an email code is coming soon.</p>';
  if(FO.back)h+='<p style="margin:12px 0 0;text-align:center"><button class="link tiny" style="font-weight:400" data-a="foBack">‹ Back</button></p>';}
 h+='<p class="tiny muted" style="margin:16px 0 0;line-height:1.5">By signing in, you agree to how Kabati uses your information in our <a href="/privacy.html" style="color:inherit">privacy policy</a>.</p>';
 return h;}

// The empty feed: before any shop has pieces live, say so instead of "Nothing fits these filters".
function foNoFilters(){var z=S.size,d=prof().size;var same=!z||(Array.isArray(z)&&!z.length)||JSON.stringify(z)===JSON.stringify(d);
 return S.cat==='all'&&!S.sub&&(!S.area||S.area==='all')&&!S.via&&!S.maxPrice&&!String(S.query||'').trim()&&same&&!S.deck;}

// After signing in from the welcome card (email code here, or Google's round trip): go where they chose.
function foAfter(){var v=null;try{v=localStorage.getItem('kb_after');}catch(e){}if(v===null||!ME.user)return;try{localStorage.removeItem('kb_after');}catch(e){}
 if(v==='buyer'||v==='seller'){FO.chosen=true;A.welcomeGo(v);}}
function foEmailUi(){var el=document.getElementById('siemail');if(!el)return;var ok=foOk(el.value),ty=foTypo(el.value);
 var b=document.getElementById('sisend');if(b){b.style.opacity=ok?'':'.4';b.setAttribute('aria-disabled',String(!ok));}
 var t=document.getElementById('sityp');if(t){t.style.display=ty?'':'none';var tb=t.querySelector('button');if(tb)tb.textContent=ty;}
 var m=document.getElementById('siemsg');if(m&&SI.err){SI.err='';m.style.display='none';}}
function foCodeFocus(){setTimeout(function(){var c=document.getElementById('sicode');if(c&&!c.disabled){c.focus();try{c.setSelectionRange(c.value.length,c.value.length);}catch(e){}}},0);}
function foPost(u,b){return fetch(u,{method:'POST',credentials:'same-origin',headers:{'content-type':'application/json'},body:JSON.stringify(b)}).then(function(r){return r.json().then(function(d){return {ok:r.ok,d:d};});});}

// TEST ONLY (Liz, 4 Dec 2026): remove after testing. Opening /?welcome=again shows the welcome card again and makes
// this phone show "↺ Show welcome again (test)" at the bottom of Picks while signed out. Other visitors never see it.
function foTester(){try{if(ME.user&&ME.user.admin)localStorage.setItem('kb_fo_tester','1');return localStorage.getItem('kb_fo_tester')==='1';}catch(e){return false;}}
function foTestLink(){return foTester()&&!ME.user&&S.mode==='buyer'&&S.screen==='feed'?'<p style="margin:14px 0 0;text-align:center"><button class="link tiny" style="font-weight:400" data-a="foAgain">↺ Show welcome again (test)</button></p>':'';}

function installFirstOpen(){
 var _so=A.signOut;A.signOut=function(){foTester();return _so.apply(this,arguments);};
 A.foAgain=function(){if(ME.user){say('Sign out first to see the welcome card.');return;}FO.from=null;FO.back=false;S.mode='buyer';S.screen='feed';S.sheet='welcome';render();};
 var again=/[?&]welcome=again\b/.test(location.search);
 if(again){try{localStorage.setItem('kb_fo_tester','1');localStorage.removeItem('kb_fo');}catch(e){}try{history.replaceState(null,'',location.pathname);}catch(e){}}
 var fresh=function(){return {code:'',bad:false,lastBad:'',locked:false,expired:false,sent:false};};
 A.foBrowse=function(){S.sheet=null;render();};
 A.foSign=function(v){FO.from=v||'';FO.back=true;try{localStorage.setItem('kb_after',v||'');}catch(e){}SI=Object.assign({step:'start',email:SI.email||'',busy:false,err:''},fresh());S.sheet='signin';render();};
 A.foBack=function(){try{localStorage.removeItem('kb_after');}catch(e){}SI.err='';S.sheet='welcome';render();};
 // Any other way into sign-in (⋯ menu, a nudge): the wording follows where they are, and no welcome choice is applied.
 A.signInOpen=function(){FO.from=S.mode==='seller'?'seller':'';FO.back=false;try{localStorage.removeItem('kb_after');}catch(e){}SI=Object.assign({step:'start',email:SI.email||'',busy:false,err:''},fresh());S.sheet='signin';render();};
 A.siBack=function(){SI=Object.assign(SI,fresh(),{step:'start',err:''});render();};
 A.siFix=function(){SI.email=foTypo(SI.email)||SI.email;SI.err='';render();};
 A.siSend=function(){var e=String(SI.email||'').trim();if(!foOk(e)){SI.err='Type your full email, like name@gmail.com.';render();return;}SI.busy=true;SI.err='';render();
  foPost('/api/auth/email/start',{email:e}).then(function(x){SI.busy=false;if(!x.ok){SI.err=x.d.error||'Something went wrong.';render();return;}SI=Object.assign(SI,fresh(),{step:'code',email:e,dev:x.d.devCode||''});render();foCodeFocus();}).catch(function(){SI.busy=false;SI.err='No connection. Try again.';render();});};
 A.siResend=function(){if(SI.busy)return;SI.busy=true;SI.err='';render();
  foPost('/api/auth/email/start',{email:SI.email}).then(function(x){SI.busy=false;if(!x.ok){SI.err=x.d.error||'Something went wrong.';render();return;}SI=Object.assign(SI,fresh(),{sent:true,dev:x.d.devCode||''});render();foCodeFocus();}).catch(function(){SI.busy=false;SI.err='No connection. Try again.';render();});};
 A.siVerify=function(){if(SI.busy||SI.locked||SI.expired)return;var c=String(SI.code||'').replace(/\D/g,'');
  if(c.length!==6){SI.err='Type the 6-digit code from the email.';SI.bad=false;render();foCodeFocus();return;}
  if(c===SI.lastBad){render();foCodeFocus();return;}  // the same wrong code again: no try used
  SI.busy=true;SI.err='';SI.sent=false;render();
  foPost('/api/auth/email/verify',{email:SI.email,code:c}).then(function(x){SI.busy=false;
   if(!x.ok){var d=x.d||{};SI.err=d.error||'Something went wrong.';
    if(d.left!=null){SI.bad=true;SI.lastBad=c;SI.err='That code isn’t right. '+d.left+(d.left===1?' try left.':' tries left.');}
    if(d.locked){SI.bad=true;SI.lastBad=c;SI.locked=true;}
    if(d.expired)SI.expired=true;
    render();foCodeFocus();return;}
   ME.user=x.d.user;S.sheet=null;SI={step:'start',email:'',code:'',busy:false,err:''};render();say('Signed in as '+ME.user.email+'.');foAfter();loadMine();loadMe();}).catch(function(){SI.busy=false;SI.err='No connection. Try again.';render();});};
 // Live checks while typing, without redrawing the card (so the keyboard stays up).
 document.addEventListener('input',function(e){var el=e.target;if(!el||!el.id)return;
  if(el.id==='siemail'){SI.email=el.value;foEmailUi();}
  if(el.id==='sicode'){var c=el.value.replace(/\D/g,'').slice(0,6);if(c!==el.value)el.value=c;SI.code=c;
   if(SI.err||SI.bad||SI.sent){SI.err='';SI.bad=false;SI.sent=false;el.style.borderColor='';var m=document.getElementById('sicodemsg');if(m)m.style.display='none';}
   if(c.length===6&&c!==SI.lastBad)A.siVerify();}});
 // Google sign-in comes back to a fresh page: apply the welcome choice once /api/me has answered.
 var pend=null;try{pend=localStorage.getItem('kb_after');}catch(e){}
 if(pend==='buyer'||pend==='seller'){FO.chosen=true;var n=0,t=setInterval(function(){n++;if(ME&&ME.user){clearInterval(t);foAfter();}else if(n>40){clearInterval(t);FO.chosen=false;}},250);}
 // First open on this phone, not signed in, landing on Picks: show the welcome card once.
 var seen=null;try{seen=localStorage.getItem('kb_fo');}catch(e){}
 // Automated test browsers skip it (so older tests can tap straight into the app) unless a test asks for it.
 try{if(navigator.webdriver&&localStorage.getItem('kb_fo_test')!=='1'&&!again)seen='1';}catch(e){}
 if(!seen&&!ME.user&&!S.sheet&&S.mode==='buyer'&&S.screen==='feed'&&!PIL.code&&!(typeof PENDSHOP!=='undefined'&&PENDSHOP)&&!(typeof FQPEND!=='undefined'&&FQPEND)&&(again||!/[?&](p|invite|orders|alerts|seller|admin|signin|welcome|shop|pilot)=/.test(location.search))){
  S.sheet='welcome';try{localStorage.setItem('kb_fo','1');}catch(e){}}
 else if(again&&!ME.user){S.mode='buyer';S.screen='feed';S.sheet='welcome';}  // test address: show it whatever else is saved on the phone
 else{try{localStorage.setItem('kb_fo','1');}catch(e){}}
}
