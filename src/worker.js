// Kabati server: one Cloudflare Worker.
// It serves the app (public/), answers /api/... and serves photos from R2 at /photos/...
// Data lives in D1 (binding DB). Photos live in R2 (binding PHOTOS). Videos live in their own R2 bucket (binding VIDEOS, see src/videos.js).

import { SCHEMA, ADD_COLUMNS } from './schema.js';
import { pushGroup } from './push.js';
import { shopRoutes, myShop } from './shops.js';
import { baleRoutes } from './bales.js';
import { buyerRoutes, sendRoundups, onFreeAgain } from './buyers.js';
import { orderRoutes, sweepHolds } from './orders.js';
import { trustRoutes, refreshTrust } from './trust.js';
import { riderRoutes } from './riders.js';
import { planRoutes, planReminders, stkCallback, c2bRoutes, planSweep, isPro } from './plans.js';
import { errorRoutes, logError, sweepErrors, phoneLabel } from './errors.js';
import { accountRoutes } from './account.js';
import { pilotRoutes, pilotMe, pilotSummary } from './pilot.js';
import { sellerWeekly, isWeeklyRun } from './seller.js';
import { videoRoutes, videoFile, sweepVideos } from './videos.js';
import { igRoutes, runPost, igSweep } from './instagram.js';
import { lookingRoutes, wantSweep, shopWantRoutes, wantRoundup } from './looking.js';
import { shareRoutes } from './shares.js';

const SESSION_DAYS = 90;
const CODE_MINUTES = 10;
// The sign-in code email (4 Dec 2026): a plain-text copy plus a simple branded version (no pictures, one link to
// kabati.co.ke), which mail filters such as Yahoo's trust more than a bare line. REPLY_TO (optional setting) adds a
// Reply-To address once Kabati has an inbox people can write to (e.g. hello@kabati.co.ke).
function codeEmail(code, env) {
  const text = `Your Kabati sign-in code is ${code}\n\nType it in Kabati to sign in. It works for ${CODE_MINUTES} minutes.\n\nIf you didn’t ask for this code, you can ignore this email. Someone may have typed your email by mistake.\n\nKabati: clothes from Kenyan Instagram shops, in your size.\nhttps://kabati.co.ke`;
  const html = `<!doctype html><html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>Your Kabati code</title></head>
<body style="margin:0;padding:0;background:#FBF7F0;color:#1A1410;font-family:Arial,Helvetica,sans-serif">
<div style="display:none;max-height:0;overflow:hidden">Your sign-in code is ${code}. It works for ${CODE_MINUTES} minutes.</div>
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background:#FBF7F0"><tr><td align="center" style="padding:28px 16px">
<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:440px;background:#FFFFFF;border:1px solid #D8CDBE;border-radius:16px">
<tr><td style="padding:24px 24px 4px;font-family:Georgia,'Times New Roman',serif;font-size:30px;font-weight:bold;color:#1A1410">Kabati</td></tr>
<tr><td style="padding:8px 24px 0;font-size:16px;line-height:1.5">Here’s your code to sign in to Kabati:</td></tr>
<tr><td style="padding:16px 24px"><div style="background:#F1EADF;border-radius:12px;padding:16px;text-align:center;font-family:'Courier New',Courier,monospace;font-size:34px;font-weight:bold;letter-spacing:8px;color:#1A1410">${code}</div></td></tr>
<tr><td style="padding:0 24px;font-size:14px;line-height:1.6;color:#1A1410">Type it in Kabati. It works for ${CODE_MINUTES} minutes.</td></tr>
<tr><td style="padding:14px 24px 22px;font-size:13px;line-height:1.6;color:#6B5D50">If you didn’t ask for this code, you can ignore this email. Someone may have typed your email by mistake.</td></tr>
</table>
<p style="max-width:440px;margin:14px auto 0;font-size:12px;line-height:1.6;color:#6B5D50;text-align:center">Kabati: clothes from Kenyan Instagram shops, in your size.<br><a href="https://kabati.co.ke" style="color:#6B5D50">kabati.co.ke</a></p>
</td></tr></table></body></html>`;
  const out = { text, html };
  if (env.REPLY_TO) out.reply_to = env.REPLY_TO;
  return out;
}
const enc = new TextEncoder();

