// Stage 7b – First shops (the pilot).
// - Pilot invites: while "sellers need an invite" is on, a new shop can only be opened by someone Kabati invited.
// - Join the pilot: people leave their Gmail (before they can sign in), so the admin can add them to Google's test users.
//   Once Google sign-in is published, nobody needs adding; the page then only ties a seller to their invite.
// - Admin → Pilot: one row per shop (which step it's on, pieces, orders, last active, errors), invites, Gmails, feedback, settings.
// - Send feedback: saved for the admin with the screen and a short phone label.
// - 7pm summary: one phone notification to the admin with what needs doing.
import { sellerWeekly } from './seller.js';
import { giftPro, standing, today } from './plans.js';
import { pushTo } from './push.js';
import { usageNow, usageWarning } from './usage.js';
import { phoneLabel } from './errors.js';

const DEFAULTS = { gate: true, listMode: true, notice: true, waGroup: '', proUntil: '' };
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const parse = (t, d) => { try { return JSON.parse(t); } catch { return d; } };
const DAY = 864e5;
function cleanEmail(e) {
  e = String(e || '').trim().toLowerCase();
  return /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e) && e.length <= 200 ? e : '';
}
function newCode() {
  const A = 'abcdefghjkmnpqrstuvwxyz23456789', r = crypto.getRandomValues(new Uint8Array(8));
  return Array.from(r, x => A[x % A.length]).join('');
}
async function ipKey(request) {
  const ip = request.headers.get('cf-connecting-ip') || '';
  if (!ip) return '';
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode('kb-pilot:' + ip));
  return [...new Uint8Array(d)].slice(0, 8).map(b => b.toString(16).padStart(2, '0')).join('');
}

export async function pilotSettings(env) {
  const row = await env.DB.prepare("SELECT value FROM config WHERE key = 'pilot'").first();
  return Object.assign({}, DEFAULTS, row ? parse(row.value, {}) : {});
}
async function openInvite(env, email) {
  return env.DB.prepare('SELECT * FROM pilot_invites WHERE email = ? AND revoked = 0 AND shop_id IS NULL').bind(email).first();
}

// What the app needs to know (added to /api/me).
export async function pilotMe(env, u, admin) {
  const P = await pilotSettings(env);
  return {
    notice: !!P.notice,
    listMode: !!P.listMode,
    gate: !!P.gate,
    waGroup: u ? P.waGroup || '' : '',
    canOpen: !P.gate || !!admin || !!(u && await openInvite(env, u.email)),
  };
}

// Can this person open a new shop? (Existing shops are never affected.)
export async function pilotCanOpen(env, u, admin) {
  const P = await pilotSettings(env);
  return !P.gate || !!admin || !!(await openInvite(env, u.email));
}

// A shop was just opened: mark the invite used, and gift Pro if the pilot setting says so.
export async function pilotShopOpened(env, u, shop, wait) {
  const inv = await openInvite(env, u.email);
  if (!inv) return;
  await env.DB.prepare('UPDATE pilot_invites SET shop_id = ?, used_at = ? WHERE code = ?').bind(shop.id, Date.now(), inv.code).run();
  const P = await pilotSettings(env);
  if (P.proUntil && P.proUntil > today()) await giftPro(env, [shop], P.proUntil, 'Pilot shop', wait);
}

async function adminIds(env) {
  const list = String(env.ADMIN_EMAILS || '').toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
  if (!list.length) return [];
  return (await env.DB.prepare(`SELECT id FROM users WHERE email IN (${list.map(() => '?').join(',')})`).bind(...list).all()).results.map(r => r.id);
}

// Where a shop is in getting ready to sell. who: 'kabati' (your turn), 'seller' (waiting on them) or '' (selling).
function shopStep(shop, live, anyItems) {
  const d = parse(shop.data, {});
  const pay = d.pay || {}, pc = d.payCheck || {};
  if (!pay.num) return { k: 'pay', who: 'seller', t: 'Add payment details' };
  if (pc.state === 'pending') return { k: 'name', who: 'kabati', t: 'Your turn: check the payment name', since: pc.at };
  if (pc.state === 'fix') return { k: 'fix', who: 'seller', t: 'Confirm the payment name Kabati found', since: pc.at };
  if (!anyItems) return { k: 'pieces', who: 'seller', t: 'Add first pieces' };
  if (!live) return { k: 'empty', who: 'seller', t: 'No pieces live' };
  return { k: 'selling', who: '', t: 'Selling' };
}

