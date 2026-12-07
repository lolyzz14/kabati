// Orders: the seller makes a payment request for a buyer, the buyer pays the seller directly on M-Pesa
// and sends the M-Pesa code, the seller confirms, then the order goes packing → on the way → delivered.
// Kabati never holds money. Kabati makes the delivery code, and only the buyer sees it.
import { note, whoOf, pidOk } from './buyers.js';
import { caseOut, CTYPES, shopStanding } from './trust.js';
import { saveRider, joinLiveLink, liveLinks } from './riders.js';

const ID_BASE = 100000;
const DAY = 86400000;
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const fmt = n => Math.round(n).toLocaleString('en-KE');
const code6 = () => { const A = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint8Array(6)); return Array.from(r, x => A[x % A.length]).join(''); };
const dcode = () => String(1000 + (crypto.getRandomValues(new Uint32Array(1))[0] % 9000));
const HOW = ['home', 'town', 'parcel', 'seller'];
const normName = n => String(n || '').toUpperCase().replace(/[^A-Z ]/g, ' ').replace(/\s+/g, ' ').trim();
// Does the name in a buyer's M-Pesa message match the shop's payment name? (Allow initials and word order.)
function namesMatch(a, b) {
  const A = normName(a).split(' ').filter(Boolean), B = normName(b).split(' ').filter(Boolean);
  if (!A.length || !B.length) return true;
  const full = A.filter(w => w.length > 1), fullB = B.filter(w => w.length > 1);
  return full.some(w => fullB.includes(w));
}

function cleanShip(s) {
  s = s || {};
  const o = {};
  ['how', 'name', 'phone', 'area', 'spot', 'point', 'company', 'town', 'map', 'note'].forEach(k => { if (s[k] != null) o[k] = str(s[k], k === 'map' ? 300 : 160); });
  if (o.map && !/^https?:\/\/(maps\.app\.goo\.gl|goo\.gl\/maps|(www\.)?google\.[a-z.]+\/maps|maps\.google\.[a-z.]+)/i.test(o.map)) delete o.map;
  return o;
}
function cleanPay(p) {
  p = p || {};
  const opts = (Array.isArray(p.opts) ? p.opts : []).slice(0, 8).map(o => ({
    id: str(o.id, 20), how: HOW.includes(o.how) ? o.how : 'home', label: str(o.label, 60),
    mode: ['fixed', 'dm', 'free'].includes(o.mode) ? o.mode : 'dm', price: Math.max(0, Math.min(100000, Math.round(Number(o.price) || 0))),
    on: !!o.on, agent: !!o.agent, code: o.code === 'show' ? 'show' : o.code === 'hide' ? 'hide' : undefined,
  }));
  return {
    rule: ['full', 'pod', 'deposit'].includes(p.rule) ? p.rule : 'full',
    kind: ['till', 'pochi', 'phone', 'paybill'].includes(p.kind) ? p.kind : 'till',
    num: str(p.num, 30), acc: str(p.acc, 30), name: str(p.name, 60),
    hold: [0.25, 0.5, 1, 3, 6, 12, 24].includes(Number(p.hold)) ? Number(p.hold) : 3,
    opts,
  };
}

// Requests that ran out of time give their pieces back.
export async function sweepHolds(env, wait, onFree) {
  const now = Date.now();
  const late = (await env.DB.prepare("SELECT * FROM reqs WHERE status = 'waiting' AND json_extract(data, '$.until') < ? AND mpesa IS NULL LIMIT 50").bind(now).all()).results;
  for (const r of late) {
    await env.DB.prepare("UPDATE reqs SET status = 'expired', updated_at = ? WHERE id = ?").bind(now, r.id).run();
    await releaseItems(env, r, wait, onFree);
  }
}
async function releaseItems(env, r, wait, onFree) {
  const d = parse(r.data, {});
  for (const x of d.items || []) {
    const rid = Number(x.id) - ID_BASE;
    const row = await env.DB.prepare('SELECT rowid AS rid, * FROM items WHERE rowid = ? AND shop_id = ?').bind(rid, r.shop_id).first();
    if (row && row.status === 'hold') {
      await env.DB.prepare("UPDATE items SET status = 'live', updated_at = ? WHERE rowid = ?").bind(Date.now(), rid).run();
      if (onFree) await onFree(row);
    }
  }
}

