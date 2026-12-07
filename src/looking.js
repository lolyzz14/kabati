// Stage 8a: Looking For.
// - Style details on pieces (the type a seller picks from the drawings, plus optional detail rows).
// - Buyers' "Looking For" posts: up to 5 each, editable, free. Each post has its own ranked list of live
//   pieces, and the buyer hears about very close matches. No AI: plain database work.
import { note } from './buyers.js';
import { pushLater } from './push.js';
import { feedFlags } from './trust.js';
import { itemOut, shopsOut } from './shops.js';

const DAY = 86400000;
const ID_BASE = 100000;
export const MAX_POSTS = 5;
export const MAX_PEOPLE = 5;
const POST_DAYS = 30;
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const fmt = n => Math.round(n).toLocaleString('en-KE');

// The type lists (the same keys as tools/data/styles.json; names only where the server writes them into alerts).
const W = { dress: 'dress', top: 'top', shirt: 'shirt or blouse', knit: 'knitwear', skirt: 'skirt', shorts: 'shorts', trousers: 'trousers', jeans: 'jeans', jumpsuit: 'jumpsuit', twopiece: 'two-piece', jacket: 'jacket or coat', active: 'activewear', swim: 'swimwear', shoes: 'shoes', local: 'local wear', sleep: 'sleepwear', hat: 'hat', bag: 'bag', belt: 'belt or scarf' };
const M = { top: 'T-shirt', shirt: 'shirt', knit: 'knitwear', trousers: 'trousers', jeans: 'jeans', shorts: 'shorts', jacket: 'jacket', suit: 'suit', active: 'activewear', swim: 'swimwear', shoes: 'shoes', local: 'local wear', sleep: 'sleepwear', hat: 'hat', bag: 'bag', belt: 'belt or scarf' };
export const TYPE_NAMES = { w: W, m: M };
export const NO_SIZE = ['hat', 'bag', 'belt']; // size is skipped for these
const KEY = /^[a-z0-9_]{1,20}$/;
// Details every type can have, besides its own rows of drawings.
const EXTRA = ['pattern', 'fabric', 'stretch', 'colour'];

// ---------- style details on a piece ----------
// From what the phone sends ({ g, type, det }) to what is saved in items.data. One pick per row (colour: up to 3).
export function cleanStyle(b) {
  if (!b || typeof b !== 'object') return null;
  const g = b.g === 'm' ? 'm' : b.g === 'w' ? 'w' : '';
  if (!g || !TYPE_NAMES[g][b.type]) return null;
  const det = {};
  const src = b.det && typeof b.det === 'object' ? b.det : {};
  Object.keys(src).slice(0, 12).forEach(k => {
    if (!KEY.test(k)) return;
    const v = src[k];
    if (k === 'colour') { const list = (Array.isArray(v) ? v : [v]).map(x => String(x)).filter(x => KEY.test(x)).slice(0, 3); if (list.length) det.colour = list; }
    else if (typeof v === 'string' && KEY.test(v)) det[k] = v;
  });
  return { g, type: b.type, det };
}
// The old broad group, kept so older parts of the app (and older phones) still know roughly what a piece is.
export function catFor(type) {
  if (type === 'dress') return 'dress';
  if (['skirt', 'shorts', 'trousers', 'jeans'].includes(type)) return 'bottom';
  if (['jacket', 'suit'].includes(type)) return 'outer';
  if (type === 'shoes') return 'shoes';
  if (type === 'bag') return 'bag';
  if (type === 'hat' || type === 'belt') return 'acc';
  if (['top', 'shirt', 'knit'].includes(type)) return 'top';
  return 'other';
}
// How many of a piece's rows the seller has filled in (anything at all counts as "sorted").
export const isSorted = d => !!(d && d.type && d.det && Object.keys(d.det).length);

// ---------- scoring (20C) ----------
// Each wish counts the same. A detail the seller skipped scores half. "Must have" wishes hide pieces that miss them.
// item: { det }, post: { det: { row: [picks] }, must: [rows] }.  Returns null when a must-have is missed.
export function scorePost(post, det) {
  det = det || {};
  const wishes = Object.keys(post.det || {}).filter(k => (post.det[k] || []).length);
  let sum = 0, met = 0, unknown = 0;
  for (const k of wishes) {
    const want = post.det[k];
    const has = det[k] == null || det[k] === 'not_sure' ? [] : Array.isArray(det[k]) ? det[k] : [det[k]];
    const must = (post.must || []).includes(k);
    if (!has.length) { if (must) return null; sum += 0.5; unknown++; continue; }
    if (has.some(v => want.includes(v))) { sum += 1; met++; }
    else if (must) return null;
  }
  return { score: wishes.length ? sum / wishes.length : 1, met, of: wishes.length, unknown };
}
// "Very close": every wish met (or all but one, if the buyer asked for that).
const veryClose = (post, s) => !!s && (s.met === s.of || (post.near && s.of >= 2 && s.met >= s.of - 1));

