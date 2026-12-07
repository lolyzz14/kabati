// Stage 5 – Trust & Admin.
// Complaints on orders, ratings, "Already sold?" reports, the weekly "Still there?" check, reports about shops,
// shop health, the Verified seller badge, and the secret checks for rating rings (shops run by the same person
// whose "buyers" only buy from each other). Buyers and sellers never see the ring checks; only the admin does.
import { note, whoOf } from './buyers.js';

const ID_BASE = 100000;
const DAY = 86400000;
const HOUR = 3600000;
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

export const CTYPES = { never: 'It never arrived', notlike: 'It looks nothing like the photos', wrong: 'Wrong item or size', damaged: 'Damage or wear that wasn’t shown' };
const CDIFFS = ['Different colour', 'Different pattern or style', 'Doesn’t match the size or measurements', 'Stains or holes', 'Different item'];
const SORTS = ['Refunded in full', 'Part refund', 'Exchanged for another piece', 'Returned and refunded', 'Buyer is happy to keep it'];
const REPORT_REASONS = ['I paid but never got my order', 'Photos are stolen from another shop', 'Pretending to be another shop', 'Asked me to pay a different number or outside Kabati', 'Rude, threatening or harassing', 'Selling something not allowed', 'Spam or fake shop', 'Something else'];
const SR_WHY = ['Saw “sold” on Instagram', 'The shop told me', 'I tried to buy it', 'Something else'];
const ACTIVE = ['shop', 'progress', 'confirm', 'kabati'];
const RATE_TAGS = ['Exactly like the photos', 'Packed well', 'Fast reply', 'Arrived early', 'Great price', 'Runs small', 'Runs big', 'More worn than shown', 'Slow to reply', 'Late delivery'];

// Rules (kept together so they're easy to adjust once there's real data).
export const RULES = {
  caseHours: 48,          // the shop has 48 hours to respond to a complaint
  confirmDays: 3,         // the buyer has 3 days to say whether it's sorted
  complainDays: 14,       // complaints can be opened up to 14 days after the order is complete
  soldHours: 24,          // the shop has 24 hours to answer an "Already sold?" report
  stillDays: 14,          // pieces up longer than this need the weekly "Still there?" check (at the worst level)
  healthMin: 20,          // health only counts once a shop has 20 completed orders in 90 days
  verSales: 20, verBuyers: 15,
  ringShared: 3, ringOverlap: 0.6, ringShare: 0.6, ringMax: 6,
  fastCodeMin: 10,        // delivery code used within 10 minutes of payment
};

const fmtDay = ms => new Date(ms + 3 * HOUR).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' });

// ---------- shop health, listings up to date ----------
export function healthOf(o90, u90) {
  if (o90 < RULES.healthMin) return { tier: 'good', rate: 0, o: o90, u: u90, young: true };
  const rate = Math.round(u90 / o90 * 1000) / 10;
  return { tier: rate > 10 ? 'paused' : rate > 5 ? 'lower' : rate >= 2 ? 'warn' : 'good', rate, o: o90, u: u90 };
}
export const staleTierOf = n => n >= 8 ? 4 : n >= 6 ? 3 : n >= 4 ? 2 : n >= 2 ? 1 : 0;

// ---------- the case shown to the buyer, the seller or the admin ----------
export function caseOut(c, side) {
  if (!c) return null;
  const out = {
    type: c.type, contact: c.contact, note: c.note || '', diff: c.diff || [], photos: (c.photos || []).length, status: c.status,
    opened: fmtDay(c.openedAt), until: c.untilAt ? fmtDay(c.untilAt) : '', agreed: c.agreed || '', shopSaid: c.shopSaid || '', timeAsk: !!c.timeAsk,
    dueAt: c.dueAt || null,
  };
  if (side !== 'buy') out.photoUrls = c.photos || [];
  if (side === 'admin') { out.proof = c.proof || []; out.openedAt = c.openedAt; out.decidedAt = c.decidedAt || null; out.hist = c.hist || []; }
  return out;
}

