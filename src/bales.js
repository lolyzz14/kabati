// Bales: a seller opens a bale (what it cost, when, what's in it), pieces added after that are linked to it,
// and Kabati shows whether the bale has made its money back.
import { isPro } from './plans.js';
const DAY = 86400000;
const str = (v, n) => String(v == null ? '' : v).trim().slice(0, n);
const num = (v, max) => { const x = Math.round(Number(v)); return x >= 0 && x <= max ? x : 0; };
const parse = (s, d) => { try { return JSON.parse(s); } catch { return d; } };

function baleData(b, old) {
  const o = old || {};
  const pick = (k, f) => (b[k] !== undefined ? f(b[k]) : o[k]);
  return {
    opened: pick('opened', v => (/^\d{4}-\d{2}-\d{2}$/.test(String(v)) ? String(v) : o.opened || new Date().toISOString().slice(0, 10))),
    cost: pick('cost', v => num(v, 10000000)) || 0,
    extra: pick('extra', v => num(v, 10000000)) || 0,
    type: pick('type', v => str(v, 60)) || '',
    grade: pick('grade', v => str(v, 30)) || '',
    supplier: pick('supplier', v => str(v, 60)) || '',
    kg: pick('kg', v => num(v, 10000)) || 0,
    pieces: pick('pieces', v => num(v, 100000)) || 0,
    rejects: pick('rejects', v => num(v, 100000)) || 0,
    closed: pick('closed', v => (v ? 1 : 0)) || 0,
  };
}

// The numbers for one bale, from the pieces linked to it.
export function baleStats(d, items, now) {
  const mine = items.filter(it => it.status !== 'removed');
  const sold = mine.filter(it => it.status === 'sold');
  const left = mine.filter(it => it.status === 'live' || it.status === 'hold');
  const priceOf = it => it.d.soldPrice || it.price;
  const revenue = sold.reduce((a, it) => a + priceOf(it), 0);
  const cost = (d.cost || 0) + (d.extra || 0);
  const avgSale = sold.length ? Math.round(revenue / sold.length) : 0;
  const timed = sold.filter(it => it.d.soldAt);
  const avgDays = timed.length ? Math.round(timed.reduce((a, it) => a + (it.d.soldAt - it.created_at), 0) / timed.length / DAY * 10) / 10 : null;
  const opened = Date.parse(d.opened + 'T00:00:00+03:00') || now;
  const daysOpen = Math.max(1, Math.ceil((now - opened) / DAY));
  const short = Math.max(0, cost - revenue);
  const pace = revenue / daysOpen;
  const count = d.pieces || mine.length + (d.rejects || 0);
  const group = key => {
    const m = {};
    sold.forEach(it => {
      const k = key(it);
      if (k == null || k === '') return;
      const g = (m[k] = m[k] || { k: String(k), n: 0, days: 0, t: 0 });
      g.n++;
      if (it.d.soldAt) { g.days += (it.d.soldAt - it.created_at) / DAY; g.t++; }
    });
    return Object.values(m).sort((a, b) => b.n - a.n).slice(0, 3).map(g => ({ k: g.k, n: g.n, days: g.t ? Math.round(g.days / g.t * 10) / 10 : null }));
  };
  return {
    cost, revenue, profit: revenue - cost,
    back: cost ? Math.round(revenue / cost * 100) : null,
    listed: mine.length, sold: sold.length, left: left.length, rejects: d.rejects || 0, pieces: count,
    sellRate: mine.length ? Math.round(sold.length / mine.length * 100) : 0,
    avgSale, costPerPiece: count ? Math.round(cost / count) : null,
    leftValue: left.reduce((a, it) => a + it.price, 0),
    toBreakEven: short && avgSale ? Math.ceil(short / avgSale) : 0,
    daysOpen, avgDays,
    daysToBack: short && pace > 0 ? Math.ceil(short / pace) : null,
    soldAfterDrop: sold.filter(it => it.d.p0 && priceOf(it) < it.d.p0).length,
    soldOff: sold.filter(it => it.d.soldOff).length,
    bestCats: group(it => it.d.cat),
    bestSizes: group(it => it.d.size),
  };
}