function postOut(r) {
  const d = parse(r.data, {});
  return {
    id: r.id, g: r.g, type: r.type, who: d.who || '', det: d.det || {}, must: d.must || [], sizes: d.sizes || [], max: d.max || 0,
    note: d.note || '', photo: d.photo || '', near: !!d.near, status: r.status, created: r.created_at, expires: r.expires_at,
    ended: r.status === 'open' && r.expires_at < Date.now(),
  };
}
// What the phone sends for a post → what is saved. Returns { error } when something is missing.
function cleanPost(b, userId) {
  const g = b.g === 'm' ? 'm' : b.g === 'w' ? 'w' : '';
  if (!g) return { error: 'Choose Women or Men first.' };
  if (!TYPE_NAMES[g][b.type]) return { error: 'Choose what you’re looking for.' };
  const det = {};
  const src = b.det && typeof b.det === 'object' ? b.det : {};
  Object.keys(src).slice(0, 12).forEach(k => {
    if (!KEY.test(k) || !Array.isArray(src[k])) return;
    const list = [...new Set(src[k].map(x => String(x)).filter(x => KEY.test(x) && x !== 'not_sure'))].slice(0, 15);
    if (list.length) det[k] = list;
  });
  const must = (Array.isArray(b.must) ? b.must : []).filter(k => det[k]).slice(0, 12);
  let sizes = NO_SIZE.includes(b.type) ? [] : (Array.isArray(b.sizes) ? b.sizes : []).slice(0, 8)
    .map(x => (typeof x === 'number' ? x : /^\d+(\.5)?$/.test(String(x)) ? Number(x) : str(x, 6).toUpperCase())).filter(x => x !== '' && x !== 0);
  sizes = [...new Set(sizes)];
  if (!NO_SIZE.includes(b.type) && !sizes.length) return { error: 'Choose at least one size.' };
  const max = Math.max(0, Math.min(1000000, Math.round(Number(b.max) || 0)));
  const photo = typeof b.photo === 'string' && b.photo.startsWith('/photos/' + userId + '/') && b.photo.length < 200 && !b.photo.includes('..') ? b.photo : '';
  return { g, type: b.type, data: { who: str(b.who, 30), det, must, sizes, max, note: str(b.note, 200), photo, near: !!b.near } };
}

// Live pieces that fit a post's type, size and top price, closest first.
async function matchesFor(env, post, { limit = 60, notShop = '' } = {}) {
  const F = await feedFlags(env);
  const where = ["i.status IN ('live','hold')", "json_extract(i.data, '$.type') = ?", "json_extract(i.data, '$.g') = ?",
    's.id NOT IN (SELECT value FROM json_each(?))', 'i.rowid NOT IN (SELECT value FROM json_each(?))', "json_extract(s.data, '$.deleted') IS NULL"];
  const bind = [post.type, post.g, JSON.stringify(F.hide), JSON.stringify(F.items)];
  if (post.sizes.length) { where.push("json_extract(i.data, '$.size') IN (SELECT value FROM json_each(?))"); bind.push(JSON.stringify(post.sizes)); }
  if (post.max) { where.push('i.price <= ?'); bind.push(post.max); }
  if (notShop) { where.push('i.shop_id != ?'); bind.push(notShop); }
  const rows = (await env.DB.prepare(`SELECT i.rowid AS rid, i.*, s.handle FROM items i JOIN shops s ON s.id = i.shop_id WHERE ${where.join(' AND ')} ORDER BY i.created_at DESC LIMIT 300`).bind(...bind).all()).results;
  const out = [];
  for (const r of rows) {
    const s = scorePost(post, parse(r.data, {}).det);
    if (s) out.push({ r, s });
  }
  out.sort((a, b) => b.s.score - a.s.score || b.s.met - a.s.met || b.r.created_at - a.r.created_at);
  return { all: out, list: out.slice(0, limit) };
}

