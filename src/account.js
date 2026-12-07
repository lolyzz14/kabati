// Stage 7a: "Delete my account" (⋯ menu). Kenya's Data Protection Act gives people the right to have their data deleted.
//
// What happens:
// - Blocked while the person has open orders (as a buyer or as a shop) or an open complaint, so nobody is left mid-order.
//   Payment requests nobody has paid yet are simply cancelled and their pieces freed.
// - Deleted straight away: the account (name, email), sign-ins, alerts, saves, follows, price alerts, sizes and settings,
//   invites, Help questions, saved riders, rider links, bales, and every photo and video the person uploaded.
// - A shop disappears from Kabati: its pieces are removed and its details cleared.
// - Kept, without the person's details, so other people's records still work: finished orders (the other side's history),
//   ratings and complaint records (shop health), and Pro payment records (business records). Buyer name, phone, delivery
//   place and payer name are wiped from those orders. The account is replaced by an anonymous id, so the secret ring check
//   still counts the same buyer once. A shop's payout number and WhatsApp number are kept privately for the same fraud checks.

import { deleteUserVideos } from './videos.js';
import { deleteShopIg } from './instagram.js';
const OPEN_CASE = ['shop', 'progress', 'confirm', 'kabati'];
const parse = (t, d) => { try { return JSON.parse(t); } catch { return d; } };

async function ghostId(userId) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('kabati-gone:' + userId));
  return 'gone_' + [...new Uint8Array(d)].slice(0, 10).map(b => b.toString(16).padStart(2, '0')).join('');
}

// What would stop a deletion right now. Empty list = fine.
async function blockers(env, u, shop) {
  const out = [];
  const q = (sql, ...b) => env.DB.prepare(sql).bind(...b).first().then(r => (r && r.n) || 0);
  const caseSql = `json_extract(data, '$.case.status') IN (${OPEN_CASE.map(() => '?').join(',')})`;
  const bOpen = await q("SELECT COUNT(*) AS n FROM orders WHERE buyer_user = ? AND status != 'done'", u.id)
    + await q("SELECT COUNT(*) AS n FROM reqs WHERE buyer_user = ? AND status = 'waiting'", u.id);
  const bCase = await q(`SELECT COUNT(*) AS n FROM orders WHERE buyer_user = ? AND ${caseSql}`, u.id, ...OPEN_CASE);
  if (bOpen) out.push({ what: 'buy', n: bOpen });
  if (bCase) out.push({ what: 'buyCase', n: bCase });
  if (shop) {
    const sOpen = await q("SELECT COUNT(*) AS n FROM orders WHERE shop_id = ? AND status != 'done'", shop.id)
      + await q("SELECT COUNT(*) AS n FROM reqs WHERE shop_id = ? AND status = 'waiting' AND mpesa IS NOT NULL", shop.id);
    const sCase = await q(`SELECT COUNT(*) AS n FROM orders WHERE shop_id = ? AND ${caseSql}`, shop.id, ...OPEN_CASE);
    if (sOpen) out.push({ what: 'sell', n: sOpen });
    if (sCase) out.push({ what: 'sellCase', n: sCase });
  }
  return out;
}

function blockText(b) {
  const parts = b.map(x => x.what === 'buy' ? `${x.n} open order${x.n > 1 ? 's' : ''} you’re buying`
    : x.what === 'sell' ? `${x.n} open order${x.n > 1 ? 's' : ''} in your shop`
    : `${x.n} open complaint${x.n > 1 ? 's' : ''}`);
  return 'You have ' + parts.join(' and ') + '. Once they’re finished or cancelled, you can delete your account.';
}

async function deletePhotos(env, prefix) {
  let cursor, n = 0;
  for (const pre of [prefix, 'm/' + prefix]) {
    cursor = undefined;
    do {
      const l = await env.PHOTOS.list({ prefix: pre, cursor, limit: 500 });
      const keys = l.objects.map(o => o.key);
      if (keys.length) { await env.PHOTOS.delete(keys); n += keys.length; }
      cursor = l.truncated ? l.cursor : undefined;
    } while (cursor);
  }
  return n;
}

// Wipe the buyer's own details from an order or request, keep the rest.
function scrubBuyer(d) {
  if (d.ship) d.ship = { how: d.ship.how, area: d.ship.area, town: d.ship.town };
  if (d.mpesaMsg) d.mpesaMsg = { amt: d.mpesaMsg.amt };
  delete d.for; // who the buyer bought it for (Stage 8b)
  d.buyer = 'Deleted account';
  d.buyerGone = 1;
  return d;
}

