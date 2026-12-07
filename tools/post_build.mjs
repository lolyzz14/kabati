// Stage 7c (faster first open): runs after build_cf_front.py on public/index.html.
// 1. Removes Kabati Radio (Liz, 3 Dec 2026): its code, sheet, page and buttons.
// 2. Moves seller and admin screens, and the Kenya places list, into public/app-more.js, loaded after the first
//    screen shows (or at once when they're opened). In the page each one is a small stand-in that loads the file.
// 3. Writes public/_b/index.html.br: the page compressed as hard as Brotli goes. The worker sends it to phones
//    that accept Brotli (all current ones), instead of Cloudflare's lighter on-the-fly compression.
import fs from 'node:fs';
import zlib from 'node:zlib';
import crypto from 'node:crypto';
import * as acorn from 'acorn';

const PAGE = 'public/index.html';
let html = fs.readFileSync(PAGE, 'utf8');
const open = html.indexOf('<script>\n(function(){');
if (open < 0) throw new Error('main script not found');
const jsStart = open + '<script>'.length;
const jsEnd = html.indexOf('</script>', jsStart);
let js = html.slice(jsStart, jsEnd);

const ast = acorn.parse(js, { ecmaVersion: 2020 });
const body = ast.body[0].expression.callee.body.body; // inside (function(){ ... })()
const edits = []; // [start, end, text]
const fnDecl = name => {
  const f = body.find(n => n.type === 'FunctionDeclaration' && n.id.name === name);
  if (!f) throw new Error('function not found: ' + name);
  return f;
};
const varDecl = name => {
  const v = body.find(n => n.type === 'VariableDeclaration' && n.declarations.some(d => d.id.name === name));
  if (!v) throw new Error('var not found: ' + name);
  return v;
};

// ---------- 1. radio ----------
for (const n of ['startRadio', 'station', 'radioBar', 'radioPage', 'adminRadio']) { const f = fnDecl(n); edits.push([f.start, f.end, '']); }
{ const f = fnDecl('stopRadio'); edits.push([f.start, f.end, 'function stopRadio(){}']); }
for (const n of ['AC', 'CHORDS']) { const v = varDecl(n); edits.push([v.start, v.end, '']); }
// The radio's buttons (A.toggleRadio and friends, and the admin's station switch).
const A = varDecl('A').declarations.find(d => d.id.name === 'A').init;
for (const p of A.properties) {
  const k = p.key && (p.key.name || p.key.value);
  if (['toggleRadio', 'openRadio', 'pickStation', 'skip', 'radioOff', 'radioPage', 'aLive'].includes(k)) {
    let end = p.end; if (js[end] === ',') end++;
    edits.push([p.start, end, '']);
  }
}
// The radio page route and the radio sheet.
const cut = (from, to) => { const i = js.indexOf(from); if (i < 0 || js.indexOf(from, i + 1) >= 0) throw new Error('not unique: ' + from); edits.push([i, i + from.length, to]); };
cut("if(S.screen==='radio')h+=radioPage();", '');
{
  const i = js.indexOf(" if(S.sheet==='radio'){");
  if (i < 0) throw new Error('radio sheet not found');
  // find the matching IfStatement in the AST
  let found = null;
  acornWalk(ast, n => { if (!found && n.type === 'IfStatement' && n.start === i + 1) found = n; });
  if (!found) throw new Error('radio sheet if not parsed');
  edits.push([found.start, found.end, '']);
}

// ---------- 2. load later ----------
// Only screens that are plain "make the HTML" functions and are never rewired at start-up (checked by name).
const LATER = ['sellerOrders', 'addFlow', 'sellerHome', 'sellerStock', 'adminChecks', 'balesSheet', 'sellerSales', 'sellerLaunch',
  'postSheet', 'sellerSold', 'batchView', 'plaSettings', 'plaShops', 'adminErrors', 'sellerView', 'baleFormSheet', 'plaGmails',
  'pilotGateView', 'baleHomeCard', 'plaInvites', 'adminPilot', 'sellerIssues', 'planReceipt', 'plaFb', 'plaMade', 'baleProNote',
  'balesFree', 'baleButtons', 'baleAddPicker', 'plaStep',
  // Stage 8b: shopping for others
  'pplSheet', 'pplHandlers', 'pplSavedView', 'pplAlertsView', 'pplOrdersView', 'pplDot', 'pplTag', 'pplSave', 'pplSavedLine', 'pplChips', 'pplShareLoad', 'pplName', 'pplWhoSheet', 'pplShareSheet', 'pplSavedTop', 'pplPayFor', 'pplOrderTag',
  // Stage 8a: Looking For
  'lookingView', 'lfFormView', 'lfMatchesView', 'lfPostCard', 'lfStyleSheet', 'lfDetBody', 'lfAddBlock', 'lfHandlers', 'lfSizeRow', 'lfStockLink',
  'lfName', 'lfDetText', 'lfTile', 'lfRowHead', 'lfTog', 'lfLoad', 'lfThumb', 'lfPostLine', 'lfSizesText', 'lfNewForm', 'lfRefresh', 'lfSizeList', 'lfSvg', 'lfCat', 'lfList', 'lfHas', 'lfOpts', 'lfLabel', 'lfTypes', 'lfType', 'lfRows', 'lfLastG', 'lfCopy', 'lfG', 'lfShopView', 'lfShopPick', 'lfShopPost', 'lfSortView', 'lfStockCard', 'lfQs', 'lfQOpen', 'lfQPiece'];
