// Posting photos to Instagram from Kabati (5 Dec 2026). Videos are never posted automatically: Kabati's videos have no
// sound and sellers add their music in Instagram themselves (Liz, 5 Dec 2026).
//
// How it works
// - The seller connects her Instagram (a Creator or Business account) with Instagram Login ("Instagram API with
//   Instagram Login"; no Facebook Page needed). Kabati keeps a long-lived key that can post for her, encrypted, and
//   renews it every week (it lasts 60 days). She never gives Kabati her password.
// - A post is a row in ig_posts. Three ways in: "Post now", "Post later" (a time she picks), and "Post new pieces
//   automatically" (a switch; one every `gap` minutes so followers aren't flooded). After a batch upload she can also
//   post them all at once or one every N minutes.
// - Each post is done by its own short run of the kabati-alerts queue (body {ig: id}), so no run passes the Free
//   plan's 50 outside calls. A post due within 12 hours is sent with a delay; later ones are picked up by the
//   15-minute job. A post is claimed before anything is sent to Instagram, so it can never go up twice.
// - Instagram fetches the photos itself from https://kabati.co.ke/photos/<key> (they're JPEGs, 1080×1350, 4:5).
//
// Who can use it: only shops Liz lists in Admin → Pilot → Settings until Meta approves Kabati ("Advanced Access"),
// then everyone once she ticks "Open to all shops". The admin's own shop always can.
//
// Local testing: --var IG_FAKE:1 pretends to be Instagram (no keys needed). A caption containing [fail] fails,
// [slow] needs two status checks.
import { note } from './buyers.js';

const V = 'v24.0';
const GRAPH = 'https://graph.instagram.com/' + V;
const DAY = 86400000, MIN = 60000;
const SCOPES = 'instagram_business_basic,instagram_business_content_publish';
const parse = (t, d) => { try { return JSON.parse(t); } catch { return d; } };
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const sleep = ms => new Promise(r => setTimeout(r, ms));
const today = (now = Date.now()) => new Date(now + 3 * 3600000).toISOString().slice(0, 10); // Nairobi day

// ---------- settings (Admin → Pilot → Settings)
export async function igSettings(env) {
  const row = await env.DB.prepare("SELECT value FROM config WHERE key = 'ig'").first();
  return Object.assign({ open: false, test: [] }, row ? parse(row.value, null) || {} : {});
}
async function allowed(env, shop, admin) {
  if (admin) return true;
  const s = await igSettings(env);
  return !!(s.open || (shop && s.test.includes(shop.handle)));
}
const ready = env => !!(env.IG_FAKE || (env.IG_APP_ID && env.IG_APP_SECRET));

// ---------- counts for Admin → Pilot (17A)
export async function count(env, k, n = 1) {
  await env.DB.prepare('INSERT INTO counts (day, k, n) VALUES (?, ?, ?) ON CONFLICT(day, k) DO UPDATE SET n = n + excluded.n').bind(today(), k, n).run();
}

// ---------- the key, encrypted at rest (AES-GCM, key made from the app secret)
async function aesKey(env) {
  const raw = await crypto.subtle.digest('SHA-256', new TextEncoder().encode((env.IG_APP_SECRET || 'kabati-fake') + '|kabati-ig-token'));
  return crypto.subtle.importKey('raw', raw, 'AES-GCM', false, ['encrypt', 'decrypt']);
}
const b64 = u => btoa(String.fromCharCode(...u));
const unb64 = s => Uint8Array.from(atob(s), c => c.charCodeAt(0));
async function seal(env, text) {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, await aesKey(env), new TextEncoder().encode(text)));
  return b64(iv) + '.' + b64(ct);
}
async function unseal(env, s) {
  const [iv, ct] = String(s || '').split('.');
  return new TextDecoder().decode(await crypto.subtle.decrypt({ name: 'AES-GCM', iv: unb64(iv) }, await aesKey(env), unb64(ct)));
}

