// Stage 6a – Plans. Sellers list for free; Pro is paid weekly, monthly or yearly.
// How sellers pay (option A): they pay Kabati's Till on M-Pesa, send the M-Pesa code, and Pro starts straight away.
// The admin checks the payment against Kabati's M-Pesa statement within 24 hours (confirm, or "not received").
// Each shop can try Pro free for 1 month, once. The admin can gift Pro (for a time, or with no end date).
// Pro keeps working for 3 days after it ends (grace). Kabati reminds the seller 7 days and 1 day before, and on the day.
// Dates are Nairobi calendar days ('YYYY-MM-DD'). A period counts up to and including its end day.
import { note } from './buyers.js';

export const PRICES = { week: 50, month: 180, year: 1800 };
const WORD = { week: 'weekly', month: 'monthly', year: 'yearly' };
export const GRACE = 3;
const REMIND = [7, 1, 0];
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const fmt = n => Math.round(n).toLocaleString('en-KE');

export const today = () => new Date(Date.now() + 3 * 3600000).toISOString().slice(0, 10);
const isDate = s => /^\d{4}-\d{2}-\d{2}$/.test(String(s || ''));
export function addPeriod(iso, type) {
  const d = new Date(iso + 'T00:00:00Z');
  if (type === 'week') d.setUTCDate(d.getUTCDate() + 7);
  if (type === 'month') d.setUTCMonth(d.getUTCMonth() + 1);
  if (type === 'year') d.setUTCFullYear(d.getUTCFullYear() + 1);
  return d.toISOString().slice(0, 10);
}
const addDays = (iso, n) => { const d = new Date(iso + 'T00:00:00Z'); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
const daysBetween = (a, b) => Math.round((new Date(b + 'T00:00:00Z') - new Date(a + 'T00:00:00Z')) / 86400000);
const pretty = iso => new Date(iso + 'T00:00:00Z').toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });

async function periodsOf(env, shopId) {
  return (await env.DB.prepare("SELECT * FROM pro_periods WHERE shop_id = ? AND status != 'rejected' ORDER BY start, id").bind(shopId).all()).results;
}

// Where a shop stands: 'none' | 'active' | 'soon' (7 days or less) | 'grace' (ended, still working) | 'ended'.
export function standing(periods, t = today()) {
  const live = periods.filter(p => p.status !== 'rejected');
  const forever = live.find(p => p.kind === 'gift' && !p.end_at && p.start <= t);
  const cur = forever || live.filter(p => p.start <= t && p.end_at && p.end_at >= addDays(t, -GRACE)).sort((a, b) => (a.end_at < b.end_at ? 1 : -1))[0] || null;
  const future = live.filter(p => p.start > t);
  const lastEnd = live.some(p => !p.end_at) ? null : live.reduce((m, p) => (p.end_at > m ? p.end_at : m), '');
  let state = 'none';
  if (forever) state = 'active';
  else if (cur) { const d = daysBetween(t, lastEnd); state = d > 7 ? 'active' : d >= 0 ? 'soon' : d >= -GRACE ? 'grace' : 'ended'; }
  else if (live.length) state = 'ended';
  return { state, pro: ['active', 'soon', 'grace'].includes(state), cur, future, lastEnd, forever: !!forever };
}

// For other parts of the server (e.g. bales moving to Pro in 6b).
export async function isPro(env, shopId) { return standing(await periodsOf(env, shopId)).pro; }

