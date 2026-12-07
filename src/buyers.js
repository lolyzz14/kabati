// Buyer accounts: saves, follows, price alerts, sizes and saved searches, kept on the server,
// and the alerts that come from them (in the app, and on the phone).
import { pushTo, vapidKeys, pushLater } from './push.js';

const DAY = 86400000;
const ID_BASE = 100000;
const FREE_WATCHES = 3;
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const fmt = n => Math.round(n).toLocaleString('en-KE');

// Nairobi time (UTC+3, no daylight saving).
const eatHour = t => new Date(t + 3 * 3600000).getUTCHours();
const isQuietTime = t => { const h = eatHour(t); return h >= 21 || h < 7; };

async function prefsOf(env, userId) {
  const r = await env.DB.prepare('SELECT data FROM buyer_prefs WHERE user_id = ?').bind(userId).first();
  return r ? parse(r.data, {}) : {};
}
const muted = (p, type, shop) => !!(p.mute && (p.mute['all|' + type] || (shop && p.mute[shop + '|' + type])));
const sizeList = s => (s == null || s === 0 || s === '' ? [] : Array.isArray(s) ? s : [s]).map(x => String(x).toLowerCase());
// Stage 8b: the people a buyer shops for (names, unique per account). '' is the buyer.
const peopleOf = p => (p.people || []).filter(x => x && x.name);
export const pidOk = (p, pid) => !pid || peopleOf(p).some(x => x.name === pid);
// An order or payment request (with its data) stands for its buyer and who it's for.
export const whoOf = x => (x && typeof x === 'object' ? { id: x.buyer_user, pid: (typeof x.data === 'string' ? parse(x.data, {}) : x.data || {}).for || '' } : { id: x, pid: '' });
const forLine = (pid, text) => (pid ? `For ${pid}: ${text}` : text);
const fitsSize = (p, item) => { const want = sizeList(p.size); return !want.length || item.size == null || item.size === '' || want.includes(String(item.size).toLowerCase()); };

// Make an alert. Instant ones go to the phone now (or at 7am if the buyer has quiet nights on);
// the rest wait for the 7pm round-up.
export async function note(env, userId, n, wait) {
  const p = await prefsOf(env, userId);
  if (!n.force && muted(p, n.type, n.shop)) return; // order and delivery updates always come through
  const now = Date.now();
  const instant = !!n.instant;
  const hold = instant && !n.force && p.quiet && isQuietTime(now);
  // Order updates keep their person even after the buyer stops shopping for them (10A: "was for Mum").
  const pid = n.pid && (n.type === 'order' || pidOk(p, n.pid)) ? str(n.pid, 30) : '';
  const r = await env.DB.prepare('INSERT INTO notes (user_id, type, shop, item, text, data, instant, pushed, seen, created_at, pid) VALUES (?, ?, ?, ?, ?, ?, ?, ?, 0, ?, ?)')
    .bind(userId, n.type, n.shop || '', n.item || null, n.text, JSON.stringify(n.data || {}), instant ? 1 : 0, instant && !hold ? 1 : 0, now, pid).run();
  if (instant && !hold && n.queue) n.queue.push([userId, { title: 'Kabati', body: forLine(pid, n.text), url: n.url || '/?alerts=1', tag: 'n' + r.meta.last_row_id }]);
  else if (instant && !hold) {
    const job = pushTo(env, userId, { title: 'Kabati', body: forLine(pid, n.text), url: n.url || (n.type === 'order' ? '/?orders=1' : '/?alerts=1'), tag: 'n' + r.meta.last_row_id });
    if (wait) wait(job); else await job;
  }
}

