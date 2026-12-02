// Stage 7a: an error log Kabati's admin can read (Admin → Errors).
// Server errors, cron errors and errors on people's phones go into one small table.
// The same error is counted on one row (not one row per time), so the table stays small at scale.
// Rows older than 30 days are removed by the 7am/7pm cron.

const KEEP_DAYS = 30;
const MAX_ROWS_PER_DAY = 500; // new kinds of error per day; repeats only add to the count

async function sig(text) {
  const d = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text));
  return [...new Uint8Array(d)].slice(0, 12).map(b => b.toString(16).padStart(2, '0')).join('');
}
const cut = (v, n) => String(v == null ? '' : v).slice(0, n);

// Short phone/browser label, e.g. "iPhone · Safari 18" or "Android 14 · Chrome 131". No full user-agent is kept.
export function phoneLabel(ua) {
  ua = String(ua || '');
  const os = /iPhone|iPad/.test(ua) ? (ua.match(/iPhone|iPad/)[0])
    : /Android ([\d.]+)/.test(ua) ? 'Android ' + ua.match(/Android ([\d.]+)/)[1].split('.')[0]
    : /Windows/.test(ua) ? 'Windows' : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'Other';
  const br = /SamsungBrowser\/(\d+)/.test(ua) ? 'Samsung ' + ua.match(/SamsungBrowser\/(\d+)/)[1]
    : /OPR\/(\d+)|Opera/.test(ua) ? 'Opera'
    : /Edg\/(\d+)/.test(ua) ? 'Edge ' + ua.match(/Edg\/(\d+)/)[1]
    : /CriOS\/(\d+)/.test(ua) ? 'Chrome ' + ua.match(/CriOS\/(\d+)/)[1]
    : /Chrome\/(\d+)/.test(ua) ? 'Chrome ' + ua.match(/Chrome\/(\d+)/)[1]
    : /Firefox\/(\d+)/.test(ua) ? 'Firefox ' + ua.match(/Firefox\/(\d+)/)[1]
    : /Version\/(\d+).*Safari/.test(ua) ? 'Safari ' + ua.match(/Version\/(\d+)/)[1]
    : /Safari/.test(ua) ? 'Safari' : 'Other';
  return os + ' · ' + br;
}

// kind: 'server' | 'cron' | 'phone'. Never throws.
export async function logError(env, { kind, where, msg, detail, userId, phone }) {
  try {
    const now = Date.now();
    where = cut(where, 120); msg = cut(msg || 'Unknown error', 300); detail = cut(detail, 1500);
    const firstLine = String(detail).split('\n').find(l => /at |@/.test(l)) || '';
    const key = await sig(kind + '|' + where.replace(/\d+/g, '#') + '|' + msg.replace(/\d+/g, '#') + '|' + firstLine.replace(/:\d+:\d+/g, ''));
    const hit = await env.DB.prepare('UPDATE errors SET n = n + 1, last_at = ?, user_id = COALESCE(?, user_id), phone = COALESCE(?, phone), detail = ? WHERE sig = ?')
      .bind(now, userId || null, phone || null, detail, key).run();
    if (hit.meta && hit.meta.changes) return;
    const today = await env.DB.prepare('SELECT COUNT(*) AS n FROM errors WHERE first_at > ?').bind(now - 864e5).first();
    if (today && today.n >= MAX_ROWS_PER_DAY) return;
    await env.DB.prepare('INSERT OR IGNORE INTO errors (sig, kind, where_, msg, detail, user_id, phone, n, first_at, last_at) VALUES (?, ?, ?, ?, ?, ?, ?, 1, ?, ?)')
      .bind(key, kind, where, msg, detail, userId || null, phone || null, now, now).run();
  } catch (e) { console.error('logError failed', e && e.message); }
}

export async function sweepErrors(env) {
  await env.DB.prepare('DELETE FROM errors WHERE last_at < ?').bind(Date.now() - KEEP_DAYS * 864e5).run();
}

export async function errorRoutes(request, env, url, { currentUser, json, isAdmin, wait }) {
  const p = url.pathname, m = request.method;

  // A phone reports an error from the app. Works signed in or not. At most 4 KB.
  if (p === '/api/errors' && m === 'POST') {
    const len = Number(request.headers.get('content-length') || 0);
    if (len > 4096) return json({ ok: true });
    const b = await request.json().catch(() => ({}));
    const u = await currentUser(request, env).catch(() => null);
    const task = logError(env, {
      kind: 'phone',
      where: cut(b.where, 120),
      msg: cut(b.msg, 300),
      detail: cut(b.stack, 1500),
      userId: u ? u.id : null,
      phone: phoneLabel(request.headers.get('user-agent')),
    });
    if (wait) wait(task); else await task;
    return json({ ok: true });
  }

  if (p === '/api/admin/errors') {
    const u = await currentUser(request, env);
    if (!isAdmin(u)) return json({ error: 'Only Kabati staff can do this.' }, 403);
    if (m === 'GET') {
      const rows = (await env.DB.prepare('SELECT e.*, u.email FROM errors e LEFT JOIN users u ON u.id = e.user_id ORDER BY e.last_at DESC LIMIT 200').all()).results;
      return json({
        list: rows.map(r => ({ sig: r.sig, kind: r.kind, where: r.where_, msg: r.msg, detail: r.detail, email: r.email || '', phone: r.phone || '', n: r.n, first: r.first_at, last: r.last_at })),
        keepDays: KEEP_DAYS,
      });
    }
    if (m === 'POST') {
      const b = await request.json().catch(() => ({}));
      if (b.all) await env.DB.prepare('DELETE FROM errors').run();
      else if (b.sig) await env.DB.prepare('DELETE FROM errors WHERE sig = ?').bind(cut(b.sig, 40)).run();
      return json({ ok: true });
    }
  }
  return null;
}