function planOut(shop, periods, till) {
  const t = today(), S = standing(periods, t), sd = parse(shop.data, {});
  const c = S.cur;
  const plan = c ? { type: c.type || 'month', start: c.start, end: c.end_at || null, renew: c.kind === 'paid' && sd.proRenew !== false, trial: c.kind === 'trial', gift: c.kind === 'gift', reason: c.kind === 'gift' ? 'From Kabati' : '' } : null;
  let queued = null;
  if (S.future.length) { const f = S.future[S.future.length - 1]; queued = { type: f.type || 'month', start: S.future[0].start, end: S.lastEnd || f.end_at, gift: f.kind === 'gift' }; }
  const pending = periods.filter(p => p.kind === 'paid' && p.status === 'pending').map(p => ({ id: p.id, mpesa: p.mpesa, amount: p.amount, at: p.created_at }));
  const ended = S.state === 'ended' ? periods.reduce((m, p) => (p.end_at && p.end_at > m ? p.end_at : m), '') : null;
  return {
    state: S.state, plan, queued, pending, endedOn: ended, renew: sd.proRenew !== false,
    trialUsed: periods.some(p => p.kind === 'trial' || p.kind === 'paid'),
    prices: PRICES, grace: GRACE, till: till && till.num ? till : null, today: t,
    stk: STK_ON, phone: sd.proPhone || (sd.pay && sd.pay.num) || '',
  };
}

async function receiptsOf(env, shopId) {
  const rows = (await env.DB.prepare("SELECT * FROM pro_periods WHERE shop_id = ? ORDER BY created_at DESC LIMIT 100").bind(shopId).all()).results;
  return rows.map(p => ({
    id: p.id, date: new Date(p.created_at + 3 * 3600000).toISOString().slice(0, 10),
    what: p.kind === 'trial' ? 'Pro · free month' : p.kind === 'gift' ? 'Pro · from Kabati' : 'Pro · ' + (WORD[p.type] || p.type),
    covers: pretty(p.start) + ' – ' + (p.end_at ? pretty(p.end_at) : 'no end date'),
    amount: p.amount || 0, ref: p.mpesa || (p.kind === 'trial' ? 'free month' : p.kind === 'gift' ? 'gift' : 'M-Pesa prompt'),
    status: p.status,
  }));
}

// Adds a paid period. Paying while Pro is running (or in the 3 grace days) adds it after the current one.
async function addPaid(env, shopId, type, mpesa, status, msg) {
  const P = await periodsOf(env, shopId), S = standing(P), t = today();
  const start = S.lastEnd && S.lastEnd >= addDays(t, -GRACE) ? S.lastEnd : t;
  await env.DB.prepare("INSERT INTO pro_periods (shop_id, kind, type, start, end_at, amount, mpesa, msg, status, created_at, decided_at) VALUES (?, 'paid', ?, ?, ?, ?, ?, ?, ?, ?, ?)")
    .bind(shopId, type, start, addPeriod(start, type), PRICES[type], mpesa || null, msg ? JSON.stringify(msg) : null, status, Date.now(), status === 'ok' ? Date.now() : null).run();
  await env.DB.prepare("UPDATE shops SET data = json_set(data, '$.proRenew', json('true')) WHERE id = ?").bind(shopId).run();
  return start;
}

