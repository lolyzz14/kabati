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
      type: 'want', shop: shop.handle, item: item.id, instant: true, queue, url: '/?looking=' + r.id, data: { want: r.id }, pid: post.who || '',
      text: `A match for your Looking For (${what}): ${item.name}, KSh ${fmt(item.price)}${s.of ? ` · ${s.met} of ${s.of} wishes` : ''}`,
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
    await note(env, r.user_id, { type: 'want', pid: d.who || '', text: `Still looking for ${TYPE_NAMES[r.g][r.type] || 'your piece'}? Your Looking For post has ended. Tap to keep it for another ${POST_DAYS} days.`, url: '/?looking=' + r.id, data: { want: r.id, ended: 1 } });
  }
  // Old "told" records for posts that are gone.
  await env.DB.prepare('DELETE FROM want_told WHERE want_id NOT IN (SELECT id FROM wants)').run();
  await env.DB.prepare("DELETE FROM want_offers WHERE want_id NOT IN (SELECT id FROM wants WHERE status = 'open')").run();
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
    // Before the 7 Dec fix, saving a size or search wiped the people list. Bring back anyone who still has posts.
    const people = prefs.people || [];
    let fixed = false;
    for (const r of rows) {
      const d = parse(r.data, {});
      if (!d.who || people.length >= MAX_PEOPLE || people.some(x => x.name === d.who)) continue;
      people.push({ name: d.who, g: r.g === 'm' ? 'm' : 'w', sizes: r.type === 'shoes' || NO_SIZE.includes(r.type) ? [] : (d.sizes || []).slice(0, 8), shoe: r.type === 'shoes' ? (d.sizes || []).slice(0, 4).map(Number).filter(n => n > 0) : [] });
      fixed = true;
    }
    if (fixed) {
      prefs.people = people;
      await env.DB.prepare('INSERT INTO buyer_prefs (user_id, data) VALUES (?, ?) ON CONFLICT (user_id) DO UPDATE SET data = excluded.data').bind(u.id, JSON.stringify(prefs)).run();
    }
    return json({ list, max: MAX_POSTS, people, items, shops: await shopsOut(env, [...shopIds], 'id') });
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
    })).filter((x, i, all) => x.name && !/^me$/i.test(x.name) && all.findIndex(y => y.name === x.name) === i);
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
      // Stage 8b (10A): their saves, price alerts, alerts and shared list go too. Orders stay (the shop's records
      // need them) and show "was for …".
      const g = JSON.stringify(gone);
      await env.DB.batch(['reacts', 'watches', 'notes', 'share_lists'].map(t => env.DB.prepare(`DELETE FROM ${t} WHERE user_id = ? AND pid IN (SELECT value FROM json_each(?))`).bind(u.id, g)));
      prefs.searches = (prefs.searches || []).filter(x => !gone.includes(x.pid || ''));
    }
    // Remembered delivery details (8A) stay with the person.
    const was = {};
    (prefs.people || []).forEach(x => { if (x.ship) was[x.name] = x.ship; });
    people.forEach(x => { if (was[x.name]) x.ship = was[x.name]; });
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
    // Pieces a shop sent with “I have this” come first.
    const offered = new Set((await env.DB.prepare('SELECT item_id FROM want_offers WHERE want_id = ?').bind(row.id).all()).results.map(o => o.item_id));
    M.list.sort((a, b) => (offered.has(b.r.rid) ? 1 : 0) - (offered.has(a.r.rid) ? 1 : 0));
    return json({
      post, n: M.all.length,
      items: M.list.map(x => ({ ...itemOut(x.r), wants: 0 })),
      scores: M.list.map(x => ({ id: ID_BASE + x.r.rid, met: x.s.met, of: x.s.of, unknown: x.s.unknown, close: veryClose(post, x.s), offered: offered.has(x.r.rid) })),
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
      env.DB.prepare('DELETE FROM want_offers WHERE want_id = ?').bind(row.id),
    ]);
    return json({ ok: true });
  }
  return null;
}

