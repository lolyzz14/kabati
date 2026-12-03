// Stage 7c: how close Kabati is to the Cloudflare Free plan's limits, from Cloudflare's own figures.
// Read once a day just before the 7pm summary (and from Admin → Pilot → Settings → "Check now"), using the read-only
// key CF_ANALYTICS_TOKEN (Account Analytics: Read). Anything at 70% or more of a limit goes into the 7pm summary.
// Daily limits reset at midnight UTC (3am Nairobi), so the daily figures are for the last full UTC day.

const GQL = 'https://api.cloudflare.com/client/v4/graphql';
const WARN = 70;
// R2 operation types Cloudflare counts as Class A (writes and lists) and Class B (reads). Deletes are free.
const CLASS_A = ['PutObject', 'CopyObject', 'CompleteMultipartUpload', 'CreateMultipartUpload', 'UploadPart', 'UploadPartCopy', 'ListMultipartUploads', 'ListParts', 'ListObjects', 'ListObjectsV2', 'ListBuckets', 'PutBucket', 'PutBucketEncryption', 'PutBucketCors', 'PutBucketLifecycleConfiguration'];
const CLASS_B = ['GetObject', 'HeadObject', 'HeadBucket', 'UsageSummary', 'GetBucketEncryption', 'GetBucketLocation', 'GetBucketCors', 'GetBucketLifecycleConfiguration'];