// ---------- a piece is new, or its style or size changed: does it fit someone's post? ----------
// item: what itemOut gives. Only very close matches are told, once per post and piece, at most 20 buyers a piece.
export async function wantCheck(env, shop, item) {
  if (!item || !item.type || !item.g || item.status !== 'live') return 0;
  const now = Date.now();
  const rows = (await env.DB.prepare("SELECT * FROM wants WHERE status = 'open' AND g = ? AND type = ? AND expires_at > ? AND user_id != ? ORDER BY created_at LIMIT 500")
    .bind(item.g, item.type, now, shop.owner_id).all()).results;
  const queue = [];
  let told = 0;
  for (const r of rows) {
    if (told >= 20) break;
    const post = postOut(r);
    if (post.sizes.length && !post.sizes.map(String).includes(String(item.size))) continue;
    if (post.max && item.price > post.max) continue;
    const s = scorePost(post, item.det);
    if (!veryClose(post, s)) continue;
    const first = await env.DB.prepare('INSERT OR IGNORE INTO want_told (want_id, item_id, created_at) VALUES (?, ?, ?)').bind(r.id, item.rid, now).run();
    if (!first.meta.changes) continue;
    told++;
    const what = TYPE_NAMES[post.g][post.type];
    await note(env, r.user_id, {
      type: 'want', shop: shop.handle, item: item.id, instant: true, queue, url: '/?looking=' + r.id, data: { want: r.id },
      text: `A match for your Looking For (${what}${post.who ? ', for ' + post.who : ''}): ${item.name}, KSh ${fmt(item.price)}${s.of ? ` · ${s.met} of ${s.of} wishes` : ''}`,
    });
  }
  if (queue.length) await pushLater(env, queue);
  return told;
}

// 7pm: posts that ended today get one "Still looking?" alert (in the round-up, not a push of its own).
export async function wantSweep(env, now = Date.now()) {
  const rows = (await env.DB.prepare("SELECT * FROM wants WHERE status = 'open' AND expires_at < ? AND COALESCE(json_extract(data, '$.asked'), 0) = 0 LIMIT 200").bind(now).all()).results;
  for (const r of rows) {
    const d = parse(r.data, {}); d.asked = now;
    await env.DB.prepare('UPDATE wants SET data = ? WHERE id = ?').bind(JSON.stringify(d), r.id).run();
    await note(env, r.user_id, { type: 'want', text: `Still looking for ${TYPE_NAMES[r.g][r.type] || 'your piece'}? Your Looking For post has ended. Tap to keep it for another ${POST_DAYS} days.`, url: '/?looking=' + r.id, data: { want: r.id, ended: 1 } });
  }
  // Old "told" records for posts that are gone.
  await env.DB.prepare('DELETE FROM want_told WHERE want_id NOT IN (SELECT id FROM wants)').run();
  return rows.length;
}