// ---------- M-Pesa pop-up (Safaricom Daraja STK push) ----------
// Switched on only when these are in the Cloudflare settings (secrets, never in the code):
//   MPESA_KEY, MPESA_SECRET, MPESA_PASSKEY (secrets), MPESA_SHORTCODE (business shortcode / store number),
//   MPESA_TILL (the Till money goes to; leave out for a Paybill), MPESA_ENV ('sandbox' or 'live'),
//   MPESA_CB (secret, a long random word used in the callback link so strangers can't call it).
// MPESA_ENV 'fake' is for local tests only: no network, phones ending 0000 cancel, everything else pays.
// A payment only counts once Safaricom's own status check says it went through (a callback alone is never trusted).
let STK_ON = false;
export const stkReady = env => !!(env.MPESA_KEY && env.MPESA_SECRET && env.MPESA_PASSKEY && env.MPESA_SHORTCODE && env.MPESA_CB) || env.MPESA_ENV === 'fake';
const darajaBase = env => (env.MPESA_ENV === 'live' ? 'https://api.safaricom.co.ke' : 'https://sandbox.safaricom.co.ke');
export function msisdn(v) {
  const d = String(v || '').replace(/\D/g, '');
  const m = d.match(/^(?:254|0)?([17]\d{8})$/);
  return m ? '254' + m[1] : null;
}
let TOKEN = null;
async function darajaToken(env) {
  if (TOKEN && TOKEN.exp > Date.now()) return TOKEN.v;
  const r = await fetch(darajaBase(env) + '/oauth/v1/generate?grant_type=client_credentials', { headers: { Authorization: 'Basic ' + btoa(env.MPESA_KEY + ':' + env.MPESA_SECRET) } });
  const d = await r.json().catch(() => ({}));
  if (!d.access_token) throw new Error('M-Pesa sign-in failed');
  TOKEN = { v: d.access_token, exp: Date.now() + (Number(d.expires_in || 3599) - 60) * 1000 };
  return TOKEN.v;
}
function stamp() { return new Date(Date.now() + 3 * 3600000).toISOString().replace(/\D/g, '').slice(0, 14); }
async function daraja(env, path, body) {
  if (env.MPESA_ENV === 'fake') {
    if (path.includes('processrequest')) return { ResponseCode: '0', CheckoutRequestID: 'ws_CO_FAKE' + Date.now() + Math.floor(Math.random() * 1000), MerchantRequestID: 'm' + Date.now() };
    const f = String(body.CheckoutRequestID || '');
    return { ResultCode: f.includes('CANCEL') ? '1032' : '0', ResultDesc: f.includes('CANCEL') ? 'Request cancelled by user' : 'The service request is processed successfully.' };
  }
  const ts = stamp(), pw = btoa(env.MPESA_SHORTCODE + env.MPESA_PASSKEY + ts);
  const r = await fetch(darajaBase(env) + path, { method: 'POST', headers: { Authorization: 'Bearer ' + await darajaToken(env), 'content-type': 'application/json' }, body: JSON.stringify({ BusinessShortCode: env.MPESA_SHORTCODE, Password: pw, Timestamp: ts, ...body }) });
  return r.json().catch(() => ({}));
}
// ResultCode meanings from Safaricom, in plain words for sellers.
const STK_WORDS = { '1032': 'You cancelled the M-Pesa prompt.', '1037': 'The M-Pesa prompt timed out. Check your phone is on and try again.', '1': 'Not enough money in M-Pesa.', '2001': 'Wrong M-Pesa PIN.', '1001': 'Another M-Pesa payment is in progress on your phone. Wait a minute and try again.', '1019': 'The M-Pesa prompt expired. Try again.', '1025': 'M-Pesa couldn’t send the prompt. Try again.', '9999': 'M-Pesa couldn’t send the prompt. Try again.' };