function reqOut(r, shop, forBuyer) {
  const d = parse(r.data, {});
  const out = {
    id: 'r' + r.id, sid: r.id, code: r.code, shop: shop ? shop.handle : '', buyer: d.buyer, items: d.items, opt: d.opt, deliv: d.deliv, pod: !!d.pod,
    podAll: !!d.podAll, codeMode: d.codeMode, total: d.total, made: r.created_at, until: d.until, status: r.status,
    mpesa: r.mpesa || null, ship: d.ship || null, paidAt: d.paidAt || null, mine: false,
  };
  if (!forBuyer) out.mpesaMsg = d.mpesaMsg || null;
  if (shop) {
    const sd = parse(shop.data, {});
    out.pay = d.pay ? cleanPay(d.pay) : cleanPay(sd.pay);
    out.shopName = shop.name || shop.handle;
    const live = cleanPay(sd.pay), pc = sd.payCheck || {};
    // ✓ only if Kabati checked these exact details.
    out.payOk = pc.state === 'ok' && live.num === out.pay.num && normName(live.name) === normName(out.pay.name);
    out.payChanged = sd.payChangedAt && Date.now() - sd.payChangedAt < 7 * DAY ? sd.payChangedAt : null;
  }
  return out;
}
function orderOut(o, side) {
  const d = parse(o.data, {});
  const out = {
    oid: (side === 'buy' ? 'o' : 's') + o.id, sOid: 's' + o.id, id: o.id, reqId: 'r' + o.req_id, shop: '@' + (d.shopHandle || ''), shopKey: d.shopHandle || '',
    shopName: d.shopName || '', buyer: d.buyer, items: d.items, total: d.total, pod: d.pod || 0, podDue: d.podDue || 0, podPaid: !!d.podPaid, podMpesa: d.podMpesa || null,
    method: d.method, status: o.status, details: d.details || null, ship: d.ship || null, log: d.log || {}, codeMode: d.codeMode || 'off',
    codeTries: o.code_tries || 0, codeOk: !!d.codeOk, pack: d.pack || null, mpesa: d.mpesa || null, sms: false, made: o.created_at,
  };
  // Who the buyer bought it for (only the buyer sees this; the shop sees the delivery name as before).
  if (side === 'buy') out.for = d.for || '';
  // The delivery code: only for the buyer, and only once it's on the way (and paid, if paying on delivery).
  if (side === 'buy' && out.codeMode === 'on' && ['onway', 'ready', 'delivered'].includes(o.status) && (!out.podDue || out.podPaid) && (o.code_tries || 0) < 5) out.dc = o.dcode;
  if (side === 'buy' && (o.code_tries || 0) >= 5 && o.status !== 'done') out.codeLocked = true;
  // Stage 5: a complaint on the order, and whether the buyer has rated it.
  if (d.case) {
    out.case = caseOut(d.case, side);
    out.issue = CTYPES[d.case.type] || '';
    if (side === 'buy' && !['settled', 'auto'].includes(d.case.status)) { out.prevStatus = o.status; out.status = 'issue'; }
  }
  out.rated = !!d.rating;
  return out;
}

// The buyer's delivery code, typed by the shop or by the rider at the rider link. 5 wrong tries lock it.
export async function useCode(env, o, d, raw, tell) {
  if ((o.code_tries || 0) >= 5) return { error: 'Too many wrong tries. The code is locked and the buyer has been told. Ask them to confirm in the app.', status: 429 };
  const c = String(raw || '').replace(/\D/g, '');
  if (c.length !== 4) return { error: 'Type the 4-digit code the buyer gives you.' };
  if (c !== o.dcode) {
    const tries = (o.code_tries || 0) + 1;
    await env.DB.prepare('UPDATE orders SET code_tries = ? WHERE id = ?').bind(tries, o.id).run();
    if (tries >= 5) await tell(o, `The delivery code for your ${d.shopName} order was typed wrong 5 times, so it’s locked. Open Orders to get a new one, or confirm you have the parcel.`);
    return { error: tries >= 5 ? 'Wrong 5 times. The code is now locked and the buyer has been told.' : `That code doesn’t match. ${5 - tries} tries left.`, tries };
  }
  d.log = d.log || {};
  d.codeOk = true; d.log.delivered = d.log.done = Date.now();
  await env.DB.prepare('UPDATE orders SET status = ?, data = ?, updated_at = ? WHERE id = ?').bind('done', JSON.stringify(d), Date.now(), o.id).run();
  await tell(o, `Delivered ✓ Your order from ${d.shopName} is complete.`);
  return { ok: true };
}

