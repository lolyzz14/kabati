// Product videos (4 Dec 2026). One video per piece, up to 15 seconds, no sound.
//
// The seller's phone trims and shrinks the video before uploading (public/video-kit.js), so the server does no
// video work. Each video has up to three copies in the R2 bucket kabati-videos (binding VIDEOS):
//   <user>/<time>-<random>-l.mp4   light viewing copy  (about 1 MB)
//   <user>/<time>-<random>-s.mp4   sharp viewing copy  (about 2 MB)
//   <user>/<time>-<random>-i.mp4   Instagram-size copy (about 6.5 MB), kept 30 days, then deleted
// Buyers' phones fetch them from https://videos.kabati.co.ke/<key> (the bucket's own address, behind Cloudflare's
// cache), so plays don't go through this server. /videos/<key> on the server does the same job for local testing.
// Uploads do go through the server, so only a signed-in seller with a shop can add one.
//
// The table `videos` has one row per video: who uploaded it, which piece it's on, and each copy's size. That makes
// clean-up exact: videos never attached to a piece go after 24 hours, Instagram copies after 30 days (even if the
// piece sells), and everything when the piece is removed or the account is deleted. Sold pieces keep their video.

import { note } from './buyers.js';

export const VIDEO_SECONDS = 15;
const MB = 1024 * 1024;
const MAX_BYTES = { l: 4 * MB, s: 6 * MB, i: 16 * MB };
const DAY_LIMIT = 100;            // new videos per seller per day
const IG_DAYS = 30;
// One day, not longer: when a video is deleted, copies in Cloudflare's cache are gone within a day. A buyer's phone
// keeps its own copy of videos it has played (the app does that itself), so replays don't depend on this.
const CACHE = 'public, max-age=86400';
const DAY = 86400000;
const parse = (t, d) => { try { return JSON.parse(t); } catch { return d; } };
const keysOf = b => ['l', 's', 'i'].map(k => `${b}-${k}.mp4`);

// How long an MP4 is, read from its header (the "mvhd" box). Returns seconds, or null if the header isn't near the start.
function mp4Seconds(buf) {
  const a = new Uint8Array(buf, 0, Math.min(buf.byteLength, 512 * 1024));
  if (a.length < 32 || String.fromCharCode(a[4], a[5], a[6], a[7]) !== 'ftyp') return null;
  for (let i = 4; i < a.length - 32; i++) {
    if (a[i] === 0x6d && a[i + 1] === 0x76 && a[i + 2] === 0x68 && a[i + 3] === 0x64) { // "mvhd"
      const v = new DataView(buf, i + 4);
      const ver = v.getUint8(0);
      const scale = ver === 1 ? v.getUint32(20) : v.getUint32(12);
      const dur = ver === 1 ? Number(v.getBigUint64(24)) : v.getUint32(16);
      return scale ? dur / scale : null;
    }
  }
  return null;
}

async function removeFiles(env, bases) {
  const keys = bases.flatMap(keysOf);
  for (let i = 0; i < keys.length; i += 900) await env.VIDEOS.delete(keys.slice(i, i + 900));
}

// What the app needs to show a piece's video. `v` is items.data.vid.
export function videoOut(v) {
  if (!v || !v.b) return null;
  return { b: v.b, dur: v.dur, l: v.l, s: v.s, i: v.i || 0, igUntil: v.i ? (v.at || 0) + IG_DAYS * DAY : 0 };
}

// A seller puts an uploaded video on a piece (when saving a new piece, or changing one). Returns items.data.vid or null.
export async function claimVideo(env, u, base, itemId) {
  if (!env.VIDEOS || typeof base !== 'string' || !base.startsWith(u.id + '/')) return null;
  const row = await env.DB.prepare('SELECT * FROM videos WHERE b = ? AND user_id = ? AND item_id IS NULL').bind(base, u.id).first();
  if (!row || !row.l || !row.s) return null;
  await env.DB.prepare('UPDATE videos SET item_id = ? WHERE b = ?').bind(itemId, base).run();
  return { b: row.b, dur: Math.round(row.dur * 10) / 10, l: row.l, s: row.s, i: row.i || 0, at: row.created_at };
}

