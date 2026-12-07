// Stage 7d: the weekly seller round-up. Sunday 7pm Nairobi (the 7pm cron), in the app's alerts and as a push.
// Pieces added, sold and money paid to the shop in the last 7 days, plus what's waiting.
// Shops with nothing to say are skipped, so nobody gets an empty push.
import { note } from './buyers.js';
import { pushLater } from './push.js';

const DAY = 86400000;
const fmt = n => Math.round(n).toLocaleString('en-US');
const pl = (n, one, many) => n + ' ' + (n === 1 ? one : many);

// Sunday in Nairobi at 7pm is still Sunday in UTC (16:00).
export const isWeeklyRun = (cron, now = Date.now()) => cron === '0 16 * * *' && new Date(now).getUTCDay() === 0;

export function weeklyText(w) {
  const did = [
    w.added && pl(w.added, 'piece added', 'pieces added'),
    w.sold && pl(w.sold, 'sold', 'sold'),
    w.money && 'KSh ' + fmt(w.money) + ' paid to you',
  ].filter(Boolean);
  const wait = [
    w.send && pl(w.send, 'order to send', 'orders to send'),
    w.confirm && pl(w.confirm, 'order to confirm', 'orders to confirm'),
  ].filter(Boolean);
  if (!did.length && !wait.length) return '';
  // 16C: pieces with no style yet (Stock → Sort my stock, or “+ Add style”).
  const sort = w.unsorted ? ' ' + pl(w.unsorted, 'live piece has', 'live pieces have') + ' no style yet: add one in Stock so buyers looking for it find you.' : '';
  return 'Your week on Kabati: ' + (did.length ? did.join(', ') + '.' : 'a quiet week.') + (wait.length ? ' Waiting: ' + wait.join(', ') + '.' : '') + sort;
}

// Numbers for every shop with an owner, in 5 grouped queries (not per shop).
export async function weeklyNumbers(env, now = Date.now()) {
  const since = now - 7 * DAY;
  const all = (sql, ...b) => env.DB.prepare(sql).bind(...b).all().then(r => r.results);
  const [shops, added, sold, money, send, confirm, unsorted] = await Promise.all([
    all('SELECT s.id, s.owner_id FROM shops s JOIN users u ON u.id = s.owner_id'),
    all("SELECT shop_id, COUNT(*) AS n FROM items WHERE created_at > ? AND status != 'removed' GROUP BY shop_id", since),
    all("SELECT shop_id, COUNT(*) AS n FROM items WHERE status = 'sold' AND json_extract(data, '$.soldAt') > ? GROUP BY shop_id", since),
    all(`SELECT shop_id, SUM(MAX(0, COALESCE(json_extract(data, '$.total'), 0)
           - CASE WHEN COALESCE(json_extract(data, '$.podDue'), 0) > 0 AND COALESCE(json_extract(data, '$.podPaid'), 0) = 0 THEN json_extract(data, '$.podDue') ELSE 0 END)) AS n
         FROM orders WHERE created_at > ? GROUP BY shop_id`, since),
    all("SELECT shop_id, COUNT(*) AS n FROM orders WHERE status IN ('paid', 'packing') GROUP BY shop_id"),
    all("SELECT shop_id, COUNT(*) AS n FROM reqs WHERE status = 'waiting' AND mpesa IS NOT NULL AND mpesa != '' GROUP BY shop_id"),
    all("SELECT shop_id, COUNT(*) AS n FROM items WHERE status = 'live' AND COALESCE(json_extract(data, '$.cat'), '') != 'home' AND json_extract(data, '$.srt') IS NULL GROUP BY shop_id"),
  ]);
  const map = rows => Object.fromEntries(rows.map(r => [r.shop_id, Number(r.n) || 0]));
  const A = map(added), S = map(sold), M = map(money), W = map(send), C = map(confirm), U = map(unsorted);
  return shops.map(s => ({ shop: s.id, owner: s.owner_id, added: A[s.id] || 0, sold: S[s.id] || 0, money: M[s.id] || 0, send: W[s.id] || 0, confirm: C[s.id] || 0, unsorted: U[s.id] || 0 }));
}

export async function sellerWeekly(env, now = Date.now()) {
  let sent = 0;
  const queue = []; // Stage 7c: the pushes go out through the queue, in groups
  for (const w of await weeklyNumbers(env, now)) {
    const text = weeklyText(w);
    if (!text) continue;
    await note(env, w.owner, { type: 'weekly', text, instant: true, url: '/?seller=home', data: w, queue });
    sent++;
  }
  await pushLater(env, queue);
  return sent;
}