// Settle one pop-up: ask Safaricom, and if paid, add the Pro period (once).
async function stkSettle(env, row, cb) {
  if (row.status !== 'waiting') return row;
  const q = await daraja(env, '/mpesa/stkpushquery/v1/query', { CheckoutRequestID: row.checkout });
  const code = q.ResultCode != null ? String(q.ResultCode) : null;
  const now = Date.now();
  if (code === null) {
    // Still being processed (or Safaricom busy). Give up after 3 minutes.
    if (now - row.created_at > 180000) { await env.DB.prepare("UPDATE pro_stk SET status = 'failed', result = ? WHERE id = ? AND status = 'waiting'").bind('No answer from M-Pesa. If money left your M-Pesa, message Kabati.', row.id).run(); }
    else await env.DB.prepare('UPDATE pro_stk SET last_q = ? WHERE id = ?').bind(now, row.id).run();
    return env.DB.prepare('SELECT * FROM pro_stk WHERE id = ?').bind(row.id).first();
  }
  if (code !== '0') {
    await env.DB.prepare("UPDATE pro_stk SET status = 'failed', result = ? WHERE id = ? AND status = 'waiting'").bind(STK_WORDS[code] || 'M-Pesa didn’t complete the payment. Try again.', row.id).run();
    return env.DB.prepare('SELECT * FROM pro_stk WHERE id = ?').bind(row.id).first();
  }
  // Paid. Claim the row first so a callback and a status check can't both add Pro.
  const claim = await env.DB.prepare("UPDATE pro_stk SET status = 'paid', mpesa = ?, result = 'paid' WHERE id = ? AND status = 'waiting'").bind(cb && cb.receipt || null, row.id).run();
  if (claim.meta && claim.meta.changes === 0) return env.DB.prepare('SELECT * FROM pro_stk WHERE id = ?').bind(row.id).first();
  const amt = cb && cb.amount ? Number(cb.amount) : row.amount;
  await addPaid(env, row.shop_id, row.type, cb && cb.receipt || null, amt >= PRICES[row.type] ? 'ok' : 'pending', { amt, to: 'M-Pesa prompt', phone: row.phone });
  const shop = await env.DB.prepare('SELECT owner_id FROM shops WHERE id = ?').bind(row.shop_id).first();
  if (shop) await note(env, shop.owner_id, { type: 'pro', force: true, instant: true, url: '/?plan=1', text: `Payment received ✓ Your ${WORD[row.type]} Pro is on${cb && cb.receipt ? ' (M-Pesa ' + cb.receipt + ')' : ''}.` });
  return env.DB.prepare('SELECT * FROM pro_stk WHERE id = ?').bind(row.id).first();
}
// Safaricom calls this when the seller answers the prompt. The link has a secret word in it,
// and we still double-check with Safaricom before giving Pro.
export async function stkCallback(request, env, url, json) {
  const m = url.pathname.match(/^\/api\/mpesa\/stk\/([^/]+)$/);
  if (!m || request.method !== 'POST') return null;
  if (!env.MPESA_CB || m[1] !== env.MPESA_CB) return json({ ResultCode: 1, ResultDesc: 'Rejected' }, 403);
  const b = await request.json().catch(() => ({}));
  const cb = b && b.Body && b.Body.stkCallback;
  if (!cb || !cb.CheckoutRequestID) return json({ ResultCode: 0, ResultDesc: 'Accepted' });
  const items = {}; ((cb.CallbackMetadata && cb.CallbackMetadata.Item) || []).forEach(i => { items[i.Name] = i.Value; });
  const row = await env.DB.prepare('SELECT * FROM pro_stk WHERE checkout = ?').bind(String(cb.CheckoutRequestID)).first();
  if (row) await stkSettle(env, row, { receipt: items.MpesaReceiptNumber ? String(items.MpesaReceiptNumber).slice(0, 12) : null, amount: items.Amount });
  return json({ ResultCode: 0, ResultDesc: 'Accepted' });
}

async function tillOf(env) { return parse((await env.DB.prepare("SELECT value FROM config WHERE key = 'pro_till'").first() || {}).value, null); }
async function logAdd(env, line) {
  const L = parse((await env.DB.prepare("SELECT value FROM config WHERE key = 'pro_log'").first() || {}).value, []);
  L.unshift(new Date(Date.now() + 3 * 3600000).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }) + ' · ' + line);
  await env.DB.prepare("INSERT OR REPLACE INTO config (key, value) VALUES ('pro_log', ?)").bind(JSON.stringify(L.slice(0, 200))).run();
}