const BIG = new Set(['sellerView', 'sellerHome', 'sellerStock', 'sellerOrders', 'sellerSales', 'sellerSold', 'sellerLaunch', 'addFlow', 'batchView',
  'adminChecks', 'adminErrors', 'adminPilot', 'balesSheet', 'postSheet', 'baleFormSheet', 'pilotGateView', 'planReceipt', 'lookingView', 'lfShopView', 'pplSavedView', 'pplAlertsView', 'pplOrdersView']);
let more = '';
for (const n of LATER) {
  // A moved function must only ever be called, never reassigned or passed around.
  const re = new RegExp('(?<![\\w.$\'"])' + n + '(?![\\w$])', 'g');
  let m; while ((m = re.exec(js))) {
    if (js.slice(m.index - 9, m.index) === 'function ') continue;
    if (js[m.index + n.length] !== '(') throw new Error(n + ' is used without calling it; keep it in the page');
  }
  const f = fnDecl(n);
  more += n + '=' + js.slice(f.start, f.end) + ';\n';
  edits.push([f.start, f.end, 'function ' + n + '(){return kbMore(' + (BIG.has(n) ? 1 : 0) + ');}']);
}
{ // the Kenya places list (only the place picker uses it)
  const v = varDecl('PLACES');
  const d = v.declarations.find(x => x.id.name === 'PLACES');
  more += 'PLACES=' + js.slice(d.init.start, d.init.end) + ';PLIDX=null;\n';
  edits.push([d.init.start, d.init.end, '[]']);
}

{ // Stage 8a: the type lists and drawings (tools/data/styles.json)
  const v = varDecl('LFD');
  const d = v.declarations.find(x => x.id.name === 'LFD');
  more += 'LFD=' + js.slice(d.init.start, d.init.end) + ';\n';
  edits.push([d.init.start, d.init.end, 'null']);
}

edits.sort((a, b) => b[0] - a[0]);
for (let k = 1; k < edits.length; k++) if (edits[k][1] > edits[k - 1][0]) throw new Error('overlapping edits');
for (const [s, e, t] of edits) js = js.slice(0, s) + t + js.slice(e);

const V = crypto.createHash('sha256').update(more).digest('hex').slice(0, 10);
// The loader: fetch the file once, check it belongs to this version of the page, then run it inside the app.
// A seller who opens her shop before it arrives sees "Loading…" for a moment.
const loader = `
var KBMORE=0;function kbMore(big){if(!KBMORE){KBMORE=1;fetch('/app-more.js?v=${V}').then(function(r){if(!r.ok)throw new Error('more '+r.status);return r.text();}).then(function(t){if(t.indexOf('/*v:${V}*/')!==0){KBMORE=0;if(!sessionStorage.getItem('kbmr')){try{sessionStorage.setItem('kbmr','1');}catch(e){}location.reload();}return;}eval(t);KBMORE=2;render();}).catch(function(){KBMORE=0;setTimeout(function(){render();},4000);});}
 return big?'<main class="wrap" style="padding:40px 0;text-align:center"><p class="small muted">'+(KBMORE===1?'Loading…':'Couldn’t load this screen. Check your internet.')+'</p></main>':'';}
setTimeout(function(){if(document.readyState==='complete')kbMore(0);else window.addEventListener('load',function(){setTimeout(function(){kbMore(0);},1500);});},1500);
`;
// Put the loader right after 'use strict';
const us = js.indexOf("'use strict';");
js = js.slice(0, us + 13) + loader + js.slice(us + 13);
acorn.parse(js, { ecmaVersion: 2020 }); // still valid
acorn.parse(more, { ecmaVersion: 2020 });

// CSS for the radio bar
html = html.slice(0, jsStart) + js + html.slice(jsEnd);
{ // only inside the <style> block
  const a = html.indexOf('<style>'), b = html.indexOf('</style>', a);
  if (a < 0 || b < 0 || b > jsStart) throw new Error('style block not found before the script');
  const css = html.slice(a, b).replace('/* radio */', '').replace(/(?<=^|\})\s*\.radio(\s|\.|\{)[^}]*\}/g, '');
  html = html.slice(0, a) + css + html.slice(b);
}
fs.writeFileSync(PAGE, html);
fs.writeFileSync('public/app-more.js', '/*v:' + V + '*/\n' + more);

// ---------- 3. the page, fully compressed ----------
fs.mkdirSync('public/_b', { recursive: true });
const br = zlib.brotliCompressSync(Buffer.from(html), { params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 11, [zlib.constants.BROTLI_PARAM_MODE]: zlib.constants.BROTLI_MODE_TEXT } });
fs.writeFileSync('public/_b/index.html.br', br);
const gz = zlib.gzipSync(Buffer.from(html), { level: 9 }).length;
console.log('post_build ok: page', html.length, 'bytes, gzip', gz, 'brotli', br.length, '| app-more.js', more.length, 'bytes, v', V);

function acornWalk(node, fn) {
  if (!node || typeof node.type !== 'string') return;
  fn(node);
  for (const k of Object.keys(node)) {
    const v = node[k];
    if (Array.isArray(v)) v.forEach(x => x && typeof x.type === 'string' && acornWalk(x, fn));
    else if (v && typeof v.type === 'string') acornWalk(v, fn);
  }
}