// ---------- the nightly-style pass: stats, rings, verified ----------
// Runs at most every 10 minutes when someone opens the feed, after anything that changes a shop's standing, and at 7am/7pm.
export async function refreshTrust(env, force) {
  const now = Date.now();
  if (!force) {
    const last = await env.DB.prepare("SELECT value FROM config WHERE key = 'trust_at'").first();
    if (last && now - Number(last.value) < 10 * 60000) return;
  }
  await env.DB.prepare("INSERT OR REPLACE INTO config (key, value) VALUES ('trust_at', ?)").bind(String(now)).run();
  await sweepTrust(env);

  const shops = (await env.DB.prepare('SELECT id, handle, created_at, data FROM shops').all()).results;
  const orders = (await env.DB.prepare(
    `SELECT id, shop_id, buyer_user, status, created_at, updated_at,
       json_extract(data, '$.rating') AS rating, json_extract(data, '$.case.status') AS cs, json_extract(data, '$.case.decidedAt') AS cdec,
       json_extract(data, '$.log.onway') AS lon, json_extract(data, '$.log.ready') AS lrd, json_extract(data, '$.log.done') AS ldone,
       json_extract(data, '$.ship.phone') AS bphone, json_extract(data, '$.ship.how') AS how, json_extract(data, '$.codeOk') AS codeOk
     FROM orders`).all()).results;
  const acts = parse((await env.DB.prepare("SELECT value FROM config WHERE key = 'ring_act'").first() || {}).value, {});
  const staleN = {};
  (await env.DB.prepare('SELECT shop_id, COUNT(*) AS n FROM stale_log WHERE created_at > ? GROUP BY shop_id').bind(now - 30 * DAY).all()).results.forEach(r => { staleN[r.shop_id] = r.n; });

  const R = ringsFrom(shops, orders, acts);
  const FL = {};
  const byShop = {};
  shops.forEach(s => { byShop[s.id] = { o: [], all: [] }; });
  orders.forEach(o => { if (!byShop[o.shop_id]) return; byShop[o.shop_id].all.push(o); if (o.status === 'done' || o.status === 'delivered') byShop[o.shop_id].o.push(o); });

  const stmts = [];
  for (const s of shops) {
    const B = byShop[s.id], comp = B.o;
    const buyers = {}; comp.forEach(o => { if (o.buyer_user) buyers[o.buyer_user] = (buyers[o.buyer_user] || 0) + 1; });
    const bl = Object.keys(buyers);
    const o90 = comp.filter(o => now - (o.ldone || o.updated_at) < 90 * DAY).length;
    const upAt = o => o.cs === 'up' ? (o.cdec || o.updated_at) : 0;
    const u90 = B.all.filter(o => upAt(o) && now - upAt(o) < 90 * DAY).length;
    const up180 = B.all.filter(o => upAt(o) && now - upAt(o) < 180 * DAY).length;
    const settled = B.all.filter(o => o.cs === 'settled' || o.cs === 'auto').length;
    // How fast they usually send: median hours from payment to on the way / ready, over the last 90 days.
    const hrs = comp.map(o => (o.lon || o.lrd) ? ((o.lon || o.lrd) - o.created_at) / HOUR : null).filter(x => x != null && x >= 0).sort((a, b) => a - b);
    const med = hrs.length ? hrs[Math.floor(hrs.length / 2)] : null;
    const send = med == null ? '' : med <= 12 ? 'same day' : med <= 24 ? 'within 1 day' : med <= 48 ? 'within 2 days' : 'within ' + Math.ceil(med / 24) + ' days';
    // Ratings: one per buyer (their latest), weighted by how independent the buyer is.
    const wiped = R.status[s.id] === 'wiped';
    const latest = {};
    comp.forEach(o => { if (o.rating && o.buyer_user) { const r = parse(o.rating, null); if (r && (!latest[o.buyer_user] || latest[o.buyer_user].at < r.at)) latest[o.buyer_user] = r; } });
    let wt = 0, dsum = 0, tsum = 0, asum = 0, raw = 0; const tags = {};
    Object.keys(latest).forEach(b => {
      const r = latest[b]; raw++;
      const w = wiped ? 0 : R.weight(b, s.id);
      wt += w; dsum += w * (r.desc ? 1 : 0); tsum += w * (r.time ? 1 : 0); asum += w * (r.again ? 1 : 0);
      if (w) (r.tags || []).forEach(t => { tags[t] = (tags[t] || 0) + 1; });
    });
    const eff = bl.reduce((a, b) => a + (wiped ? 0 : R.weight(b, s.id)), 0);
    const tier = staleTierOf(staleN[s.id] || 0);
    const H = healthOf(o90, u90);
    const ringFlag = R.flagged[s.id] && R.status[s.id] !== 'ok';
    const verified = comp.length >= RULES.verSales && eff >= RULES.verBuyers && !up180 && H.tier === 'good' && tier < 3 && !ringFlag && !wiped;
    const T = {
      sales: comp.length, buyers: bl.length, back: bl.filter(b => buyers[b] > 1).length, eff: Math.round(eff * 10) / 10,
      o90, u90, upheld: up180, settled, send, n: Math.round(wt * 10) / 10, rawN: raw,
      desc: wt ? Math.round(dsum / wt * 100) : 0, time: wt ? Math.round(tsum / wt * 100) : 0, again: wt ? Math.round(asum / wt * 100) : 0,
      tags: Object.keys(tags).map(k => [k, tags[k]]).sort((a, b) => b[1] - a[1]).slice(0, 6),
      health: H.tier, stale: tier, verified, low: H.tier === 'lower' || tier >= 2, hide: H.tier === 'paused', ring: !!ringFlag, wiped,
    };
    stmts.push(env.DB.prepare('INSERT OR REPLACE INTO shop_trust (shop_id, data, updated_at) VALUES (?, ?, ?)').bind(s.id, JSON.stringify(T), now));
    FL[s.id] = T;
  }
  for (let i = 0; i < stmts.length; i += 50) await env.DB.batch(stmts.slice(i, i + 50));
  // Stage 7c: the few shops the feed treats differently, in one small row, so a feed page never reads every shop's standing.
  await env.DB.prepare("INSERT OR REPLACE INTO config (key, value) VALUES ('feed_flags', ?)").bind(JSON.stringify(flagsOf(FL))).run();
  await env.DB.prepare("INSERT OR REPLACE INTO config (key, value) VALUES ('rings', ?)").bind(JSON.stringify({ at: now, rings: R.rings, signs: R.signs })).run();
}
export async function trustDirty(env) { await env.DB.prepare("DELETE FROM config WHERE key = 'trust_at'").run(); }