// ---------- talking to Instagram
class IgError extends Error { constructor(msg, code, transient) { super(msg); this.code = code; this.transient = transient; } }
// Plain words for what Instagram says, for the seller.
function plain(e) {
  const c = e && e.code, m = String(e && e.message || '');
  if (c === 190 || /token|session|OAuth/i.test(m)) return 'Kabati’s connection to your Instagram has ended. Connect Instagram again.';
  if (c === 9 || c === 4 || /limit/i.test(m)) return 'Instagram’s limit for posts from apps today is reached. It will try again later.';
  if (/aspect ratio/i.test(m)) return 'Instagram didn’t accept the photo shape.';
  if (/media|image|url|download|fetch/i.test(m)) return 'Instagram couldn’t get the photos.';
  if (c === 10 || c === 200 || /permission/i.test(m)) return 'Kabati isn’t allowed to post to this Instagram. Connect Instagram again and allow posting.';
  return 'Instagram didn’t accept the post.';
}
async function graph(env, method, url, params, token) {
  if (env.IG_FAKE) return fakeGraph(env, method, url, params);
  const u = new URL(url);
  const init = { method, headers: {} };
  if (token) init.headers.Authorization = 'Bearer ' + token;
  if (method === 'GET') for (const [k, v] of Object.entries(params || {})) u.searchParams.set(k, v);
  else { init.headers['content-type'] = 'application/x-www-form-urlencoded'; init.body = new URLSearchParams(params || {}).toString(); }
  let r;
  try { r = await fetch(u.toString(), { ...init, signal: AbortSignal.timeout(20000) }); }
  catch (e) { throw new IgError('Couldn’t reach Instagram.', 0, true); }
  const d = await r.json().catch(() => ({}));
  if (!r.ok || d.error) {
    const er = d.error || {};
    throw new IgError(er.message || er.error_message || d.error_message || ('Instagram ' + r.status), er.code || d.code || r.status, r.status >= 500 || er.is_transient === true || er.code === 2 || er.code === 1);
  }
  return d;
}
// The pretend Instagram for local tests. Remembers what it was sent in config.ig_fake.
async function fakeGraph(env, method, url, params) {
  const row = await env.DB.prepare("SELECT value FROM config WHERE key = 'ig_fake'").first();
  const F = parse(row && row.value, null) || { n: 0, calls: [], polls: {} };
  F.n++; F.calls.push({ method, path: url.replace(/^https:\/\/[^/]+\/(v[0-9.]+\/)?/, '/'), params }); F.calls = F.calls.slice(-80);
  let out;
  const cap = String(params && params.caption || '');
  if (/oauth\/access_token$/.test(url)) out = { access_token: 'short-' + params.code, user_id: '17841400000000000', permissions: SCOPES.split(',') };
  else if (/\/access_token$/.test(url)) out = { access_token: 'long-token-' + F.n, token_type: 'bearer', expires_in: 5184000 };
  else if (/refresh_access_token$/.test(url)) out = { access_token: 'long-token-' + F.n, token_type: 'bearer', expires_in: 5184000 };
  else if (/\/me$/.test(url)) out = { user_id: '17841400000000000', username: 'test_shop', account_type: 'MEDIA_CREATOR' };
  else if (/\/media$/.test(url)) {
    if (cap.includes('[fail]')) { await save(); throw new IgError('Invalid parameter: The image could not be downloaded', 9004, false); }
    out = { id: 'c' + F.n + (cap.includes('[slow]') ? 'slow' : '') };
  }
  else if (/\/media_publish$/.test(url)) out = { id: 'm' + F.n };
  else if (/content_publishing_limit$/.test(url)) out = { data: [{ quota_usage: 1 }] };
  else if (method === 'GET' && params && params.fields === 'status_code') {
    const id = url.split('/').pop(); F.polls[id] = (F.polls[id] || 0) + 1;
    out = { status_code: id.endsWith('slow') && F.polls[id] < 3 ? 'IN_PROGRESS' : 'FINISHED', id };
  }
  else if (method === 'GET' && params && params.fields === 'permalink') out = { permalink: 'https://www.instagram.com/p/FAKE' + url.split('/').pop() + '/' };
  else out = {};
  await save();
  return out;
  function save() { return env.DB.prepare("INSERT OR REPLACE INTO config (key, value) VALUES ('ig_fake', ?)").bind(JSON.stringify(F)).run(); }
}