// ================= Stage 8a-4: Looking For for sellers (Pro) =================
// Pro shops see open posts in the types and sizes they sell (never who posted them), with a demand summary,
// and can answer a post with one of their live pieces ("I have this"): the buyer gets an alert, nothing else.
// Free shops see how many buyers are looking in their sizes this week (24B).
const OFFERS_A_DAY = 10;   // "I have this" per shop per day
const OFFERS_A_POST = 2;   // pieces one shop can offer on one post

// What a shop sells: Women/Men + type → the sizes it has had, from its typed pieces; plus every size it has used.
async function shopSells(env, shopId) {
  const rows = (await env.DB.prepare("SELECT DISTINCT json_extract(data, '$.g') AS g, json_extract(data, '$.type') AS type, json_extract(data, '$.size') AS size FROM items WHERE shop_id = ? LIMIT 2000").bind(shopId).all()).results;
  const types = {}, sizes = new Set();
  for (const r of rows) {
    if (r.size != null) sizes.add(String(r.size));
    if (!r.g || !r.type) continue;
    const k = r.g + '.' + r.type;
    (types[k] = types[k] || new Set());
    if (r.size != null) types[k].add(String(r.size));
  }
  return { types, sizes, any: Object.keys(types).length > 0 };
}
const sizeFits = (post, set) => !post.sizes.length || post.sizes.some(z => set.has(String(z)));
const sells = (S, post) => { const t = S.types[post.g + '.' + post.type]; return !!t && sizeFits(post, t); };
async function openPosts(env, notUser, since = 0) {
  return (await env.DB.prepare("SELECT * FROM wants WHERE status = 'open' AND expires_at > ? AND user_id != ? AND created_at > ? ORDER BY created_at DESC LIMIT 1000")
    .bind(Date.now(), notUser, since).all()).results;
}
// A post as a shop sees it: no account, and not who it is for.
function shopPost(r) {
  const p = postOut(r);
  return { id: p.id, g: p.g, type: p.type, det: p.det, must: p.must, sizes: p.sizes, max: p.max, note: p.note, photo: p.photo, created: p.created };
}
// The shop's live pieces that could answer a post (same type, the post's size and top price, no missed must-have), closest first.
async function shopPieces(env, shop, post) {
  const rows = (await env.DB.prepare("SELECT rowid AS rid, * FROM items WHERE shop_id = ? AND status = 'live' AND json_extract(data, '$.type') = ? AND json_extract(data, '$.g') = ? ORDER BY created_at DESC LIMIT 300")
    .bind(shop.id, post.type, post.g).all()).results;
  const out = [];
  for (const r of rows) {
    const d = parse(r.data, {});
    if (post.sizes.length && !post.sizes.map(String).includes(String(d.size))) continue;
    if (post.max && r.price > post.max) continue;
    const s = scorePost(post, d.det);
    if (s) out.push({ r, s });
  }
  out.sort((a, b) => b.s.score - a.s.score || b.s.met - a.s.met || b.r.created_at - a.r.created_at);
  return out;
}