async function shopRows(env) {
  const shops = (await env.DB.prepare(`SELECT s.*, u.email, u.seen_at FROM shops s LEFT JOIN users u ON u.id = s.owner_id
    WHERE json_extract(s.data, '$.deleted') IS NULL ORDER BY s.created_at DESC LIMIT 300`).all()).results;
  if (!shops.length) return [];
  const since = Date.now() - 7 * DAY;
  const [items, orders, errs, subs, pros, invs] = await Promise.all([
    env.DB.prepare("SELECT shop_id, SUM(status IN ('live','hold')) AS live, SUM(status != 'removed') AS n FROM items GROUP BY shop_id").all(),
    env.DB.prepare("SELECT shop_id, COUNT(*) AS n, SUM(status = 'done') AS done, MAX(created_at) AS last FROM orders GROUP BY shop_id").all(),
    env.DB.prepare('SELECT user_id, SUM(n) AS n FROM errors WHERE last_at > ? AND user_id IS NOT NULL GROUP BY user_id').bind(since).all(),
    env.DB.prepare('SELECT DISTINCT user_id FROM push_subs').all(),
    env.DB.prepare("SELECT * FROM pro_periods WHERE status IN ('ok','pending') ORDER BY start, id").all(),
    env.DB.prepare('SELECT code, name, shop_id FROM pilot_invites WHERE shop_id IS NOT NULL').all(),
  ]);
  const by = (rows, k) => { const o = {}; rows.results.forEach(r => { o[r[k]] = r; }); return o; };
  const I = by(items, 'shop_id'), O = by(orders, 'shop_id'), E = by(errs, 'user_id'), V = by(invs, 'shop_id');
  const push = new Set(subs.results.map(r => r.user_id));
  const P = {};
  pros.results.forEach(p => { (P[p.shop_id] = P[p.shop_id] || []).push(p); });
  const t = today();
  return shops.map(s => {
    const it = I[s.id] || {}, o = O[s.id] || {}, d = parse(s.data, {});
    const step = shopStep(s, it.live || 0, it.n || 0);
    return {
      id: s.id, key: s.handle, name: s.name || s.handle, email: s.email || '', wa: d.wa || '',
      opened: s.created_at, seen: s.seen_at || null,
      step, ig: d.igState === 'ready' ? 'check' : d.igState === 'ok' ? 'ok' : '',
      live: it.live || 0, orders: o.n || 0, done: o.done || 0, lastOrder: o.last || null,
      errors: (E[s.owner_id] || {}).n || 0, alerts: push.has(s.owner_id),
      pro: standing(P[s.id] || [], t).pro, invite: V[s.id] ? V[s.id].name : '',
    };
  }).sort((a, b) => {
    const rank = r => r.step.who === 'kabati' ? 0 : r.step.who === 'seller' ? 1 : 2;
    return rank(a) - rank(b) || (a.step.who ? a.opened - b.opened : (b.seen || 0) - (a.seen || 0));
  });
}