// ---------- connecting
async function accountOf(env, shopId) {
  return env.DB.prepare('SELECT * FROM ig_accounts WHERE shop_id = ?').bind(shopId).first();
}
async function tokenOf(env, acc) { return unseal(env, acc.token); }

function appUrl(env, request) { return (env.APP_URL || new URL(request.url).origin).replace(/\/$/, ''); }

async function finishConnect(env, request, url) {
  const back = (q) => Response.redirect(appUrl(env, request) + '/?seller=home&ig=' + q, 302);
  const state = str(url.searchParams.get('state'), 80), code = str(url.searchParams.get('code'), 1000).replace(/#_$/, '');
  if (url.searchParams.get('error')) return back('no'); // she tapped Cancel / Not now
  const st = state && await env.DB.prepare('SELECT * FROM ig_states WHERE state = ?').bind(state).first();
  if (!st || st.created_at < Date.now() - 15 * MIN || !code) return back('err');
  await env.DB.prepare('DELETE FROM ig_states WHERE state = ? OR created_at < ?').bind(state, Date.now() - DAY).run();
  try {
    const redirect = appUrl(env, request) + '/api/ig/callback';
    const s = await graph(env, 'POST', 'https://api.instagram.com/oauth/access_token', { client_id: env.IG_APP_ID || 'fake', client_secret: env.IG_APP_SECRET || 'fake', grant_type: 'authorization_code', redirect_uri: redirect, code });
    if (!String(s.permissions || '').includes('instagram_business_content_publish')) return back('perm');
    const l = await graph(env, 'GET', 'https://graph.instagram.com/access_token', { grant_type: 'ig_exchange_token', client_secret: env.IG_APP_SECRET || 'fake', access_token: s.access_token });
    const me = await graph(env, 'GET', GRAPH + '/me', { fields: 'user_id,username,account_type' }, l.access_token);
    const now = Date.now();
    await env.DB.prepare(`INSERT INTO ig_accounts (shop_id, user_id, ig_id, username, token, token_at, expires_at, auto, gap, state, created_at)
      VALUES (?, ?, ?, ?, ?, ?, ?, 0, 30, 'ok', ?)
      ON CONFLICT(shop_id) DO UPDATE SET user_id = excluded.user_id, ig_id = excluded.ig_id, username = excluded.username, token = excluded.token,
        token_at = excluded.token_at, expires_at = excluded.expires_at, state = 'ok'`)
      .bind(st.shop_id, st.user_id, String(me.user_id || s.user_id), str(me.username, 60), await seal(env, l.access_token), now, now + (Number(l.expires_in) || 5184000) * 1000, now).run();
    return back('ok');
  } catch (e) {
    console.error('Instagram connect failed', e && e.message);
    return back('err');
  }
}

// ---------- making posts
function caption(env, item, shop) {
  const d = parse(item.data, {});
  const bits = [d.size != null && d.size !== '' ? 'Size ' + d.size : '', d.cond || ''].filter(Boolean).join(' · ');
  // Liz, 5 Dec 2026 (30A): links in captions can't be tapped, so buyers search the piece's code, or use the bio link.
  return [item.name, bits, 'KSh ' + Number(item.price).toLocaleString('en-US'), '', item.code ? 'Find it on Kabati: search ' + String(item.code).replace(/^#/, '') : '', 'Link in bio: see all my pieces in your size'].filter((x, i) => x !== '' || i === 3).join('\n');
}
// Sends due posts to the queue (now), or with a delay if they're due within 12 hours.
async function dispatch(env, rows) {
  const now = Date.now(), msgs = [];
  for (const p of rows) {
    const wait = Math.max(0, Math.round((p.run_at - now) / 1000));
    if (wait <= 43200) msgs.push({ body: { ig: p.id }, delaySeconds: wait });
  }
  if (!msgs.length) return;
  if (!env.ALERTS) { for (const m of msgs) if (!m.delaySeconds) await runPost(env, m.body); return; }
  for (let i = 0; i < msgs.length; i += 100) await env.ALERTS.sendBatch(msgs.slice(i, i + 100));
}
async function queuePosts(env, shop, items, kind, times, cap) {
  const now = Date.now(), rows = [];
  for (let i = 0; i < items.length; i++) {
    const r = await env.DB.prepare('INSERT INTO ig_posts (shop_id, item_id, kind, run_at, status, caption, polls, created_at) VALUES (?, ?, ?, ?, ?, ?, 0, ?)')
      .bind(shop.id, items[i].id, kind, times[i], 'queued', cap && items.length === 1 ? cap : null, now).run();
    rows.push({ id: r.meta.last_row_id, run_at: times[i] });
  }
  await dispatch(env, rows);
  return rows.length;
}

// "Post new pieces automatically": called when a piece is saved. One every `gap` minutes after the last one waiting.
export async function igAutoPost(env, shop, itemId) {
  const acc = await accountOf(env, shop.id);
  if (!acc || !acc.auto || acc.state !== 'ok' || !ready(env)) return;
  if (!(await allowed(env, shop, false)) && !(await isAdminShop(env, shop))) return;
  const item = await env.DB.prepare("SELECT id, photos FROM items WHERE id = ? AND status IN ('live','hold')").bind(itemId).first();
  if (!item || !parse(item.photos, []).length) return;
  // After the last automatic post waiting, or the last one that went up within the gap.
  const gapMs = (acc.gap || 30) * MIN;
  const last = await env.DB.prepare("SELECT MAX(run_at) AS t FROM ig_posts WHERE shop_id = ? AND kind = 'auto' AND (status IN ('queued','posting') OR (status = 'posted' AND run_at > ?))").bind(shop.id, Date.now() - gapMs).first();
  // At least 2 minutes after saving, so the phone has time to add the labelled first photo.
  const at = Math.max(Date.now() + 2 * MIN, last && last.t ? last.t + gapMs : 0);
  await queuePosts(env, shop, [item], 'auto', [at]);
}
async function isAdminShop(env, shop) {
  const u = await env.DB.prepare('SELECT email FROM users WHERE id = ?').bind(shop.owner_id).first();
  return !!(u && String(env.ADMIN_EMAILS || '').toLowerCase().split(',').map(s => s.trim()).includes(String(u.email || '').toLowerCase()));
}

// The queue's side: do one post. Claimed first, so it never goes up twice.
export async function runPost(env, body) {
  const id = Number(body && body.ig);
  if (!id) return;
  const now = Date.now();
  let p;
  if (body.cont) {
    p = await env.DB.prepare("SELECT * FROM ig_posts WHERE id = ? AND status = 'posting' AND container IS NOT NULL").bind(id).first();
  } else {
    const c = await env.DB.prepare("UPDATE ig_posts SET status = 'posting', started_at = ? WHERE id = ? AND status = 'queued' AND run_at <= ?").bind(now, id, now + 90000).run();
    if (!c.meta.changes) return; // already done, cancelled, or not due yet (the 15-minute job picks it up)
    p = await env.DB.prepare('SELECT * FROM ig_posts WHERE id = ?').bind(id).first();
  }
  if (!p) return;
  const fail = async (msg, tell = true) => {
    await env.DB.prepare("UPDATE ig_posts SET status = 'failed', error = ?, done_at = ? WHERE id = ?").bind(msg, Date.now(), id).run();
    if (tell && p.kind !== 'now') {
      const own = await env.DB.prepare('SELECT s.owner_id, i.name FROM shops s JOIN items i ON i.id = ? WHERE s.id = ?').bind(p.item_id, p.shop_id).first();
      if (own) await note(env, own.owner_id, { type: 'ig', text: 'Couldn’t post “' + own.name + '” to Instagram. ' + msg, instant: true, force: true, url: '/?seller=home' }).catch(() => {});
    }
  };
  const item = await env.DB.prepare('SELECT * FROM items WHERE id = ?').bind(p.item_id).first();
  if (!item || !['live', 'hold'].includes(item.status)) {
    await env.DB.prepare("UPDATE ig_posts SET status = 'cancelled', error = ?, done_at = ? WHERE id = ?").bind(item && item.status === 'sold' ? 'The piece sold before it was posted.' : 'The piece was removed.', now, id).run();
    return;
  }
  const shop = await env.DB.prepare('SELECT * FROM shops WHERE id = ?').bind(p.shop_id).first();
  const acc = await accountOf(env, p.shop_id);
  if (!acc || acc.state !== 'ok') return fail('Instagram isn’t connected. Connect Instagram again.');
  let token;
  try { token = await tokenOf(env, acc); } catch { return fail('Kabati’s connection to your Instagram has ended. Connect Instagram again.'); }
  try {
    let container = p.container;
    if (!container) {
      // Only JPEGs (Instagram's rule); up to 10.
      const host = (env.APP_URL || 'https://kabati.co.ke').replace(/\/$/, '');
      const photos = [];
      // The labelled first photo ("SH001 · Kabati") if the phone has made one; otherwise the plain photo.
      const list = parse(item.photos, []).slice(0, 10), first = parse(item.data, {}).igFirst;
      if (first && list.length) list[0] = first;
      for (const ph of list) {
        const key = decodeURIComponent(String(ph).replace(/^\/photos\//, '').split('?')[0]);
        const h = env.PHOTOS ? await env.PHOTOS.head(key) : null;
        if (h && /jpe?g/i.test((h.httpMetadata && h.httpMetadata.contentType) || '')) photos.push(host + '/photos/' + key.split('/').map(encodeURIComponent).join('/'));
      }
      if (!photos.length) return fail('This piece has no photos Instagram can use. Add a new photo and try again.');
      const cap = p.caption || caption(env, item, shop);
      if (photos.length === 1) container = (await graph(env, 'POST', `${GRAPH}/${acc.ig_id}/media`, { image_url: photos[0], caption: cap }, token)).id;
      else {
        const kids = [];
        for (const u of photos) kids.push((await graph(env, 'POST', `${GRAPH}/${acc.ig_id}/media`, { image_url: u, is_carousel_item: 'true' }, token)).id);
        container = (await graph(env, 'POST', `${GRAPH}/${acc.ig_id}/media`, { media_type: 'CAROUSEL', children: kids.join(','), caption: cap }, token)).id;
      }
      await env.DB.prepare('UPDATE ig_posts SET container = ? WHERE id = ?').bind(container, id).run();
    }
    // Wait for Instagram to be ready: a few quick checks here, then again from the queue every 30 seconds (up to ~6 minutes).
    let st = '';
    for (let i = 0; i < 3; i++) {
      st = (await graph(env, 'GET', `${GRAPH}/${container}`, { fields: 'status_code' }, token)).status_code;
      if (st !== 'IN_PROGRESS') break;
      if (i < 2) await sleep(env.IG_FAKE ? 50 : 3000);
    }
    if (st === 'IN_PROGRESS') {
      const polls = (p.polls || 0) + 1;
      if (polls > 12) return fail('Instagram took too long to get the photos. Try again.');
      await env.DB.prepare('UPDATE ig_posts SET polls = ? WHERE id = ?').bind(polls, id).run();
      if (env.ALERTS) await env.ALERTS.send({ ig: id, cont: 1 }, { delaySeconds: 30 });
      return;
    }
    if (st !== 'FINISHED') return fail(st === 'EXPIRED' ? 'The post expired before it went up. Try again.' : 'Instagram couldn’t get the photos. Try again.');
    const media = await graph(env, 'POST', `${GRAPH}/${acc.ig_id}/media_publish`, { creation_id: container }, token);
    let link = '';
    try { link = (await graph(env, 'GET', `${GRAPH}/${media.id}`, { fields: 'permalink' }, token)).permalink || ''; } catch { }
    await env.DB.prepare("UPDATE ig_posts SET status = 'posted', media_id = ?, permalink = ?, done_at = ?, error = NULL WHERE id = ?").bind(String(media.id), link, Date.now(), id).run();
    await count(env, 'ig_posted');
  } catch (e) {
    if (e && e.code === 190) await env.DB.prepare("UPDATE ig_accounts SET state = 'expired' WHERE shop_id = ?").bind(p.shop_id).run();
    // Something that may clear by itself (Instagram busy, network): try once more in a minute, unless the
    // publish step may already have happened (then we never retry, so nothing goes up twice).
    if (e && e.transient && !p.container && (p.polls || 0) < 2 && env.ALERTS) {
      await env.DB.prepare("UPDATE ig_posts SET status = 'queued', polls = polls + 1, run_at = ? WHERE id = ?").bind(Date.now() + MIN, id).run();
      await env.ALERTS.send({ ig: id }, { delaySeconds: 60 });
      return;
    }
    await count(env, 'ig_failed');
    return fail(plain(e));
  }
}

// ---------- the 15-minute job: due posts, stuck posts, renewing keys
export async function igSweep(env, now = Date.now()) {
  // Posts due that weren't sent with a delay (planned more than 12 hours ahead), or whose message got lost.
  const due = (await env.DB.prepare("SELECT id, run_at FROM ig_posts WHERE status = 'queued' AND run_at <= ? ORDER BY run_at LIMIT 50").bind(now + 60000).all()).results;
  if (due.length) await dispatch(env, due);
  const soon = (await env.DB.prepare("SELECT id, run_at FROM ig_posts WHERE status = 'queued' AND run_at > ? AND run_at <= ? AND created_at < ? LIMIT 50").bind(now + 60000, now + 15 * MIN, now - 12 * 3600000).all()).results;
  if (soon.length) await dispatch(env, soon);
  // A post stuck half-way for 20 minutes: never retried (it may have gone up). The seller is told to check.
  const stuck = (await env.DB.prepare("SELECT p.id, p.kind, p.item_id, s.owner_id, i.name FROM ig_posts p JOIN shops s ON s.id = p.shop_id JOIN items i ON i.id = p.item_id WHERE p.status = 'posting' AND p.started_at < ? LIMIT 20").bind(now - 20 * MIN).all()).results;
  for (const s of stuck) {
    await env.DB.prepare("UPDATE ig_posts SET status = 'failed', error = ?, done_at = ? WHERE id = ?").bind('We couldn’t confirm the post. Check your Instagram before trying again.', now, s.id).run();
    await note(env, s.owner_id, { type: 'ig', text: 'We couldn’t confirm “' + s.name + '” went up on Instagram. Check your Instagram before trying again.', instant: true, force: true, url: '/?seller=home' }).catch(() => {});
  }
  // Keys: renew those older than 7 days (Instagram allows it after 24 hours; they last 60 days).
  if (!env.IG_FAKE && !env.IG_APP_SECRET) return { due: due.length };
  const old = (await env.DB.prepare("SELECT * FROM ig_accounts WHERE state = 'ok' AND token_at < ? LIMIT 10").bind(now - 7 * DAY).all()).results;
  for (const a of old) {
    try {
      const r = await graph(env, 'GET', 'https://graph.instagram.com/refresh_access_token', { grant_type: 'ig_refresh_token', access_token: await tokenOf(env, a) });
      await env.DB.prepare('UPDATE ig_accounts SET token = ?, token_at = ?, expires_at = ? WHERE shop_id = ?').bind(await seal(env, r.access_token), now, now + (Number(r.expires_in) || 5184000) * 1000, a.shop_id).run();
    } catch (e) {
      if (e && (e.code === 190 || a.expires_at < now)) {
        await env.DB.prepare("UPDATE ig_accounts SET state = 'expired' WHERE shop_id = ?").bind(a.shop_id).run();
        const s = await env.DB.prepare('SELECT owner_id FROM shops WHERE id = ?').bind(a.shop_id).first();
        if (s) await note(env, s.owner_id, { type: 'ig', text: 'Kabati’s connection to your Instagram has ended. Connect Instagram again to keep posting from Kabati.', instant: true, force: true, url: '/?seller=home' }).catch(() => {});
      }
    }
  }
  return { due: due.length, stuck: stuck.length, renewed: old.length };
}

// "Delete my account": the key and the shop's posts.
export async function deleteShopIg(env, shopId) {
  await env.DB.batch([
    env.DB.prepare('DELETE FROM ig_accounts WHERE shop_id = ?').bind(shopId),
    env.DB.prepare('DELETE FROM ig_posts WHERE shop_id = ?').bind(shopId),
  ]);
}

// ---------- routes
export async function igRoutes(request, env, url, { currentUser, json, myShop, isAdmin, randomToken }) {
  const p = url.pathname, m = request.method;
  if (!p.startsWith('/api/ig') && p !== '/api/admin/ig') return null;

  // Someone opened Kabati from a shop link (an Instagram caption or bio). Counted once per visit by the app.
  if (p === '/api/ig/visit' && m === 'POST') { await count(env, 'shop_link'); return json({ ok: true }); }

  if (p === '/api/ig/callback' && m === 'GET') return finishConnect(env, request, url);

  const u = await currentUser(request, env);
  const admin = isAdmin(u);

  if (p === '/api/admin/ig') {
    if (!admin) return json({ error: 'Admins only.' }, 403);
    if (m === 'POST') {
      const b = await request.json().catch(() => ({}));
      const test = String(b.test || '').toLowerCase().split(/[\s,]+/).map(s => s.replace(/^.*[?&]shop=/, '').replace(/^@/, '').replace(/[&#].*$/, '')).filter(s => /^[a-z0-9._]{1,40}$/.test(s)).slice(0, 50);
      const next = { open: !!b.open, test: [...new Set(test)] };
      await env.DB.prepare("INSERT OR REPLACE INTO config (key, value) VALUES ('ig', ?)").bind(JSON.stringify(next)).run();
      return json({ settings: next });
    }
    const since = today(Date.now() - 6 * DAY);
    const [s, week, all, shops] = await Promise.all([
      igSettings(env),
      env.DB.prepare('SELECT k, SUM(n) AS n FROM counts WHERE day >= ? GROUP BY k').bind(since).all(),
      env.DB.prepare('SELECT k, SUM(n) AS n FROM counts GROUP BY k').all(),
      env.DB.prepare("SELECT COUNT(*) AS n, SUM(auto) AS auto FROM ig_accounts WHERE state = 'ok'").first(),
    ]);
    const obj = rs => Object.fromEntries(rs.results.map(r => [r.k, r.n]));
    return json({ settings: s, ready: ready(env), week: obj(week), all: obj(all), connected: shops.n || 0, auto: shops.auto || 0 });
  }

  if (!u) return json({ error: 'Sign in first.' }, 401);

  // The manual helper was used (Save photos / Copy caption / Save video). Counted for Admin.
  if (p === '/api/ig/used' && m === 'POST') {
    const b = await request.json().catch(() => ({}));
    await count(env, b.k === 'video' ? 'helper_video' : b.k === 'caption' ? 'helper_caption' : 'helper_photos');
    return json({ ok: true });
  }

  const shop = await myShop(env, u);
  if (!shop) return json({ error: 'Open your shop first.' }, 400);
  const can = await allowed(env, shop, admin);

  // Start connecting: off to Instagram's own screen.
  if (p === '/api/ig/connect' && m === 'GET') {
    if (!can) return json({ error: 'Posting from Kabati isn’t open yet.' }, 403);
    if (!ready(env)) return json({ error: 'Posting from Kabati isn’t set up yet.' }, 503);
    const state = randomToken(16);
    await env.DB.prepare('INSERT INTO ig_states (state, shop_id, user_id, created_at) VALUES (?, ?, ?, ?)').bind(state, shop.id, u.id, Date.now()).run();
    const redirect = appUrl(env, request) + '/api/ig/callback';
    if (env.IG_FAKE) return Response.redirect(redirect + '?code=fake&state=' + state, 302);
    const a = new URL('https://www.instagram.com/oauth/authorize');
    a.searchParams.set('client_id', env.IG_APP_ID);
    a.searchParams.set('redirect_uri', redirect);
    a.searchParams.set('response_type', 'code');
    a.searchParams.set('scope', SCOPES);
    a.searchParams.set('state', state);
    a.searchParams.set('enable_fb_login', '0');
    return Response.redirect(a.toString(), 302);
  }

  if (p === '/api/ig' && m === 'GET') {
    const acc = await accountOf(env, shop.id);
    const posts = (await env.DB.prepare(
      `SELECT p.id, i.rowid AS rid, p.kind, p.run_at, p.status, p.permalink, p.error, p.done_at FROM ig_posts p JOIN items i ON i.id = p.item_id
       WHERE p.shop_id = ? AND (p.status IN ('queued','posting') OR p.created_at > ?) ORDER BY p.run_at DESC LIMIT 200`).bind(shop.id, Date.now() - 60 * DAY).all()).results;
    return json({
      can, ready: ready(env),
      acc: acc ? { username: acc.username, auto: !!acc.auto, gap: acc.gap || 30, state: acc.state } : null,
      posts,
    });
  }

  if (p === '/api/ig' && m === 'POST') {
    const b = await request.json().catch(() => ({}));
    const acc = await accountOf(env, shop.id);
    if (b.do === 'disconnect') {
      await env.DB.batch([
        env.DB.prepare('DELETE FROM ig_accounts WHERE shop_id = ?').bind(shop.id),
        env.DB.prepare("UPDATE ig_posts SET status = 'cancelled', error = 'Instagram was disconnected.', done_at = ? WHERE shop_id = ? AND status = 'queued'").bind(Date.now(), shop.id),
      ]);
      return json({ ok: true });
    }
    if (b.do === 'cancel') {
      await env.DB.prepare("UPDATE ig_posts SET status = 'cancelled', error = NULL, done_at = ? WHERE id = ? AND shop_id = ? AND status = 'queued'").bind(Date.now(), Number(b.id) || 0, shop.id).run();
      return json({ ok: true });
    }
    if (!acc || acc.state !== 'ok') return json({ error: 'Connect Instagram first.' }, 400);
    if (!can) return json({ error: 'Posting from Kabati isn’t open yet.' }, 403);
    if (b.do === 'settings') {
      const gap = [15, 30, 60, 120].includes(Number(b.gap)) ? Number(b.gap) : (acc.gap || 30);
      await env.DB.prepare('UPDATE ig_accounts SET auto = ?, gap = ? WHERE shop_id = ?').bind(b.auto ? 1 : 0, gap, shop.id).run();
      return json({ ok: true, auto: !!b.auto, gap });
    }
    if (b.do === 'post') {
      const rids = [...new Set((Array.isArray(b.rids) ? b.rids : []).map(Number).filter(n => n > 0))].slice(0, 50);
      if (!rids.length) return json({ error: 'Pick the pieces to post.' }, 400);
      const items = (await env.DB.prepare("SELECT rowid AS rid, id, photos FROM items WHERE shop_id = ? AND status IN ('live','hold') AND rowid IN (SELECT value FROM json_each(?))").bind(shop.id, JSON.stringify(rids)).all()).results
        .filter(i => parse(i.photos, []).length).sort((a, b2) => rids.indexOf(a.rid) - rids.indexOf(b2.rid));
      if (!items.length) return json({ error: 'Those pieces can’t be posted (sold, removed or without photos).' }, 400);
      const busy = (await env.DB.prepare("SELECT item_id FROM ig_posts WHERE shop_id = ? AND status IN ('queued','posting')").bind(shop.id).all()).results.map(r => r.item_id);
      const todo = items.filter(i => !busy.includes(i.id));
      if (!todo.length) return json({ error: items.length === 1 ? 'This piece is already waiting to be posted.' : 'These pieces are already waiting to be posted.' }, 400);
      if (busy.length + todo.length > 100) return json({ error: 'That’s more than 100 posts waiting. Let some go up first.' }, 400);
      const now = Date.now(), when = b.when;
      const gap = [15, 30, 60, 120].includes(Number(b.gap)) ? Number(b.gap) : 30;
      let start = now, step = 0, kind = 'now';
      if (when === 'later') {
        start = Number(b.at) || 0;
        if (start < now + 2 * MIN) return json({ error: 'Pick a time at least a few minutes from now.' }, 400);
        if (start > now + 30 * DAY) return json({ error: 'Pick a time within the next 30 days.' }, 400);
        kind = 'later'; step = todo.length > 1 ? gap : 0;
      } else if (when === 'spaced') { kind = 'spaced'; step = gap; }
      else if (when === 'all') { kind = 'all'; if (todo.length > 25) return json({ error: 'Instagram limits posts from apps. Post up to 25 at once, or space them out.' }, 400); }
      const cap = todo.length === 1 && typeof b.caption === 'string' ? str(b.caption, 2200) : '';
      const n = await queuePosts(env, shop, todo, kind, todo.map((_, i) => start + i * step * MIN), cap);
      return json({ ok: true, queued: n, skipped: items.length - todo.length, first: start, last: start + (todo.length - 1) * step * MIN });
    }
    return json({ error: 'Unknown request.' }, 400);
  }
  return null;
}