// A piece's video goes (piece removed, video taken off, or replaced).
export async function dropVideo(env, v) {
  if (!env.VIDEOS || !v || !v.b) return;
  await removeFiles(env, [v.b]);
  await env.DB.prepare('DELETE FROM videos WHERE b = ?').bind(v.b).run();
}

// Drops a video's Instagram copy early. Not used since 5 Dec 2026 (Liz: keep it the full 30 days even if the piece sells).
export async function dropIgCopy(env, v) {
  if (!env.VIDEOS || !v || !v.b || !v.i) return;
  await env.VIDEOS.delete(`${v.b}-i.mp4`);
  await env.DB.prepare('UPDATE videos SET i = 0 WHERE b = ?').bind(v.b).run();
  v.i = 0;
}

// "Delete my account": every video the person uploaded.
export async function deleteUserVideos(env, userId) {
  if (!env.VIDEOS) return;
  let cursor;
  do {
    const l = await env.VIDEOS.list({ prefix: userId + '/', cursor, limit: 500 });
    const keys = l.objects.map(o => o.key);
    if (keys.length) await env.VIDEOS.delete(keys);
    cursor = l.truncated ? l.cursor : undefined;
  } while (cursor);
  await env.DB.prepare('DELETE FROM videos WHERE user_id = ?').bind(userId).run();
}

// Twice a day (7am and 7pm): tidy up. At most 100 of each kind per run, so a run stays small.
export async function sweepVideos(env, now = Date.now()) {
  if (!env.VIDEOS) return { orphans: 0, ig: 0, sold: 0 };
  // 1. Uploaded but never put on a piece (the seller left the page, or the save failed).
  const orphans = (await env.DB.prepare('SELECT b FROM videos WHERE item_id IS NULL AND created_at < ? LIMIT 100').bind(now - DAY).all()).results.map(r => r.b);
  if (orphans.length) {
    await removeFiles(env, orphans);
    await env.DB.prepare('DELETE FROM videos WHERE b IN (SELECT value FROM json_each(?))').bind(JSON.stringify(orphans)).run();
  }
  // 2. Instagram copies older than 30 days.
  const ig = (await env.DB.prepare('SELECT b, item_id FROM videos WHERE i > 0 AND created_at < ? LIMIT 100').bind(now - IG_DAYS * DAY).all()).results;
  if (ig.length) {
    await env.VIDEOS.delete(ig.map(r => `${r.b}-i.mp4`));
    await env.DB.batch([
      env.DB.prepare('UPDATE videos SET i = 0 WHERE b IN (SELECT value FROM json_each(?))').bind(JSON.stringify(ig.map(r => r.b))),
      env.DB.prepare("UPDATE items SET data = json_set(data, '$.vid.i', 0) WHERE id IN (SELECT value FROM json_each(?)) AND json_extract(data, '$.vid.b') IS NOT NULL").bind(JSON.stringify(ig.map(r => r.item_id).filter(Boolean))),
    ]);
  }
  // 3. Removed pieces: the video goes. Sold pieces keep their video (Liz, 5 Dec 2026: never delete on sale).
  const sold = (await env.DB.prepare(
    `SELECT v.b, v.item_id FROM videos v JOIN items i ON i.id = v.item_id WHERE i.status = 'removed' LIMIT 100`).all()).results;
  if (sold.length) {
    await removeFiles(env, sold.map(r => r.b));
    await env.DB.batch([
      env.DB.prepare('DELETE FROM videos WHERE b IN (SELECT value FROM json_each(?))').bind(JSON.stringify(sold.map(r => r.b))),
      env.DB.prepare("UPDATE items SET data = json_remove(data, '$.vid') WHERE id IN (SELECT value FROM json_each(?))").bind(JSON.stringify(sold.map(r => r.item_id))),
    ]);
  }
  // 4. Three days before Instagram copies go, one alert per seller (Liz 21B, 5 Dec 2026). The window is the 12 hours
  // between two runs, so each video is counted once.
  const from = now - (IG_DAYS - 3) * DAY - 12 * 3600000, to = now - (IG_DAYS - 3) * DAY;
  const soon = (await env.DB.prepare(
    `SELECT v.user_id, COUNT(*) AS n, MIN(v.created_at) AS first, MIN(i.name) AS name FROM videos v JOIN items i ON i.id = v.item_id
     WHERE v.i > 0 AND v.created_at > ? AND v.created_at <= ? AND i.status != 'removed' GROUP BY v.user_id LIMIT 200`).bind(from, to).all()).results;
  for (const r of soon) {
    const told = await env.DB.prepare("SELECT 1 FROM notes WHERE user_id = ? AND type = 'vid' AND created_at > ?").bind(r.user_id, now - 20 * 3600000).first();
    if (told) continue;
    const day = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'][new Date(r.first + IG_DAYS * DAY + 3 * 3600000).getUTCDay()];
    const what = r.n === 1 ? `The Instagram copy of your “${r.name}” video is` : `The Instagram copies of ${r.n} of your videos are`;
    await note(env, r.user_id, { type: 'vid', text: `${what} deleted on ${day}. To post at full size, tap 📸 Post on Instagram, then Save video, before then.`, instant: true, force: true, url: '/?seller=home' }).catch(() => {});
  }
  return { orphans: orphans.length, ig: ig.length, sold: sold.length, reminded: soon.length };
}