// ---- What happens to pieces, and who hears about it
export async function onNewItem(env, shop, item, wait) {
  const followers = (await env.DB.prepare('SELECT user_id FROM follows WHERE shop_id = ?').bind(shop.id).all()).results;
  const shopName = shop.name || '@' + shop.handle;
  const told = new Set();
  for (const f of followers) {
    const p = await prefsOf(env, f.user_id);
    const who = whoFits(p, item);
    if (!who) continue;
    told.add(f.user_id);
    const inSize = who.sized ? (who.pid ? ` in ${who.pid}’s size` : ' in your size') : '';
    // One "new pieces" alert per shop until it's seen: count up instead of adding more.
    const open = await env.DB.prepare("SELECT id, data FROM notes WHERE user_id = ? AND type = 'new' AND shop = ? AND seen = 0 AND created_at > ? AND pid = ?").bind(f.user_id, shop.handle, Date.now() - DAY, who.pid).first();
    if (open) {
      const d = parse(open.data, {}); d.n = (d.n || 1) + 1;
      await env.DB.prepare('UPDATE notes SET text = ?, data = ?, item = ? WHERE id = ?').bind(`${shopName} added ${d.n} new pieces${inSize}`, JSON.stringify(d), item.id, open.id).run();
    } else {
      await note(env, f.user_id, { type: 'new', shop: shop.handle, item: item.id, pid: who.pid, text: `${shopName} added a new piece${inSize}: ${item.name}, KSh ${fmt(item.price)}`, data: { n: 1 } }, wait);
    }
  }
  // Saved searches
  const all = (await env.DB.prepare("SELECT user_id, data FROM buyer_prefs WHERE data LIKE '%\"crit\"%'").all()).results;
  for (const r of all) {
    if (told.has(r.user_id)) continue;
    const p = parse(r.data, {});
    const hit = (p.searches || []).find(s => s.on && s.crit && pidOk(p, s.pid) && searchMatch(s.crit, item, shop));
    if (hit) await note(env, r.user_id, { type: 'search', shop: shop.handle, item: item.id, pid: hit.pid || '', text: `New match for “${hit.label}”: ${item.name}, KSh ${fmt(item.price)}` }, wait);
  }
}
// Who a new piece from a followed shop fits: the buyer first, then the people they shop for (their Women/Men
// and sizes). A buyer with no sizes set still hears about every piece, as before.
function whoFits(p, item) {
  const mine = sizeList(p.size);
  const ig = item.g || '';
  if (mine.length && fitsSize(p, item)) return { pid: '', sized: item.size != null && item.size !== '' };
  for (const x of peopleOf(p)) {
    if (ig && x.g && ig !== x.g) continue;
    const z = (item.type === 'shoes' ? x.shoe || [] : x.sizes || []).map(v => String(v).toLowerCase());
    if (!z.length || item.size == null || item.size === '') continue;
    if (z.includes(String(item.size).toLowerCase())) return { pid: x.name, sized: true };
  }
  if (!mine.length) return { pid: '', sized: false };
  return null;
}
function searchMatch(c, item, shop) {
  if (c.cat && c.cat !== 'all' && c.cat !== item.cat && !(c.cat === 'home' && ['home', 'pillow', 'vase'].includes(item.cat))) return false;
  if (c.sub && c.sub !== item.sub) return false;
  const want = sizeList(c.size);
  if (want.length && item.size != null && item.size !== '' && !want.includes(String(item.size).toLowerCase())) return false;
  if (c.maxPrice && item.price > c.maxPrice) return false;
  if (c.query && !String(item.name).toLowerCase().includes(String(c.query).toLowerCase())) return false;
  if (c.area && c.area !== 'all') {
    const d = parse(shop.data, {});
    const where = [shop.city, shop.area, d.place].join(' ').toLowerCase();
    if (!where.includes(String(c.area).toLowerCase())) return false;
  }
  return true;
}