export async function shopWantRoutes(request, env, url, { currentUser, json, myShop, isPro }) {
  const p = url.pathname, m = request.method;
  if (!p.startsWith('/api/shop/wants')) return null;
  const u = await currentUser(request, env);
  if (!u) return json({ error: 'Sign in first.' }, 401);
  const shop = await myShop(env, u);
  if (!shop) return json({ error: 'Open your shop first.' }, 400);
  const pro = await isPro(env, shop.id);
  const now = Date.now();
  const S = await shopSells(env, shop.id);

  if (p === '/api/shop/wants' && m === 'GET') {
    if (!pro) {
      // 24B: a live count for the shop's sizes this week. Nothing about the posts themselves.
      const rows = await openPosts(env, u.id, now - 7 * DAY);
      const buyers = new Set(rows.filter(r => { const post = postOut(r); return !S.sizes.size || sizeFits(post, S.sizes); }).map(r => r.user_id));
      return json({ pro: false, count: buyers.size });
    }
    const all = (await openPosts(env, u.id)).map(r => ({ r, post: postOut(r) }));
    const scope = url.searchParams.get('scope') === 'all' || !S.any ? 'all' : 'mine';
    const mine = all.filter(x => sells(S, x.post));
    let list = scope === 'all' ? all : mine;
    // Demand summary, for the posts on this page: buyers per type, and the wish most of them share.
    const groups = {};
    for (const x of list) {
      const k = x.post.g + '.' + x.post.type;
      const G = (groups[k] = groups[k] || { g: x.post.g, type: x.post.type, buyers: new Set(), wish: {} });
      G.buyers.add(x.r.user_id);
      for (const row of Object.keys(x.post.det)) for (const o of x.post.det[row]) { const w = row + '|' + o; (G.wish[w] = G.wish[w] || new Set()).add(x.r.user_id); }
    }
    const demand = Object.values(groups).map(G => {
      const top = Object.entries(G.wish).map(([w, set]) => [w, set.size]).sort((a, b) => b[1] - a[1])[0];
      return { g: G.g, type: G.type, n: G.buyers.size, top: top && top[1] > 1 ? { row: top[0].split('|')[0], opt: top[0].split('|')[1], n: top[1] } : null };
    }).sort((a, b) => b.n - a.n);
    const type = url.searchParams.get('type') || '';
    if (type) list = list.filter(x => x.post.g + '.' + x.post.type === type);
    if (url.searchParams.get('sort') === 'wanted') {
      const n = Object.fromEntries(demand.map(d => [d.g + '.' + d.type, d.n]));
      list = list.slice().sort((a, b) => (n[b.post.g + '.' + b.post.type] || 0) - (n[a.post.g + '.' + a.post.type] || 0) || b.r.created_at - a.r.created_at);
    }
    const total = list.length;
    list = list.slice(0, 60);
    const mineOffers = (await env.DB.prepare('SELECT want_id, item_id FROM want_offers WHERE shop_id = ?').bind(shop.id).all()).results;
    const posts = [];
    for (const x of list) {
      const fits = S.types[x.post.g + '.' + x.post.type] ? (await shopPieces(env, shop, x.post)).length : 0;
      posts.push({ ...shopPost(x.r), fits, offered: mineOffers.filter(o => o.want_id === x.r.id).map(o => ID_BASE + o.item_id) });
    }
    const today = mineOffers.length ? (await env.DB.prepare('SELECT COUNT(*) AS c FROM want_offers WHERE shop_id = ? AND created_at > ?').bind(shop.id, now - DAY).first()).c : 0;
    return json({ pro: true, scope, typed: S.any, posts, total, demand: demand.slice(0, 6), types: demand.map(d => ({ g: d.g, type: d.type, n: d.n })), left: Math.max(0, OFFERS_A_DAY - today), forMine: mine.length });
  }

  const one = p.match(/^\/api\/shop\/wants\/(\d+)\/(pieces|have|report)$/);
  if (!one) return null;
  if (!pro) return json({ error: 'Looking For is part of Pro.' }, 403);
  const row = await env.DB.prepare("SELECT * FROM wants WHERE id = ? AND status = 'open' AND expires_at > ?").bind(Number(one[1]), now).first();
  if (!row) return json({ error: 'That post has been closed.' }, 404);
  // A shop can't answer a post from its own owner's account.
  if (row.user_id === u.id) return json({ error: 'That’s your own post.' }, 400);
  const post = postOut(row);

  if (one[2] === 'pieces' && m === 'GET') {
    const list = await shopPieces(env, shop, post);
    const offered = (await env.DB.prepare('SELECT item_id FROM want_offers WHERE want_id = ? AND shop_id = ?').bind(row.id, shop.id).all()).results.map(o => ID_BASE + o.item_id);
    return json({ post: shopPost(row), offered, pieces: list.slice(0, 40).map(x => ({ id: ID_BASE + x.r.rid, name: x.r.name, price: x.r.price, size: parse(x.r.data, {}).size, img: (parse(x.r.photos, [])[0]) || '', met: x.s.met, of: x.s.of, unknown: x.s.unknown })) });
  }
  const body = await request.json().catch(() => ({}));
  if (one[2] === 'have' && m === 'POST') {
    const rid = Number(body.item) - ID_BASE;
    const hit = (await shopPieces(env, shop, post)).find(x => x.r.rid === rid);
    if (!hit) return json({ error: 'That piece doesn’t fit this post’s size and price, or it’s no longer live.' }, 400);
    const mine = (await env.DB.prepare('SELECT want_id, item_id, created_at FROM want_offers WHERE shop_id = ? AND (want_id = ? OR created_at > ?)').bind(shop.id, row.id, now - DAY).all()).results;
    if (mine.some(o => o.want_id === row.id && o.item_id === rid)) return json({ error: 'You’ve already sent this piece.' }, 400);
    if (mine.filter(o => o.want_id === row.id).length >= OFFERS_A_POST) return json({ error: `You can send ${OFFERS_A_POST} pieces for one post.` }, 400);
    if (mine.filter(o => o.created_at > now - DAY).length >= OFFERS_A_DAY) return json({ error: `You can answer ${OFFERS_A_DAY} posts a day. Try again tomorrow.` }, 400);
    await env.DB.batch([
      env.DB.prepare('INSERT INTO want_offers (want_id, item_id, shop_id, created_at) VALUES (?, ?, ?, ?)').bind(row.id, rid, shop.id, now),
      env.DB.prepare('INSERT OR IGNORE INTO want_told (want_id, item_id, created_at) VALUES (?, ?, ?)').bind(row.id, rid, now),
    ]);
    const queue = [];
    await note(env, row.user_id, {
      type: 'want', shop: shop.handle, item: ID_BASE + rid, instant: true, queue, url: '/?looking=' + row.id, data: { want: row.id, offer: 1 }, pid: post.who || '',
      text: `@${shop.handle} has a piece for your Looking For (${TYPE_NAMES[post.g][post.type]}): ${hit.r.name}, KSh ${fmt(hit.r.price)}${hit.s.of ? ` · ${hit.s.met} of ${hit.s.of} wishes` : ''}`,
    });
    if (queue.length) await pushLater(env, queue);
    return json({ ok: true });
  }
  if (one[2] === 'report' && m === 'POST') {
    const why = str(body.why, 300);
    await env.DB.prepare('INSERT INTO feedback (user_id, email, text, where_, phone, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(u.id, u.email || '', `[Looking For post ${row.id} reported by @${shop.handle}] ${why || 'No reason given'}${post.note ? ' · Note: “' + post.note + '”' : ''}${post.photo ? ' · Photo: ' + post.photo : ''}`, 'looking', '', now).run();
    return json({ ok: true });
  }
  return null;
}

// 9A: at 7am and 7pm, Pro shops hear about new posts (the last 12 hours) in the types and sizes they sell.
export async function wantRoundup(env, isPro, now = Date.now()) {
  const fresh = (await env.DB.prepare("SELECT * FROM wants WHERE status = 'open' AND expires_at > ? AND created_at > ? ORDER BY created_at DESC LIMIT 500").bind(now, now - DAY / 2).all()).results;
  if (!fresh.length) return 0;
  const posts = fresh.map(r => ({ r, post: postOut(r) }));
  const keys = [...new Set(posts.map(x => x.post.g + '.' + x.post.type))];
  const shops = (await env.DB.prepare(`SELECT DISTINCT s.id, s.owner_id, s.handle FROM items i JOIN shops s ON s.id = i.shop_id
    WHERE json_extract(i.data, '$.g') || '.' || json_extract(i.data, '$.type') IN (SELECT value FROM json_each(?)) AND json_extract(s.data, '$.deleted') IS NULL LIMIT 300`).bind(JSON.stringify(keys)).all()).results;
  const queue = [];
  let told = 0;
  for (const s of shops) {
    if (!(await isPro(env, s.id))) continue;
    const S = await shopSells(env, s.id);
    const n = posts.filter(x => x.r.user_id !== s.owner_id && sells(S, x.post)).length;
    if (!n) continue;
    told++;
    await note(env, s.owner_id, { type: 'lfshop', instant: true, queue, url: '/?seller=looking', text: `${n} new Looking For ${n === 1 ? 'post fits' : 'posts fit'} what you sell. See what buyers want, and tap “I have this”.` });
  }
  if (queue.length) await pushLater(env, queue);
  return told;
}
