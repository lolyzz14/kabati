// Stage 8b (11A): a buyer shares the saved list of someone they shop for. The link (/l/<code>) and a 4-digit PIN
// open a small page (public/list.html) where that person taps ♥ or ✕ on each piece. No account needed.
// The buyer sees the picks on that person's Saved list, and gets one alert a day when new picks come in.
import { note, pidOk } from './buyers.js';

const DAY = 86400000;
const ID_BASE = 100000;
const LOCK_TRIES = 5, LOCK_MS = 3600000;
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };
const newCode = () => { const a = 'abcdefghjkmnpqrstuvwxyz23456789'; const b = crypto.getRandomValues(new Uint8Array(10)); return [...b].map(x => a[x % a.length]).join(''); };
const pinOf = v => String(v == null ? '' : v).replace(/\D/g, '');

async function prefsOf(env, userId) {
  const r = await env.DB.prepare('SELECT data FROM buyer_prefs WHERE user_id = ?').bind(userId).first();
  return r ? parse(r.data, {}) : {};
}

function shareOut(r) {
  if (!r) return { on: false };
  return { on: !!r.on_, code: r.code, pin: r.pin, opens: r.opens, picks: parse(r.picks, {}) };
}

export async function shareRoutes(request, env, url, { currentUser, json, wait }) {
  const p = url.pathname, m = request.method;
  if (!p.startsWith('/api/share') && !p.startsWith('/api/l/')) return null;
  const body = m === 'GET' ? {} : await request.json().catch(() => ({}));
  const now = Date.now();

  // ---- The page the person opens (no sign-in)
  const mL = p.match(/^\/api\/l\/([a-z0-9]{10})(\/pick)?$/);
  if (mL && m === 'POST') {
    const r = await env.DB.prepare('SELECT * FROM share_lists WHERE code = ?').bind(mL[1]).first();
    if (!r || !r.on_) return json({ error: 'This list isn’t shared any more. Ask for a new link.' }, 404);
    if (r.locked_until > now) return json({ error: 'Too many wrong PINs. Try again in an hour.', locked: true }, 429);
    if (pinOf(body.pin) !== r.pin) {
      const tries = r.tries + 1;
      await env.DB.prepare('UPDATE share_lists SET tries = ?, locked_until = ? WHERE code = ?').bind(tries >= LOCK_TRIES ? 0 : tries, tries >= LOCK_TRIES ? now + LOCK_MS : 0, r.code).run();
      return json(tries >= LOCK_TRIES ? { error: 'Too many wrong PINs. Try again in an hour.', locked: true } : { error: `That PIN isn’t right. ${LOCK_TRIES - tries} ${LOCK_TRIES - tries === 1 ? 'try' : 'tries'} left.`, left: LOCK_TRIES - tries }, tries >= LOCK_TRIES ? 429 : 403);
    }
    const picks = parse(r.picks, {});
    if (mL[2]) {
      const id = Number(body.id);
      const saved = await env.DB.prepare("SELECT item_id FROM reacts WHERE user_id = ? AND pid = ? AND item_id = ? AND kind = 'want'").bind(r.user_id, r.pid, id - ID_BASE).first();
      if (!saved) return json({ error: 'That piece isn’t on this list any more.' }, 404);
      const v = ['yes', 'no'].includes(body.v) ? body.v : '';
      const wasNew = v === 'yes' && picks[id] !== 'yes';
      if (v) picks[id] = v; else delete picks[id];
      await env.DB.prepare('UPDATE share_lists SET picks = ?, tries = 0, updated_at = ? WHERE code = ?').bind(JSON.stringify(picks), now, r.code).run();
      if (wasNew) {
        // One alert a day per list: count up instead of adding more.
        const open = await env.DB.prepare("SELECT id, data FROM notes WHERE user_id = ? AND type = 'share' AND pid = ? AND seen = 0 AND created_at > ?").bind(r.user_id, r.pid, now - DAY).first();
        if (open) {
          const d = parse(open.data, {}); d.n = (d.n || 1) + 1;
          await env.DB.prepare('UPDATE notes SET text = ?, data = ? WHERE id = ?').bind(`${r.pid} picked ${d.n} pieces on their list. See Saved.`, JSON.stringify(d), open.id).run();
        } else {
          const job = note(env, r.user_id, { type: 'share', pid: r.pid, item: id, text: `${r.pid} picked a piece on their list. See Saved.`, data: { n: 1 } });
          if (wait) wait(job); else await job;
        }
      }
      return json({ ok: true, picks });
    }
    // Opening the list: the pieces saved (♥) for this person, newest first.
    await env.DB.prepare('UPDATE share_lists SET opens = opens + 1, tries = 0 WHERE code = ?').bind(r.code).run();
    const rows = (await env.DB.prepare(`SELECT i.rowid AS rid, i.name, i.price, i.data, i.photos, i.status, s.handle, s.name AS shop_name
      FROM reacts x JOIN items i ON i.rowid = x.item_id JOIN shops s ON s.id = i.shop_id
      WHERE x.user_id = ? AND x.pid = ? AND x.kind = 'want' ORDER BY x.created_at DESC LIMIT 60`).bind(r.user_id, r.pid).all()).results;
    const pieces = rows.map(x => {
      const d = parse(x.data, {}), ph = parse(x.photos, []);
      return { id: ID_BASE + x.rid, name: x.name, price: x.price, size: d.type === 'shoes' && d.size ? 'EU ' + d.size : d.size == null ? '' : String(d.size), photo: ph[0] || '', tone: d.tone || '#D8CDBE', shop: x.shop_name || '@' + x.handle, sold: x.status === 'sold' };
    });
    return json({ name: r.pid, pieces, picks });
  }

  // ---- The buyer's side
  const u = await currentUser(request, env);
  if (!u) return json({ error: 'Sign in first.' }, 401);
  const pid = str(m === 'GET' ? url.searchParams.get('pid') : body.pid, 30);
  if (!pid) return json({ error: 'Choose who the list is for.' }, 400);
  const row = await env.DB.prepare('SELECT * FROM share_lists WHERE user_id = ? AND pid = ?').bind(u.id, pid).first();

  if (p === '/api/share' && m === 'GET') return json(shareOut(row));

  if (p === '/api/share' && m === 'POST') {
    if (!pidOk(await prefsOf(env, u.id), pid)) return json({ error: 'Add this person first.' }, 400);
    const pin = pinOf(body.pin);
    if (pin.length !== 4) return json({ error: 'Type 4 digits.' }, 400);
    if (row) {
      // A new PIN: the old one stops working. Turning a link back on keeps the same link and picks.
      await env.DB.prepare('UPDATE share_lists SET pin = ?, on_ = 1, tries = 0, locked_until = 0, updated_at = ? WHERE code = ?').bind(pin, now, row.code).run();
    } else {
      await env.DB.prepare('INSERT INTO share_lists (code, user_id, pid, pin, on_, opens, tries, locked_until, picks, created_at, updated_at) VALUES (?, ?, ?, ?, 1, 0, 0, 0, ?, ?, ?)').bind(newCode(), u.id, pid, pin, '{}', now, now).run();
    }
    return json(shareOut(await env.DB.prepare('SELECT * FROM share_lists WHERE user_id = ? AND pid = ?').bind(u.id, pid).first()));
  }

  if (p === '/api/share/off' && m === 'POST') {
    if (row) await env.DB.prepare('UPDATE share_lists SET on_ = 0, updated_at = ? WHERE code = ?').bind(now, row.code).run();
    return json({ ok: true });
  }
  return null;
}