export async function accountRoutes(request, env, url, { currentUser, json, myShop, isAdmin, cookie }) {
  const p = url.pathname, m = request.method;
  if (p !== '/api/me/delete') return null;
  const u = await currentUser(request, env);
  if (!u) return json({ error: 'Sign in first.' }, 401);
  if (isAdmin(u)) return json({ error: 'Kabati’s admin account can’t be deleted from the app.' }, 400);
  const shop = await myShop(env, u);

  // Check first (the app shows what's in the way before asking "are you sure?").
  if (m === 'GET') {
    const b = await blockers(env, u, shop);
    return json({ ok: !b.length, blocked: b.length ? blockText(b) : '', shop: shop ? (shop.name || shop.handle) : '', email: u.email });
  }
  if (m !== 'POST') return null;
  const body = await request.json().catch(() => ({}));
  if (body.confirm !== 'DELETE') return json({ error: 'Tap “Yes, delete my account” to confirm.' }, 400);
  const b = await blockers(env, u, shop);
  if (b.length) return json({ error: blockText(b) }, 409);

  const now = Date.now(), ghost = await ghostId(u.id);
  const st = [];
  const add = (sql, ...bind) => st.push(env.DB.prepare(sql).bind(...bind));

  // ---- as a buyer
  const mine = (await env.DB.prepare('SELECT id, data FROM orders WHERE buyer_user = ?').bind(u.id).all()).results;
  mine.forEach(o => add('UPDATE orders SET buyer_user = ?, data = ? WHERE id = ?', ghost, JSON.stringify(scrubBuyer(parse(o.data, {}))), o.id));
  const myReqs = (await env.DB.prepare('SELECT id, data FROM reqs WHERE buyer_user = ?').bind(u.id).all()).results;
  myReqs.forEach(r => add('UPDATE reqs SET buyer_user = ?, data = ? WHERE id = ?', ghost, JSON.stringify(scrubBuyer(parse(r.data, {}))), r.id));
  add('UPDATE sold_reports SET user_id = ? WHERE user_id = ?', ghost, u.id);
  add('UPDATE shop_reports SET user_id = ? WHERE user_id = ?', ghost, u.id);
  for (const t of ['sessions', 'push_subs', 'notes', 'reacts', 'follows', 'watches', 'buyer_prefs', 'invites', 'questions', 'wants', 'share_lists']) add(`DELETE FROM ${t} WHERE user_id = ?`, u.id);
  add('DELETE FROM email_codes WHERE email = ?', u.email);
  add('UPDATE errors SET user_id = NULL WHERE user_id = ?', u.id);
  // Pilot (Stage 7b): the Join list entry goes; feedback text stays without who sent it; an unused invite tied to this Gmail is freed.
  add('DELETE FROM pilot_people WHERE email = ?', u.email);
  add('UPDATE feedback SET user_id = NULL, email = NULL WHERE user_id = ? OR email = ?', u.id, u.email);
  add('UPDATE pilot_invites SET email = NULL WHERE email = ? AND shop_id IS NULL', u.email);

  // ---- as a shop
  if (shop) {
    // Unpaid payment requests end, and their pieces are freed.
    add("UPDATE reqs SET status = 'cancelled', updated_at = ? WHERE shop_id = ? AND status = 'waiting'", now, shop.id);
    add("UPDATE items SET status = 'removed', photos = '[]', data = json_remove(data, '$.vid'), updated_at = ? WHERE shop_id = ?", now, shop.id);
    for (const t of ['bales', 'riders', 'rider_links', 'stale_log']) add(`DELETE FROM ${t} WHERE shop_id = ?`, shop.id);
    add('DELETE FROM follows WHERE shop_id = ?', shop.id);
    const sd = parse(shop.data, {});
    const keep = { deleted: now, pay: sd.pay && sd.pay.num ? { num: String(sd.pay.num) } : undefined, wa: sd.wa || undefined };
    add('UPDATE shops SET owner_id = ?, logo = NULL, area = NULL, city = NULL, data = ? WHERE id = ?', ghost, JSON.stringify(keep), shop.id);
    // Orders in the shop keep the shop's name for the buyers' history; the shop's rider details go.
    const so = (await env.DB.prepare('SELECT id, data FROM orders WHERE shop_id = ?').bind(shop.id).all()).results;
    so.forEach(o => { const d = parse(o.data, {}); if (d.details) d.details = { type: d.details.type }; add('UPDATE orders SET data = ? WHERE id = ?', JSON.stringify(d), o.id); });
  }
  add('DELETE FROM users WHERE id = ?', u.id);

  for (let i = 0; i < st.length; i += 50) await env.DB.batch(st.slice(i, i + 50));
  await deletePhotos(env, u.id + '/');
  await deleteUserVideos(env, u.id);
  if (shop) await deleteShopIg(env, shop.id);
  return json({ ok: true }, 200, { 'set-cookie': cookie('kb_session', '', 0, url) });
}