export async function readUsage(env, now = Date.now()) {
  const out = { at: now, items: [], errors: [] };
  if (!env.CF_ANALYTICS_TOKEN || !env.CF_ACCOUNT_ID) { out.missing = true; return out; }
  const day = new Date(now - 86400000).toISOString().slice(0, 10); // last full UTC day
  const s = day + 'T00:00:00Z', e = day + 'T23:59:59Z';
  const monthStart = new Date(now).toISOString().slice(0, 8) + '01T00:00:00Z';
  const nowIso = new Date(now).toISOString().slice(0, 19) + 'Z';
  const V = { a: env.CF_ACCOUNT_ID, s, e, d: day, m: monthStart, now: nowIso };
  const T = { a: 'String!', s: 'Time', e: 'Time', d: 'Date', m: 'Time', now: 'Time' };
  // Each figure is asked for on its own, so one that can't be read doesn't stop the others.
  const ask = async (name, query) => {
    const used = Object.keys(T).filter(k => k === 'a' || new RegExp('\\$' + k + '\\b').test(query));
    try {
      const r = await fetch(GQL, {
        method: 'POST',
        headers: { Authorization: 'Bearer ' + env.CF_ANALYTICS_TOKEN, 'content-type': 'application/json' },
        body: JSON.stringify({ query: `query(${used.map(k => '$' + k + ': ' + T[k]).join(', ')}) { viewer { accounts(filter: { accountTag: $a }) { ${query} } } }`, variables: Object.fromEntries(used.map(k => [k, V[k]])) }),
      });
      const j = await r.json().catch(() => ({}));
      if (j.errors && j.errors.length) throw new Error(j.errors.map(x => x.message).join('; ').slice(0, 200));
      const acc = j.data && j.data.viewer && j.data.viewer.accounts && j.data.viewer.accounts[0];
      if (!acc) throw new Error('HTTP ' + r.status);
      return acc.x || [];
    } catch (err) { out.errors.push(name + ': ' + String(err && err.message || err).slice(0, 200)); return null; }
  };
  const add = (key, label, used, limit, per, unit = '') => { if (used != null) out.items.push({ key, label, used, limit, per, unit, pct: Math.round(used / limit * 100) }); };

  const [w, d1, d1s, q, r2, r2s] = await Promise.all([
    ask('Workers', 'x: workersInvocationsAdaptive(limit: 1, filter: { scriptName: "kabati", datetime_geq: $s, datetime_leq: $e }) { sum { requests subrequests errors } quantiles { cpuTimeP50 cpuTimeP90 cpuTimeP99 } }'),
    ask('Database', 'x: d1AnalyticsAdaptiveGroups(limit: 1, filter: { date_geq: $d, date_leq: $d }) { sum { rowsRead rowsWritten readQueries writeQueries } }'),
    ask('Database size', 'x: d1StorageAdaptiveGroups(limit: 100, filter: { date_geq: $d, date_leq: $d }) { max { databaseSizeBytes } dimensions { databaseId } }'),
    ask('Queue', 'x: queueMessageOperationsAdaptiveGroups(limit: 1, filter: { datetime_geq: $s, datetime_leq: $e }) { count }'),
    ask('Photos', 'x: r2OperationsAdaptiveGroups(limit: 200, filter: { datetime_geq: $m, datetime_leq: $now }) { sum { requests } dimensions { actionType } }'),
    ask('Photo storage', 'x: r2StorageAdaptiveGroups(limit: 1, filter: { datetime_geq: $s, datetime_leq: $e }) { max { payloadSize metadataSize objectCount } }'),
  ]);
  if (w) {
    const g = w[0] || { sum: {}, quantiles: {} };
    add('requests', 'Server requests', (g.sum && g.sum.requests) || 0, 100000, 'day');
    // Cloudflare reports processing time in microseconds.
    const p90 = g.quantiles && g.quantiles.cpuTimeP90 != null ? Math.round(g.quantiles.cpuTimeP90 / 100) / 10 : null;
    const p99 = g.quantiles && g.quantiles.cpuTimeP99 != null ? Math.round(g.quantiles.cpuTimeP99 / 100) / 10 : null;
    if (p90 != null) add('cpu', 'Processing time (slowest 10% of requests)', p90, 10, 'request', 'ms');
    if (p99 != null) out.cpuP99 = p99;
  }
  if (d1) {
    const g = (d1[0] && d1[0].sum) || {};
    add('rowsRead', 'Database rows read', g.rowsRead || 0, 5000000, 'day');
    add('rowsWritten', 'Database rows written', g.rowsWritten || 0, 100000, 'day');
  }
  if (d1s) add('dbSize', 'Database size', d1s.reduce((n, x) => n + ((x.max && x.max.databaseSizeBytes) || 0), 0) / 1e9, 5, 'total', 'GB');
  if (q) add('queue', 'Alert queue operations', (q[0] && q[0].count) || 0, 10000, 'day');
  if (r2) {
    let a = 0, b = 0;
    for (const x of r2) { const t = x.dimensions && x.dimensions.actionType, n = (x.sum && x.sum.requests) || 0; if (CLASS_A.includes(t)) a += n; else if (CLASS_B.includes(t)) b += n; }
    add('r2a', 'Photo uploads and lists (this month)', a, 1000000, 'month');
    add('r2b', 'Photo views from storage (this month)', b, 10000000, 'month');
  }
  if (r2s) { const m = (r2s[0] && r2s[0].max) || {}; add('r2size', 'Photo storage', ((m.payloadSize || 0) + (m.metadataSize || 0)) / 1e9, 10, 'total', 'GB'); }
  out.day = day;
  return out;
}

// The line for the 7pm summary: only limits at 70% or more.
export function usageWarning(u) {
  if (!u || !u.items) return '';
  // Processing time is jumpy when there are few requests, so it only counts from 1,000 requests a day (Liz, 3 Dec 2026).
  const req = (u.items.find(x => x.key === 'requests') || {}).used || 0;
  const hot = u.items.filter(x => x.pct >= WARN && (x.key !== 'cpu' || req >= 1000)).sort((a, b) => b.pct - a.pct);
  if (!hot.length) return '';
  return '⚠️ Free plan: ' + hot.map(x => x.label.replace(/ \(.*\)$/, '').toLowerCase() + ' at ' + x.pct + '%').join(', ') + '. Time to look at the US$5 plan.';
}

export async function usageNow(env) {
  const u = await readUsage(env);
  await env.DB.prepare("INSERT OR REPLACE INTO config (key, value) VALUES ('usage', ?)").bind(JSON.stringify(u)).run();
  return u;
}