// /videos/<key>: the same files the videos address serves, for local testing and as a fallback. Answers part-file
// requests (Range), which iPhones need to play a video.
export async function videoFile(request, env, url) {
  const key = decodeURIComponent(url.pathname.slice('/videos/'.length));
  if (!env.VIDEOS || !/^[A-Za-z0-9_-]+\/[0-9]+-[A-Za-z0-9_-]+-[lsi]\.mp4$/.test(key)) return new Response('Not found', { status: 404 });
  const wantsPart = request.headers.has('range');
  const obj = await env.VIDEOS.get(key, wantsPart ? { range: request.headers } : undefined);
  if (!obj) return new Response('Not found', { status: 404 });
  const h = new Headers();
  obj.writeHttpMetadata(h);
  h.set('etag', obj.httpEtag);
  h.set('accept-ranges', 'bytes');
  h.set('cache-control', CACHE);
  if (wantsPart && obj.range) {
    const off = obj.range.suffix != null ? Math.max(0, obj.size - obj.range.suffix) : (obj.range.offset || 0);
    const len = obj.range.suffix != null ? obj.size - off : (obj.range.length != null ? obj.range.length : obj.size - off);
    h.set('content-range', `bytes ${off}-${off + len - 1}/${obj.size}`);
    h.set('content-length', String(len));
    return new Response(obj.body, { status: 206, headers: h });
  }
  h.set('content-length', String(obj.size));
  return new Response(obj.body, { headers: h });
}

