// Shops and pieces: the feed buyers see, a seller's own shop, and adding or changing pieces.
// Piece numbers shown in the app are 100000 + the row number, so they never clash with sample pieces.

import { COUNTIES, PLACES } from './places.js';
import { onNewItem, onPriceDrop, onFreeAgain, itemCounts } from './buyers.js';
import { parsePhoneNumberFromString } from 'libphonenumber-js/min';

const ID_BASE = 100000;
// A place is valid only if it is on the list: a county, a ward, a census town or a known place, with its county.
const PLACE_SET = new Set(PLACES.map(p => p[0].toLowerCase() + '|' + p[1] + '|' + p[2]));
const CATS = ['dress', 'top', 'bottom', 'outer', 'knit', 'skirt', 'shorts', 'shoes', 'bag', 'acc', 'pillow', 'home', 'vase', 'other'];
const DAYS = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const STATUSES = ['live', 'hold', 'sold', 'removed'];

const str = (v, max) => String(v == null ? '' : v).trim().slice(0, max);
const parse = (t, d) => { try { return JSON.parse(t); } catch { return d; } };

function cleanHandle(h) {
  h = str(h, 80).trim().replace(/^https?:\/\/(www\.)?instagram\.com\//i, '').replace(/[/?#].*$/, '').replace(/^@+/, '').toLowerCase();
  return /^[a-z0-9._]{2,30}$/.test(h) ? h : '';
}
function slugFrom(name) {
  const s = str(name, 60).toLowerCase().normalize('NFKD').replace(/['’`]/g, '').replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '').slice(0, 26);
  return s.length >= 2 ? s : '';
}
async function freeHandle(env, base) {
  for (let n = 1; n < 50; n++) {
    const h = n === 1 ? base : base + '_' + n;
    if (!(await env.DB.prepare('SELECT id FROM shops WHERE handle = ?').bind(h).first())) return h;
  }
  return base + '_' + Date.now().toString(36);
}
function old_wa(ex) { return ex ? parse(ex.data, {}).wa || '' : ''; }
function old_wac(ex) { return ex ? parse(ex.data, {}).waCountry || '' : ''; }
function ownPhoto(u, url) {
  return typeof url === 'string' && url.startsWith('/photos/' + u.id + '/') && url.length < 200 && !url.includes('..');
}
function prefixFor(handle) {
  const letters = handle.replace(/[^a-z]/g, '').toUpperCase();
  return (letters.slice(0, 2) || 'KB').padEnd(2, 'X');
}

function shopOut(row, mine) {
  const d = parse(row.data, {});
  // The owner also sees their codes; buyers see Instagram only once it is confirmed.
  const own = mine ? { igIn: d.ig || '', igCode: d.igCode || '', igState: d.igState || '', waCode: d.waOk ? '' : d.waCode || '', pay: d.pay || null, payCheck: d.payCheck || null } : {};
  return {
    ...own,
    key: row.handle,
    handle: '@' + row.handle,
    name: row.name || '',
    city: row.city || 'Nairobi',
    area: row.area || '',
    logo: row.logo || '',
    code: prefixFor(row.handle),
    since: new Date(row.created_at).getFullYear(),
    days: Array.isArray(d.days) ? d.days : null,
    cutoff: d.cutoff || '',
    showArea: d.showArea !== false,
    location: d.location || '',
    place: d.place || '',
    cons: d.cons || '',
    wa: d.wa || '',
    waCountry: d.waCountry || '',
    ig: d.igState === 'ok' ? d.ig || '' : '',
    waOk: !!d.waOk,
    stall: !!d.stall,
    hours: d.hours || '',
    landmark: d.landmark || '',
    // A recent switch (last 30 days), so buyers aren't sent to an old address.
    switched: d.switchedAt && Date.now() - d.switchedAt < 30 * 86400000 && d.prev ? { at: d.switchedAt, prev: d.prev } : null,
  };
}
export function itemOut(row) {
  const d = parse(row.data, {});
  const photos = parse(row.photos, []);
  return {
    id: ID_BASE + row.rid,
    rid: row.rid,
    bale: d.bale || null,
    shop: row.handle,
    code: row.code,
    name: row.name,
    price: row.price,
    cat: d.cat || 'other',
    sub: d.sub || '',
    g: d.g || '',
    type: d.type || '',
    det: d.det || {},
    srt: d.srt || 0,
    size: d.size == null ? null : d.size,
    cond: d.cond || '',
    tone: d.tone || '#D8CDBE',
    photos,
    vid: videoOut(d.vid),
    igFirst: d.igFirst || null,
    status: row.status,
    soldAt: row.status === 'sold' ? d.soldAt || null : null,
    created: row.created_at,
  };
}

import { feedFlags, trustFor, pubTrust, RULES } from './trust.js';
import { pilotCanOpen, pilotShopOpened } from './pilot.js';
import { cleanStyle, catFor, wantCheck } from './looking.js';
import { videoOut, claimVideo, dropVideo } from './videos.js';
import { igAutoPost } from './instagram.js';

export async function myShop(env, u) {
  return env.DB.prepare('SELECT * FROM shops WHERE owner_id = ?').bind(u.id).first();
}

export async function shopRoutes(request, env, url, { currentUser, json, isAdmin, wait }) {
  const p = url.pathname;
  const m = request.method;

  // Stage 7c: the feed in pages. Filters, search and order are done here, over every live piece, 40 at a time.
  // Other ways in: ?shop=<key> (a shop page: all its pieces), ?ids=<piece numbers> (saved pieces, links, alerts),
  // ?keys=<shop keys> (followed shops). Each sends only the shops its pieces need.
  if (p === '/api/feed' && m === 'GET') return json(await feedPage(env, url.searchParams));

  if (p === '/api/myshop' && m === 'GET') {
    const u = await currentUser(request, env);
    if (!u) return json({ error: 'Sign in first.' }, 401);
    const shop = await myShop(env, u);
    if (!shop) return json({ shop: null, items: [] });
    const rows = await env.DB.prepare(
      `SELECT i.rowid AS rid, i.*, ? AS handle FROM items i WHERE i.shop_id = ? AND i.status != 'removed' ORDER BY i.created_at DESC`
    ).bind(shop.handle, shop.id).all();
    const counts = await itemCounts(env, rows.results.map(r => r.rid));
    const out = await ownerOut(env, shop);
    out.followers = (await env.DB.prepare('SELECT COUNT(*) AS n FROM follows WHERE shop_id = ?').bind(shop.id).first()).n;
    return json({ shop: out, items: rows.results.map(r => ({ ...itemOut(r), ...(counts[r.rid] || {}) })) });
  }

  // Open a shop, or change its details.
  if (p === '/api/myshop' && m === 'POST') {
    const u = await currentUser(request, env);
    if (!u) return json({ error: 'Sign in first.' }, 401);
    const b = await request.json().catch(() => ({}));
    const existing = await myShop(env, u);
    // Pilot (Stage 7b): while "sellers need an invite" is on, only invited sellers can open a new shop.
    if (!existing && !(await pilotCanOpen(env, u, isAdmin(u)))) return json({ error: 'Kabati is in a small pilot. You need an invite from Kabati to open a shop.', pilot: true }, 403);
    const name = b.name !== undefined ? str(b.name, 60) : (existing ? existing.name : '');
    if (!name) return json({ error: 'Add your shop’s name.' }, 400);
    const oldD = existing ? parse(existing.data, {}) : {};
    let ig = oldD.ig || '';
    if (b.ig !== undefined) {
      ig = b.ig === '' ? '' : cleanHandle(b.ig);
      if (b.ig !== '' && !ig) return json({ error: 'That Instagram handle doesn’t look right. Use letters, numbers, dots or underscores.' }, 400);
      if (ig) {
        const other = await env.DB.prepare("SELECT id FROM shops WHERE json_extract(data, '$.ig') = ? AND json_extract(data, '$.igState') = 'ok'").bind(ig).first();
        if (other && (!existing || other.id !== existing.id)) return json({ error: '@' + ig + ' is already confirmed by another shop on Kabati. If it’s yours, contact us.' }, 409);
      }
    }
    // The shop's Kabati link: made from the shop's name once, then kept.
    let handle = existing && existing.handle;
    if (!handle) {
      const base = slugFrom(name);
      if (!base) return json({ error: 'Use at least 2 letters or numbers in your shop’s name.' }, 400);
      handle = await freeHandle(env, base);
    }
    let city = existing ? existing.city : '';
    let place = null, cons = null;
    if (b.county !== undefined) {
      const ci = COUNTIES.indexOf(b.county);
      place = str(b.place, 80); cons = str(b.cons, 80);
      const ok = ci >= 0 && (place === b.county || PLACE_SET.has(place.toLowerCase() + '|' + ci + '|' + cons));
      if (!ok) return json({ error: 'Pick your place from the list.' }, 400);
      city = b.county;
    }
    if (!city) return json({ error: 'Add where you are: your ward, town or area.' }, 400);
    // WhatsApp: saved in full international form (+254712345678), checked against the country picked.
    let wa = old_wa(existing), waCountry = old_wac(existing);
    if (b.wa !== undefined) {
      const raw = str(b.wa, 30), cc = /^[A-Z]{2}$/.test(b.waCountry || '') ? b.waCountry : 'KE';
      if (!raw) { wa = ''; waCountry = ''; }
      else {
        const ph = parsePhoneNumberFromString(raw, cc);
        if (!ph || !ph.isValid()) return json({ error: 'That WhatsApp number doesn’t look right. Check the country and the number.' }, 400);
        wa = ph.number; waCountry = ph.country || cc;
        const clash = await env.DB.prepare("SELECT id FROM shops WHERE json_extract(data, '$.wa') = ? AND json_extract(data, '$.waOk') = 1").bind(wa).first();
        if (clash && (!existing || clash.id !== existing.id)) return json({ error: 'That WhatsApp number is already confirmed by another shop on Kabati.' }, 409);
      }
    }
    let area = b.area !== undefined ? str(b.area, 60) : (existing ? existing.area : '');
    let logo = existing ? existing.logo : '';
    if (b.logo === '') logo = '';
    else if (b.logo !== undefined) { if (!ownPhoto(u, b.logo)) return json({ error: 'Upload the logo again.' }, 400); logo = b.logo; }
    const old = oldD;
    const data = {
      days: Array.isArray(b.days) ? b.days.filter(d => DAYS.includes(d)) : old.days || ['mon', 'tue', 'wed', 'thu', 'fri', 'sat'],
      cutoff: b.cutoff !== undefined ? str(b.cutoff, 12) : old.cutoff || '',
      showArea: b.showArea !== undefined ? !!b.showArea : old.showArea !== false,
      location: b.location !== undefined ? str(b.location, 160) : old.location || '',
      ig,
      place: place !== null ? place : old.place || '',
      cons: cons !== null ? cons : old.cons || '',
      wa,
      waCountry,
      // Instagram is linked only after Kabati finds this code in the shop's Instagram bio.
      igCode: ig && ig === old.ig && old.igCode ? old.igCode : (ig ? newCode() : ''),
      igState: ig && ig === old.ig ? old.igState || 'pending' : (ig ? 'pending' : ''),
      igAt: ig && ig === old.ig ? old.igAt || 0 : 0,
      // WhatsApp is confirmed when the seller sends this code from that number to Kabati's WhatsApp.
      waCode: wa && wa === old.wa && old.waCode ? old.waCode : (wa ? newCode() : ''),
      waOk: wa && wa === old.wa ? (old.waOk ? 1 : 0) : 0,
      stall: b.stall !== undefined ? !!b.stall : !!old.stall,
      hours: b.hours !== undefined ? str(b.hours, 80) : old.hours || '',
      landmark: b.landmark !== undefined ? str(b.landmark, 160) : old.landmark || '',
    };
    if (data.stall && !data.location) return json({ error: 'Add where your shop is, so buyers can find it.' }, 400);
    // Switching between online only and a shop or stall: remember when, and where the shop used to be.
    if (existing && !!old.stall !== data.stall) {
      data.switchedAt = Date.now();
      data.prev = old.stall
        ? { stall: true, location: old.location || '', area: existing.area || '', place: old.place || '', city: existing.city || '', hours: old.hours || '', landmark: old.landmark || '' }
        : { stall: false };
      if (!data.stall) { data.location = ''; data.hours = ''; data.landmark = ''; area = ''; }
    } else {
      data.switchedAt = old.switchedAt || 0;
      data.prev = old.prev || null;
    }
    if (existing) {
      await env.DB.prepare('UPDATE shops SET handle = ?, name = ?, city = ?, area = ?, logo = ?, data = ? WHERE id = ?')
        .bind(handle, name, city, area, logo, JSON.stringify(data), existing.id).run();
    } else {
      const id = 's_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
      await env.DB.prepare('INSERT INTO shops (id, owner_id, handle, name, city, area, logo, created_at, data, next_code) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 1)')
        .bind(id, u.id, handle, name, city, area, logo, Date.now(), JSON.stringify(data)).run();
      await pilotShopOpened(env, u, { id, handle, owner_id: u.id }, wait);
    }
    return json({ shop: await ownerOut(env, await myShop(env, u)) });
  }

  // Add a piece to my shop.
  if (p === '/api/items' && m === 'POST') {
    const u = await currentUser(request, env);
    if (!u) return json({ error: 'Sign in first.' }, 401);
    const shop = await myShop(env, u);
    if (!shop) return json({ error: 'Open your shop first.' }, 400);
    const b = await request.json().catch(() => ({}));
    const name = str(b.name, 80);
    const price = Math.round(Number(b.price));
    const style = cleanStyle(b);
    const cat = style ? catFor(style.type) : CATS.includes(b.cat) ? b.cat : '';
    const photos = Array.isArray(b.photos) ? b.photos.filter(x => ownPhoto(u, x)).slice(0, 10) : [];
    if (!name) return json({ error: 'Give the piece a name.' }, 400);
    if (!(price > 0 && price <= 1000000)) return json({ error: 'Add a price in shillings.' }, 400);
    if (!cat) return json({ error: 'Choose what kind of piece it is.' }, 400);
    if (!str(b.cond, 60)) return json({ error: 'Choose the condition.' }, 400);
    const size = b.size == null || b.size === '' ? null : (typeof b.size === 'number' ? b.size : str(b.size, 20));
    const data = { cat, sub: str(b.sub, 30), size, cond: str(b.cond, 60), tone: /^#[0-9a-fA-F]{6}$/.test(b.tone || '') ? b.tone : '#D8CDBE', p0: price };
    if (style) { data.g = style.g; data.type = style.type; data.det = style.det; if (Object.keys(style.det).length) data.srt = Date.now(); }
    // Link the piece to a bale: the one asked for, or the shop's current bale.
    const baleId = b.bale === undefined ? parse(shop.data, {}).curBale : b.bale;
    if (baleId && await env.DB.prepare('SELECT id FROM bales WHERE id = ? AND shop_id = ?').bind(Number(baleId), shop.id).first()) data.bale = Number(baleId);
    const n = shop.next_code || 1;
    const code = prefixFor(shop.handle) + String(n).padStart(3, '0');
    const now = Date.now();
    const id = 'i_' + crypto.randomUUID().replace(/-/g, '').slice(0, 16);
    // A video the seller's phone uploaded just before (src/videos.js). A video piece needs at least one photo.
    if (b.video) {
      if (!photos.length) return json({ error: 'Add at least one photo to a piece with a video.' }, 400);
      const vid = await claimVideo(env, u, b.video, id);
      if (!vid) return json({ error: 'The video didn’t upload fully. Add it again.' }, 400);
      data.vid = vid;
    }
    await env.DB.batch([
      env.DB.prepare('UPDATE shops SET next_code = next_code + 1 WHERE id = ?').bind(shop.id),
      env.DB.prepare('INSERT INTO items (id, shop_id, code, name, price, data, photos, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?)')
        .bind(id, shop.id, code, name, price, JSON.stringify(data), JSON.stringify(photos), 'live', now, now),
    ]);
    const row = await env.DB.prepare('SELECT rowid AS rid, *, ? AS handle FROM items WHERE id = ?').bind(shop.handle, id).first();
    const out = itemOut(row);
    const job = onNewItem(env, shop, out, wait);
    if (wait) wait(job); else await job;
    // Looking For: tell buyers whose post this piece fits very closely.
    const wjob = wantCheck(env, shop, out).catch(e => console.error('Looking For check', e && e.message));
    if (wait) wait(wjob); else await wjob;
    // "Post new pieces automatically" to Instagram, if the seller turned it on (src/instagram.js).
    const igJob = igAutoPost(env, shop, id).catch(e => console.error('Instagram auto-post', e && e.message));
    if (wait) wait(igJob); else await igJob;
    return json({ item: out });
  }

  // Change one of my pieces: price, name, condition, size, photos or status (live / hold / sold / removed).
  const mItem = p.match(/^\/api\/items\/(\d+)$/);
  if (mItem && m === 'PATCH') {
    const u = await currentUser(request, env);
    if (!u) return json({ error: 'Sign in first.' }, 401);
    const shop = await myShop(env, u);
    const rid = Number(mItem[1]) - ID_BASE;
    const row = shop && await env.DB.prepare('SELECT rowid AS rid, * FROM items WHERE rowid = ? AND shop_id = ?').bind(rid, shop.id).first();
    if (!row) return json({ error: 'That piece isn’t in your shop.' }, 404);
    const b = await request.json().catch(() => ({}));
    const d = parse(row.data, {});
    let { name, price, status } = row;
    let photos = parse(row.photos, []);
    if (b.name !== undefined) { name = str(b.name, 80) || name; }
    if (b.price !== undefined) {
      const v = Math.round(Number(b.price));
      if (v > 0 && v <= 1000000) {
        // A price can only be lowered once every 3 days, so price-drop alerts mean something.
        if (v < row.price) {
          if (d.dropAt && Date.now() - d.dropAt < 3 * 864e5) {
            const next = new Date(d.dropAt + 3 * 864e5 + 3 * 3600000);
            return json({ error: 'You lowered this price recently. You can lower it again on ' + next.toUTCString().slice(0, 11).replace(',', '') + '.' }, 400);
          }
          d.dropAt = Date.now();
        }
        price = v;
      }
    }
    if (b.status !== undefined) { if (!STATUSES.includes(b.status)) return json({ error: 'That didn’t work. Refresh the page and try again.' }, 400); status = b.status; }
    if (b.cond !== undefined && str(b.cond, 60)) d.cond = str(b.cond, 60);
    // Style from the drawings (Stock → Add style, and Sort my stock). `sorted` marks a piece as looked at even if every row was skipped.
    let styled = false;
    if (b.style !== undefined) {
      const st = cleanStyle(b.style);
      if (!st) return json({ error: 'Choose what kind of piece it is.' }, 400);
      d.g = st.g; d.type = st.type; d.det = st.det; d.cat = catFor(st.type);
      if (Object.keys(st.det).length || b.style.sorted) d.srt = Date.now();
      styled = true;
    }
    if (b.size !== undefined) d.size = b.size === '' || b.size == null ? null : (typeof b.size === 'number' ? b.size : str(b.size, 20));
    if (Array.isArray(b.photos)) photos = b.photos.filter(x => ownPhoto(u, x)).slice(0, 10);
    // When it sold and for how much, for the bale numbers (private to the seller).
    if (status === 'sold' && row.status !== 'sold') { d.soldAt = Date.now(); d.soldPrice = price; if (b.off) d.soldOff = 1; }
    if (status !== 'sold' && row.status === 'sold') { delete d.soldAt; delete d.soldPrice; delete d.soldOff; }
    // The first photo with "SH001 · Kabati" in a corner, made by the phone for Instagram (Liz 31A, 5 Dec 2026).
    if (b.igFirst !== undefined) { if (b.igFirst && ownPhoto(u, b.igFirst)) d.igFirst = b.igFirst; else delete d.igFirst; }
    else if (Array.isArray(b.photos) && b.photos[0] !== parse(row.photos, [])[0]) delete d.igFirst;
    // Video: take it off (video: null), or put on one the phone just uploaded (replaces the old one).
    if (b.video !== undefined) {
      if (b.video && !photos.length) return json({ error: 'Add at least one photo to a piece with a video.' }, 400);
      const next = b.video ? await claimVideo(env, u, b.video, row.id) : null;
      if (b.video && !next) return json({ error: 'The video didn’t upload fully. Add it again.' }, 400);
      if (d.vid) await dropVideo(env, d.vid);
      if (next) d.vid = next; else delete d.vid;
    }
    if (d.vid && status === 'removed') { await dropVideo(env, d.vid); delete d.vid; }
    if (b.bale !== undefined) {
      if (!b.bale) delete d.bale;
      else if (await env.DB.prepare('SELECT id FROM bales WHERE id = ? AND shop_id = ?').bind(Number(b.bale), shop.id).first()) d.bale = Number(b.bale);
    }
    await env.DB.prepare('UPDATE items SET name = ?, price = ?, status = ?, data = ?, photos = ?, updated_at = ? WHERE rowid = ?')
      .bind(name, price, status, JSON.stringify(d), JSON.stringify(photos), Date.now(), rid).run();
    const out = await env.DB.prepare('SELECT rowid AS rid, *, ? AS handle FROM items WHERE rowid = ?').bind(shop.handle, rid).first();
    const it = itemOut(out);
    const jobs = [];
    if (price < row.price && status !== 'sold' && status !== 'removed') jobs.push(onPriceDrop(env, shop, it, row.price, wait));
    if (row.status === 'hold' && status === 'live') jobs.push(onFreeAgain(env, shop, it, wait));
    if (status === 'live' && (styled || b.size !== undefined || price < row.price)) jobs.push(wantCheck(env, shop, it).catch(e => console.error('Looking For check', e && e.message)));
    if (jobs.length) { const all = Promise.all(jobs); if (wait) wait(all); else await all; }
    return json({ item: it });
  }

  // The seller says the code is in their Instagram bio: it goes into Kabati's checking list.
  if (p === '/api/myshop/ig-ready' && m === 'POST') {
    const u = await currentUser(request, env);
    if (!u) return json({ error: 'Sign in first.' }, 401);
    const shop = await myShop(env, u);
    if (!shop) return json({ error: 'Open your shop first.' }, 400);
    const d = parse(shop.data, {});
    if (d.ig && d.igState !== 'ok') {
      d.igState = 'ready'; d.igAt = Date.now();
      await env.DB.prepare('UPDATE shops SET data = ? WHERE id = ?').bind(JSON.stringify(d), shop.id).run();
    }
    return json({ shop: await ownerOut(env, await myShop(env, u)) });
  }


  // Buyers invite Instagram shops to Kabati. One invite per buyer per shop; shops see how many asked.
  if (p === '/api/invite' && m === 'POST') {
    const u = await currentUser(request, env);
    if (!u) return json({ error: 'Sign in first, so we can count your invite.' }, 401);
    const b = await request.json().catch(() => ({}));
    const ig = cleanHandle(b.ig);
    if (!ig) return json({ error: 'Type the shop’s Instagram handle, like @mtumba_queen.' }, 400);
    const r = await env.DB.prepare('INSERT OR IGNORE INTO invites (user_id, ig, created_at) VALUES (?, ?, ?)').bind(u.id, ig, Date.now()).run();
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM invites WHERE ig = ?').bind(ig).first();
    const onKabati = await env.DB.prepare("SELECT handle FROM shops WHERE json_extract(data, '$.ig') = ? AND json_extract(data, '$.igState') = 'ok'").bind(ig).first();
    return json({ ig, count: n.n, already: !(r.meta && r.meta.changes), onKabati: onKabati ? onKabati.handle : null });
  }
  if (p === '/api/admin/invites' && m === 'GET') {
    const u = await currentUser(request, env);
    if (!isAdmin(u)) return json({ error: 'Only Kabati staff can do this.' }, 403);
    const rows = await env.DB.prepare(
      `SELECT i.ig, COUNT(*) AS n, MAX(i.created_at) AS at,
        (SELECT handle FROM shops s WHERE json_extract(s.data, '$.ig') = i.ig LIMIT 1) AS shop
       FROM invites i GROUP BY i.ig ORDER BY n DESC, at DESC LIMIT 100`).all();
    return json({ list: rows.results });
  }

  // Help page: questions people couldn't find an answer to. Admin sees them and replies by email.
  if (p === '/api/help/ask' && m === 'POST') {
    const u = await currentUser(request, env);
    const b = await request.json().catch(() => ({}));
    const text = str(b.text, 1000);
    if (text.length < 5) return json({ error: 'Type your question first.' }, 400);
    if (u) {
      const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM questions WHERE user_id = ? AND created_at > ?').bind(u.id, Date.now() - 86400000).first();
      if (recent.n >= 10) return json({ error: 'You’ve sent a lot of questions today. We’ll answer those first.' }, 429);
    }
    await env.DB.prepare('INSERT INTO questions (user_id, email, text, created_at) VALUES (?, ?, ?, ?)').bind(u ? u.id : null, u ? u.email : str(b.email, 120), text, Date.now()).run();
    return json({ ok: true });
  }
  if (p === '/api/admin/questions' && m === 'GET') {
    const u = await currentUser(request, env);
    if (!isAdmin(u)) return json({ error: 'Only Kabati staff can do this.' }, 403);
    const rows = await env.DB.prepare('SELECT * FROM questions WHERE done = 0 ORDER BY created_at DESC LIMIT 200').all();
    return json({ list: rows.results });
  }
  if (p === '/api/admin/questions' && m === 'POST') {
    const u = await currentUser(request, env);
    if (!isAdmin(u)) return json({ error: 'Only Kabati staff can do this.' }, 403);
    const b = await request.json().catch(() => ({}));
    await env.DB.prepare('UPDATE questions SET done = 1 WHERE id = ?').bind(Number(b.id)).run();
    return json({ ok: true });
  }

  // Admin: Instagram handles waiting to be checked.
  if (p === '/api/admin/ig' && m === 'GET') {
    const u = await currentUser(request, env);
    if (!isAdmin(u)) return json({ error: 'Only Kabati staff can do this.' }, 403);
    const rows = await env.DB.prepare("SELECT * FROM shops WHERE json_extract(data, '$.igState') IN ('ready','pending') ORDER BY created_at").all();
    return json({ list: rows.results.map(r => { const d = parse(r.data, {}); return { key: r.handle, name: r.name, ig: d.ig, code: d.igCode, state: d.igState, at: d.igAt || r.created_at }; }) });
  }
  if (p === '/api/admin/ig' && m === 'POST') {
    const u = await currentUser(request, env);
    if (!isAdmin(u)) return json({ error: 'Only Kabati staff can do this.' }, 403);
    const b = await request.json().catch(() => ({}));
    const shop = await env.DB.prepare('SELECT * FROM shops WHERE handle = ?').bind(str(b.key, 60)).first();
    if (!shop) return json({ error: 'Shop not found.' }, 404);
    const d = parse(shop.data, {});
    if (!d.ig) return json({ error: 'This shop has no Instagram handle.' }, 400);
    if (b.ok) {
      const other = await env.DB.prepare("SELECT id FROM shops WHERE json_extract(data, '$.ig') = ? AND json_extract(data, '$.igState') = 'ok' AND id != ?").bind(d.ig, shop.id).first();
      if (other) return json({ error: '@' + d.ig + ' is already confirmed for another shop.' }, 409);
    }
    d.igState = b.ok ? 'ok' : 'notfound'; d.igAt = Date.now();
    await env.DB.prepare('UPDATE shops SET data = ? WHERE id = ?').bind(JSON.stringify(d), shop.id).run();
    return json({ ok: true });
  }

  // WhatsApp Cloud API webhook: a seller sends their code from their number, and the number is confirmed.
  if (p === '/api/wa/webhook' && m === 'GET') {
    if (env.WA_VERIFY_TOKEN && url.searchParams.get('hub.mode') === 'subscribe' && url.searchParams.get('hub.verify_token') === env.WA_VERIFY_TOKEN)
      return new Response(url.searchParams.get('hub.challenge') || '', { status: 200 });
    return new Response('Forbidden', { status: 403 });
  }
  if (p === '/api/wa/webhook' && m === 'POST') {
    const body = await request.text();
    if (!env.WA_APP_SECRET || !(await signedByMeta(body, request.headers.get('x-hub-signature-256') || '', env.WA_APP_SECRET)))
      return new Response('Forbidden', { status: 403 });
    let msg = {};
    try { msg = JSON.parse(body); } catch { return new Response('ok'); }
    for (const e of msg.entry || []) for (const c of e.changes || []) for (const ms of (c.value && c.value.messages) || []) {
      const text = String((ms.text && ms.text.body) || '').toUpperCase();
      const code = (text.match(/KB-[A-Z0-9]{4}/) || [])[0];
      if (!code) continue;
      const shop = await env.DB.prepare("SELECT * FROM shops WHERE json_extract(data, '$.waCode') = ?").bind(code).first();
      if (!shop) continue;
      const d = parse(shop.data, {});
      if (String(d.wa || '').replace(/[^0-9]/g, '') === String(ms.from || '').replace(/[^0-9]/g, '')) {
        d.waOk = 1; d.waAt = Date.now();
        await env.DB.prepare('UPDATE shops SET data = ? WHERE id = ?').bind(JSON.stringify(d), shop.id).run();
      }
    }
    return new Response('ok');
  }

  // Spellings: when a seller types something that isn't on the list and then taps a place,
  // remember that this typing means that place, so the next person who types it is offered it.
  if (p === '/api/places/learned' && m === 'GET') {
    const rows = await env.DB.prepare('SELECT typed, name, ci, cons FROM place_learn ORDER BY n DESC LIMIT 5000').all();
    return json({ list: rows.results.map(r => [r.typed, r.name, r.ci, r.cons]) });
  }
  if (p === '/api/places/learn' && m === 'POST') {
    const u = await currentUser(request, env);
    if (!u) return json({ error: 'Sign in first.' }, 401);
    const b = await request.json().catch(() => ({}));
    const typed = normPlace(b.typed);
    const ci = COUNTIES.indexOf(b.county), name = str(b.name, 80), cons = str(b.cons, 80);
    if (typed.length < 4 || typed.length > 40 || ci < 0 || !PLACE_SET.has(name.toLowerCase() + '|' + ci + '|' + cons)) return json({ ok: false });
    await env.DB.prepare('INSERT INTO place_learn (typed, name, ci, cons, n, last_at) VALUES (?, ?, ?, ?, 1, ?) ON CONFLICT (typed, name, ci, cons) DO UPDATE SET n = n + 1, last_at = excluded.last_at')
      .bind(typed, name, ci, cons, Date.now()).run();
    return json({ ok: true });
  }
  if (p === '/api/admin/learned' && m === 'GET') {
    const u = await currentUser(request, env);
    if (!isAdmin(u)) return json({ error: 'Only Kabati staff can do this.' }, 403);
    const rows = await env.DB.prepare('SELECT * FROM place_learn ORDER BY last_at DESC LIMIT 500').all();
    return json({ list: rows.results.map(r => ({ typed: r.typed, name: r.name, county: COUNTIES[r.ci], cons: r.cons, n: r.n, at: r.last_at })) });
  }
  if (p === '/api/admin/learned' && m === 'DELETE') {
    const u = await currentUser(request, env);
    if (!isAdmin(u)) return json({ error: 'Only Kabati staff can do this.' }, 403);
    const b = await request.json().catch(() => ({}));
    await env.DB.prepare('DELETE FROM place_learn WHERE typed = ? AND name = ? AND ci = ? AND cons = ?')
      .bind(str(b.typed, 40), str(b.name, 80), COUNTIES.indexOf(b.county), str(b.cons, 80)).run();
    return json({ ok: true });
  }

  return null;
}

// What the shop's owner sees: their codes, and how many buyers asked for their Instagram.
async function ownerOut(env, shop) {
  const out = shopOut(shop, true);
  const ig = parse(shop.data, {}).ig;
  if (ig) out.asked = (await env.DB.prepare('SELECT COUNT(*) AS n FROM invites WHERE ig = ?').bind(ig).first()).n;
  return out;
}
function newCode() {
  const A = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789', r = crypto.getRandomValues(new Uint8Array(4));
  return 'KB-' + Array.from(r, x => A[x % A.length]).join('');
}
function normPlace(x) {
  return String(x || '').toLowerCase().replace(/['’`]/g, '').replace(/[\/\-().,]+/g, ' ').replace(/\s+/g, ' ').trim();
}
// Meta signs each webhook with the app secret; anything unsigned is refused.
async function signedByMeta(body, header, secret) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body));
  const want = 'sha256=' + Array.from(new Uint8Array(sig), b => b.toString(16).padStart(2, '0')).join('');
  if (header.length !== want.length) return false;
  let diff = 0;
  for (let i = 0; i < want.length; i++) diff |= header.charCodeAt(i) ^ want.charCodeAt(i);
  return diff === 0;
}

// ---------- Stage 7c: feed pages ----------
export const PAGE = 40;
// The app's piece types, worked out from the name the same way the app does (kind() in the app).
const KIND_SQL = `CASE
  WHEN json_extract(i.data, '$.cat') IN ('home','pillow') THEN CASE WHEN lower(i.name) LIKE '%pillow%' OR lower(i.name) LIKE '%cushion%' OR lower(i.name) LIKE '%throw%' THEN 'cushion' ELSE 'decor' END
  WHEN lower(i.name) LIKE '%dress%' THEN 'dress'
  WHEN lower(i.name) LIKE '%skirt%' THEN 'skirt'
  WHEN lower(i.name) LIKE '%shorts%' THEN 'shorts'
  WHEN lower(i.name) LIKE '%jean%' THEN 'jeans'
  WHEN lower(i.name) LIKE '%trouser%' OR lower(i.name) LIKE '%chino%' OR lower(i.name) LIKE '%pant%' THEN 'trousers'
  WHEN lower(i.name) LIKE '%jacket%' OR lower(i.name) LIKE '%blazer%' OR lower(i.name) LIKE '%coat%' THEN 'jacket'
  WHEN lower(i.name) LIKE '%cardigan%' OR lower(i.name) LIKE '%sweater%' OR lower(i.name) LIKE '%jumper%' OR lower(i.name) LIKE '%hoodie%' THEN 'knit'
  WHEN lower(i.name) LIKE '%shirt%' THEN 'shirt'
  WHEN json_extract(i.data, '$.cat') = 'bottom' THEN 'trousers'
  WHEN json_extract(i.data, '$.cat') = 'outer' THEN 'jacket'
  ELSE 'top' END`;
const HOME_SQL = "json_extract(i.data, '$.cat') IN ('home','pillow')";
const WANTS_SQL = "(SELECT COUNT(*) FROM reacts r WHERE r.item_id = i.rowid AND r.kind = 'want')";
const SHOWN_HANDLE = "CASE WHEN json_extract(s.data, '$.igState') = 'ok' AND COALESCE(json_extract(s.data, '$.ig'), '') != '' THEN '@' || json_extract(s.data, '$.ig') ELSE COALESCE(NULLIF(s.name, ''), s.handle) END";

function sizesOf(v) {
  return String(v || '').split(',').map(x => x.trim()).filter(Boolean).slice(0, 12).map(x => (/^\d+$/.test(x) ? Number(x) : x));
}

export async function feedPage(env, q) {
  const now = Date.now();
  const F = await feedFlags(env);
  const where = [], bind = [];
  const add = (sql, ...b) => { where.push(sql); bind.push(...b); };
  // Never shown: shops paused for review, pieces reported sold (or not answered), deleted shops,
  // and, for shops at the worst "listings up to date" level, old pieces nobody checked this week.
  add("s.id NOT IN (SELECT value FROM json_each(?))", JSON.stringify(F.hide));
  add("i.rowid NOT IN (SELECT value FROM json_each(?))", JSON.stringify(F.items));
  add("json_extract(s.data, '$.deleted') IS NULL");
  add(`NOT (s.id IN (SELECT value FROM json_each(?)) AND i.status = 'live' AND i.created_at < ? AND COALESCE(json_extract(i.data, '$.stillOk'), 0) < ?)`,
    JSON.stringify(F.stale4), now - RULES.stillDays * 864e5, now - 7 * 864e5);
  const mine = cleanKey(q.get('x'));
  if (mine) add('s.handle != ?', mine);

  let order = 'i.created_at DESC', limit = PAGE, offset = 0, mode = 'page';
  const orderBind = [];
  if (q.get('shop')) {
    mode = 'shop';
    const k = cleanKey(q.get('shop'));
    add('s.handle = ?', k);
    add("(i.status IN ('live','hold') OR (i.status = 'sold' AND COALESCE(i.updated_at, i.created_at) > ?))", now - 3 * 864e5);
    limit = 500;
  } else if (q.get('ids')) {
    mode = 'ids';
    const ids = String(q.get('ids')).split(',').map(Number).filter(n => n > 100000).slice(0, 100).map(n => n - 100000);
    add('i.rowid IN (SELECT value FROM json_each(?))', JSON.stringify(ids));
    add("i.status IN ('live','hold','sold')");
    limit = 100;
  } else if (q.get('keys')) {
    return { items: [], shops: await shopsOut(env, String(q.get('keys')).split(',').map(cleanKey).filter(Boolean).slice(0, 100), 'handle'), done: true };
  } else {
    add("i.status IN ('live','hold')");
    const cat = q.get('cat') || 'all', sub = q.get('sub') || '';
    if (cat === 'home') add(HOME_SQL);
    else if (cat === 'clothes') add('NOT ' + HOME_SQL);
    if ((cat === 'home' || cat === 'clothes') && sub) add(`COALESCE(json_extract(i.data, '$.type'), (${KIND_SQL})) = ?`, sub);
    // Men's sizes are letters, women's are numbers (as in the app); home pieces suit everyone.
    const men = q.get('g') === 'm';
    add(`(${HOME_SQL} OR COALESCE(json_extract(i.data, '$.g'), CASE WHEN json_type(i.data, '$.size') = 'text' THEN 'm' ELSE 'w' END) = ?)`, men ? 'm' : 'w');
    const sizes = sizesOf(q.get('size'));
    // Shoes have their own sizes, and hats, bags, belts and scarves have none: a clothes size never hides them.
    if (sizes.length) add(`(${HOME_SQL} OR json_extract(i.data, '$.size') IS NULL OR COALESCE(json_extract(i.data, '$.type'), '') = 'shoes' OR json_extract(i.data, '$.size') IN (SELECT value FROM json_each(?)))`, JSON.stringify(sizes));
    if (q.get('area')) add('s.area = ?', String(q.get('area')).slice(0, 80));
    if (q.get('via') === 'ig') add("json_extract(s.data, '$.igState') = 'ok' AND COALESCE(json_extract(s.data, '$.ig'), '') != ''");
    if (q.get('via') === 'wa') add("COALESCE(json_extract(s.data, '$.wa'), '') != ''");
    const max = Number(q.get('max')) || 0;
    if (max > 0) add('i.price < ?', max);
    const text = String(q.get('q') || '').toLowerCase().replace('#', '').trim().slice(0, 60);
    if (text) add(`instr(lower(i.name || ' ' || ${SHOWN_HANDLE} || ' ' || i.code), ?) > 0`, text);
    // Shops shown lower (health or out-of-date pieces) come after the rest, as in the app.
    const sort = q.get('sort');
    order = '(s.id IN (SELECT value FROM json_each(?))), ' + (sort === 'low' ? 'i.price ASC, i.created_at DESC' : sort === 'want' ? WANTS_SQL + ' DESC, i.created_at DESC' : 'i.created_at DESC');
    orderBind.push(JSON.stringify(F.low));
    offset = Math.max(0, Math.min(100000, Number(q.get('o')) || 0));
  }
  const rows = (await env.DB.prepare(
    `SELECT i.rowid AS rid, i.*, s.handle, ${WANTS_SQL} AS wants FROM items i JOIN shops s ON s.id = i.shop_id
     WHERE ${where.join(' AND ')} ORDER BY ${order} LIMIT ? OFFSET ?`
  ).bind(...bind, ...orderBind, limit + 1, offset).all()).results;
  const more = mode === 'page' && rows.length > limit;
  const list = rows.slice(0, limit);
  const shopIds = [...new Set(list.map(r => r.shop_id))];
  // A shop page needs its shop even before it has pieces (a new shop's link).
  const shops = mode === 'shop' ? await shopsOut(env, [cleanKey(q.get('shop'))], 'handle') : await shopsOut(env, shopIds, 'id');
  return { items: list.map(r => ({ ...itemOut(r), wants: r.wants || 0 })), shops, done: !more, next: offset + list.length };
}

function cleanKey(k) { k = String(k || '').toLowerCase(); return /^[a-z0-9._]{1,40}$/.test(k) ? k : ''; }

export async function shopsOut(env, list, by) {
  if (!list.length) return [];
  const rows = (await env.DB.prepare(`SELECT * FROM shops WHERE ${by} IN (SELECT value FROM json_each(?)) AND json_extract(data, '$.deleted') IS NULL`).bind(JSON.stringify(list)).all()).results;
  const ids = rows.map(r => r.id);
  const fol = {};
  if (ids.length) (await env.DB.prepare('SELECT shop_id, COUNT(*) AS n FROM follows WHERE shop_id IN (SELECT value FROM json_each(?)) GROUP BY shop_id').bind(JSON.stringify(ids)).all()).results.forEach(r => { fol[r.shop_id] = r.n; });
  const T = await trustFor(env, ids);
  return rows.map(r => ({ ...shopOut(r), followers: fol[r.id] || 0, trust: pubTrust(T[r.id]) }));
}