export default {
  async fetch(request, env, ctx) {
    const url = new URL(request.url);
    if ((url.pathname === '/' || url.pathname === '/index.html') && request.method === 'GET') return appPage(request, env, url);
    try {
      if (url.pathname.startsWith('/api/')) {
        await migrate(env);
        const res = await api(request, env, url, ctx);
        // Any 5xx answer goes in the error log (Admin → Errors), with what it told the person.
        if (res.status >= 500) {
          const msg = await res.clone().json().then(d => d.error || '').catch(() => '');
          ctx.waitUntil(logError(env, { kind: 'server', where: request.method + ' ' + url.pathname, msg: 'HTTP ' + res.status + (msg ? ': ' + msg : ''), detail: res.headers.get('x-kb-log') || '', phone: phoneLabel(request.headers.get('user-agent')) }));
        }
        return res;
      }
      // Domain (3 Dec 2026): rider links opened on the old workers.dev address go on to kabati.co.ke.
      if (env.APP_URL && url.hostname === 'kabati.19kabati88.workers.dev' && (url.pathname.startsWith('/r/') || url.pathname.startsWith('/l/'))) {
        return Response.redirect(env.APP_URL.replace(/\/$/, '') + url.pathname + url.search, 301);
      }
      if (url.pathname.startsWith('/photos/')) return await photo(request, env, url);
      if (url.pathname.startsWith('/videos/')) return await videoFile(request, env, url);
      // The rider link (Stage 6d): a small page of its own, so it opens fast on any phone.
      if (/^\/r\/[A-Za-z0-9_-]{16}$/.test(url.pathname)) {
        const res = await env.ASSETS.fetch(new Request(new URL('/rider', url), request));
        const h = new Headers(res.headers);
        h.set('cache-control', 'no-store'); h.set('referrer-policy', 'no-referrer'); h.set('x-robots-tag', 'noindex');
        return new Response(res.body, { status: res.status, headers: h });
      }
      // Stage 8b: a shared list (/l/<code>), opened with a PIN by the person the buyer shops for.
      if (/^\/l\/[a-z0-9]{10}$/.test(url.pathname)) {
        const res = await env.ASSETS.fetch(new Request(new URL('/list', url), request));
        const h = new Headers(res.headers);
        h.set('cache-control', 'no-store'); h.set('referrer-policy', 'no-referrer'); h.set('x-robots-tag', 'noindex');
        return new Response(res.body, { status: res.status, headers: h });
      }
      return env.ASSETS.fetch(request);
    } catch (err) {
      console.error(err && err.stack || err);
      const u = await currentUser(request, env).catch(() => null);
      ctx.waitUntil(logError(env, { kind: 'server', where: request.method + ' ' + url.pathname, msg: String(err && err.message || err), detail: String(err && err.stack || ''), userId: u && u.id, phone: phoneLabel(request.headers.get('user-agent')) }));
      return json({ error: 'Something went wrong on our side. Please try again in a minute.' }, 500);
    }
  },
  // Stage 7c: the kabati-alerts queue. Each message is one group of pushes; one message per run (max_batch_size 1).
  async queue(batch, env) {
    await migrate(env);
    for (const m of batch.messages) {
      try { if (m.body && m.body.ig) await runPost(env, m.body); else await pushGroup(env, m.body); m.ack(); }
      catch (err) { await logError(env, { kind: 'cron', where: 'Alert queue', msg: String(err && err.message || err), detail: String(err && err.stack || '') }).catch(() => {}); m.retry(); }
    }
  },
  // 7pm round-up and 7am catch-up (Nairobi time), from the cron triggers in wrangler.jsonc.
  async scheduled(event, env, ctx) {
    await migrate(env);
    // A cron job that fails is written to the error log (Admin → Errors) instead of failing quietly.
    const job = (name, p) => ctx.waitUntil(Promise.resolve(p).catch(err => {
      console.error(name, err && err.stack || err);
      return logError(env, { kind: 'cron', where: name + ' (' + event.cron + ')', msg: String(err && err.message || err), detail: String(err && err.stack || '') });
    }));
    // Every 15 minutes: the Pro payment-code check, and the trust checks (Stage 7c: moved here from feed loads, so a
    // buyer's feed never waits for them; they still run at most every 10 minutes, and at once after anything is marked dirty).
    if (event.cron === '*/15 * * * *') { job('Pro payment-code check', planSweep(env)); job('Trust checks', refreshTrust(env)); job('Instagram posts', igSweep(env)); return; }
    job('Alert round-ups', sendRoundups(env, event.cron === '0 4 * * *' ? 'morning' : 'evening'));
    job('Trust checks', refreshTrust(env, true));
    job('Pro reminders', planReminders(env));
    job('Error log clean-up', sweepErrors(env));
    job('Video clean-up', sweepVideos(env));
    if (event.cron === '0 16 * * *') job('Looking For: still looking?', wantSweep(env));
    if (event.cron === '0 16 * * *' || event.cron === '0 4 * * *') job('Looking For: new posts for shops', wantRoundup(env, isPro));
    if (event.cron === '0 16 * * *') job('Pilot summary', pilotSummary(env));
    if (isWeeklyRun(event.cron)) job('Seller weekly round-up', sellerWeekly(env));
  },
};