export async function onPriceDrop(env, shop, item, oldPrice, wait) {
  const shopName = shop.name || '@' + shop.handle;
  const text = `Price drop: ${item.name} at ${shopName} is now KSh ${fmt(item.price)} (was ${fmt(oldPrice)})`;
  const told = new Set();
  // Price alerts: straight away, if the new price is at or under what they asked for.
  const w = (await env.DB.prepare('SELECT user_id, at, pid FROM watches WHERE item_id = ?').bind(item.rid).all()).results;
  for (const x of w) {
    if (x.at && item.price > x.at) continue;
    told.add(x.user_id);
    await note(env, x.user_id, { type: 'price', shop: shop.handle, item: item.id, pid: x.pid, text, instant: true }, wait);
  }
  // People who saved it, or said it was too pricey: in the round-up.
  const r = (await env.DB.prepare("SELECT user_id, kind, offer, pid FROM reacts WHERE item_id = ? AND kind IN ('want', 'price')").bind(item.rid).all()).results;
  for (const x of r) {
    if (told.has(x.user_id)) continue;
    told.add(x.user_id);
    await note(env, x.user_id, { type: 'price', shop: shop.handle, item: item.id, pid: x.pid, text: x.kind === 'price' && x.offer && item.price <= x.offer ? `${text}. That’s the price you said you’d pay.` : text, instant: x.kind === 'price' && x.offer && item.price <= x.offer }, wait);
  }
}

export async function onFreeAgain(env, shop, item, wait) {
  const r = (await env.DB.prepare("SELECT user_id, pid FROM reacts WHERE item_id = ? AND kind = 'want'").bind(item.rid).all()).results;
  for (const x of r) await note(env, x.user_id, { type: 'free', shop: shop.handle, item: item.id, pid: x.pid, text: `Free again: the ${item.name} you saved is no longer on hold`, instant: true }, wait);
}

// When 5 or more people save a piece in a day, the others who saved it hear it's going fast (once).
async function checkGoingFast(env, rid, wait) {
  const row = await env.DB.prepare('SELECT i.rowid AS rid, i.*, s.handle, s.name AS shop_name FROM items i JOIN shops s ON s.id = i.shop_id WHERE i.rowid = ?').bind(rid).first();
  if (!row || row.status !== 'live') return;
  const d = parse(row.data, {});
  if (d.fast) return;
  const n = (await env.DB.prepare("SELECT COUNT(*) AS n FROM reacts WHERE item_id = ? AND kind = 'want' AND created_at > ?").bind(rid, Date.now() - DAY).first()).n;
  if (n < 5) return;
  d.fast = Date.now();
  await env.DB.prepare('UPDATE items SET data = ? WHERE rowid = ?').bind(JSON.stringify(d), rid).run();
  const r = (await env.DB.prepare("SELECT user_id, pid FROM reacts WHERE item_id = ? AND kind = 'want'").bind(rid).all()).results;
  for (const x of r) await note(env, x.user_id, { type: 'fast', shop: row.handle, item: ID_BASE + rid, pid: x.pid, text: `Going fast: ${n} people saved the ${row.name} today` }, wait);
}

// ---- Counts sellers see on their pieces
export async function itemCounts(env, rids) {
  const out = {};
  if (!rids.length) return out;
  const q = rids.map(() => '?').join(',');
  const rows = (await env.DB.prepare(`SELECT item_id, kind, COUNT(*) AS n, AVG(offer) AS offer FROM reacts WHERE item_id IN (${q}) GROUP BY item_id, kind`).bind(...rids).all()).results;
  for (const r of rows) {
    const o = (out[r.item_id] = out[r.item_id] || { wants: 0, pricey: 0, notSize: 0, offer: 0 });
    if (r.kind === 'want') o.wants = r.n;
    if (r.kind === 'price') { o.pricey = r.n; o.offer = r.offer ? Math.round(r.offer / 50) * 50 : 0; }
    if (r.kind === 'size') o.notSize = r.n;
  }
  const w = (await env.DB.prepare(`SELECT item_id, COUNT(*) AS n FROM watches WHERE item_id IN (${q}) GROUP BY item_id`).bind(...rids).all()).results;
  for (const r of w) (out[r.item_id] = out[r.item_id] || { wants: 0, pricey: 0, notSize: 0, offer: 0 }).watching = r.n;
  return out;
}