// What a free shop sees: the money-back bar for its current bale.
export const freeStats = st => ({ cost: st.cost, revenue: st.revenue, profit: st.profit, back: st.back, sold: st.sold, listed: st.listed, daysOpen: st.daysOpen, locked: true });

export async function baleRoutes(request, env, url, { currentUser, json, myShop }) {
  const p = url.pathname, m = request.method;
  if (!p.startsWith('/api/bales')) return null;
  const u = await currentUser(request, env);
  if (!u) return json({ error: 'Sign in first.' }, 401);
  const shop = await myShop(env, u);
  if (!shop) return json({ error: 'Open your shop first.' }, 400);
  const sd = parse(shop.data, {});

  const list = async () => {
    const bales = (await env.DB.prepare('SELECT * FROM bales WHERE shop_id = ? ORDER BY created_at DESC').bind(shop.id).all()).results;
    const items = (await env.DB.prepare('SELECT price, status, data, created_at FROM items WHERE shop_id = ?').bind(shop.id).all()).results
      .map(it => ({ ...it, d: parse(it.data, {}) }));
    const now = Date.now();
    const cur = (await env.DB.prepare('SELECT data FROM shops WHERE id = ?').bind(shop.id).first());
    const current = parse(cur.data, {}).curBale || null;
    // Stage 6b: full bale numbers are Pro. Free shops still open bales and link pieces (so the numbers are
    // complete if they move to Pro), but only see the money-back bar for their current bale. Nothing is deleted.
    const pro = await isPro(env, shop.id);
    return json({
      current, pro,
      bales: bales.map(b => {
        const d = parse(b.data, {});
        const st = baleStats(d, items.filter(it => it.d.bale === b.id), now);
        const stats = pro ? st : b.id === current ? freeStats(st) : null;
        return { id: b.id, name: b.name, ...d, stats };
      }),
    });
  };
  const setCurrent = async id => {
    const d = parse((await env.DB.prepare('SELECT data FROM shops WHERE id = ?').bind(shop.id).first()).data, {});
    d.curBale = id;
    await env.DB.prepare('UPDATE shops SET data = ? WHERE id = ?').bind(JSON.stringify(d), shop.id).run();
  };

  if (p === '/api/bales' && m === 'GET') return list();

  if (p === '/api/bales' && m === 'POST') {
    const b = await request.json().catch(() => ({}));
    const n = (await env.DB.prepare('SELECT COUNT(*) AS n FROM bales WHERE shop_id = ?').bind(shop.id).first()).n;
    const name = str(b.name, 40) || 'B-' + String(n + 1).padStart(2, '0');
    const d = baleData(b, null);
    if (!d.cost) return json({ error: 'Add what the bale cost.' }, 400);
    const r = await env.DB.prepare('INSERT INTO bales (shop_id, name, data, created_at) VALUES (?, ?, ?, ?)')
      .bind(shop.id, name, JSON.stringify(d), Date.now()).run();
    await setCurrent(r.meta.last_row_id);
    return list();
  }

  const mB = p.match(/^\/api\/bales\/(\d+)$/);
  if (mB && m === 'PATCH') {
    const id = Number(mB[1]);
    const row = await env.DB.prepare('SELECT * FROM bales WHERE id = ? AND shop_id = ?').bind(id, shop.id).first();
    if (!row) return json({ error: 'That bale isn’t yours.' }, 404);
    const b = await request.json().catch(() => ({}));
    const d = baleData(b, parse(row.data, {}));
    if (!d.cost) return json({ error: 'Add what the bale cost.' }, 400);
    const name = b.name !== undefined ? str(b.name, 40) || row.name : row.name;
    await env.DB.prepare('UPDATE bales SET name = ?, data = ? WHERE id = ?').bind(name, JSON.stringify(d), id).run();
    if (b.current === true) await setCurrent(id);
    if (b.current === false || (d.closed && sd.curBale === id)) await setCurrent(null);
    return list();
  }
  return json({ error: 'We couldn’t find that. Refresh the page and try again.' }, 404);
}