// ---------- the app page (Stage 7c, faster first open) ----------
// Phones that accept Brotli get the page compressed as hard as it goes (made at build time, public/_b/index.html.br):
// about 145 KB instead of about 230 KB with Cloudflare's lighter on-the-fly compression. A saved copy still gets
// "not changed" (304), so reopening costs almost nothing. Anything else gets the normal page.
async function appPage(request, env, url) {
  if (url.hostname.endsWith('.workers.dev')) return new Response(null, { status: 301, headers: { location: 'https://kabati.co.ke/' + url.search } });
  const plain = () => env.ASSETS.fetch(request);
  if (!/\bbr\b/.test(request.headers.get('accept-encoding') || '')) return plain();
  const h = new Headers();
  const inm = request.headers.get('if-none-match');
  if (inm) h.set('if-none-match', inm);
  const a = await env.ASSETS.fetch(new Request(new URL('/_b/index.html.br', url), { headers: h })).catch(() => null);
  if (!a) return plain();
  // no-transform: Cloudflare sends the page exactly as made (it would otherwise unpack it to add the analytics
  // script and re-compress it more lightly). The analytics script is already in the page.
  const out = { etag: a.headers.get('etag') || '', 'cache-control': 'public, max-age=0, must-revalidate, no-transform', vary: 'accept-encoding' };
  if (a.status === 304) return new Response(null, { status: 304, headers: out });
  if (!a.ok) return plain();
  return new Response(a.body, { headers: { ...out, 'content-type': 'text/html; charset=utf-8', 'content-encoding': 'br' }, encodeBody: 'manual' });
}

// ---------- database setup (runs once per server instance) ----------
let migrated = false;
// Stage 7c: the full table check (60+ statements) runs only when the schema has changed since it last ran,
// not on every new server instance: one small read instead.
const SCHEMA_V = (() => { let h = 5381; const t = SCHEMA + ADD_COLUMNS.join(';'); for (let i = 0; i < t.length; i++) h = ((h * 33) ^ t.charCodeAt(i)) >>> 0; return 'v' + h.toString(36) + '.' + t.length; })();
async function migrate(env) {
  if (migrated) return;
  try {
    const r = await env.DB.prepare("SELECT value FROM config WHERE key = 'schema_v'").first();
    if (r && r.value === SCHEMA_V) { migrated = true; return; }
  } catch (e) { /* no config table yet: first run */ }
  const stmts = SCHEMA.split(';').map(s => s.trim()).filter(Boolean).map(s => env.DB.prepare(s));
  await env.DB.batch(stmts);
  for (const sql of ADD_COLUMNS) {
    try { await env.DB.prepare(sql).run(); }
    catch (e) { if (!/duplicate column/i.test(String(e && e.message))) throw e; }
  }
  await env.DB.prepare("INSERT OR REPLACE INTO config (key, value) VALUES ('schema_v', ?)").bind(SCHEMA_V).run();
  migrated = true;
}