export async function videoRoutes(request, env, url, { currentUser, json, myShop, isAdmin, phoneLabel, randomToken }) {
  const p = url.pathname, m = request.method;
  if (!p.startsWith('/api/videos') && p !== '/api/admin/videos') return null;

  // Admin: how often a phone couldn't prepare a video, and how much video Kabati holds.
  if (p === '/api/admin/videos' && m === 'GET') {
    const u = await currentUser(request, env);
    if (!isAdmin(u)) return json({ error: 'Admins only.' }, 403);
    const [c, t] = await Promise.all([
      env.DB.prepare("SELECT value FROM config WHERE key = 'video_cant'").first(),
      env.DB.prepare('SELECT COUNT(*) AS n, COALESCE(SUM(l + s + i), 0) AS bytes FROM videos WHERE item_id IS NOT NULL').first(),
    ]);
    const cant = parse(c && c.value, { n: 0, people: [], phones: {}, last: 0 });
    return json({ cant: { n: cant.n || 0, people: (cant.people || []).length, phones: cant.phones || {}, last: cant.last || 0, since: cant.since || 0 }, videos: t.n || 0, bytes: t.bytes || 0 });
  }

  const u = await currentUser(request, env);
  if (!u) return json({ error: 'Sign in first.' }, 401);

  // A seller's phone couldn't prepare a video (too old, or it can't read that video). Counted for Admin.
  if (p === '/api/videos/cant' && m === 'POST') {
    const b = await request.json().catch(() => ({}));
    const why = b.why === 'format' ? 'can’t read the video' : b.why === 'failed' ? 'stopped part-way' : 'no video tools';
    const label = phoneLabel(request.headers.get('user-agent')) + ' · ' + why;
    const row = await env.DB.prepare("SELECT value FROM config WHERE key = 'video_cant'").first();
    const c = parse(row && row.value, null) || { n: 0, people: [], phones: {}, since: Date.now() };
    c.n = (c.n || 0) + 1; c.last = Date.now();
    c.people = c.people || []; if (!c.people.includes(u.id) && c.people.length < 500) c.people.push(u.id);
    c.phones = c.phones || {}; if (c.phones[label] || Object.keys(c.phones).length < 40) c.phones[label] = (c.phones[label] || 0) + 1;
    await env.DB.prepare("INSERT OR REPLACE INTO config (key, value) VALUES ('video_cant', ?)").bind(JSON.stringify(c)).run();
    return json({ ok: true });
  }

  // Upload one copy. ?k=l starts a new video and answers with its name; ?k=s and ?k=i add to it with &of=<name>.
  if (p === '/api/videos' && m === 'POST') {
    if (!env.VIDEOS) return json({ error: 'Videos aren’t switched on yet.' }, 503);
    const shop = await myShop(env, u);
    if (!shop) return json({ error: 'Open your shop first.' }, 400);
    const k = url.searchParams.get('k');
    if (!MAX_BYTES[k]) return json({ error: 'That didn’t work. Refresh the page and try again.' }, 400);
    if ((request.headers.get('content-type') || '') !== 'video/mp4') return json({ error: 'That isn’t a video Kabati can use.' }, 400);
    if (Number(request.headers.get('content-length') || 0) > MAX_BYTES[k]) return json({ error: 'That video is too big.' }, 413);
    const buf = await request.arrayBuffer();
    if (buf.byteLength > MAX_BYTES[k] || buf.byteLength < 1000) return json({ error: 'That video is too big.' }, 413);
    const secs = mp4Seconds(buf);
    if (secs == null) return json({ error: 'That isn’t a video Kabati can use.' }, 400);
    if (secs > VIDEO_SECONDS + 0.6) return json({ error: `Videos can be up to ${VIDEO_SECONDS} seconds.` }, 400);
    const now = Date.now();
    let base = url.searchParams.get('of');
    if (k === 'l') {
      const today = await env.DB.prepare('SELECT COUNT(*) AS n FROM videos WHERE user_id = ? AND created_at > ?').bind(u.id, now - DAY).first();
      if (today.n >= DAY_LIMIT) return json({ error: `That’s ${DAY_LIMIT} videos today. You can add more tomorrow.` }, 429);
      base = `${u.id}/${now}-${randomToken(6)}`;
      await env.DB.prepare('INSERT INTO videos (b, user_id, dur, l, created_at) VALUES (?, ?, ?, ?, ?)').bind(base, u.id, secs, buf.byteLength, now).run();
    } else {
      const row = base && await env.DB.prepare('SELECT b FROM videos WHERE b = ? AND user_id = ? AND item_id IS NULL AND created_at > ?').bind(base, u.id, now - DAY).first();
      if (!row) return json({ error: 'That video’s upload ran out of time. Add the video again.' }, 400);
      await env.DB.prepare(`UPDATE videos SET ${k} = ? WHERE b = ?`).bind(buf.byteLength, base).run();
    }
    await env.VIDEOS.put(`${base}-${k}.mp4`, buf, { httpMetadata: { contentType: 'video/mp4', cacheControl: CACHE } });
    return json({ b: base, k, bytes: buf.byteLength, dur: Math.round(secs * 10) / 10 });
  }
  return null;
}