// The 7pm summary for the admin. Saved (shown at the top of Admin → Pilot) and sent to the admin's phone if there's anything in it.
export async function pilotSummary(env) {
  const P = await pilotSettings(env);
  const since = Date.now() - DAY;
  const q = (sql, ...b) => env.DB.prepare(sql).bind(...b).first().then(r => (r && r.n) || 0);
  const [gmails, names, igs, fb, errKinds, errTimes, newShops, newOrders, doneOrders] = await Promise.all([
    P.listMode ? q('SELECT COUNT(*) AS n FROM pilot_people WHERE added_at IS NULL') : 0,
    q("SELECT COUNT(*) AS n FROM shops WHERE json_extract(data, '$.payCheck.state') = 'pending'"),
    q("SELECT COUNT(*) AS n FROM shops WHERE json_extract(data, '$.igState') = 'ready'"),
    q('SELECT COUNT(*) AS n FROM feedback WHERE done = 0'),
    q('SELECT COUNT(*) AS n FROM errors WHERE first_at > ?', since),
    q('SELECT COALESCE(SUM(n), 0) AS n FROM errors WHERE last_at > ?', since),
    q('SELECT COUNT(*) AS n FROM shops WHERE created_at > ?', since),
    q('SELECT COUNT(*) AS n FROM orders WHERE created_at > ?', since),
    q("SELECT COUNT(*) AS n FROM orders WHERE status = 'done' AND updated_at > ?", since),
  ]);
  const stuck = (await shopRows(env)).filter(r => r.step.who === 'seller' && Date.now() - r.opened > 2 * DAY).length;
  const pl = (n, one, many) => n + ' ' + (n === 1 ? one : many);
  const todo = [
    gmails && pl(gmails, 'Gmail to add', 'Gmails to add'),
    names && pl(names, 'name check', 'name checks'),
    igs && pl(igs, 'Instagram bio to check', 'Instagram bios to check'),
    fb && pl(fb, 'feedback to read', 'feedback to read'),
    errKinds && pl(errKinds, 'new error', 'new errors'),
  ].filter(Boolean);
  const day = [
    pl(newShops, 'new shop', 'new shops'),
    pl(newOrders, 'order', 'orders'),
    doneOrders && pl(doneOrders, 'delivered', 'delivered'),
    stuck && pl(stuck, 'seller stuck 2+ days', 'sellers stuck 2+ days'),
  ].filter(Boolean);
  // Stage 7c: Free plan limits at 70% or more (Cloudflare's own figures for the last full day).
  const usage = await usageNow(env).catch(() => null);
  const warn = usageWarning(usage);
  const text = 'Today: ' + day.join(', ') + '.' + (todo.length ? ' To do: ' + todo.join(', ') + '.' : ' Nothing to do.') + (warn ? ' ' + warn : '');
  const out = { at: Date.now(), text, counts: { gmails, names, igs, fb, errKinds, errTimes, newShops, newOrders, doneOrders, stuck } };
  await env.DB.prepare("INSERT OR REPLACE INTO config (key, value) VALUES ('pilot_summary', ?)").bind(JSON.stringify(out)).run();
  if (todo.length || newShops || newOrders || stuck || warn) {
    for (const id of await adminIds(env)) await pushTo(env, id, { title: 'Kabati pilot · today', body: text, url: '/?admin=pilot', tag: 'pilot-summary' });
  }
  return out;
}