// ---- The 7pm round-up and the 7am catch-up after quiet nights
export async function sendRoundups(env, kind) {
  const now = Date.now();
  // Stage 7c: one read and one write for everyone (not two per person), and the pushes go through the queue.
  const markPushed = ids => ids.length ? env.DB.prepare('UPDATE notes SET pushed = 1 WHERE id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(ids)).run() : null;
  const out = [], done = [];
  if (kind === 'morning') {
    const rows = (await env.DB.prepare('SELECT * FROM notes WHERE instant = 1 AND pushed = 0 AND seen = 0 ORDER BY created_at').all()).results;
    const by = {};
    rows.forEach(r => (by[r.user_id] = by[r.user_id] || []).push(r));
    for (const [uid, list] of Object.entries(by)) {
      out.push([uid, { title: 'Kabati', body: list.length === 1 ? forLine(list[0].pid, list[0].text) : `${list.length} alerts while you slept. ${forLine(list[0].pid, list[0].text)}`, url: '/?alerts=1', tag: 'morning' }]);
      list.forEach(r => done.push(r.id));
    }
    await pushLater(env, out); await markPushed(done);
    return out.length;
  }
  const rows = (await env.DB.prepare('SELECT * FROM notes WHERE instant = 0 AND pushed = 0 AND seen = 0 AND created_at > ? ORDER BY created_at DESC').bind(now - 2 * DAY).all()).results;
  const by = {};
  rows.forEach(r => (by[r.user_id] = by[r.user_id] || []).push(r));
  const P = {};
  if (rows.length) (await env.DB.prepare('SELECT user_id, data FROM buyer_prefs WHERE user_id IN (SELECT value FROM json_each(?))').bind(JSON.stringify(Object.keys(by))).all()).results.forEach(r => { P[r.user_id] = parse(r.data, {}); });
  for (const [uid, list] of Object.entries(by)) {
    const p = P[uid] || {};
    if (p.quiet && isQuietTime(now)) continue;
    out.push([uid, { title: 'Your Kabati round-up', body: list.length === 1 ? forLine(list[0].pid, list[0].text) : `${list.length} new things for you. ${forLine(list[0].pid, list[0].text)}`, url: '/?alerts=1', tag: 'roundup' }]);
    list.forEach(r => done.push(r.id));
  }
  await pushLater(env, out); await markPushed(done);
  // Seen or old ones never need pushing.
  await env.DB.prepare('UPDATE notes SET pushed = 1 WHERE pushed = 0 AND (seen = 1 OR created_at < ?)').bind(now - 2 * DAY).run();
  return out.length;
}

// ---- Routes
export async function buyerRoutes(request, env, url, { currentUser, json, wait }) {
  const p = url.pathname, m = request.method;
  if (!(p.startsWith('/api/buyer') || p.startsWith('/api/notes') || p.startsWith('/api/push'))) return null;
  if (p === '/api/push/key' && m === 'GET') return json({ key: (await vapidKeys(env)).pub });
  const u = await currentUser(request, env);
  if (!u) return json({ error: 'Sign in first.' }, 401);
  const body = m === 'GET' ? {} : await request.json().catch(() => ({}));
  const ridOf = id => Number(id) - ID_BASE;

  // Everything a buyer has, in one go.
  if (p === '/api/buyer' && m === 'GET') {
    const [re, fo, wa, pr] = await Promise.all([
      env.DB.prepare('SELECT item_id, kind, offer, pid FROM reacts WHERE user_id = ?').bind(u.id).all(),
      env.DB.prepare('SELECT s.handle FROM follows f JOIN shops s ON s.id = f.shop_id WHERE f.user_id = ?').bind(u.id).all(),
      env.DB.prepare('SELECT item_id, at, pid FROM watches WHERE user_id = ?').bind(u.id).all(),
      prefsOf(env, u.id),
    ]);
    const reactions = {}, offers = {}, watch = {}, followed = {}, rfor = {};
    re.results.forEach(r => { reactions[ID_BASE + r.item_id] = r.kind; if (r.offer) offers[ID_BASE + r.item_id] = r.offer; if (r.pid) rfor[ID_BASE + r.item_id] = r.pid; });
    wa.results.forEach(r => { watch[ID_BASE + r.item_id] = { at: r.at || 0, pid: r.pid || '' }; });
    fo.results.forEach(r => { followed[r.handle] = true; });
    return json({ reactions, offers, watch, followed, rfor, prefs: pr });
  }

  if (p === '/api/buyer/react' && m === 'POST') {
    const rid = ridOf(body.id);
    const item = await env.DB.prepare('SELECT rowid AS rid, status FROM items WHERE rowid = ?').bind(rid).first();
    if (!item) return json({ error: 'That piece isn’t on Kabati any more.' }, 404);
    if (!body.kind) await env.DB.prepare('DELETE FROM reacts WHERE user_id = ? AND item_id = ?').bind(u.id, rid).run();
    else {
      const kind = ['want', 'size', 'price'].includes(body.kind) ? body.kind : 'want';
      const offer = kind === 'price' ? Math.max(0, Math.min(1000000, Math.round(Number(body.offer) || 0))) : 0;
      const pid = str(body.pid, 30);
      if (pid && !pidOk(await prefsOf(env, u.id), pid)) return json({ error: 'Add this person first.' }, 400);
      await env.DB.prepare('INSERT INTO reacts (user_id, item_id, kind, offer, created_at, pid) VALUES (?, ?, ?, ?, ?, ?) ON CONFLICT (user_id, item_id) DO UPDATE SET kind = excluded.kind, offer = excluded.offer, pid = excluded.pid')
        .bind(u.id, rid, kind, offer || null, Date.now(), pid).run();
      if (kind === 'want') { const job = checkGoingFast(env, rid, wait); if (wait) wait(job); else await job; }
    }
    return json({ ok: true });
  }

  if (p === '/api/buyer/follow' && m === 'POST') {
    const shop = await env.DB.prepare('SELECT id, owner_id FROM shops WHERE handle = ?').bind(str(body.shop, 60)).first();
    if (!shop) return json({ error: 'Shop not found.' }, 404);
    if (body.on && shop.owner_id !== u.id) await env.DB.prepare('INSERT OR IGNORE INTO follows (user_id, shop_id, created_at) VALUES (?, ?, ?)').bind(u.id, shop.id, Date.now()).run();
    else await env.DB.prepare('DELETE FROM follows WHERE user_id = ? AND shop_id = ?').bind(u.id, shop.id).run();
    return json({ ok: true });
  }

  if (p === '/api/buyer/watch' && m === 'POST') {
    const rid = ridOf(body.id);
    if (body.on === false) { await env.DB.prepare('DELETE FROM watches WHERE user_id = ? AND item_id = ?').bind(u.id, rid).run(); return json({ ok: true }); }
    const item = await env.DB.prepare('SELECT price FROM items WHERE rowid = ?').bind(rid).first();
    if (!item) return json({ error: 'That piece isn’t on Kabati any more.' }, 404);
    // 3 price alerts for the buyer, and 3 for each person they shop for (Liz, 7 Dec 2026, 4B).
    const pid = str(body.pid, 30);
    if (pid && !pidOk(await prefsOf(env, u.id), pid)) return json({ error: 'Add this person first.' }, 400);
    const have = await env.DB.prepare('SELECT COUNT(*) AS n FROM watches WHERE user_id = ? AND item_id != ? AND pid = ?').bind(u.id, rid, pid).first();
    if (have.n >= FREE_WATCHES) return json({ error: `You can have ${FREE_WATCHES} price alerts${pid ? ' for ' + pid : ''}. Remove one to add another.` }, 400);
    const at = Math.round(Number(body.at) || 0);
    if (at && at >= item.price) return json({ error: 'Pick a price below the current one.' }, 400);
    await env.DB.prepare('INSERT INTO watches (user_id, item_id, at, created_at, pid) VALUES (?, ?, ?, ?, ?) ON CONFLICT (user_id, item_id) DO UPDATE SET at = excluded.at, pid = excluded.pid').bind(u.id, rid, at || null, Date.now(), pid).run();
    return json({ ok: true });
  }

  if (p === '/api/buyer/prefs' && m === 'PUT') {
    const cur = await prefsOf(env, u.id);
    const size = Array.isArray(body.size) ? body.size.slice(0, 12).map(x => (typeof x === 'number' ? x : str(x, 12))) : (typeof body.size === 'number' || typeof body.size === 'string' ? body.size : cur.size || 0);
    const searches = Array.isArray(body.searches) ? body.searches.slice(0, 60).map(s => ({ id: str(s.id, 30), pid: pidOk(cur, str(s.pid, 30)) ? str(s.pid, 30) : '', label: str(s.label, 160), on: !!s.on, crit: s.crit && typeof s.crit === 'object' ? { cat: str(s.crit.cat, 20), sub: str(s.crit.sub, 30), size: s.crit.size, maxPrice: Math.round(Number(s.crit.maxPrice) || 0), area: str(s.crit.area, 60), query: str(s.crit.query, 60) } : null })) : cur.searches || [];
    const mute = body.mute && typeof body.mute === 'object' ? Object.fromEntries(Object.entries(body.mute).filter(([k, v]) => v && k.length < 80).slice(0, 100)) : cur.mute || {};
    // Keep everything else saved here (e.g. the people they shop for, from Looking For).
    // 10 saved searches for the buyer, and 10 for each person they shop for (4B).
    const per = {};
    const kept = searches.filter(s => (per[s.pid] = (per[s.pid] || 0) + 1) <= 10);
    const data = { ...cur, size, searches: kept, mute, quiet: body.quiet !== undefined ? !!body.quiet : !!cur.quiet, askWho: body.askWho !== undefined ? !!body.askWho : !!cur.askWho };
    await env.DB.prepare('INSERT INTO buyer_prefs (user_id, data) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET data = excluded.data').bind(u.id, JSON.stringify(data)).run();
    return json({ ok: true });
  }

  if (p === '/api/notes' && m === 'GET') {
    const rows = (await env.DB.prepare('SELECT id, type, shop, item, text, seen, created_at, pid FROM notes WHERE user_id = ? ORDER BY created_at DESC LIMIT 60').bind(u.id).all()).results;
    return json({ list: rows.map(r => ({ id: 'r' + r.id, type: r.type, shop: r.shop, item: r.item, t: r.text, ts: r.created_at, unread: !r.seen, pid: r.pid || '' })), unread: rows.filter(r => !r.seen).length });
  }
  if (p === '/api/notes/seen' && m === 'POST') {
    await env.DB.prepare('UPDATE notes SET seen = 1 WHERE user_id = ? AND seen = 0').bind(u.id).run();
    return json({ ok: true });
  }

  if (p === '/api/push/sub' && m === 'POST') {
    const s = body.sub || {};
    const endpoint = str(s.endpoint, 600), p256dh = str(s.keys && s.keys.p256dh, 200), auth = str(s.keys && s.keys.auth, 100);
    if (!/^https:\/\//.test(endpoint) || !p256dh || !auth) return json({ error: 'Phone alerts couldn’t turn on. Try again.' }, 400);
    await env.DB.prepare('INSERT INTO push_subs (endpoint, user_id, p256dh, auth, created_at) VALUES (?, ?, ?, ?, ?) ON CONFLICT (endpoint) DO UPDATE SET user_id = excluded.user_id, p256dh = excluded.p256dh, auth = excluded.auth').bind(endpoint, u.id, p256dh, auth, Date.now()).run();
    if (body.test) await pushTo(env, u.id, { title: 'Kabati', body: 'Alerts are on. We’ll let you know when something you’d like arrives.', url: '/?alerts=1', tag: 'welcome' });
    return json({ ok: true });
  }
  if (p === '/api/push/sub' && m === 'DELETE') {
    await env.DB.prepare('DELETE FROM push_subs WHERE endpoint = ? AND user_id = ?').bind(str(body.endpoint, 600), u.id).run();
    return json({ ok: true });
  }
  return json({ error: 'We couldn’t find that. Refresh the page and try again.' }, 404);
}