export async function planRoutes(request, env, url, { currentUser, json, wait, myShop, isAdmin }) {
  STK_ON = stkReady(env);
  const p = url.pathname, m = request.method;
  if (!p.startsWith('/api/myshop/plan') && !p.startsWith('/api/admin/plans')) return null;
  const u = await currentUser(request, env);
  if (!u) return json({ error: 'Sign in first.' }, 401);
  const body = m === 'GET' ? {} : await request.json().catch(() => ({}));

  // ---------- seller ----------
  if (p.startsWith('/api/myshop/plan')) {
    const shop = await myShop(env, u);
    if (!shop) return json({ error: 'Open your shop first.' }, 400);
    const out = async () => json({ plan: planOut(shop, await periodsOf(env, shop.id), await tillOf(env)), receipts: await receiptsOf(env, shop.id) });

    if (p === '/api/myshop/plan' && m === 'GET') return out();

    if (p === '/api/myshop/plan/trial' && m === 'POST') {
      const P = await periodsOf(env, shop.id);
      if (P.some(x => x.kind === 'trial' || x.kind === 'paid')) return json({ error: 'You’ve already had your free month.' }, 400);
      if (standing(P).pro) return json({ error: 'You already have Pro.' }, 400);
      const t = today();
      await env.DB.prepare("INSERT INTO pro_periods (shop_id, kind, type, start, end_at, amount, status, created_at) VALUES (?, 'trial', 'month', ?, ?, 0, 'ok', ?)")
        .bind(shop.id, t, addPeriod(t, 'month'), Date.now()).run();
      return out();
    }

    if (p === '/api/myshop/plan/pay' && m === 'POST') {
      const type = body.type;
      if (!PRICES[type]) return json({ error: 'Choose weekly, monthly or yearly.' }, 400);
      const till = await tillOf(env);
      if (!till || !till.num) return json({ error: 'Paying for Pro opens soon. We’ll let you know.' }, 503);
      const mp = str(body.mpesa, 12).toUpperCase();
      if (!/^(?=.*[A-Z])(?=.*\d)[A-Z0-9]{10}$/.test(mp)) return json({ error: 'Paste your M-Pesa message, or type the 10-character code like TKR4X9AB2C.' }, 400);
      const msg = body.msg && typeof body.msg === 'object' ? { amt: Number(body.msg.amt) || null, to: str(body.msg.to, 80) } : null;
      if (msg && msg.amt && msg.amt < PRICES[type]) return json({ error: `Your M-Pesa message shows KSh ${fmt(msg.amt)}. ${WORD[type][0].toUpperCase() + WORD[type].slice(1)} Pro is KSh ${fmt(PRICES[type])}.` }, 400);
      const used = await env.DB.prepare('SELECT id FROM pro_periods WHERE mpesa = ?').bind(mp).first();
      if (used) return json({ error: 'That M-Pesa code was already used. Check you copied the right message.' }, 409);
      if (standing(await periodsOf(env, shop.id)).forever) return json({ error: 'You have Pro from Kabati with no end date, so there’s nothing to pay.' }, 400);
      await addPaid(env, shop.id, type, mp, 'pending', msg);
      const fresh = await env.DB.prepare('SELECT * FROM shops WHERE id = ?').bind(shop.id).first();
      return json({ plan: planOut(fresh, await periodsOf(env, shop.id), till), receipts: await receiptsOf(env, shop.id) });
    }

    if (p === '/api/myshop/plan/stk' && m === 'POST') {
      const type = body.type;
      if (!PRICES[type]) return json({ error: 'Choose weekly, monthly or yearly.' }, 400);
      if (!stkReady(env)) return json({ error: 'The M-Pesa prompt isn’t on yet.' }, 503);
      const phone = msisdn(body.phone);
      if (!phone) return json({ error: 'Type the M-Pesa number to pay from, like 0712 345 678.' }, 400);
      if (standing(await periodsOf(env, shop.id)).forever) return json({ error: 'You have Pro from Kabati with no end date, so there’s nothing to pay.' }, 400);
      const busy = await env.DB.prepare("SELECT id FROM pro_stk WHERE shop_id = ? AND status = 'waiting' AND created_at > ?").bind(shop.id, Date.now() - 90000).first();
      if (busy) return json({ error: 'A prompt is already on its way. Check your phone.', id: busy.id }, 409);
      const cbUrl = url.origin + '/api/mpesa/stk/' + (env.MPESA_CB || 'fake');
      const r = await daraja(env, '/mpesa/stkpush/v1/processrequest', {
        TransactionType: env.MPESA_TILL ? 'CustomerBuyGoodsOnline' : 'CustomerPayBillOnline',
        Amount: PRICES[type], PartyA: phone, PartyB: env.MPESA_TILL || env.MPESA_SHORTCODE, PhoneNumber: phone,
        CallBackURL: cbUrl, AccountReference: 'Kabati Pro', TransactionDesc: 'Pro ' + WORD[type],
      }).catch(() => ({}));
      if (String(r.ResponseCode) !== '0' || !r.CheckoutRequestID) return json({ error: 'M-Pesa couldn’t send the prompt. Check the number and try again.' }, 502);
      const ins = await env.DB.prepare("INSERT INTO pro_stk (shop_id, type, amount, phone, checkout, status, created_at) VALUES (?, ?, ?, ?, ?, 'waiting', ?)")
        .bind(shop.id, type, PRICES[type], phone, String(r.CheckoutRequestID) + (env.MPESA_ENV === 'fake' && phone.endsWith('0000') ? 'CANCEL' : ''), Date.now()).run();
      await env.DB.prepare("UPDATE shops SET data = json_set(data, '$.proPhone', ?) WHERE id = ?").bind(phone, shop.id).run();
      return json({ id: ins.meta.last_row_id, status: 'waiting' });
    }

    const sm = p.match(/^\/api\/myshop\/plan\/stk\/(\d+)$/);
    if (sm && m === 'GET') {
      let row = await env.DB.prepare('SELECT * FROM pro_stk WHERE id = ? AND shop_id = ?').bind(Number(sm[1]), shop.id).first();
      if (!row) return json({ error: 'Not found' }, 404);
      // Ask Safaricom ourselves (at most every 5 seconds) in case its callback is slow or lost.
      if (row.status === 'waiting' && Date.now() - row.created_at > 8000 && Date.now() - (row.last_q || 0) > 5000) row = await stkSettle(env, row).catch(() => row);
      const out = { id: row.id, status: row.status, result: row.status === 'failed' ? row.result : null };
      if (row.status !== 'waiting') { const fresh = await env.DB.prepare('SELECT * FROM shops WHERE id = ?').bind(shop.id).first(); out.plan = planOut(fresh, await periodsOf(env, shop.id), await tillOf(env)); out.receipts = await receiptsOf(env, shop.id); }
      return json(out);
    }

    if (p === '/api/myshop/plan/renew' && m === 'PUT') {
      await env.DB.prepare("UPDATE shops SET data = json_set(data, '$.proRenew', json(?)) WHERE id = ?").bind(body.on ? 'true' : 'false', shop.id).run();
      const fresh = await env.DB.prepare('SELECT * FROM shops WHERE id = ?').bind(shop.id).first();
      return json({ plan: planOut(fresh, await periodsOf(env, shop.id), await tillOf(env)), receipts: await receiptsOf(env, shop.id) });
    }
    return json({ error: 'Not found' }, 404);
  }

  // ---------- admin ----------
  if (!isAdmin(u)) return json({ error: 'Admins only.' }, 403);

  if (p === '/api/admin/plans' && m === 'GET') {
    const shops = (await env.DB.prepare('SELECT id, handle, name, area, city, created_at, data FROM shops ORDER BY created_at DESC LIMIT 2000').all()).results;
    const all = (await env.DB.prepare("SELECT * FROM pro_periods WHERE status != 'rejected'").all()).results;
    const by = {}; all.forEach(x => { (by[x.shop_id] = by[x.shop_id] || []).push(x); });
    const t = today();
    const list = shops.map(s => {
      const P = (by[s.id] || []).sort((a, b) => (a.start < b.start ? -1 : 1)), S = standing(P, t), c = S.cur;
      const kind = !S.pro ? 'free' : c.kind === 'paid' ? 'paid' : c.kind === 'gift' ? 'gift' : 'trial';
      const gift = P.filter(x => x.kind === 'gift').slice(-1)[0];
      return { id: s.id, key: s.handle, handle: '@' + s.handle, meta: [s.area || s.city, 'joined ' + new Date(s.created_at).toLocaleDateString('en-GB', { month: 'short', year: 'numeric' })].filter(Boolean).join(' · '),
        plan: kind, until: S.forever ? 'forever' : S.pro ? S.lastEnd : null, reason: kind === 'gift' && gift ? gift.reason || '' : '' };
    });
    const pend = (await env.DB.prepare(
      "SELECT p.*, s.handle FROM pro_periods p JOIN shops s ON s.id = p.shop_id WHERE p.kind = 'paid' AND (p.status = 'pending' OR p.decided_at > ?) ORDER BY p.created_at DESC LIMIT 200"
    ).bind(Date.now() - 14 * 86400000).all()).results.map(x => ({ id: x.id, shop: '@' + x.handle, type: x.type, amount: x.amount, mpesa: x.mpesa, msg: parse(x.msg, null), at: x.created_at, status: x.status, start: x.start, end: x.end_at }));
    const log = parse((await env.DB.prepare("SELECT value FROM config WHERE key = 'pro_log'").first() || {}).value, []);
    return json({ shops: list, payments: pend, log, till: await tillOf(env), prices: PRICES });
  }

  if (p === '/api/admin/plans/till' && m === 'PUT') {
    const num = str(body.num, 12).replace(/\D/g, ''), name = str(body.name, 60);
    if (num && !/^\d{5,8}$/.test(num)) return json({ error: 'A Till number has 5 to 8 digits.' }, 400);
    if (num && !name) return json({ error: 'Add the name M-Pesa shows for the Till.' }, 400);
    await env.DB.prepare("INSERT OR REPLACE INTO config (key, value) VALUES ('pro_till', ?)").bind(JSON.stringify(num ? { num, name } : null)).run();
    await logAdd(env, num ? `Till for Pro payments set to ${num} (${name})` : 'Paying for Pro switched off');
    return json({ till: num ? { num, name } : null });
  }

  if (p === '/api/admin/plans/gift' && m === 'POST') {
    const ids = (Array.isArray(body.shops) ? body.shops : []).slice(0, 500).map(x => str(x, 40));
    const until = body.until === 'forever' ? null : str(body.until, 10);
    const t = today();
    if (until !== null && (!isDate(until) || until <= t)) return json({ error: 'Pick an end date after today.' }, 400);
    const reason = str(body.reason, 80) || 'Gifted by admin';
    const shops = ids.length ? (await env.DB.prepare(`SELECT id, handle, owner_id FROM shops WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all()).results : [];
    if (!shops.length) return json({ error: 'Tick one or more shops.' }, 400);
    for (const s of shops) {
      // A new gift replaces any running gift, so it starts today.
      await env.DB.prepare("UPDATE pro_periods SET status = 'rejected', decided_at = ? WHERE shop_id = ? AND kind = 'gift' AND status = 'ok' AND (end_at IS NULL OR end_at >= ?)").bind(Date.now(), s.id, t).run();
      await env.DB.prepare("INSERT INTO pro_periods (shop_id, kind, type, start, end_at, amount, status, reason, created_at) VALUES (?, 'gift', NULL, ?, ?, 0, 'ok', ?, ?)")
        .bind(s.id, t, until, reason, Date.now()).run();
      await note(env, s.owner_id, { type: 'pro', force: true, instant: true, url: '/?plan=1', text: until ? `Kabati gave you Pro free until ${pretty(until)}. 🎉` : 'Kabati gave you Pro free, with no end date. 🎉' }, wait);
    }
    await logAdd(env, `Gifted Pro ${until ? 'until ' + pretty(until) : 'forever'} to ${shops.map(s => '@' + s.handle).join(', ')} · ${reason}`);
    return json({ ok: true });
  }

  if (p === '/api/admin/plans/endgift' && m === 'POST') {
    const ids = (Array.isArray(body.shops) ? body.shops : []).slice(0, 500).map(x => str(x, 40));
    if (!ids.length) return json({ error: 'Tick one or more shops.' }, 400);
    const t = today(), y = addDays(t, -1 - GRACE); // ended now, with no grace days
    const shops = (await env.DB.prepare(`SELECT id, handle FROM shops WHERE id IN (${ids.map(() => '?').join(',')})`).bind(...ids).all()).results;
    for (const s of shops) {
      await env.DB.prepare("UPDATE pro_periods SET end_at = CASE WHEN start > ? THEN start ELSE ? END, status = CASE WHEN start > ? THEN 'rejected' ELSE status END WHERE shop_id = ? AND kind = 'gift' AND status = 'ok' AND (end_at IS NULL OR end_at >= ?)")
        .bind(y, y, y, s.id, t).run();
    }
    await logAdd(env, `Ended gifted Pro for ${shops.map(s => '@' + s.handle).join(', ')}`);
    return json({ ok: true });
  }

  const pm = p.match(/^\/api\/admin\/plans\/pay\/(\d+)$/);
  if (pm && m === 'POST') {
    const row = await env.DB.prepare("SELECT p.*, s.owner_id, s.handle FROM pro_periods p JOIN shops s ON s.id = p.shop_id WHERE p.id = ? AND p.kind = 'paid'").bind(Number(pm[1])).first();
    if (!row) return json({ error: 'Not found' }, 404);
    const ok = !!body.ok;
    await env.DB.prepare('UPDATE pro_periods SET status = ?, decided_at = ? WHERE id = ?').bind(ok ? 'ok' : 'rejected', Date.now(), row.id).run();
    if (!ok) {
      // Later periods paid for after this one move up, so there's no gap.
      const later = (await env.DB.prepare("SELECT * FROM pro_periods WHERE shop_id = ? AND kind = 'paid' AND status != 'rejected' AND start >= ? ORDER BY start").bind(row.shop_id, row.start).all()).results;
      let s = row.start < today() ? today() : row.start;
      for (const x of later) { await env.DB.prepare('UPDATE pro_periods SET start = ?, end_at = ? WHERE id = ?').bind(s, addPeriod(s, x.type), x.id).run(); s = addPeriod(s, x.type); }
    }
    await note(env, row.owner_id, { type: 'pro', force: true, instant: true, url: '/?plan=1', text: ok
      ? `Payment checked ✓ Your ${WORD[row.type]} Pro is confirmed (M-Pesa ${row.mpesa}).`
      : `We couldn’t find your Pro payment (M-Pesa ${row.mpesa}). Pro is paused. Check the code in Plan, or message Kabati.` }, wait);
    await logAdd(env, `${ok ? 'Confirmed' : 'Not received:'} @${row.handle} KSh ${fmt(row.amount)} · ${row.mpesa}`);
    return json({ ok: true });
  }

  return json({ error: 'Not found' }, 404);
}

// Reminders, from the 7am and 7pm runs: 7 days and 1 day before Pro ends, and on the day.
// Sent once each. Not sent when the seller turned renewal off (free months and gifts always get them).
export async function planReminders(env) {
  const t = today();
  const rows = (await env.DB.prepare(
    "SELECT p.shop_id, MAX(p.end_at) AS last_end, SUM(CASE WHEN p.end_at IS NULL THEN 1 ELSE 0 END) AS forever FROM pro_periods p WHERE p.status != 'rejected' GROUP BY p.shop_id"
  ).all()).results;
  for (const r of rows) {
    if (r.forever || !r.last_end) continue;
    const d = daysBetween(t, r.last_end);
    if (!REMIND.includes(d)) continue;
    const shop = await env.DB.prepare('SELECT id, owner_id, data FROM shops WHERE id = ?').bind(r.shop_id).first();
    if (!shop) continue;
    const sd = parse(shop.data, {}), key = r.last_end + ':' + d;
    if (sd.proRem === key) continue;
    const last = await env.DB.prepare("SELECT kind, type FROM pro_periods WHERE shop_id = ? AND status != 'rejected' AND end_at = ? ORDER BY id DESC LIMIT 1").bind(r.shop_id, r.last_end).first();
    if (!last) continue;
    if (last.kind === 'paid' && sd.proRenew === false) continue;
    const when = d === 0 ? 'today' : d === 1 ? 'tomorrow' : 'on ' + pretty(r.last_end);
    const text = last.kind === 'trial' ? `Your free month of Pro ends ${when}. Keep Pro from KSh 50 a week, or it goes back to Free.`
      : last.kind === 'gift' ? `Your free Pro from Kabati ends ${when}. Keep Pro from KSh 50 a week, or it goes back to Free.`
      : `Your Pro ends ${when}. Pay KSh ${fmt(PRICES[last.type] || 180)} to keep it${d === 0 ? ' (it keeps working for 3 more days)' : ''}.`;
    await env.DB.prepare("UPDATE shops SET data = json_set(data, '$.proRem', ?) WHERE id = ?").bind(key, shop.id).run();
    await note(env, shop.owner_id, { type: 'pro', force: true, instant: true, url: '/?plan=1', text });
  }
}