export async function pilotRoutes(request, env, url, { currentUser, json, wait, isAdmin }) {
  const p = url.pathname, m = request.method;
  if (!p.startsWith('/api/pilot') && !p.startsWith('/api/admin/pilot') && p !== '/api/feedback') return null;

  // An invite link opened: who it's for (so the page can greet them).
  if (p === '/api/pilot/invite' && m === 'GET') {
    const inv = await env.DB.prepare('SELECT * FROM pilot_invites WHERE code = ?').bind(str(url.searchParams.get('code'), 20).toLowerCase()).first();
    if (!inv || inv.revoked) return json({ error: 'This invite link isn’t working. Ask Kabati for a new one.' }, 404);
    if (inv.shop_id) return json({ error: 'This invite has already been used to open a shop.', used: true }, 409);
    const P = await pilotSettings(env);
    return json({ name: inv.name, listMode: !!P.listMode });
  }

  // Join the pilot (works before sign-in). With a code: a seller Kabati invited. Without: a buyer.
  if (p === '/api/pilot/join' && m === 'POST') {
    const b = await request.json().catch(() => ({}));
    const email = cleanEmail(b.email), name = str(b.name, 60);
    if (!email) return json({ error: 'That email doesn’t look right.' }, 400);
    const ip = await ipKey(request), now = Date.now();
    if (ip) {
      const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM pilot_people WHERE ip = ? AND created_at > ?').bind(ip, now - DAY).first();
      if (n.n >= 10) return json({ error: 'Too many from this phone today. Try again tomorrow.' }, 429);
    }
    const waiting = await env.DB.prepare('SELECT COUNT(*) AS n FROM pilot_people WHERE added_at IS NULL').first();
    if (waiting.n >= 1000) return json({ error: 'The pilot list is full for now. Please try again later.' }, 503);
    let code = null;
    if (b.code) {
      const inv = await env.DB.prepare('SELECT * FROM pilot_invites WHERE code = ?').bind(str(b.code, 20).toLowerCase()).first();
      if (!inv || inv.revoked) return json({ error: 'This invite link isn’t working. Ask Kabati for a new one.' }, 404);
      if (inv.shop_id) return json({ error: 'This invite has already been used to open a shop.' }, 409);
      code = inv.code;
      await env.DB.prepare('UPDATE pilot_invites SET email = ? WHERE code = ?').bind(email, code).run();
    }
    const shop = /^[a-z0-9_]{2,40}$/.test(b.shop || '') ? b.shop : null;
    // Someone who has signed in before is already allowed in by Google.
    const known = await env.DB.prepare('SELECT id FROM users WHERE email = ?').bind(email).first();
    await env.DB.prepare(`INSERT INTO pilot_people (email, name, role, invite, via_shop, ip, added_at, created_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      ON CONFLICT (email) DO UPDATE SET name = COALESCE(excluded.name, name), role = CASE WHEN excluded.role = 'seller' THEN 'seller' ELSE role END,
      invite = COALESCE(excluded.invite, invite), via_shop = COALESCE(via_shop, excluded.via_shop), added_at = COALESCE(added_at, excluded.added_at)`)
      .bind(email, name || null, code ? 'seller' : 'buyer', code, shop, ip || null, known ? now : null, now).run();
    const row = await env.DB.prepare('SELECT added_at FROM pilot_people WHERE email = ?').bind(email).first();
    const P = await pilotSettings(env);
    return json({ ok: true, email, listMode: !!P.listMode, added: !!(row && row.added_at) });
  }

  // A signed-in person opens an invite link: the invite is tied to the Gmail they signed in with.
  if (p === '/api/pilot/claim' && m === 'POST') {
    const u = await currentUser(request, env);
    if (!u) return json({ error: 'Sign in first.' }, 401);
    const b = await request.json().catch(() => ({}));
    const inv = await env.DB.prepare('SELECT * FROM pilot_invites WHERE code = ?').bind(str(b.code, 20).toLowerCase()).first();
    if (!inv || inv.revoked) return json({ error: 'That invite code isn’t working. Check it, or ask Kabati for a new one.' }, 404);
    if (inv.shop_id) {
      const mine = await env.DB.prepare('SELECT id FROM shops WHERE id = ? AND owner_id = ?').bind(inv.shop_id, u.id).first();
      return mine ? json({ ok: true, already: true }) : json({ error: 'This invite has already been used to open a shop.' }, 409);
    }
    await env.DB.prepare('UPDATE pilot_invites SET email = ? WHERE code = ?').bind(u.email, inv.code).run();
    await env.DB.prepare(`INSERT INTO pilot_people (email, name, role, invite, added_at, created_at) VALUES (?, ?, 'seller', ?, ?, ?)
      ON CONFLICT (email) DO UPDATE SET role = 'seller', invite = excluded.invite, added_at = COALESCE(added_at, excluded.added_at)`)
      .bind(u.email, u.name || inv.name, inv.code, Date.now(), Date.now()).run();
    return json({ ok: true });
  }

  // Send feedback (signed in, or with an email). Saved with the screen and a short phone label.
  if (p === '/api/feedback' && m === 'POST') {
    const u = await currentUser(request, env).catch(() => null);
    const b = await request.json().catch(() => ({}));
    const text = str(b.text, 2000);
    if (text.length < 3) return json({ error: 'Type your feedback first.' }, 400);
    const email = u ? u.email : cleanEmail(b.email);
    const recent = await env.DB.prepare('SELECT COUNT(*) AS n FROM feedback WHERE email = ? AND created_at > ?').bind(email || '-', Date.now() - DAY).first();
    if (recent.n >= 20) return json({ error: 'You’ve sent a lot today. Thank you! We’ll read those first.' }, 429);
    await env.DB.prepare('INSERT INTO feedback (user_id, email, text, where_, phone, created_at) VALUES (?, ?, ?, ?, ?, ?)')
      .bind(u ? u.id : null, email || null, text, str(b.where, 160), phoneLabel(request.headers.get('user-agent')), Date.now()).run();
    return json({ ok: true });
  }

  // ---- Admin → Pilot
  if (p === '/api/admin/pilot') {
    const u = await currentUser(request, env);
    if (!isAdmin(u)) return json({ error: 'Only Kabati staff can do this.' }, 403);
    if (m === 'GET') {
      const [settings, shops, invites, people, fb, sum, added, use] = await Promise.all([
        pilotSettings(env),
        shopRows(env),
        env.DB.prepare('SELECT i.*, s.handle FROM pilot_invites i LEFT JOIN shops s ON s.id = i.shop_id ORDER BY i.created_at DESC LIMIT 300').all(),
        env.DB.prepare('SELECT email, name, role, invite, via_shop, added_at, created_at FROM pilot_people WHERE added_at IS NULL ORDER BY created_at LIMIT 500').all(),
        env.DB.prepare('SELECT * FROM feedback WHERE done = 0 ORDER BY created_at DESC LIMIT 200').all(),
        env.DB.prepare("SELECT value FROM config WHERE key = 'pilot_summary'").first(),
        env.DB.prepare('SELECT COUNT(*) AS n FROM pilot_people WHERE added_at IS NOT NULL').first(),
        env.DB.prepare("SELECT value FROM config WHERE key = 'usage'").first(),
      ]);
      return json({
        settings, shops,
        invites: invites.results.map(r => ({ code: r.code, name: r.name, note: r.note || '', email: r.email || '', shop: r.handle || '', revoked: !!r.revoked, at: r.created_at })),
        people: people.results, added: added.n,
        feedback: fb.results.map(r => ({ id: r.id, email: r.email || '', text: r.text, where: r.where_ || '', phone: r.phone || '', at: r.created_at })),
        summary: sum ? parse(sum.value, null) : null,
        usage: use ? parse(use.value, null) : null,
      });
    }
    if (m === 'POST') {
      const b = await request.json().catch(() => ({}));
      if (b.do === 'settings') {
        const cur = await pilotSettings(env), s = b.settings || {};
        const wg = str(s.waGroup, 200);
        if (wg && !/^https:\/\/chat\.whatsapp\.com\/[A-Za-z0-9]{10,40}$/.test(wg)) return json({ error: 'Paste the group’s invite link, like https://chat.whatsapp.com/AbC123…' }, 400);
        const pu = str(s.proUntil, 10);
        if (pu && (!/^\d{4}-\d{2}-\d{2}$/.test(pu) || pu <= today())) return json({ error: 'Pick a Pro end date after today, or leave it empty.' }, 400);
        const next = {
          gate: s.gate !== undefined ? !!s.gate : cur.gate,
          listMode: s.listMode !== undefined ? !!s.listMode : cur.listMode,
          notice: s.notice !== undefined ? !!s.notice : cur.notice,
          waGroup: s.waGroup !== undefined ? wg : cur.waGroup,
          proUntil: s.proUntil !== undefined ? pu : cur.proUntil,
        };
        await env.DB.prepare("INSERT OR REPLACE INTO config (key, value) VALUES ('pilot', ?)").bind(JSON.stringify(next)).run();
        return json({ settings: next });
      }
      if (b.do === 'invite') {
        const name = str(b.name, 60);
        if (!name) return json({ error: 'Add the seller’s name.' }, 400);
        let code = newCode();
        while (await env.DB.prepare('SELECT code FROM pilot_invites WHERE code = ?').bind(code).first()) code = newCode();
        await env.DB.prepare('INSERT INTO pilot_invites (code, name, note, created_at) VALUES (?, ?, ?, ?)').bind(code, name, str(b.note, 120) || null, Date.now()).run();
        return json({ code, name });
      }
      if (b.do === 'revoke') {
        await env.DB.prepare('UPDATE pilot_invites SET revoked = 1 WHERE code = ? AND shop_id IS NULL').bind(str(b.code, 20)).run();
        return json({ ok: true });
      }
      if (b.do === 'added') {
        const list = (Array.isArray(b.emails) ? b.emails : []).map(cleanEmail).filter(Boolean).slice(0, 500);
        if (list.length) await env.DB.prepare(`UPDATE pilot_people SET added_at = ? WHERE added_at IS NULL AND email IN (${list.map(() => '?').join(',')})`).bind(Date.now(), ...list).run();
        return json({ ok: true, n: list.length });
      }
      if (b.do === 'remove') {
        await env.DB.prepare('DELETE FROM pilot_people WHERE email = ?').bind(cleanEmail(b.email)).run();
        return json({ ok: true });
      }
      if (b.do === 'fbDone') {
        await env.DB.prepare('UPDATE feedback SET done = 1 WHERE id = ?').bind(Number(b.id) || 0).run();
        return json({ ok: true });
      }
      // Gift Pro to every shop opened with a pilot invite that isn't on Pro now.
      if (b.do === 'giftPilot') {
        const until = str(b.until, 10);
        if (!/^\d{4}-\d{2}-\d{2}$/.test(until) || until <= today()) return json({ error: 'Pick an end date after today.' }, 400);
        const rows = (await shopRows(env)).filter(r => r.invite && !r.pro);
        if (!rows.length) return json({ ok: true, n: 0 });
        const shops = (await env.DB.prepare(`SELECT id, handle, owner_id FROM shops WHERE id IN (${rows.map(() => '?').join(',')})`).bind(...rows.map(r => r.id)).all()).results;
        await giftPro(env, shops, until, 'Pilot shop', wait);
        return json({ ok: true, n: shops.length });
      }
      if (b.do === 'summary') return json({ summary: await pilotSummary(env) });
      if (b.do === 'weekly') return json({ sent: await sellerWeekly(env) });
      if (b.do === 'usage') return json({ usage: await usageNow(env) });
      return json({ error: 'That didn’t work. Refresh the page and try again.' }, 400);
    }
  }
  return null;
}
