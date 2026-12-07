// Stage 6d: the rider link (Pro) and saved riders.
// A Pro seller sends their rider one link per day. The rider opens it without an app or account, sees each
// drop (buyer's first name, phone, place, map pin, pieces, any pay-on-delivery amount) and types the buyer's
// delivery code, which completes the order. The rider can also say they're running late or can't reach the buyer.
// For orders without a delivery code the rider can mark it handed over; the buyer then confirms.
// The link can't be guessed, ends 3 days after its last order went on the way, and stops if the seller stops it
// or the shop is no longer on Pro. Wrong codes count towards the same 5-try lock as the shop's own box.
// Saved riders (Pro): the name, phone and plate are remembered for every shop when an order goes on the way,
// but only Pro shops see and pick them (like bales, nothing is lost on Free and the list is ready on Pro).
import { note, whoOf } from './buyers.js';
import { isPro } from './plans.js';
import { useCode } from './orders.js';

const DAY = 86400000;
const LINK_DAYS = 3;
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const nbiDay = t => new Date(t + 3 * 3600000).toISOString().slice(0, 10);
const newToken = () => btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(12)))).replace(/\+/g, '-').replace(/\//g, '_');

// Kenyan mobile numbers as 2547xxxxxxxx / 2541xxxxxxxx, or '' if it isn't one.
export function normPhone(v) {
  let d = String(v || '').replace(/\D/g, '');
  if (/^0[17]\d{8}$/.test(d)) d = '254' + d.slice(1);
  else if (/^[17]\d{8}$/.test(d)) d = '254' + d;
  return /^254[17]\d{8}$/.test(d) ? d : '';
}
// One key per rider: the phone if there is one, else the name.
export function riderKey(det) {
  if (!det || det.type !== 'rider') return '';
  const ph = normPhone(det.phone);
  if (ph) return 'p' + ph;
  const n = String(det.name || '').toLowerCase().replace(/\s+/g, ' ').trim();
  return n ? 'n' + n : '';
}

// Remember the rider when an order goes on the way with them.
export async function saveRider(env, shopId, det) {
  const k = riderKey(det);
  if (!k || !str(det.name, 60)) return;
  await env.DB.prepare(`INSERT INTO riders (shop_id, rkey, name, phone, plate, used_at) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT(shop_id, rkey) DO UPDATE SET name = excluded.name, phone = COALESCE(NULLIF(excluded.phone, ''), phone), plate = COALESCE(NULLIF(excluded.plate, ''), plate), used_at = excluded.used_at`)
    .bind(shopId, k, str(det.name, 60), str(det.phone, 30), str(det.plate, 20), Date.now()).run();
}

async function liveLinkFor(env, shopId, rkey, now) {
  return env.DB.prepare("SELECT * FROM rider_links WHERE shop_id = ? AND rkey = ? AND day = ? AND status = 'live' AND expires_at > ? ORDER BY created_at DESC LIMIT 1")
    .bind(shopId, rkey, nbiDay(now), now).first();
}
// An order going on the way with a rider who already has today's link joins it (the rider just refreshes).
export async function joinLiveLink(env, shopId, d) {
  const k = riderKey(d.details), now = Date.now();
  if (!k || !(await isPro(env, shopId))) { delete d.rlink; return null; }
  const l = await liveLinkFor(env, shopId, k, now);
  if (!l) { delete d.rlink; return null; }
  d.rlink = l.token;
  await env.DB.prepare('UPDATE rider_links SET expires_at = ?, updated_at = ? WHERE token = ?').bind(Math.max(l.expires_at, now + LINK_DAYS * DAY), now, l.token).run();
  return l.token;
}
// Live links of a shop, for the seller's order list.
export async function liveLinks(env, shopId) {
  const rs = (await env.DB.prepare("SELECT token FROM rider_links WHERE shop_id = ? AND status = 'live' AND expires_at > ?").bind(shopId, Date.now()).all()).results;
  return new Set(rs.map(r => r.token));
}

function firstName(ship, buyer) {
  const n = str(ship && ship.name, 60) || String(buyer || '').replace(/^@/, '');
  return n.split(/\s+/)[0] || 'Buyer';
}
const ref = d => (d.items || []).map(x => '#' + x.code).join(', ');

// What the rider sees for one drop. Finished drops show no phone or address.
function dropOut(o) {
  const d = parse(o.data, {}), s = d.ship || {};
  const out = { id: o.id, ref: ref(d), first: firstName(s, d.buyer), status: o.status };
  if (o.status === 'done') { out.at = d.log && (d.log.done || d.log.delivered) || o.updated_at; return out; }
  if (o.status === 'delivered') { out.at = d.log && d.log.delivered || o.updated_at; return out; }
  Object.assign(out, {
    phone: s.phone || '', area: s.area || '', spot: s.spot || '', map: s.map || '', note: s.note || '',
    pieces: (d.items || []).map(x => ({ code: x.code, name: x.name })), eta: d.details && d.details.eta || '',
    code: d.codeMode === 'on', triesLeft: Math.max(0, 5 - (o.code_tries || 0)), locked: (o.code_tries || 0) >= 5,
  });
  if (d.podDue) out.pod = { due: d.podDue, paid: !!d.podPaid, sent: !!d.podMpesa };
  return out;
}

export async function riderRoutes(request, env, url, { currentUser, json, wait, myShop }) {
  const p = url.pathname, m = request.method;
  const mR = p.match(/^\/api\/rider\/([A-Za-z0-9_-]{16})(?:\/(\d+)\/(code|late|notin|handed))?$/);
  const mL = p.match(/^\/api\/orders\/(\d+)\/riderlink$/);
  const mS = p.match(/^\/api\/myshop\/riders(?:\/(\d+)\/delete)?$/);
  if (!mR && !mL && !mS) return null;
  const now = Date.now();
  const body = m === 'GET' ? {} : await request.json().catch(() => ({}));
  const tell = async (who, text, shop) => { const { id: userId, pid } = whoOf(who); if (userId) await note(env, userId, { type: 'order', shop: shop || '', text, pid, instant: true, force: true }, wait); };
  const ownerOf = async shopId => (await env.DB.prepare('SELECT owner_id FROM shops WHERE id = ?').bind(shopId).first() || {}).owner_id;

  // ---------- the rider (no sign-in: the link is the key) ----------
  if (mR) {
    const l = await env.DB.prepare('SELECT * FROM rider_links WHERE token = ?').bind(mR[1]).first();
    if (!l) return json({ error: 'This link isn’t on Kabati. Check it with the shop.', gone: true }, 404);
    const shop = await env.DB.prepare('SELECT id, handle, name, owner_id FROM shops WHERE id = ?').bind(l.shop_id).first();
    const shopName = shop ? (shop.name || shop.handle) : 'the shop';
    if (l.status !== 'live') return json({ error: `${shopName} stopped this link. Ask them for a new one.`, gone: true }, 410);
    if (l.expires_at <= now) return json({ error: 'This link has ended. Ask the shop for a new one.', gone: true }, 410);
    if (!(await isPro(env, l.shop_id))) return json({ error: `This link is off. Call ${shopName} about your deliveries.`, gone: true }, 410);
    const os = (await env.DB.prepare("SELECT * FROM orders WHERE shop_id = ? AND json_extract(data, '$.rlink') = ? AND status IN ('onway', 'delivered', 'done') ORDER BY id").bind(l.shop_id, l.token).all()).results;

    if (m === 'GET' && !mR[2]) {
      const drops = os.map(dropOut).sort((a, b) => (a.status === 'onway' ? 0 : 1) - (b.status === 'onway' ? 0 : 1));
      return json({ shop: shopName, rider: l.name || '', day: l.day, drops });
    }
    if (m !== 'POST' || !mR[3]) return json({ error: 'We couldn’t find that. Refresh the page and try again.' }, 404);
    const o = os.find(x => x.id === Number(mR[2]));
    if (!o) return json({ error: 'This delivery isn’t on your link any more. Call the shop.' }, 404);
    const d = parse(o.data, {});
    d.log = d.log || {};
    const act = mR[3], rider = l.name || 'Your rider', buyerFirst = firstName(d.ship, d.buyer);
    if (o.status !== 'onway') return json({ error: o.status === 'done' ? 'This delivery is already complete.' : 'This delivery is already marked handed over.' }, 400);
    const save = async status => env.DB.prepare('UPDATE orders SET status = ?, data = ?, updated_at = ? WHERE id = ?').bind(status, JSON.stringify(d), Date.now(), o.id).run();

    if (act === 'code') {
      if (d.codeMode !== 'on') return json({ error: 'This delivery has no code. Tap “Handed over” instead.' }, 400);
      const r = await useCode(env, o, d, body.code, (uid, text) => tell(uid, text, d.shopHandle));
      if (r.error) return json(r, r.status || 400);
      await tell(shop.owner_id, `${rider} delivered ${ref(d)} to ${d.buyer}. The code matched ✓ Order complete.`, d.shopHandle);
      return json({ ok: true });
    }
    if (act === 'handed') {
      if (d.codeMode === 'on') return json({ error: 'Ask the buyer for their 4-digit code and type it in.' }, 400);
      d.log.delivered = now; d.byRider = true;
      await save('delivered');
      await tell(o, `${d.shopName}’s rider says your order was handed over. Tap “All good” in Orders if you have it.`, d.shopHandle);
      await tell(shop.owner_id, `${rider} says ${ref(d)} was handed over to ${d.buyer}. Waiting for them to confirm.`, d.shopHandle);
      return json({ ok: true });
    }
    if (act === 'late') {
      const eta = str(body.eta, 80);
      if (!eta) return json({ error: 'Add the new time, like “about 6pm”.' }, 400);
      d.details = d.details || {}; d.details.eta = eta;
      await save(o.status);
      await tell(o, `${d.shopName}: your order is running late. New time: ${eta}.`, d.shopHandle);
      await tell(shop.owner_id, `${rider} is running late with ${ref(d)} for ${d.buyer}. New time: ${eta}.`, d.shopHandle);
      return json({ ok: true });
    }
    if (act === 'notin') {
      if (d.notinAt && now - d.notinAt < 5 * 60000) return json({ error: 'Already sent. Give them a few minutes.' }, 429);
      d.notinAt = now;
      await save(o.status);
      const ph = l.phone ? ` on ${l.phone}` : '';
      await tell(o, `The rider with your ${d.shopName} order is at your place and can’t reach you. Please call ${rider}${ph}.`, d.shopHandle);
      await tell(shop.owner_id, `${rider} is at ${buyerFirst}’s place (${ref(d)}) and can’t reach them. We told ${d.buyer}.`, d.shopHandle);
      return json({ ok: true });
    }
    return json({ error: 'We couldn’t find that. Refresh the page and try again.' }, 404);
  }

  // ---------- the seller ----------
  const u = await currentUser(request, env);
  if (!u) return json({ error: 'Sign in first.' }, 401);
  const shop = await myShop(env, u);
  if (!shop) return json({ error: 'Open your shop first.' }, 400);

  if (mS) {
    if (mS[1] && m === 'POST') {
      await env.DB.prepare('DELETE FROM riders WHERE id = ? AND shop_id = ?').bind(Number(mS[1]), shop.id).run();
      return json({ ok: true });
    }
    if (!mS[1] && m === 'GET') {
      if (!(await isPro(env, shop.id))) return json({ riders: [], pro: false });
      const rs = (await env.DB.prepare('SELECT id, name, phone, plate FROM riders WHERE shop_id = ? ORDER BY used_at DESC LIMIT 20').bind(shop.id).all()).results;
      return json({ riders: rs, pro: true });
    }
    return json({ error: 'We couldn’t find that. Refresh the page and try again.' }, 404);
  }

  if (mL && m === 'POST') {
    const o = await env.DB.prepare('SELECT * FROM orders WHERE id = ? AND shop_id = ?').bind(Number(mL[1]), shop.id).first();
    if (!o) return json({ error: 'Order not found.' }, 404);
    const d = parse(o.data, {});
    const act = ['make', 'new', 'stop'].includes(body.action) ? body.action : 'make';
    if (act === 'stop') {
      if (d.rlink) await env.DB.prepare("UPDATE rider_links SET status = 'stopped', updated_at = ? WHERE token = ? AND shop_id = ?").bind(now, d.rlink, shop.id).run();
      return json({ ok: true });
    }
    if (!(await isPro(env, shop.id))) return json({ error: 'The rider link is part of Pro.', pro: true }, 403);
    if (o.status !== 'onway') return json({ error: 'Mark the order on the way first.' }, 400);
    const k = riderKey(d.details);
    if (!k) return json({ error: 'Add the rider’s name (and phone) to this order first.' }, 400);
    if (act === 'new' && d.rlink) await env.DB.prepare("UPDATE rider_links SET status = 'stopped', updated_at = ? WHERE token = ? AND shop_id = ?").bind(now, d.rlink, shop.id).run();
    let l = act === 'new' ? null : await liveLinkFor(env, shop.id, k, now);
    if (!l) {
      const token = newToken();
      await env.DB.prepare("INSERT INTO rider_links (token, shop_id, rkey, day, status, name, phone, expires_at, created_at, updated_at) VALUES (?, ?, ?, ?, 'live', ?, ?, ?, ?, ?)")
        .bind(token, shop.id, k, nbiDay(now), str(d.details.name, 60), str(d.details.phone, 30), now + LINK_DAYS * DAY, now, now).run();
      l = { token };
    } else {
      await env.DB.prepare('UPDATE rider_links SET name = ?, phone = ?, expires_at = ?, updated_at = ? WHERE token = ?').bind(str(d.details.name, 60), str(d.details.phone, 30), now + LINK_DAYS * DAY, now, l.token).run();
    }
    // Every open order with this rider goes on the link (one link per rider per day).
    const open = (await env.DB.prepare("SELECT id, data FROM orders WHERE shop_id = ? AND status = 'onway'").bind(shop.id).all()).results;
    let n = 0;
    for (const x of open) {
      const xd = parse(x.data, {});
      if (riderKey(xd.details) !== k) continue;
      n++;
      if (xd.rlink === l.token) continue;
      xd.rlink = l.token;
      await env.DB.prepare('UPDATE orders SET data = ? WHERE id = ?').bind(JSON.stringify(xd), x.id).run();
    }
    return json({ ok: true, token: l.token, path: '/r/' + l.token, drops: n, rider: str(d.details.name, 60), phone: normPhone(d.details.phone) });
  }
  return json({ error: 'We couldn’t find that. Refresh the page and try again.' }, 404);
}