// ---------- small helpers ----------
function json(data, status = 200, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', ...headers },
  });
}
function redirect(to, headers = {}) {
  return new Response(null, { status: 302, headers: { location: to, ...headers } });
}
function randomToken(bytes = 32) {
  const a = crypto.getRandomValues(new Uint8Array(bytes));
  return btoa(String.fromCharCode(...a)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
async function sha256(text) {
  const d = await crypto.subtle.digest('SHA-256', enc.encode(text));
  return [...new Uint8Array(d)].map(b => b.toString(16).padStart(2, '0')).join('');
}
function cookies(request) {
  const out = {};
  (request.headers.get('cookie') || '').split(/;\s*/).forEach(p => {
    const i = p.indexOf('=');
    if (i > 0) out[p.slice(0, i)] = decodeURIComponent(p.slice(i + 1));
  });
  return out;
}
function cookie(name, value, maxAgeSec, url) {
  const secure = url.protocol === 'https:' ? '; Secure' : '';
  return `${name}=${encodeURIComponent(value)}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAgeSec}${secure}`;
}
function adminEmails(env) {
  return String(env.ADMIN_EMAILS || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
}
function cleanEmail(e) {
  e = String(e || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 200 ? e : '';
}
function now() { return Date.now(); }
function appUrl(env, url) { return (env.APP_URL || url.origin).replace(/\/$/, ''); }

// ---------- sessions ----------
async function currentUser(request, env) {
  const t = cookies(request).kb_session;
  if (!t) return null;
  const row = await env.DB.prepare(
    'SELECT u.* FROM sessions s JOIN users u ON u.id = s.user_id WHERE s.token_hash = ? AND s.expires_at > ?'
  ).bind(await sha256(t), now()).first();
  return row || null;
}
async function startSession(env, userId, url) {
  const token = randomToken();
  await env.DB.prepare('INSERT INTO sessions (token_hash, user_id, created_at, expires_at) VALUES (?, ?, ?, ?)')
    .bind(await sha256(token), userId, now(), now() + SESSION_DAYS * 864e5).run();
  return cookie('kb_session', token, SESSION_DAYS * 86400, url);
}
async function findOrCreateUser(env, email, extra = {}) {
  let u = await env.DB.prepare('SELECT * FROM users WHERE email = ?').bind(email).first();
  if (!u) {
    const id = 'u_' + randomToken(12);
    await env.DB.prepare('INSERT INTO users (id, email, name, google_sub, created_at) VALUES (?, ?, ?, ?, ?)')
      .bind(id, email, extra.name || null, extra.googleSub || null, now()).run();
    u = await env.DB.prepare('SELECT * FROM users WHERE id = ?').bind(id).first();
  } else if (extra.googleSub && !u.google_sub) {
    await env.DB.prepare('UPDATE users SET google_sub = ?, name = COALESCE(name, ?) WHERE id = ?')
      .bind(extra.googleSub, extra.name || null, u.id).run();
  }
  return u;
}
function publicUser(u, env) {
  if (!u) return null;
  return { id: u.id, email: u.email, name: u.name || '', admin: adminEmails(env).includes(u.email), welcome: !u.chose_side };
}

// ---------- API ----------
async function api(request, env, url, ctx) {
  const p = url.pathname;
  const m = request.method;

  if (p === '/api/me' && m === 'GET') {
    const u = await currentUser(request, env);
    // Last seen (Admin → Pilot), written at most once an hour per person.
    if (u && (!u.seen_at || now() - u.seen_at > 3600e3)) {
      const job = env.DB.prepare('UPDATE users SET seen_at = ? WHERE id = ?').bind(now(), u.id).run();
      if (ctx) ctx.waitUntil(job); else await job;
    }
    return json({
      user: publicUser(u, env),
      pilot: await pilotMe(env, u, u && adminEmails(env).includes(u.email)),
      kabatiWa: String(env.KABATI_WA || '').replace(/[^0-9]/g, ''),
      signIn: { google: !!(env.GOOGLE_CLIENT_ID && env.GOOGLE_CLIENT_SECRET), email: !!(env.RESEND_API_KEY && env.EMAIL_FROM) || env.DEV_SHOW_CODES === '1' },
    });
  }

  // The first-time welcome has been seen.
  if (p === '/api/me/welcomed' && m === 'POST') {
    const u = await currentUser(request, env);
    if (!u) return json({ error: 'Sign in first.' }, 401);
    await env.DB.prepare('UPDATE users SET chose_side = 1 WHERE id = ?').bind(u.id).run();
    return json({ ok: true });
  }

  if (p === '/api/auth/google' && m === 'GET') {
    if (!env.GOOGLE_CLIENT_ID) return redirect('/?signin=unavailable');
    const state = randomToken(16);
    const q = new URLSearchParams({
      client_id: env.GOOGLE_CLIENT_ID,
      redirect_uri: appUrl(env, url) + '/api/auth/google/callback',
      response_type: 'code',
      scope: 'openid email profile',
      state,
      prompt: 'select_account',
    });
    return redirect('https://accounts.google.com/o/oauth2/v2/auth?' + q, { 'set-cookie': cookie('kb_state', state, 600, url) });
  }

  if (p === '/api/auth/google/callback' && m === 'GET') {
    const code = url.searchParams.get('code');
    const state = url.searchParams.get('state');
    if (!code || !state || state !== cookies(request).kb_state) return redirect('/?signin=failed');
    const tok = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        code,
        client_id: env.GOOGLE_CLIENT_ID,
        client_secret: env.GOOGLE_CLIENT_SECRET,
        redirect_uri: appUrl(env, url) + '/api/auth/google/callback',
        grant_type: 'authorization_code',
      }),
    }).then(r => r.json());
    if (!tok.access_token) return redirect('/?signin=failed');
    const info = await fetch('https://openidconnect.googleapis.com/v1/userinfo', {
      headers: { authorization: 'Bearer ' + tok.access_token },
    }).then(r => r.json());
    const email = cleanEmail(info.email);
    if (!email || info.email_verified === false) return redirect('/?signin=failed');
    const u = await findOrCreateUser(env, email, { name: info.name, googleSub: info.sub });
    const h = new Headers({ location: '/?signin=ok' });
    h.append('set-cookie', await startSession(env, u.id, url));
    h.append('set-cookie', cookie('kb_state', '', 0, url));
    return new Response(null, { status: 302, headers: h });
  }

  if (p === '/api/auth/email/start' && m === 'POST') {
    const body = await request.json().catch(() => ({}));
    const email = cleanEmail(body.email);
    if (!email) return json({ error: 'That email doesn’t look right.' }, 400);
    const emailOn = !!(env.RESEND_API_KEY && env.EMAIL_FROM);
    if (!emailOn && env.DEV_SHOW_CODES !== '1') return json({ error: 'Email sign-in isn’t switched on yet. Use Google for now.' }, 503);
    // at most 5 codes per email per hour
    const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM email_codes WHERE email = ? AND created_at > ?')
      .bind(email, now() - 3600e3).first();
    if (recent && recent.n >= 5) return json({ error: 'Too many codes. Try again in an hour.' }, 429);
    const code = String(crypto.getRandomValues(new Uint32Array(1))[0] % 1000000).padStart(6, '0');
    await env.DB.prepare('INSERT INTO email_codes (email, code_hash, created_at, expires_at, tries) VALUES (?, ?, ?, ?, 0)')
      .bind(email, await sha256(email + ':' + code), now(), now() + CODE_MINUTES * 60e3).run();
    if (emailOn) {
      const r = await fetch('https://api.resend.com/emails', {
        method: 'POST',
        headers: { authorization: 'Bearer ' + env.RESEND_API_KEY, 'content-type': 'application/json' },
        body: JSON.stringify({
          from: env.EMAIL_FROM,
          to: [email],
          subject: `Your Kabati code: ${code}`,
          ...codeEmail(code, env),
        }),
      });
      if (!r.ok) return json({ error: 'We couldn’t send the email. Try Google instead.' }, 502);
      return json({ ok: true });
    }
    return json({ ok: true, devCode: code }); // local testing only
  }

  if (p === '/api/auth/email/verify' && m === 'POST') {
    const body = await request.json().catch(() => ({}));
    const email = cleanEmail(body.email);
    const code = String(body.code || '').replace(/\D/g, '');
    if (!email || code.length !== 6) return json({ error: 'Type the 6-digit code from the email.' }, 400);
    const row = await env.DB.prepare('SELECT rowid, * FROM email_codes WHERE email = ? AND expires_at > ? ORDER BY created_at DESC LIMIT 1')
      .bind(email, now()).first();
    if (!row) return json({ error: `That code has expired. Codes work for ${CODE_MINUTES} minutes.`, expired: true }, 400);
    if (row.tries >= 5) return json({ error: 'Too many wrong tries.', locked: true }, 429);
    if (row.code_hash !== await sha256(email + ':' + code)) {
      await env.DB.prepare('UPDATE email_codes SET tries = tries + 1 WHERE rowid = ?').bind(row.rowid).run();
      const left = Math.max(0, 4 - row.tries);
      if (!left) return json({ error: 'Too many wrong tries.', locked: true }, 429);
      return json({ error: 'That code isn’t right.', left }, 400);
    }
    await env.DB.prepare('DELETE FROM email_codes WHERE email = ?').bind(email).run();
    const u = await findOrCreateUser(env, email);
    return json({ user: publicUser(u, env) }, 200, { 'set-cookie': await startSession(env, u.id, url) });
  }

  if (p === '/api/logout' && m === 'POST') {
    const t = cookies(request).kb_session;
    if (t) await env.DB.prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await sha256(t)).run();
    return json({ ok: true }, 200, { 'set-cookie': cookie('kb_session', '', 0, url) });
  }

  // Photos: signed-in users upload a picture, which is stored in R2.
  if (p === '/api/photos' && m === 'POST') {
    const u = await currentUser(request, env);
    if (!u) return json({ error: 'Sign in first.' }, 401);
    const type = request.headers.get('content-type') || '';
    if (!/^image\/(jpeg|png|webp)$/.test(type)) return json({ error: 'Use a JPG, PNG or WebP picture.' }, 400);
    const len = Number(request.headers.get('content-length') || 0);
    if (len > 8 * 1024 * 1024) return json({ error: 'That picture is too big (8 MB max).' }, 413);
    // ?of=<key>: the smaller copy the phone made of a photo it just uploaded (Stage 7a). Shown in the app instead of the full photo.
    const of = url.searchParams.get('of');
    if (of !== null) {
      if (!of.startsWith(u.id + '/') || of.includes('..') || of.length > 200) return json({ error: 'That photo isn’t yours.' }, 403);
      if (len > 1024 * 1024) return json({ error: 'That picture is too big.' }, 413);
      await env.PHOTOS.put('m/' + of, request.body, { httpMetadata: { contentType: type } });
      return json({ ok: true });
    }
    const key = `${u.id}/${Date.now()}-${randomToken(6)}.${type.split('/')[1].replace('jpeg', 'jpg')}`;
    await env.PHOTOS.put(key, request.body, { httpMetadata: { contentType: type } });
    return json({ url: '/photos/' + key });
  }

  const wait = ctx ? p => ctx.waitUntil(p) : null;
  const isAdminU = u => !!u && adminEmails(env).includes(u.email);
  const igRes = await igRoutes(request, env, url, { currentUser, json, myShop, isAdmin: isAdminU, randomToken }); if (igRes) return igRes;
  const vidRes = await videoRoutes(request, env, url, { currentUser, json, myShop, isAdmin: isAdminU, phoneLabel, randomToken }); if (vidRes) return vidRes;
  const errRes = await errorRoutes(request, env, url, { currentUser, json, wait, isAdmin: isAdminU }); if (errRes) return errRes;
  const pilotRes = await pilotRoutes(request, env, url, { currentUser, json, wait, isAdmin: isAdminU }); if (pilotRes) return pilotRes;
  const accRes = await accountRoutes(request, env, url, { currentUser, json, myShop, isAdmin: isAdminU, cookie }); if (accRes) return accRes;
  const buyerRes = await buyerRoutes(request, env, url, { currentUser, json, wait }); if (buyerRes) return buyerRes;
  const shareRes = await shareRoutes(request, env, url, { currentUser, json, wait }); if (shareRes) return shareRes;
  const lookRes = await lookingRoutes(request, env, url, { currentUser, json, myShop }); if (lookRes) return lookRes;
  const lookShop = await shopWantRoutes(request, env, url, { currentUser, json, myShop, isPro }); if (lookShop) return lookShop;
  // A piece whose hold ended is free again: tell the people who saved it.
  const onFree = async row => {
    const shop = await env.DB.prepare('SELECT * FROM shops WHERE id = ?').bind(row.shop_id).first();
    if (shop) await onFreeAgain(env, shop, { id: 100000 + row.rid, rid: row.rid, name: row.name }, wait);
  };
  const stkRes = await stkCallback(request, env, url, json); if (stkRes) return stkRes;
  const c2bRes = await c2bRoutes(request, env, url, json); if (c2bRes) return c2bRes;
  const planRes = await planRoutes(request, env, url, { currentUser, json, wait, myShop, isAdmin: u => !!u && adminEmails(env).includes(u.email) }); if (planRes) return planRes;
  const trustRes = await trustRoutes(request, env, url, { currentUser, json, wait, myShop, isAdmin: u => !!u && adminEmails(env).includes(u.email) }); if (trustRes) return trustRes;
  const riderRes = await riderRoutes(request, env, url, { currentUser, json, wait, myShop }); if (riderRes) return riderRes;
  const orderRes = await orderRoutes(request, env, url, { currentUser, json, wait, myShop, onFree, isAdmin: u => !!u && adminEmails(env).includes(u.email) }); if (orderRes) return orderRes;
  if (url.pathname === '/api/feed') await sweepHolds(env, wait, onFree);
  const baleRes = await baleRoutes(request, env, url, { currentUser, json, myShop }); if (baleRes) return baleRes;
  const shopRes = await shopRoutes(request, env, url, { currentUser, json, wait, isAdmin: u => !!u && adminEmails(env).includes(u.email) });
  if (shopRes) return shopRes;

  return json({ error: 'We couldn’t find that. Refresh the page and try again.' }, 404);
}

async function photo(request, env, url) {
  const key = decodeURIComponent(url.pathname.slice('/photos/'.length));
  if (!key || key.includes('..')) return new Response('Not found', { status: 404 });
  // ?v=m asks for the smaller copy; photos from before Stage 7a don't have one, so they get the full photo.
  let obj = url.searchParams.get('v') === 'm' ? await env.PHOTOS.get('m/' + key) : null;
  if (!obj) obj = await env.PHOTOS.get(key);
  if (!obj) return new Response('Not found', { status: 404 });
  const h = new Headers();
  obj.writeHttpMetadata(h);
  h.set('cache-control', 'public, max-age=31536000, immutable');
  h.set('etag', obj.httpEtag);
  return new Response(obj.body, { headers: h });
}