// Groups of linked shops and how much each buyer counts.
// Two shops are linked if they share most of their buyers (3+ in common and 60%+ of the smaller shop's buyers)
// or use the same M-Pesa payout number. "Other shops" means shops outside that group, so a scammer's other shops
// don't make their friends look like real buyers. A rating counts in full if the buyer has also bought from
// 2+ unrelated shops, half for 1, and a quarter if they only buy inside the group.
export function ringsFrom(shops, orders, acts) {
  const B = {}, byBuyer = {};
  shops.forEach(s => { B[s.id] = {}; });
  orders.forEach(o => {
    if (!(o.status === 'done' || o.status === 'delivered') || !o.buyer_user || !B[o.shop_id]) return;
    B[o.shop_id][o.buyer_user] = 1; (byBuyer[o.buyer_user] = byBuyer[o.buyer_user] || {})[o.shop_id] = 1;
  });
  const info = {}; shops.forEach(s => { const d = parse(s.data, {}); info[s.id] = { handle: s.handle, since: s.created_at, pay: (d.pay && String(d.pay.num || '').replace(/\D/g, '')) || '', wa: String(d.wa || '').replace(/\D/g, '').slice(-9) }; });
  const par = {}; shops.forEach(s => { par[s.id] = s.id; });
  const f = x => { while (par[x] !== x) x = par[x] = par[par[x]]; return x; };
  const links = [];
  // Only compare shops that share at least one buyer or a payout number (keeps this fast as Kabati grows).
  const pairs = {};
  Object.values(byBuyer).forEach(sh => { const k = Object.keys(sh); for (let i = 0; i < k.length; i++) for (let j = i + 1; j < k.length; j++) pairs[[k[i], k[j]].sort().join('|')] = 1; });
  const byPay = {}; shops.forEach(s => { const p = info[s.id].pay; if (p.length >= 5) (byPay[p] = byPay[p] || []).push(s.id); });
  Object.values(byPay).forEach(l => { for (let i = 0; i < l.length; i++) for (let j = i + 1; j < l.length; j++) pairs[[l[i], l[j]].sort().join('|')] = 1; });
  Object.keys(pairs).forEach(pk => {
    const [a, c] = pk.split('|');
    const A = Object.keys(B[a] || {}), C = B[c] || {};
    const sh = A.filter(x => C[x]).length;
    const ov = sh / Math.max(1, Math.min(A.length, Object.keys(C).length));
    const why = [];
    if (sh >= RULES.ringShared && ov >= RULES.ringOverlap) why.push(sh + ' buyers in common (' + Math.round(ov * 100) + '%)');
    if (info[a].pay && info[a].pay.length >= 5 && info[a].pay === info[c].pay) why.push('same payout number');
    if (why.length) { links.push({ a: info[a].handle, b: info[c].handle, why }); par[f(a)] = f(c); }
  });
  const groups = {}; shops.forEach(s => { (groups[f(s.id)] = groups[f(s.id)] || []).push(s.id); });
  const clusterOf = {}; Object.values(groups).forEach(g => g.forEach(x => { clusterOf[x] = g; }));
  const weight = (buyer, shop) => {
    const cl = clusterOf[shop] || [shop]; const mine = byBuyer[buyer] || {};
    const n = Object.keys(mine).filter(x => !cl.includes(x)).length;
    return n >= 2 ? 1 : n === 1 ? 0.5 : 0.25;
  };
  const rings = [], flagged = {}, status = {};
  Object.values(groups).filter(g => g.length > 1 && g.length <= RULES.ringMax).forEach(g => {
    const all = {}; g.forEach(x => Object.keys(B[x]).forEach(b => { all[b] = 1; }));
    const bl = Object.keys(all);
    const only = bl.filter(b => Object.keys(byBuyer[b] || {}).every(x => g.includes(x)));
    const share = only.length / Math.max(1, bl.length);
    const samePay = links.some(l => g.some(x => info[x].handle === l.a) && l.why.includes('same payout number'));
    if (share < RULES.ringShare && !samePay) return;
    const since = g.map(x => info[x].since).sort((a, b) => a - b);
    const key = g.map(x => info[x].handle).sort().join('+');
    const act = acts[key] || '';
    rings.push({ key, shops: g.map(x => info[x].handle), buyers: bl.length, only: only.length, share: Math.round(share * 100), days: Math.round((since[since.length - 1] - since[0]) / DAY), links: links.filter(l => g.some(x => info[x].handle === l.a)), act });
    g.forEach(x => { flagged[x] = true; status[x] = act; });
  });
  // Other secret signs, per shop.
  const signs = [];
  const perShop = {}; orders.forEach(o => { if (o.status === 'done' || o.status === 'delivered') (perShop[o.shop_id] = perShop[o.shop_id] || []).push(o); });
  Object.keys(perShop).forEach(sid => {
    const L = perShop[sid], why = [];
    const fast = L.filter(o => o.codeOk && o.ldone && o.ldone - o.created_at < RULES.fastCodeMin * 60000).length;
    if (fast >= 3) why.push(fast + ' orders had the delivery code used within ' + RULES.fastCodeMin + ' minutes of payment');
    const wa = info[sid] && info[sid].wa;
    const own = wa ? L.filter(o => String(o.bphone || '').replace(/\D/g, '').slice(-9) === wa).length : 0;
    if (own) why.push(own + ' order' + (own > 1 ? 's' : '') + ' delivered to the shop’s own WhatsApp number');
    const phones = {}; L.forEach(o => { const ph = String(o.bphone || '').replace(/\D/g, '').slice(-9); if (ph.length === 9 && o.buyer_user) (phones[ph] = phones[ph] || {})[o.buyer_user] = 1; });
    const shared = Object.values(phones).filter(x => Object.keys(x).length >= 3).length;
    if (shared) why.push(shared + ' phone number' + (shared > 1 ? 's' : '') + ' used by 3+ different buyer accounts');
    const pick = L.filter(o => o.how === 'seller').length;
    if (L.length >= 10 && pick / L.length >= 0.8) why.push(Math.round(pick / L.length * 100) + '% of orders are “pick up from the shop”');
    if (why.length && info[sid]) signs.push({ shop: info[sid].handle, why });
  });
  return { rings, flagged, status, weight, signs };
}