export async function orderRoutes(request, env, url, { currentUser, json, wait, myShop, onFree, isAdmin }) {
  const p = url.pathname, m = request.method;
  if (!(p.startsWith('/api/reqs') || p.startsWith('/api/req/') || p.startsWith('/api/orders') || p === '/api/myshop/pay' || p === '/api/myshop/paycheck' || p === '/api/admin/paychecks')) return null;
  const u = await currentUser(request, env);
  const body = m === 'GET' ? {} : await request.json().catch(() => ({}));
  const now = Date.now();
  await sweepHolds(env, wait, onFree);
  const ownerOf = async shopId => (await env.DB.prepare('SELECT owner_id FROM shops WHERE id = ?').bind(shopId).first() || {}).owner_id;
  const tell = async (who, text, data) => { const { id: userId, pid } = whoOf(who); if (userId) await note(env, userId, { type: 'order', shop: data && data.shop || '', text, pid, instant: true, force: true }, wait); };

  // A buyer opens a payment link. Anyone with the link can see it; paying needs signing in.
  const mCode = p.match(/^\/api\/req\/([A-Z0-9]{6})$/);
  if (mCode && m === 'GET') {
    const r = await env.DB.prepare('SELECT * FROM reqs WHERE code = ?').bind(mCode[1]).first();
    if (!r) return json({ error: 'This payment link isn’t on Kabati. Check it with the shop.' }, 404);
    const shop = await env.DB.prepare('SELECT * FROM shops WHERE id = ?').bind(r.shop_id).first();
    const out = reqOut(r, shop, true);
    out.mine = !!(u && r.buyer_user === u.id);
    if (r.buyer_user && (!u || r.buyer_user !== u.id)) { out.ship = null; out.taken = true; }
    return json({ req: out });
  }
  if (!u) return json({ error: 'Sign in first.' }, 401);

  // The buyer pays the shop on M-Pesa, then sends the M-Pesa code and delivery details here.
  if (mCode && m === 'POST') return json({ error: 'We couldn’t find that. Refresh the page and try again.' }, 404);
  const mPay = p.match(/^\/api\/req\/([A-Z0-9]{6})\/pay$/);
  if (mPay && m === 'POST') {
    const r = await env.DB.prepare('SELECT * FROM reqs WHERE code = ?').bind(mPay[1]).first();
    if (!r) return json({ error: 'This payment link isn’t on Kabati.' }, 404);
    if (r.status !== 'waiting') return json({ error: r.status === 'paid' ? 'This order is already paid.' : 'This payment link has ended. Ask the shop for a new one.' }, 400);
    if (r.buyer_user && r.buyer_user !== u.id) return json({ error: 'Someone else has already sent payment on this link. Ask the shop for a new one.' }, 409);
    const shop = await env.DB.prepare('SELECT * FROM shops WHERE id = ?').bind(r.shop_id).first();
    if (shop.owner_id === u.id) return json({ error: 'This is your own shop’s payment link. Send it to your buyer.' }, 400);
    const d = parse(r.data, {});
    const mp = str(body.mpesa, 12).toUpperCase();
    if (!d.podAll && !/^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{10}$/.test(mp)) return json({ error: 'Paste your M-Pesa message, or type the 10-character code like TKR4X9AB2C.' }, 400);
    if (mp) {
      const used = await env.DB.prepare('SELECT id FROM reqs WHERE mpesa = ? AND id != ?').bind(mp, r.id).first();
      if (used) return json({ error: 'That M-Pesa code was already used for another order. Check you copied the right message.' }, 409);
    }
    const ship = cleanShip(body.ship);
    if (!ship.name || !ship.phone) return json({ error: 'Add the name and phone for the parcel.' }, 400);
    d.ship = ship;
    // Stage 8b (7A, 8A): who the order is for, and their delivery details remembered for next time.
    const prefs = parse((await env.DB.prepare('SELECT data FROM buyer_prefs WHERE user_id = ?').bind(u.id).first() || {}).data, {});
    const forWho = str(body.for, 30);
    if (forWho && !pidOk(prefs, forWho)) return json({ error: 'Add this person first.' }, 400);
    d.for = forWho;
    if (forWho) {
      const person = prefs.people.find(x => x.name === forWho);
      const { how, ...keep } = ship;
      person.ship = keep;
      await env.DB.prepare('UPDATE buyer_prefs SET data = ? WHERE user_id = ?').bind(JSON.stringify(prefs), u.id).run();
    }
    d.mpesaMsg = body.mpesaMsg && typeof body.mpesaMsg === 'object' ? { amt: Number(body.mpesaMsg.amt) || null, to: str(body.mpesaMsg.to, 80), when: str(body.mpesaMsg.when, 40) } : null;
    d.sentAt = now;
    if (d.mpesaMsg && d.mpesaMsg.to) {
      const sd = parse(shop.data, {}), payName = cleanPay(d.pay || sd.pay).name;
      if (payName && !namesMatch(d.mpesaMsg.to, payName)) {
        const f = sd.payFlags = sd.payFlags || { names: {}, n: 0 };
        const k = normName(d.mpesaMsg.to).slice(0, 40);
        f.names[k] = (f.names[k] || 0) + 1; f.n++; f.at = now;
        await env.DB.prepare('UPDATE shops SET data = ? WHERE id = ?').bind(JSON.stringify(sd), shop.id).run();
      }
    }
    await env.DB.prepare('UPDATE reqs SET mpesa = ?, buyer_user = ?, data = ?, updated_at = ? WHERE id = ?').bind(mp || 'ON-DELIVERY', u.id, JSON.stringify(d), now, r.id).run();
    await tell(shop.owner_id, d.podAll ? `New order from ${d.buyer}: they’ll pay on delivery. Open Orders to accept it.` : `${d.buyer} sent payment for KSh ${fmt(d.total)} (M-Pesa ${mp}). Check your M-Pesa, then confirm in Orders.`, { shop: shop.handle });
    return json({ ok: true });
  }

  // ---- Seller side
  const shop = await myShop(env, u);

  if (p === '/api/myshop/pay' && m === 'PUT') {
    if (!shop) return json({ error: 'Open your shop first.' }, 400);
    const sd = parse(shop.data, {});
    const old = sd.pay ? cleanPay(sd.pay) : null;
    sd.pay = cleanPay(body.pay);
    if (!sd.pay.num) return json({ error: 'Add your M-Pesa till, Pochi or number, so buyers know where to pay.' }, 400);
    if (!sd.pay.name) return json({ error: 'Add the name M-Pesa shows when someone pays you.' }, 400);
    const changed = !old || old.kind !== sd.pay.kind || old.num !== sd.pay.num || old.acc !== sd.pay.acc || normName(old.name) !== normName(sd.pay.name);
    if (changed) {
      sd.payCheck = { state: 'pending', at: now };
      if (old && old.num) {
        sd.payChangedAt = now;
        await tell(shop.owner_id, 'Your shop’s payment details were changed. If this wasn’t you, contact Kabati straight away.', { shop: shop.handle });
      }
    }
    await env.DB.prepare('UPDATE shops SET data = ? WHERE id = ?').bind(JSON.stringify(sd), shop.id).run();
    return json({ pay: sd.pay, payCheck: sd.payCheck || null });
  }

  if (p === '/api/myshop/paycheck' && m === 'POST') {
    if (!shop) return json({ error: 'Open your shop first.' }, 400);
    const sd = parse(shop.data, {});
    const pc = sd.payCheck || {};
    if (pc.state !== 'fix') return json({ payCheck: pc, pay: sd.pay });
    if (body.ok) { sd.pay = cleanPay(Object.assign({}, sd.pay, { name: pc.adminName })); sd.payCheck = { state: 'ok', at: now, by: 'kabati' }; }
    else sd.payCheck = { state: 'pending', at: now, note: 'seller said Kabati’s name was wrong' };
    await env.DB.prepare('UPDATE shops SET data = ? WHERE id = ?').bind(JSON.stringify(sd), shop.id).run();
    return json({ payCheck: sd.payCheck, pay: sd.pay });
  }

  // Admin: payment names to check by starting a payment in M-Pesa, reading the name, and cancelling.
  if (p === '/api/admin/paychecks') {
    if (!isAdmin(u)) return json({ error: 'Only Kabati staff can do this.' }, 403);
    if (m === 'GET') {
      const rows = (await env.DB.prepare("SELECT * FROM shops WHERE json_extract(data, '$.payCheck.state') IN ('pending','fix') OR json_extract(data, '$.payFlags') IS NOT NULL").all()).results;
      return json({ list: rows.map(r => { const d = parse(r.data, {}); return { key: r.handle, shop: r.name || r.handle, pay: cleanPay(d.pay), check: d.payCheck || {}, flags: d.payFlags || null }; }) });
    }
    const r = await env.DB.prepare('SELECT * FROM shops WHERE handle = ?').bind(str(body.key, 60)).first();
    if (!r) return json({ error: 'Shop not found.' }, 404);
    const d = parse(r.data, {});
    if (body.clearFlags) delete d.payFlags;
    else if (body.ok) { d.payCheck = { state: 'ok', at: now, by: 'kabati' }; delete d.payFlags; await tell(r.owner_id, `Kabati checked your payment name ✓ Buyers now see “${cleanPay(d.pay).name}” checked by Kabati.`, { shop: r.handle }); }
    else if (str(body.name, 60)) {
      d.payCheck = { state: 'fix', at: now, adminName: str(body.name, 60).toUpperCase() };
      await tell(r.owner_id, `Kabati checked your M-Pesa details. M-Pesa shows “${d.payCheck.adminName}”. Open Kabati to confirm this is right.`, { shop: r.handle });
    }
    await env.DB.prepare('UPDATE shops SET data = ? WHERE id = ?').bind(JSON.stringify(d), r.id).run();
    return json({ ok: true });
  }

  if (p === '/api/reqs' && m === 'POST') {
    if (!shop) return json({ error: 'Open your shop first.' }, 400);
    const sd = parse(shop.data, {});
    if (!sd.pay || !sd.pay.num) return json({ error: 'First add how buyers pay you (your M-Pesa till, Pochi or number).' }, 400);
    const st = await shopStanding(env, shop.id);
    if (st.hide) return json({ error: 'Payment requests are paused while Kabati reviews complaints about your shop. Check Shop health in Orders → Complaints.' }, 403);
    const pcs = (sd.payCheck || {}).state;
    if (pcs !== 'ok') return json({ error: pcs === 'fix' ? 'Kabati checked your payment name. Confirm it on your home page first.' : 'Kabati is checking your payment name (within 24 hours). You can start selling once it checks out.', payCheck: pcs || 'pending' }, 403);
    const buyer = str(body.buyer, 60);
    if (!buyer) return json({ error: 'Add the buyer’s Instagram or phone.' }, 400);
    const items = [];
    for (const x of (Array.isArray(body.items) ? body.items : []).slice(0, 20)) {
      const rid = Number(x.id) - ID_BASE;
      const row = await env.DB.prepare('SELECT rowid AS rid, * FROM items WHERE rowid = ? AND shop_id = ?').bind(rid, shop.id).first();
      if (!row || row.status === 'sold' || row.status === 'removed') return json({ error: 'One of those pieces is no longer for sale.' }, 400);
      if (row.status === 'hold') {
        const other = await env.DB.prepare("SELECT id FROM reqs WHERE shop_id = ? AND status = 'waiting' AND data LIKE ?").bind(shop.id, '%"id":' + x.id + ',%').first();
        if (other) return json({ error: `${row.name} is already on hold for another buyer.` }, 409);
      }
      const price = Math.round(Number(x.price));
      if (!(price > 0)) return json({ error: 'Add the agreed price for each piece.' }, 400);
      items.push({ id: ID_BASE + row.rid, code: row.code, name: row.name, list: row.price, price });
    }
    if (!items.length) return json({ error: 'Tap the pieces they’re buying.' }, 400);
    const pay = cleanPay(sd.pay);
    const op = pay.opts.find(o => o.id === body.opt) || pay.opts[0] || { id: 'seller', how: 'seller', mode: 'free', price: 0 };
    const deliv = Math.max(0, Math.min(100000, Math.round(Number(body.deliv) || 0)));
    const hold = [0.25, 0.5, 1, 3, 6, 12, 24].includes(Number(body.hold)) ? Number(body.hold) : pay.hold;
    const itemsTotal = items.reduce((a, x) => a + x.price, 0);
    const d = {
      buyer, items, opt: op.id, how: op.how, deliv, pod: !!body.pod, podAll: !!body.podAll, codeMode: body.codeMode === 'on' ? 'on' : 'off',
      total: itemsTotal + deliv, until: now + hold * 3600000, pay,
    };
    let code = code6();
    while (await env.DB.prepare('SELECT id FROM reqs WHERE code = ?').bind(code).first()) code = code6();
    const r = await env.DB.prepare("INSERT INTO reqs (code, shop_id, status, data, created_at, updated_at) VALUES (?, ?, 'waiting', ?, ?, ?)").bind(code, shop.id, JSON.stringify(d), now, now).run();
    for (const x of items) await env.DB.prepare("UPDATE items SET status = 'hold', updated_at = ? WHERE rowid = ? AND status = 'live'").bind(now, x.id - ID_BASE).run();
    const row = await env.DB.prepare('SELECT * FROM reqs WHERE id = ?').bind(r.meta.last_row_id).first();
    return json({ req: reqOut(row, shop, false) });
  }

  const mReq = p.match(/^\/api\/reqs\/(\d+)\/(paid|cancel)$/);
  if (mReq && m === 'POST') {
    const r = await env.DB.prepare('SELECT * FROM reqs WHERE id = ?').bind(Number(mReq[1])).first();
    if (!r) return json({ error: 'We couldn’t find that. Refresh the page and try again.' }, 404);
    const isSeller = shop && r.shop_id === shop.id, isBuyer = r.buyer_user === u.id;
    const d = parse(r.data, {});
    const theShop = isSeller ? shop : await env.DB.prepare('SELECT * FROM shops WHERE id = ?').bind(r.shop_id).first();
    if (mReq[2] === 'cancel') {
      if (!isSeller && !isBuyer) return json({ error: 'This order isn’t on your account.' }, 403);
      if (r.status !== 'waiting') return json({ error: 'This request has already ended.' }, 400);
      if (isBuyer && !isSeller && r.mpesa && r.mpesa !== 'ON-DELIVERY') return json({ error: 'You’ve already sent payment. Ask the shop to cancel and refund you.' }, 400);
      await env.DB.prepare("UPDATE reqs SET status = 'cancelled', updated_at = ? WHERE id = ?").bind(now, r.id).run();
      await releaseItems(env, r, wait, onFree);
      if (isSeller && r.buyer_user) await tell(r, `${theShop.name || theShop.handle} cancelled your order request.`, { shop: theShop.handle });
      if (isBuyer && !isSeller) await tell(theShop.owner_id, `${d.buyer} cancelled their order. The pieces are available again.`, { shop: theShop.handle });
      return json({ ok: true });
    }
    // Seller confirms the money arrived: the order starts.
    if (!isSeller) return json({ error: 'Only the shop can confirm payment.' }, 403);
    if (r.status !== 'waiting' || !r.mpesa) return json({ error: r.status === 'paid' ? 'Already confirmed.' : 'The buyer hasn’t sent payment yet.' }, 400);
    await env.DB.prepare("UPDATE reqs SET status = 'paid', updated_at = ? WHERE id = ?").bind(now, r.id).run();
    for (const x of d.items) {
      const row = await env.DB.prepare('SELECT rowid AS rid, * FROM items WHERE rowid = ?').bind(x.id - ID_BASE).first();
      if (!row) continue;
      const idat = parse(row.data, {});
      idat.soldAt = now; idat.soldPrice = x.price;
      await env.DB.prepare("UPDATE items SET status = 'sold', data = ?, updated_at = ? WHERE rowid = ?").bind(JSON.stringify(idat), now, row.rid).run();
    }
    const od = {
      shopHandle: shop.handle, shopName: shop.name || shop.handle, buyer: d.buyer, items: d.items.map(x => ({ id: x.id, name: x.name, code: x.code, price: x.price })),
      total: d.total, pod: d.podAll ? d.total : (d.pod ? d.deliv : 0), podDue: d.podAll ? d.total : 0, method: ['home', 'parcel'].includes(d.how) ? 'delivery' : 'pickup',
      ship: d.ship, codeMode: d.codeMode, mpesa: r.mpesa === 'ON-DELIVERY' ? null : r.mpesa, log: { paid: now }, for: d.for || '',
    };
    const o = await env.DB.prepare("INSERT INTO orders (req_id, shop_id, buyer_user, status, data, dcode, code_tries, created_at, updated_at) VALUES (?, ?, ?, 'paid', ?, ?, 0, ?, ?)")
      .bind(r.id, shop.id, r.buyer_user, JSON.stringify(od), dcode(), now, now).run();
    await tell(r, d.podAll ? `${shop.name || shop.handle} accepted your order. You’ll pay when it arrives.` : `${shop.name || shop.handle} confirmed your payment of KSh ${fmt(d.total)}. Track your order in Orders.`, { shop: shop.handle });
    return json({ ok: true, order: o.meta.last_row_id });
  }

  if (p === '/api/reqs' && m === 'GET') {
    if (!shop) return json({ reqs: [], orders: [] });
    const rs = (await env.DB.prepare('SELECT * FROM reqs WHERE shop_id = ? AND (status = ? OR updated_at > ?) ORDER BY created_at DESC LIMIT 100').bind(shop.id, 'waiting', now - 14 * DAY).all()).results;
    const os = (await env.DB.prepare("SELECT * FROM orders WHERE shop_id = ? AND (status != 'done' OR updated_at > ?) ORDER BY created_at DESC LIMIT 200").bind(shop.id, now - 30 * DAY).all()).results;
    const live = await liveLinks(env, shop.id);
    const outs = os.map(o => { const x = orderOut(o, 'sell'), t = parse(o.data, {}).rlink; if (t && live.has(t)) x.rlink = t; return x; });
    return json({ reqs: rs.map(r => reqOut(r, shop, false)), orders: outs, pay: parse(shop.data, {}).pay || null });
  }

  if (p === '/api/orders' && m === 'GET') {
    const os = (await env.DB.prepare('SELECT * FROM orders WHERE buyer_user = ? ORDER BY created_at DESC LIMIT 100').bind(u.id).all()).results;
    const rs = (await env.DB.prepare("SELECT r.*, s.handle, s.name AS sname FROM reqs r JOIN shops s ON s.id = r.shop_id WHERE r.buyer_user = ? AND r.status = 'waiting' ORDER BY r.created_at DESC").bind(u.id).all()).results;
    return json({ orders: os.map(o => orderOut(o, 'buy')), waiting: rs.map(r => ({ reqId: 'r' + r.id, code: r.code, shopKey: r.handle, shopName: r.sname || r.handle, total: parse(r.data, {}).total, items: parse(r.data, {}).items, podAll: !!parse(r.data, {}).podAll, ship: parse(r.data, {}).ship, mpesa: r.mpesa === 'ON-DELIVERY' ? null : r.mpesa, made: r.created_at, for: parse(r.data, {}).for || '' })) });
  }

  // 9A: the buyer changes who an order is for ('' = themselves). Orders and requests waiting for the shop.
  if (p === '/api/orders/for' && m === 'POST') {
    const prefs = parse((await env.DB.prepare('SELECT data FROM buyer_prefs WHERE user_id = ?').bind(u.id).first() || {}).data, {});
    const forWho = str(body.for, 30);
    if (forWho && !pidOk(prefs, forWho)) return json({ error: 'Add this person first.' }, 400);
    const id = String(body.id || '');
    const table = /^r\d+$/.test(id) ? 'reqs' : /^[os]?\d+$/.test(id) ? 'orders' : '';
    if (!table) return json({ error: 'We couldn’t find that order.' }, 404);
    const row = await env.DB.prepare(`SELECT id, data FROM ${table} WHERE id = ? AND buyer_user = ?`).bind(Number(id.replace(/^[a-z]/, '')), u.id).first();
    if (!row) return json({ error: 'We couldn’t find that order.' }, 404);
    const d = parse(row.data, {});
    d.for = forWho;
    await env.DB.prepare(`UPDATE ${table} SET data = ? WHERE id = ?`).bind(JSON.stringify(d), row.id).run();
    return json({ ok: true });
  }

  const mO = p.match(/^\/api\/orders\/(\d+)\/(step|code|newcode|received|podpay|podok)$/);
  if (mO && m === 'POST') {
    const o = await env.DB.prepare('SELECT * FROM orders WHERE id = ?').bind(Number(mO[1])).first();
    if (!o) return json({ error: 'Order not found.' }, 404);
    const isSeller = shop && o.shop_id === shop.id, isBuyer = o.buyer_user === u.id;
    const d = parse(o.data, {});
    d.log = d.log || {};
    const act = mO[2];
    const save = async (status, extra) => {
      await env.DB.prepare('UPDATE orders SET status = ?, data = ?, updated_at = ?' + (extra || '') + ' WHERE id = ?').bind(status, JSON.stringify(d), Date.now(), o.id).run();
    };
    if (act === 'step') {
      if (!isSeller) return json({ error: 'Only the shop can update this order.' }, 403);
      const to = body.status;
      if (body.pack !== undefined) { d.pack = str(body.pack, 60); await save(o.status); return json({ ok: true }); }
      if (body.codeOn) { d.codeMode = 'on'; await save(o.status); return json({ ok: true }); }
      if (body.eta && !to) { d.details = d.details || {}; d.details.eta = str(body.eta, 80); await save(o.status); await tell(o, `${d.shopName}: your order is running late. New time: ${d.details.eta}.`, { shop: d.shopHandle }); return json({ ok: true }); }
      if (!['packing', 'onway', 'ready', 'delivered', 'done'].includes(to)) return json({ error: 'That didn’t work. Refresh the page and try again.' }, 400);
      if (to === 'done' && d.codeMode === 'on' && !d.codeOk) return json({ error: 'Type the buyer’s delivery code to complete this order, or ask them to confirm they have it.' }, 400);
      if (to === 'onway' || to === 'ready') {
        const det = body.details || {};
        const dd = { type: ['rider', 'courier', 'bus', 'pickup'].includes(det.type) ? det.type : 'rider' };
        ['name', 'phone', 'plate', 'eta', 'company', 'waybill', 'route', 'place', 'hours'].forEach(k => { if (det[k] != null) dd[k] = str(det[k], 120); });
        if (dd.type === 'pickup') dd.code = 'PK-' + (1000 + Math.floor(Math.random() * 9000));
        d.details = dd;
        if (dd.type === 'rider') { await saveRider(env, shop.id, dd); await joinLiveLink(env, shop.id, d); } else delete d.rlink;
      }
      if (body.eta) { d.details = d.details || {}; d.details.eta = str(body.eta, 80); }
      d.log[to] = Date.now();
      await save(to);
      const shopN = d.shopName;
      const msg = { packing: `${shopN} is packing your order.`, onway: `Your order from ${shopN} is on the way${d.details && d.details.name ? ' with ' + d.details.name : ''}.${d.codeMode === 'on' ? ' Your delivery code is in Orders.' : ''}`, ready: `Your order from ${shopN} is ready for pickup.`, delivered: `${shopN} marked your order delivered. Tap “All good” if you have it.`, done: `Your order from ${shopN} is complete. Thank you!` }[to];
      await tell(o, msg, { shop: d.shopHandle });
      return json({ ok: true });
    }
    if (act === 'code') {
      if (!isSeller) return json({ error: 'Only the shop or its rider types the code.' }, 403);
      const r = await useCode(env, o, d, body.code, (uid, text) => tell(uid, text, { shop: d.shopHandle }));
      return r.error ? json(r, r.status || 400) : json({ ok: true });
    }
    if (act === 'newcode') {
      if (!isBuyer) return json({ error: 'Only the buyer can get a new code.' }, 403);
      await env.DB.prepare('UPDATE orders SET dcode = ?, code_tries = 0 WHERE id = ?').bind(dcode(), o.id).run();
      return json({ ok: true });
    }
    if (act === 'received') {
      if (!isBuyer) return json({ error: 'Only the buyer can confirm this.' }, 403);
      d.log.done = Date.now(); d.buyerOk = true;
      await save('done');
      const owner = await ownerOf(o.shop_id);
      await tell(owner, `${d.buyer} confirmed they have their order. It’s complete.`, { shop: d.shopHandle });
      return json({ ok: true });
    }
    if (act === 'podpay') {
      if (!isBuyer) return json({ error: 'This order isn’t on your account.' }, 403);
      const mp = str(body.mpesa, 12).toUpperCase();
      if (!/^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{10}$/.test(mp)) return json({ error: 'Paste your M-Pesa message, or type the 10-character code.' }, 400);
      d.podMpesa = mp; await save(o.status);
      const owner = await ownerOf(o.shop_id);
      await tell(owner, `${d.buyer} paid on delivery (M-Pesa ${mp}). Check your M-Pesa, then confirm in Orders.`, { shop: d.shopHandle });
      return json({ ok: true });
    }
    if (act === 'podok') {
      if (!isSeller) return json({ error: 'Only the shop can confirm payment.' }, 403);
      d.podPaid = true; await save(o.status);
      await tell(o, d.codeMode === 'on' ? `${d.shopName} confirmed your payment. Your delivery code is in Orders.` : `${d.shopName} confirmed your payment.`, { shop: d.shopHandle });
      return json({ ok: true });
    }
  }
  return json({ error: 'We couldn’t find that. Refresh the page and try again.' }, 404);
}