// ---------- routes ----------
export async function lookingRoutes(request, env, url, { currentUser, json, myShop }) {
  const p = url.pathname, m = request.method;
  if (!p.startsWith('/api/wants')) return null;
  const u = await currentUser(request, env);
  if (!u) return json({ error: 'Sign in first.' }, 401);
  const body = m === 'GET' ? {} : await request.json().catch(() => ({}));
  const now = Date.now();
  const mine = async () => (await env.DB.prepare("SELECT * FROM wants WHERE user_id = ? AND status = 'open' ORDER BY created_at DESC").bind(u.id).all()).results;
  const shop = await myShop(env, u);
  const notShop = shop ? shop.id : '';

  // My posts, each with how many pieces fit and the closest three.
  if (p === '/api/wants' && m === 'GET') {
    const rows = await mine();
    const list = [], items = [], shopIds = new Set();
    for (const r of rows) {
      const post = postOut(r);
      const M = post.ended ? { all: [], list: [] } : await matchesFor(env, post, { limit: 3, notShop });
      post.n = M.all.length;
      post.close = M.all.filter(x => veryClose(post, x.s)).length;
      post.top = M.list.map(x => ID_BASE + x.r.rid);
      M.list.forEach(x => { items.push({ ...itemOut(x.r), wants: 0 }); shopIds.add(x.r.shop_id); });
      list.push(post);
    }
    const prefs = parse((await env.DB.prepare('SELECT data FROM buyer_prefs WHERE user_id = ?').bind(u.id).first() || {}).data, {});
    return json({ list, max: MAX_POSTS, people: prefs.people || [], items, shops: await shopsOut(env, [...shopIds], 'id') });
  }

  if (p === '/api/wants' && m === 'POST') {
    const c = cleanPost(body, u.id);
    if (c.error) return json({ error: c.error }, 400);
    // 5 posts for the buyer, and 5 for each person they shop for (Liz, 7 Dec 2026).
    const who = c.data.who;
    if (who) {
      const prefs = parse((await env.DB.prepare('SELECT data FROM buyer_prefs WHERE user_id = ?').bind(u.id).first() || {}).data, {});
      if (!(prefs.people || []).some(x => x.name === who)) return json({ error: 'Add this person first.' }, 400);
    }
    if ((await mine()).filter(r => (parse(r.data, {}).who || '') === who).length >= MAX_POSTS) return json({ error: `You can have ${MAX_POSTS} Looking For posts${who ? ' for ' + who : ''}. Change one, or tap “Found it” on one you no longer need.` }, 400);
    const r = await env.DB.prepare("INSERT INTO wants (user_id, g, type, data, status, created_at, updated_at, expires_at) VALUES (?, ?, ?, ?, 'open', ?, ?, ?)")
      .bind(u.id, c.g, c.type, JSON.stringify(c.data), now, now, now + POST_DAYS * DAY).run();
    return json({ ok: true, id: r.meta.last_row_id });
  }

  // The people a buyer shops for (free, up to 5 besides themselves): a name, Women/Men and their sizes.
  if (p === '/api/wants/people' && m === 'PUT') {
    const people = (Array.isArray(body.people) ? body.people : []).slice(0, MAX_PEOPLE).map(x => ({
      name: str(x && x.name, 30), g: x && x.g === 'm' ? 'm' : 'w', // (names are unique: see the filter below)
      sizes: (Array.isArray(x && x.sizes) ? x.sizes : []).slice(0, 8).map(z => (typeof z === 'number' ? z : str(z, 6))).filter(Boolean),
      shoe: (Array.isArray(x && x.shoe) ? x.shoe : []).slice(0, 4).map(Number).filter(n => n > 0),
    })).filter((x, i, all) => x.name && all.findIndex(y => y.name === x.name) === i);
    if (Array.isArray(body.people) && body.people.length > MAX_PEOPLE) return json({ error: `You can shop for ${MAX_PEOPLE} people besides yourself.` }, 400);
    const prefs = parse((await env.DB.prepare('SELECT data FROM buyer_prefs WHERE user_id = ?').bind(u.id).first() || {}).data, {});
    // A person who is removed takes their Looking For posts with them.
    const names = people.map(x => x.name);
    const gone = (prefs.people || []).map(x => x.name).filter(n => !names.includes(n));
    if (gone.length) {
      for (const r of await mine()) {
        if (!gone.includes(parse(r.data, {}).who || '')) continue;
        await env.DB.batch([env.DB.prepare('DELETE FROM wants WHERE id = ?').bind(r.id), env.DB.prepare('DELETE FROM want_told WHERE want_id = ?').bind(r.id)]);
      }
    }
    prefs.people = people;
    await env.DB.prepare('INSERT INTO buyer_prefs (user_id, data) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET data = excluded.data').bind(u.id, JSON.stringify(prefs)).run();
    return json({ ok: true, people });
  }

  const one = p.match(/^\/api\/wants\/(\d+)(\/matches)?$/);
  if (!one) return null;
  const row = await env.DB.prepare('SELECT * FROM wants WHERE id = ? AND user_id = ?').bind(Number(one[1]), u.id).first();
  if (!row || row.status !== 'open') return json({ error: 'That Looking For post isn’t there any more.' }, 404);

  // The ranked list for one post.
  if (one[2] && m === 'GET') {
    const post = postOut(row);
    const M = post.ended ? { all: [], list: [] } : await matchesFor(env, post, { limit: 60, notShop });
    return json({
      post, n: M.all.length,
      items: M.list.map(x => ({ ...itemOut(x.r), wants: 0 })),
      scores: M.list.map(x => ({ id: ID_BASE + x.r.rid, met: x.s.met, of: x.s.of, unknown: x.s.unknown, close: veryClose(post, x.s) })),
      shops: await shopsOut(env, [...new Set(M.list.map(x => x.r.shop_id))], 'id'),
    });
  }
  if (one[2]) return null;

  if (m === 'PATCH') {
    // "Found it" closes a post; "Still looking" gives an ended post another 30 days; anything else is an edit.
    if (body.found) { await env.DB.prepare("UPDATE wants SET status = 'found', updated_at = ? WHERE id = ?").bind(now, row.id).run(); return json({ ok: true }); }
    if (body.renew) {
      const d = parse(row.data, {}); delete d.asked;
      await env.DB.prepare('UPDATE wants SET expires_at = ?, updated_at = ?, data = ? WHERE id = ?').bind(now + POST_DAYS * DAY, now, JSON.stringify(d), row.id).run();
      return json({ ok: true });
    }
    const c = cleanPost(body, u.id);
    if (c.error) return json({ error: c.error }, 400);
    c.data.who = parse(row.data, {}).who || ''; // a post stays with the person it was made for
    // An edited post starts its 30 days again, and may be told again about pieces it now fits.
    await env.DB.batch([
      env.DB.prepare('UPDATE wants SET g = ?, type = ?, data = ?, updated_at = ?, expires_at = ? WHERE id = ?').bind(c.g, c.type, JSON.stringify(c.data), now, now + POST_DAYS * DAY, row.id),
    ]);
    return json({ ok: true, id: row.id });
  }
  if (m === 'DELETE') {
    await env.DB.batch([
      env.DB.prepare('DELETE FROM wants WHERE id = ?').bind(row.id),
      env.DB.prepare('DELETE FROM want_told WHERE want_id = ?').bind(row.id),
    ]);
    return json({ ok: true });
  }
  return null;
}