// ---------- timers: complaints and "Already sold?" reports ----------
export async function sweepTrust(env) {
  const now = Date.now();
  const os = (await env.DB.prepare("SELECT * FROM orders WHERE json_extract(data, '$.case.status') IN ('shop','progress','confirm') LIMIT 200").all()).results;
  for (const o of os) {
    const d = parse(o.data, {}), c = d.case;
    let msgB = '', msgS = '';
    if (c.status === 'shop' && c.dueAt && now > c.dueAt) { c.status = 'kabati'; c.shopSaid = c.shopSaid || 'No reply in 48 hours'; msgB = `${d.shopName} didn’t reply to your complaint in 48 hours. Kabati will review the order record and decide.`; msgS = `You didn’t reply to ${d.buyer}’s complaint in 48 hours. Kabati is reviewing it without your side.`; }
    else if (c.status === 'progress' && c.untilAt && now > c.untilAt) { c.status = 'confirm'; c.agreed = c.agreed || 'Fix it by ' + fmtDay(c.untilAt); c.dueAt = now + RULES.confirmDays * DAY; msgB = `Is your complaint with ${d.shopName} sorted? Answer in Orders.`; }
    else if (c.status === 'confirm' && c.dueAt && now > c.dueAt) { c.status = 'auto'; c.decidedAt = now; msgS = `${d.buyer} didn’t reply in 3 days, so the complaint closed as sorted.`; }
    else continue;
    (c.hist = c.hist || []).push([now, c.status]);
    await env.DB.prepare('UPDATE orders SET data = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(d), now, o.id).run();
    if (msgB && o.buyer_user) await note(env, o.buyer_user, { type: 'order', shop: d.shopHandle, text: msgB, pid: d.for || '', instant: true, force: true });
    if (msgS) { const ow = await env.DB.prepare('SELECT owner_id FROM shops WHERE id = ?').bind(o.shop_id).first(); if (ow) await note(env, ow.owner_id, { type: 'order', shop: d.shopHandle, text: msgS, instant: true, force: true }); }
  }
  // "Already sold?" reports with no answer in 24 hours: the piece is hidden and it counts as out of date.
  const late = (await env.DB.prepare("SELECT r.item_rid, r.shop_id, MIN(r.created_at) AS first, i.name, i.code, i.status AS istatus, s.data AS sdata FROM sold_reports r JOIN items i ON i.rowid = r.item_rid JOIN shops s ON s.id = r.shop_id WHERE r.status = 'open' AND r.created_at < ? GROUP BY r.item_rid LIMIT 100").bind(now - RULES.soldHours * HOUR).all()).results;
  for (const r of late) {
    if (soldDue(r.first, parse(r.sdata, {}).days) > now) continue;
    if (r.istatus === 'sold' || r.istatus === 'removed') { await env.DB.prepare("UPDATE sold_reports SET status = 'closed', answered_at = ? WHERE item_rid = ? AND status = 'open'").bind(now, r.item_rid).run(); continue; }
    await env.DB.prepare("UPDATE sold_reports SET status = 'noans', answered_at = ? WHERE item_rid = ? AND status = 'open'").bind(now, r.item_rid).run();
    await env.DB.prepare('INSERT INTO stale_log (shop_id, item_rid, name, code, why, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(r.shop_id, r.item_rid, r.name, r.code || '', 'No answer within 24 hours', now).run();
    const ow = await env.DB.prepare('SELECT owner_id FROM shops WHERE id = ?').bind(r.shop_id).first();
    if (ow) await note(env, ow.owner_id, { type: 'order', text: `No answer in 24 hours about #${r.code || r.name}. It’s hidden until you say if it’s still available.`, instant: true, force: true });
  }
}

// When a shop must answer an "Already sold?" report: 24 working hours, not counting the shop's days off (Nairobi time).
export function soldDue(from, days) {
  const keys = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  const work = Array.isArray(days) && days.length ? days : ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
  let t = from, left = RULES.soldHours, guard = 0;
  while (left > 0 && guard++ < 24 * 14) { t += HOUR; if (work.includes(keys[new Date(t + 3 * HOUR).getUTCDay()])) left--; }
  return t;
}

function flagsOf(T) {
  const f = { hide: [], low: [], stale4: [] };
  for (const [id, t] of Object.entries(T)) { if (t.hide) f.hide.push(id); if (t.low) f.low.push(id); if (t.stale >= 4) f.stale4.push(id); }
  return f;
}
// Stage 7c: what feed pages need: the shops to hide, show lower or check for old pieces, and pieces to hide.
export async function feedFlags(env) {
  let f = parse((await env.DB.prepare("SELECT value FROM config WHERE key = 'feed_flags'").first() || {}).value, null);
  if (!f) { const T = {}; (await env.DB.prepare('SELECT shop_id, data FROM shop_trust').all()).results.forEach(r => { T[r.shop_id] = parse(r.data, {}); }); f = flagsOf(T); }
  const hide = [];
  (await env.DB.prepare("SELECT item_rid, SUM(status = 'open') AS o, SUM(status = 'noans') AS na FROM sold_reports WHERE status IN ('open','noans') GROUP BY item_rid").all()).results
    .forEach(r => { if (r.o >= 2 || r.na > 0) hide.push(r.item_rid); });
  return { ...f, items: hide };
}
export async function trustFor(env, ids) {
  const T = {};
  if (ids.length) (await env.DB.prepare('SELECT shop_id, data FROM shop_trust WHERE shop_id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(ids)).all()).results.forEach(r => { T[r.shop_id] = parse(r.data, {}); });
  return T;
}
// What the feed needs: public trust per shop, and pieces to hide.
export async function feedTrust(env) {
  const T = {};
  (await env.DB.prepare('SELECT shop_id, data FROM shop_trust').all()).results.forEach(r => { T[r.shop_id] = parse(r.data, {}); });
  const hide = new Set();
  (await env.DB.prepare("SELECT item_rid, SUM(status = 'open') AS o, SUM(status = 'noans') AS na FROM sold_reports WHERE status IN ('open','noans') GROUP BY item_rid").all()).results
    .forEach(r => { if (r.o >= 2 || r.na > 0) hide.add(r.item_rid); });
  return { T, hide };
}
// Only what buyers may see. The count is the real number of ratings; the percentages are weighted (secretly) by buyer independence.
export function pubTrust(T) {
  if (!T) return { sales: 0, buyers: 0, back: 0, upheld: 0, send: '', n: 0, desc: 0, time: 0, again: 0, tags: [], verified: false, low: false };
  return { sales: T.sales, buyers: T.buyers, back: T.back, upheld: T.upheld, send: T.send, n: T.wiped ? 0 : T.rawN || 0, desc: T.desc, time: T.time, again: T.again, tags: T.tags, verified: T.verified, low: T.low };
}
export async function shopStanding(env, shopId) {
  const r = await env.DB.prepare('SELECT data FROM shop_trust WHERE shop_id = ?').bind(shopId).first();
  return r ? parse(r.data, {}) : {};
}

// ---------- routes ----------
export async function trustRoutes(request, env, url, { currentUser, json, myShop, isAdmin, wait }) {
  const p = url.pathname, m = request.method;
  if (!(/^\/api\/orders\/\d+\/(case|rate)$/.test(p) || /^\/api\/items\/\d+\/soldreport$/.test(p) || p.startsWith('/api/myshop/trust') || p.startsWith('/api/myshop/sold') || p === '/api/myshop/stillcheck' || /^\/api\/shops\/[a-z0-9._]+\/report$/.test(p) || p.startsWith('/api/admin/trust'))) return null;
  const u = await currentUser(request, env);
  if (!u) return json({ error: 'Sign in first.' }, 401);
  const body = m === 'GET' ? {} : await request.json().catch(() => ({}));
  const now = Date.now();
  const shop = await myShop(env, u);
  const tell = async (who, text, shopHandle) => { const { id: userId, pid } = whoOf(who); if (userId) await note(env, userId, { type: 'order', shop: shopHandle || '', text, pid, instant: true, force: true }, wait); };
  const ownerOf = async shopId => (await env.DB.prepare('SELECT owner_id FROM shops WHERE id = ?').bind(shopId).first() || {}).owner_id;
  const ownPhoto = x => typeof x === 'string' && x.startsWith('/photos/' + u.id + '/') && x.length < 200 && !x.includes('..');

  // ----- complaints -----
  const mc = p.match(/^\/api\/orders\/(\d+)\/(case|rate)$/);
  if (mc && m === 'POST') {
    const o = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(Number(mc[1])).first();
    if (!o) return json({ error: 'Order not found.' }, 404);
    const isBuyer = o.buyer_user === u.id, isSeller = !!shop && shop.id === o.shop_id;
    const d = parse(o.data, {});
    const save = async () => { await env.DB.prepare('UPDATE orders SET data = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(d), now, o.id).run(); };
    const owner = await ownerOf(o.shop_id);

    if (mc[2] === 'rate') {
      if (!isBuyer) return json({ error: 'Only the buyer can rate this order.' }, 403);
      if (!['done', 'delivered'].includes(o.status)) return json({ error: 'You can rate once you have the order.' }, 400);
      if (d.rating) return json({ error: 'You already rated this order.' }, 400);
      if (typeof body.desc !== 'boolean' || typeof body.time !== 'boolean' || typeof body.again !== 'boolean') return json({ error: 'Answer the three questions.' }, 400);
      d.rating = { desc: body.desc, time: body.time, again: body.again, tags: (Array.isArray(body.tags) ? body.tags : []).filter(t => RATE_TAGS.includes(t)).slice(0, 5), at: now };
      await save(); await trustDirty(env);
      return json({ ok: true });
    }

    const act = str(body.act, 20), c = d.case;
    const log = s => { (c.hist = c.hist || []).push([now, s]); };
    if (act === 'open') {
      if (!isBuyer) return json({ error: 'Only the buyer can open a complaint.' }, 403);
      if (c && c.status) return json({ error: 'There’s already a complaint on this order.' }, 400);
      if (!['packing', 'onway', 'ready', 'delivered', 'done'].includes(o.status)) return json({ error: 'You can open a complaint once the shop has confirmed your payment.' }, 400);
      const doneAt = (d.log && d.log.done) || 0;
      if (o.status === 'done' && doneAt && now - doneAt > RULES.complainDays * DAY) return json({ error: 'Complaints can be opened up to 14 days after an order is complete.' }, 400);
      const type = CTYPES[body.type] ? body.type : '';
      if (!type) return json({ error: 'Choose what went wrong.' }, 400);
      const got = d.codeOk || o.status === 'delivered' || o.status === 'done';
      if (type === 'never' && got) return json({ error: 'You received this order, so choose what’s wrong with it.' }, 400);
      const diff = (Array.isArray(body.diff) ? body.diff : []).filter(x => CDIFFS.includes(x));
      const photos = (Array.isArray(body.photos) ? body.photos : []).filter(ownPhoto).slice(0, 6);
      if (type !== 'never' && !diff.length) return json({ error: 'Tap what’s different.' }, 400);
      if (type !== 'never' && !photos.length) return json({ error: 'Add at least one photo of what you received.' }, 400);
      d.case = { type, contact: body.contact === 'ig' ? 'ig' : 'wa', note: str(body.note, 200), diff, photos, status: 'shop', openedAt: now, dueAt: now + RULES.caseHours * HOUR, prevStatus: o.status, hist: [[now, 'shop']] };
      await save();
      await tell(owner, `Complaint from ${d.buyer}: ${CTYPES[type]}. You have 48 hours to respond in Orders → Complaints.`, d.shopHandle);
      return json({ ok: true });
    }
    if (!c || !c.status) return json({ error: 'There’s no complaint on this order.' }, 400);
    if (act === 'time') { // the buyer gives the shop more time
      if (!isBuyer) return json({ error: 'Only the buyer can give more time.' }, 403);
      if (!['shop', 'kabati'].includes(c.status)) return json({ error: 'This complaint has moved on.' }, 400);
      const days = [3, 7, 14].includes(Number(body.days)) ? Number(body.days) : 7;
      c.status = 'progress'; c.untilAt = now + days * DAY; c.timeAsk = false; log('progress');
      await save();
      await tell(owner, `${d.buyer} gave you until ${fmtDay(c.untilAt)} to fix their complaint. Kabati won’t step in before then.`, d.shopHandle);
      return json({ ok: true, until: fmtDay(c.untilAt) });
    }
    if (act === 'timeask') {
      if (!isSeller) return json({ error: 'Only the shop can ask for time.' }, 403);
      if (c.status !== 'shop') return json({ error: 'This complaint has moved on.' }, 400);
      c.timeAsk = true; await save();
      await tell(o, `${d.shopName} asked for more time to fix your complaint. You can give them time in Orders.`, d.shopHandle);
      return json({ ok: true });
    }
    if (act === 'sorted' || act === 'refund' || act === 'return') { // the shop says it's sorted; the buyer confirms
      if (!isSeller) return json({ error: 'Only the shop can do this.' }, 403);
      if (!['shop', 'progress'].includes(c.status)) return json({ error: 'This complaint has moved on.' }, 400);
      const agreed = act === 'refund' ? 'Refunded in full' : act === 'return' ? 'Returned and refunded' : (SORTS.includes(body.agreed) ? body.agreed : '');
      if (!agreed) return json({ error: 'Choose what you agreed.' }, 400);
      c.status = 'confirm'; c.agreed = agreed; c.dueAt = now + RULES.confirmDays * DAY; log('confirm');
      await save();
      await tell(o, `${d.shopName} says your complaint is sorted (${agreed.toLowerCase()}). Is it? Answer in Orders.`, d.shopHandle);
      return json({ ok: true });
    }
    if (act === 'answer') { // the buyer: is it sorted?
      if (!isBuyer) return json({ error: 'Only the buyer can answer.' }, 403);
      if (!['confirm', 'progress'].includes(c.status)) return json({ error: 'This complaint has moved on.' }, 400);
      if (body.yes) { c.status = 'settled'; c.decidedAt = now; log('settled'); await save(); await trustDirty(env); await tell(owner, `${d.buyer} confirmed the complaint is sorted ✓ It doesn’t count against you.`, d.shopHandle); }
      else { c.status = 'kabati'; c.shopSaid = c.agreed ? 'said it was sorted (' + c.agreed.toLowerCase() + '), buyer disagreed' : 'buyer says it isn’t sorted'; log('kabati'); await save(); await tell(owner, `${d.buyer} says the complaint isn’t sorted. Kabati will review both sides.`, d.shopHandle); }
      return json({ ok: true });
    }
    if (act === 'proof') { // the shop disagrees and sends photos or proof of sending
      if (!isSeller) return json({ error: 'Only the shop can send proof.' }, 403);
      if (!['shop', 'progress'].includes(c.status)) return json({ error: 'This complaint has moved on.' }, 400);
      const photos = (Array.isArray(body.photos) ? body.photos : []).filter(ownPhoto).slice(0, 6);
      if (!photos.length) return json({ error: 'Add at least one photo.' }, 400);
      c.proof = (c.proof || []).concat(photos).slice(0, 10); c.status = 'kabati'; c.shopSaid = 'sent ' + photos.length + ' photo' + (photos.length > 1 ? 's' : '') + ' as proof'; log('kabati');
      await save();
      await tell(o, `${d.shopName} disagrees with your complaint and sent their proof. Kabati will compare both sides and decide.`, d.shopHandle);
      return json({ ok: true });
    }
    return json({ error: 'That didn’t work. Refresh the page and try again.' }, 400);
  }

  // ----- "Already sold?" -----
  const ms = p.match(/^\/api\/items\/(\d+)\/soldreport$/);
  if (ms && m === 'POST') {
    const rid = Number(ms[1]) - ID_BASE;
    const it = await env.DB.prepare('SELECT rowid AS rid, shop_id, name, code, status FROM items WHERE rowid = ?').bind(rid).first();
    if (!it || it.status === 'removed') return json({ error: 'That piece isn’t on Kabati any more.' }, 404);
    if (shop && shop.id === it.shop_id) return json({ error: 'This is your own piece.' }, 400);
    const why = SR_WHY.includes(body.why) ? body.why : '';
    if (!why) return json({ error: 'Choose how you know.' }, 400);
    const mine = await env.DB.prepare("SELECT id FROM sold_reports WHERE item_rid = ? AND user_id = ? AND status IN ('open','noans')").bind(rid, u.id).first();
    if (mine) return json({ error: 'You already reported this. We’ve asked the shop to check.' }, 400);
    await env.DB.prepare("INSERT INTO sold_reports (item_rid, shop_id, user_id, why, status, created_at) VALUES (?, ?, ?, ?, 'open', ?)").bind(rid, it.shop_id, u.id, why + (body.note ? ': ' + str(body.note, 120) : ''), now).run();
    await tell(await ownerOf(it.shop_id), `A buyer says #${it.code || it.name} is already sold. Is it still available? Answer within 24 hours.`);
    return json({ ok: true });
  }
  const ma = p.match(/^\/api\/myshop\/sold\/(\d+)$/);
  if (ma && m === 'POST') {
    if (!shop) return json({ error: 'Open your shop first.' }, 400);
    const rid = Number(ma[1]) - ID_BASE;
    const it = await env.DB.prepare('SELECT rowid AS rid, * FROM items WHERE rowid = ? AND shop_id = ?').bind(rid, shop.id).first();
    if (!it) return json({ error: 'Piece not found.' }, 404);
    const ans = ['sold', 'hold', 'still'].includes(body.ans) ? body.ans : '';
    if (!ans) return json({ error: 'Choose an answer.' }, 400);
    const reps = (await env.DB.prepare("SELECT * FROM sold_reports WHERE item_rid = ? AND status IN ('open','noans')").bind(rid).all()).results;
    if (!reps.length) return json({ ok: true });
    await env.DB.prepare("UPDATE sold_reports SET status = ?, answered_at = ? WHERE item_rid = ? AND status IN ('open','noans')").bind(ans, now, rid).run();
    if ((ans === 'sold' || ans === 'hold') && !reps.some(r => r.status === 'noans'))
      await env.DB.prepare('INSERT INTO stale_log (shop_id, item_rid, name, code, why, created_at) VALUES (?, ?, ?, ?, ?, ?)').bind(shop.id, rid, it.name, it.code || '', ans === 'sold' ? 'You answered “Yes, sold” after a buyer reported it' : 'You answered “On hold” after a buyer reported it', now).run();
    if (ans === 'sold' && it.status !== 'sold') await env.DB.prepare("UPDATE items SET status = 'sold', updated_at = ? WHERE rowid = ?").bind(now, rid).run();
    const txt = ans === 'still' ? `Good news: ${'@' + shop.handle} says #${it.code || it.name} is still available.` : ans === 'sold' ? `${'@' + shop.handle} confirmed #${it.code || it.name} is sold. Thanks for telling us.` : `${'@' + shop.handle} says #${it.code || it.name} is on hold for another buyer.`;
    for (const r of reps) await note(env, r.user_id, { type: 'order', shop: shop.handle, item: ID_BASE + rid, text: txt, instant: true }, wait);
    await trustDirty(env);
    return json({ ok: true });
  }

  // ----- the weekly "Still there?" check -----
  if (p === '/api/myshop/stillcheck' && m === 'POST') {
    if (!shop) return json({ error: 'Open your shop first.' }, 400);
    const picks = body.picks || {};
    let kept = 0, sold = 0;
    for (const k of Object.keys(picks).slice(0, 300)) {
      const rid = Number(k) - ID_BASE;
      const it = await env.DB.prepare("SELECT rowid AS rid, data, status FROM items WHERE rowid = ? AND shop_id = ? AND status = 'live'").bind(rid, shop.id).first();
      if (!it) continue;
      if (picks[k] === 'sold') { await env.DB.prepare("UPDATE items SET status = 'sold', updated_at = ? WHERE rowid = ?").bind(now, rid).run(); sold++; }
      else { const d = parse(it.data, {}); d.stillOk = now; await env.DB.prepare('UPDATE items SET data = ? WHERE rowid = ?').bind(JSON.stringify(d), rid).run(); kept++; }
    }
    const sd = parse(shop.data, {}); sd.stillDone = now;
    await env.DB.prepare('UPDATE shops SET data = ? WHERE id = ?').bind(JSON.stringify(sd), shop.id).run();
    return json({ ok: true, kept, sold });
  }

  // ----- the seller's own standing: health, listings up to date, reports to answer -----
  if (p === '/api/myshop/trust' && m === 'GET') {
    if (!shop) return json({ trust: null });
    await refreshTrust(env);
    const T = await shopStanding(env, shop.id);
    const stale = (await env.DB.prepare('SELECT item_rid, name, code, why, created_at FROM stale_log WHERE shop_id = ? AND created_at > ? ORDER BY created_at DESC').bind(shop.id, now - 30 * DAY).all()).results
      .map(r => ({ id: ID_BASE + r.item_rid, name: r.name, code: r.code, why: r.why, at: r.created_at }));
    const reps = (await env.DB.prepare("SELECT item_rid, why, status, created_at FROM sold_reports WHERE shop_id = ? AND status IN ('open','noans') ORDER BY created_at").bind(shop.id).all()).results;
    const soldReps = {}, noAns = {}, soldDueAt = {}, sdays = parse(shop.data, {}).days;
    reps.forEach(r => { const id = ID_BASE + r.item_rid; (soldReps[id] = soldReps[id] || []).push({ who: 'A buyer', why: r.why, at: r.created_at }); if (r.status === 'noans') noAns[id] = true; if (!soldDueAt[id]) soldDueAt[id] = soldDue(r.created_at, sdays); });
    const H = healthOf(T.o90 || 0, T.u90 || 0);
    const sd = parse(shop.data, {});
    // Pieces up over 2 weeks and not confirmed in the last 7 days: the weekly "Still there?" check.
    const old = (await env.DB.prepare("SELECT rowid AS rid, data, created_at FROM items WHERE shop_id = ? AND status = 'live' AND created_at < ?").bind(shop.id, now - RULES.stillDays * DAY).all()).results
      .filter(r => now - (parse(r.data, {}).stillOk || 0) > 7 * DAY).map(r => ID_BASE + r.rid);
    return json({ trust: { old, health: H, stale, tier: staleTierOf(stale.length), soldReps, noAns, soldDueAt, stillDone: sd.stillDone || 0, verified: !!T.verified, sales: T.sales || 0, eff: T.eff || 0, upheld: T.upheld || 0, settled: T.settled || 0 } });
  }

  // ----- reporting a shop -----
  const mr = p.match(/^\/api\/shops\/([a-z0-9._]+)\/report$/);
  if (mr && m === 'POST') {
    const s = await env.DB.prepare('SELECT id, owner_id FROM shops WHERE handle = ?').bind(mr[1]).first();
    if (!s) return json({ error: 'Shop not found.' }, 404);
    if (s.owner_id === u.id) return json({ error: 'This is your own shop.' }, 400);
    const reason = REPORT_REASONS.includes(body.reason) ? body.reason : '';
    if (reason === 'Something else' && !str(body.text, 400)) return json({ error: 'Tell us a little more.' }, 400);
    if (!reason) return json({ error: 'Choose a reason.' }, 400);
    const recent = await env.DB.prepare('SELECT id FROM shop_reports WHERE shop_id = ? AND user_id = ? AND created_at > ?').bind(s.id, u.id, now - DAY).first();
    if (recent) return json({ ok: true });
    await env.DB.prepare("INSERT INTO shop_reports (shop_id, user_id, reason, text, status, created_at) VALUES (?, ?, ?, ?, 'open', ?)").bind(s.id, u.id, reason, str(body.text, 400), now).run();
    return json({ ok: true });
  }

  // ----- admin -----
  if (p.startsWith('/api/admin/trust')) {
    if (!isAdmin(u)) return json({ error: 'Only Kabati staff can do this.' }, 403);
    if (p === '/api/admin/trust/cases' && m === 'GET') {
      await refreshTrust(env);
      const os = (await env.DB.prepare("SELECT o.*, s.handle FROM orders o JOIN shops s ON s.id = o.shop_id WHERE json_extract(o.data, '$.case.status') IS NOT NULL ORDER BY (json_extract(o.data, '$.case.status') = 'kabati') DESC, o.updated_at DESC LIMIT 200").all()).results;
      const bad = {};
      (await env.DB.prepare("SELECT buyer_user, COUNT(*) AS n FROM orders WHERE json_extract(data, '$.case.status') = 'no' GROUP BY buyer_user").all()).results.forEach(r => { bad[r.buyer_user] = r.n; });
      const emails = {};
      const ids = [...new Set(os.map(o => o.buyer_user).filter(Boolean))];
      for (const id of ids) { const r = await env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(id).first(); if (r) emails[id] = r.email; }
      const cases = os.map(o => {
        const d = parse(o.data, {});
        return { id: o.id, shop: '@' + o.handle, buyer: d.buyer, buyerEmail: emails[o.buyer_user] || '', badCases: bad[o.buyer_user] || 0, items: d.items, total: d.total, mpesa: d.mpesa || d.podMpesa || '', codeOk: !!d.codeOk, buyerOk: !!d.buyerOk, status: o.status, details: d.details || null, log: d.log || {}, case: caseOut(d.case, 'admin') };
      });
      const reports = (await env.DB.prepare("SELECT r.*, s.handle, u.email FROM shop_reports r JOIN shops s ON s.id = r.shop_id LEFT JOIN users u ON u.id = r.user_id ORDER BY (r.status = 'open') DESC, r.created_at DESC LIMIT 100").all()).results
        .map(r => ({ id: r.id, shop: '@' + r.handle, reason: r.reason, text: r.text, email: r.email || '', status: r.status, at: r.created_at }));
      const perShop = {}; reports.forEach(r => { if (r.status === 'open') perShop[r.shop] = (perShop[r.shop] || 0) + 1; });
      reports.forEach(r => { r.openForShop = perShop[r.shop] || 0; });
      return json({ cases, reports });
    }
    const md = p.match(/^\/api\/admin\/trust\/cases\/(\d+)$/);
    if (md && m === 'POST') {
      const o = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(Number(md[1])).first();
      if (!o) return json({ error: 'Order not found.' }, 404);
      const d = parse(o.data, {}), c = d.case;
      if (!c) return json({ error: 'No complaint on this order.' }, 400);
      if (!['up', 'no', 'reopen'].includes(body.decide)) return json({ error: 'Choose a decision.' }, 400);
      if (body.decide === 'reopen') { c.status = 'kabati'; delete c.decidedAt; }
      else { c.status = body.decide; c.decidedAt = now; c.by = u.email; }
      (c.hist = c.hist || []).push([now, c.status]);
      await env.DB.prepare('UPDATE orders SET data = ?, updated_at = ? WHERE id = ?').bind(JSON.stringify(d), now, o.id).run();
      await trustDirty(env);
      const owner = await ownerOf(o.shop_id);
      if (body.decide === 'up') {
        await tell(o, c.type === 'never' ? `Kabati decided in your favour. ${d.shopName} must refund you in full.` : `Kabati decided in your favour. Send the piece back and ${d.shopName} refunds you, including delivery.`, d.shopHandle);
        await tell(owner, `Kabati upheld ${d.buyer}’s complaint. Please refund them${c.type === 'never' ? ' in full' : ' when the piece comes back'}. It counts on your shop page.`, d.shopHandle);
      } else if (body.decide === 'no') {
        await tell(o, `Kabati reviewed your complaint about ${d.shopName}. The order record shows ${c.type === 'never' ? 'it was delivered' : 'the piece matched the listing'}, so it wasn’t upheld.`, d.shopHandle);
        await tell(owner, `Kabati reviewed ${d.buyer}’s complaint and didn’t uphold it. It doesn’t count against you.`, d.shopHandle);
      }
      return json({ ok: true });
    }
    const mrp = p.match(/^\/api\/admin\/trust\/reports\/(\d+)$/);
    if (mrp && m === 'POST') {
      await env.DB.prepare('UPDATE shop_reports SET status = ? WHERE id = ?').bind(body.done ? 'done' : 'open', Number(mrp[1])).run();
      return json({ ok: true });
    }
    if (p === '/api/admin/trust/rings' && m === 'GET') {
      await refreshTrust(env, !!url.searchParams.get('fresh'));
      const R = parse((await env.DB.prepare("SELECT value FROM config WHERE key = 'rings'").first() || {}).value, { rings: [], signs: [] });
      const per = (await env.DB.prepare('SELECT s.handle, t.data FROM shop_trust t JOIN shops s ON s.id = t.shop_id').all()).results
        .map(r => { const T = parse(r.data, {}); return { shop: '@' + r.handle, sales: T.sales, buyers: T.buyers, eff: T.eff, n: T.n, rawN: T.rawN, desc: T.desc, health: T.health, stale: T.stale, verified: T.verified, ring: T.ring, wiped: T.wiped }; })
        .filter(x => x.sales > 0 || x.ring).sort((a, b) => b.sales - a.sales).slice(0, 200);
      return json({ at: R.at, rings: R.rings, signs: R.signs, per });
    }
    if (p === '/api/admin/trust/rings' && m === 'POST') {
      const key = str(body.key, 400);
      const acts = parse((await env.DB.prepare("SELECT value FROM config WHERE key = 'ring_act'").first() || {}).value, {});
      if (['ok', 'wiped'].includes(body.act)) acts[key] = body.act; else delete acts[key];
      await env.DB.prepare("INSERT OR REPLACE INTO config (key, value) VALUES ('ring_act', ?)").bind(JSON.stringify(acts)).run();
      await refreshTrust(env, true);
      return json({ ok: true });
    }
    if (p === '/api/admin/trust/later' && m === 'GET') {
      return json({ notes: parse((await env.DB.prepare("SELECT value FROM config WHERE key = 'later_notes'").first() || {}).value, []) });
    }
    if (p === '/api/admin/trust/later' && m === 'POST') {
      const L = parse((await env.DB.prepare("SELECT value FROM config WHERE key = 'later_notes'").first() || {}).value, []);
      if (body.del != null) L.splice(Number(body.del), 1);
      else if (str(body.text, 1000)) L.push({ t: str(body.text, 1000), d: fmtDay(now) });
      await env.DB.prepare("INSERT OR REPLACE INTO config (key, value) VALUES ('later_notes', ?)").bind(JSON.stringify(L.slice(0, 100))).run();
      return json({ notes: L });
    }
  }
  return json({ error: 'We couldn’t find that. Refresh the page and try again.' }, 404);
}
